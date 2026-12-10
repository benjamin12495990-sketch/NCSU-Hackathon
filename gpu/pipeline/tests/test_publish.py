"""The nightly's own results commit (gpu/pipeline/publish.py, DEC-027), in throwaway git repositories with a bare one as the remote.

  python3 -m pytest gpu/pipeline/tests/test_publish.py -q
"""
import json
import subprocess
from pathlib import Path

from gpu.pipeline.publish import find_private, private_markers, publish

FAKE_ENV = {'USERPROFILE': r'C:\Users\someone', 'USERNAME': 'someone'}


def git(repo, *args):
    return subprocess.run(['git', '-C', str(repo), *args], capture_output=True, text=True, check=True).stdout.strip()


def setup(tmp_path):
    remote = tmp_path / 'remote.git'
    subprocess.run(['git', 'init', '-q', '--bare', '-b', 'main', str(remote)], check=True)
    work = tmp_path / 'work'
    subprocess.run(['git', 'clone', '-q', str(remote), str(work)], check=True, capture_output=True)
    for k, v in (('user.name', 'Test'), ('user.email', 'test@example.invalid'), ('pull.rebase', 'false')):
        git(work, 'config', k, v)
    (work / 'public/pipeline').mkdir(parents=True)
    (work / 'public/pipeline/index.json').write_text('{"tasks": []}\n')
    (work / 'notes.md').write_text('a person is editing this\n')
    git(work, 'add', '.')
    git(work, 'commit', '-q', '-m', 'start')
    git(work, 'push', '-q', 'origin', 'main')
    git(work, 'branch', '--set-upstream-to=origin/main', 'main')
    pipe = tmp_path / 'runs' / '20261202T061700Z_nightly'
    pipe.mkdir(parents=True)
    (pipe / 'REPORT.md').write_text('# Pipeline report\n\nall good\n')
    return remote, work, pipe


def exporter(work, text='{"tasks": ["new"]}\n'):
    return lambda: (work / 'public/pipeline/index.json').write_text(text)


def test_commits_only_the_site_files_and_the_report(tmp_path):
    remote, work, pipe = setup(tmp_path)
    (work / 'notes.md').write_text('a person is editing this, and staged it\n')
    git(work, 'add', 'notes.md')                                     # someone else's staged change
    logs = []
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, log=logs.append) == 'committed'
    files = git(work, 'show', '--name-only', '--format=', 'HEAD').splitlines()
    assert sorted(files) == ['docs/results/20261202T061700Z_nightly_REPORT.md', 'public/pipeline/index.json']
    assert 'notes.md' in git(work, 'diff', '--cached', '--name-only')   # still staged, not committed
    assert git(work, 'rev-parse', 'HEAD') != git(work, 'rev-parse', 'origin/main')   # not pushed unless asked
    # With a person's change staged, git will not rebase: the commit stays local, on the old base, and the log says so.
    assert any('could not rebase' in m for m in logs)


def test_a_second_run_has_nothing_to_commit(tmp_path):
    remote, work, pipe = setup(tmp_path)
    logs = []
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, log=logs.append) == 'committed'
    assert any('not pushed' in m for m in logs)   # a clean checkout rebases, then says how to push
    head = git(work, 'rev-parse', 'HEAD')
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, log=lambda m: None) == 'nothing to commit'
    assert git(work, 'rev-parse', 'HEAD') == head


def test_refuses_to_commit_a_local_path(tmp_path):
    remote, work, pipe = setup(tmp_path)
    leaky = json.dumps({'reason': r'C:\Users\someone\NCSU-Hackathon\gpu\runs\x failed'}) + '\n'
    head = git(work, 'rev-parse', 'HEAD')
    logs = []
    assert publish(pipe, repo=work, export=exporter(work, leaky), env=FAKE_ENV, log=logs.append) == 'refused'
    assert git(work, 'rev-parse', 'HEAD') == head
    assert any('REFUSED' in m for m in logs)


def test_markers_cover_the_ways_a_path_is_written(tmp_path):
    m = private_markers(tmp_path, FAKE_ENV)
    f = tmp_path / 'a.json'
    for text in ('C:/Users/someone/x', 'c:\\\\users\\\\someone\\\\x', '"D:\\\\Users\\\\someone"'):
        f.write_text(text)
        assert find_private([f], m), text
    f.write_text('Brierley-Croft and someone else wrote this; /home/other')
    assert not find_private([f], m)


def test_pushes_when_asked_and_lands_on_top_of_newer_remote_work(tmp_path):
    remote, work, pipe = setup(tmp_path)
    other = tmp_path / 'other'                                       # someone pushes new code during the night
    subprocess.run(['git', 'clone', '-q', str(remote), str(other)], check=True, capture_output=True)
    git(other, 'config', 'user.name', 'Other')
    git(other, 'config', 'user.email', 'other@example.invalid')
    (other / 'code.py').write_text('print(1)\n')
    git(other, 'add', 'code.py')
    git(other, 'commit', '-q', '-m', 'new code')
    git(other, 'push', '-q', 'origin', 'main')
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, push=True, log=lambda m: None) == 'pushed'
    log = git(remote, 'log', '--format=%s', 'main').splitlines()
    assert log[0].startswith('Add the 20261202T061700Z_nightly results') and log[1] == 'new code'   # rebased on top, nothing lost
    assert (work / 'code.py').exists()


def test_no_report_no_commit(tmp_path):
    remote, work, pipe = setup(tmp_path)
    (pipe / 'REPORT.md').unlink()
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, log=lambda m: None) == 'failed'


def _plan(pipe, retrain):
    (pipe / 'plan.json').write_text(json.dumps({'nightly': {'retrain': retrain}}))


def test_a_night_that_planned_nothing_and_changed_nothing_commits_nothing(tmp_path):
    remote, work, pipe = setup(tmp_path)
    _plan(pipe, [])
    head = git(work, 'rev-parse', 'HEAD')
    logs = []
    assert publish(pipe, repo=work, export=lambda: None, env=FAKE_ENV, log=logs.append) == 'nothing new'
    assert git(work, 'rev-parse', 'HEAD') == head and git(work, 'status', '--porcelain') == ''   # no report copied either
    assert any('nothing committed' in m for m in logs)


def test_a_planned_retrain_that_failed_still_commits_its_report(tmp_path):
    remote, work, pipe = setup(tmp_path)
    _plan(pipe, ['tab:alloys'])
    assert publish(pipe, repo=work, export=lambda: None, env=FAKE_ENV, log=lambda m: None) == 'committed'
    assert git(work, 'show', '--name-only', '--format=', 'HEAD').splitlines() == ['docs/results/20261202T061700Z_nightly_REPORT.md']


def test_a_changed_site_file_is_committed_even_when_nothing_was_planned(tmp_path):
    remote, work, pipe = setup(tmp_path)
    _plan(pipe, [])
    assert publish(pipe, repo=work, export=exporter(work), env=FAKE_ENV, log=lambda m: None) == 'committed'


def test_the_export_leaves_a_file_alone_when_only_its_time_would_change(tmp_path):
    from gpu.export_site import write
    f = tmp_path / 'tab_x.json'
    assert write(f, {'generated': '2026-12-08 01:17:35', 'mae': 1.5, 'rows': [1, 2]})
    before = f.read_text()
    assert not write(f, {'generated': '2026-12-09 01:47:47', 'mae': 1.5, 'rows': [1, 2]})     # only the time differs: not written
    assert f.read_text() == before
    assert write(f, {'generated': '2026-12-10 01:17:34', 'mae': 1.4, 'rows': [1, 2]})        # content changed: written, new time
    assert json.loads(f.read_text())['generated'] == '2026-12-10 01:17:34'
