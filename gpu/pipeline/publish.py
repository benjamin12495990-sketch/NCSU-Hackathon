"""After a nightly: export the site files, copy the report into docs/results/, and commit exactly those files (DEC-027).

The person asked on 2026-12-01 for the nightly to commit its own results, so that they stop waiting on the laptop. It commits; it
pushes only when asked (--push-results). It never commits anything but public/pipeline/ and the night's report, and it refuses to
commit at all if any of those files holds this computer's home folder, user name or repository path (the project keeps local paths
out of the repository).

  python -m gpu.pipeline.publish --pipeline gpu/runs/pipeline/<folder>     # by hand, for a night that ran before this existed
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from gpu.common import REPO, RUNS

SITE = 'public/pipeline'
RESULTS = 'docs/results'


def _git(repo, *args, raw=False):
    """(return code, stdout + stderr). Never raises: a computer without git, or a failed command, is reported, not fatal. raw=True returns
    stdout untouched: `git status --porcelain` starts lines with a space, and stripping the text would cut the first path."""
    try:
        p = subprocess.run(['git', '-C', str(repo), *args], capture_output=True, text=True, encoding='utf-8', errors='replace')
        return p.returncode, (p.stdout if raw else (p.stdout + p.stderr).strip())
    except OSError as e:
        return 127, repr(e)


def private_markers(repo=REPO, env=None):
    """Text that must never reach the repository: the home folder, the user name and the repository's own absolute path, in the
    spellings a file could hold them (backslashes, forward slashes, JSON-escaped backslashes)."""
    env = os.environ if env is None else env
    raw = {env.get('USERPROFILE'), env.get('HOME'), str(Path(repo).resolve())}
    raw = {r for r in raw if r and len(r) > 3}
    out = set()
    for r in raw:
        out |= {r, r.replace('\\', '/'), r.replace('\\', '\\\\'), r.replace('/', '\\')}
    for name in (env.get('USERNAME'), env.get('USER')):
        if name and len(name) >= 4 and name.lower() not in ('root', 'user', 'admin', 'runner'):
            out |= {f'\\Users\\{name}', f'/Users/{name}', f'\\\\Users\\\\{name}', f'/home/{name}'}
    return {m.lower() for m in out}


def find_private(paths, markers):
    """[(path, marker)] for every file that contains a marker (case-insensitive)."""
    hits = []
    for p in paths:
        try:
            text = Path(p).read_text(encoding='utf-8', errors='replace').lower()
        except OSError:
            continue
        hits += [(str(p), m) for m in markers if m in text]
    return hits


def _changed(repo, paths):
    code, out = _git(repo, 'status', '--porcelain', '--untracked-files=all', '--', *paths, raw=True)
    if code != 0:
        return None
    return [line[3:].strip().strip('"') for line in out.splitlines() if line.strip()]


def _planned(pipe):
    """The tasks the night planned to train or grow (plan.json nightly.retrain), or None when that cannot be read."""
    try:
        return list(json.loads((Path(pipe) / 'plan.json').read_text())['nightly']['retrain'])
    except (OSError, ValueError, KeyError, TypeError):
        return None


def publish(pipe, repo=REPO, export=None, push=False, log=print, env=None):
    """Export, copy the report, commit. Returns a short word for what happened: 'committed', 'pushed', 'nothing to commit',
    'nothing new' (nothing planned and no site file changed: no commit at all), 'refused' or 'failed'. `export` is a callable that writes public/pipeline/ (the default runs gpu/export_site.py on the registry beside `pipe`)."""
    pipe, repo = Path(pipe), Path(repo)
    report = pipe / 'REPORT.md'
    if not report.exists():
        log(f'publish: no REPORT.md in {pipe.name}; nothing committed')
        return 'failed'
    code, _ = _git(repo, 'rev-parse', '--is-inside-work-tree')
    if code != 0:
        log('publish: git is missing or this is not a git checkout; nothing committed')
        return 'failed'
    try:
        if export is None:
            from gpu.export_site import main as export_main
            export_main(['--registry', str(pipe.parent / 'registry.json')])
        else:
            export()
    except SystemExit as e:
        log(f'publish: the site export stopped ({e}); nothing committed')
        return 'failed'
    except Exception as e:  # noqa: BLE001 - the night's results are safe in its folder either way
        log(f'publish: the site export failed ({e!r}); nothing committed')
        return 'failed'
    # A night that planned nothing and changed no site file commits nothing: from 2026-12-06 to 12-10 every such night committed 19
    # files whose only change was the export time (gpu/export_site.py write() now leaves those files alone). A night that planned a
    # retrain still commits its report even when the retrain failed, so a failure is seen. The report stays in the night's folder.
    site_changed = _changed(repo, [SITE])
    if site_changed == [] and _planned(pipe) == []:
        log(f'publish: nothing was planned tonight and no site file changed; nothing committed (the report stays in {pipe.name})')
        return 'nothing new'
    dest = repo / RESULTS / f'{pipe.name}_REPORT.md'
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(report, dest)
    rel_report = dest.relative_to(repo).as_posix()
    changed = _changed(repo, [SITE, rel_report])
    if changed is None:
        log('publish: git status failed; nothing committed')
        return 'failed'
    if not changed:
        log('publish: the site files and the report are already committed; nothing to commit')
        return 'nothing to commit'
    hits = find_private([repo / c for c in changed], private_markers(repo, env))
    if hits:
        log('publish: REFUSED, a local path or user name would have been committed: '
            + '; '.join(sorted({Path(p).name for p, _ in hits})) + '. Nothing was committed; the files are left for a person to check.')
        return 'refused'
    code, out = _git(repo, 'add', '--', SITE, rel_report)
    if code != 0:
        log(f'publish: git add failed ({out[:300]}); nothing committed')
        return 'failed'
    msg = (f'Add the {pipe.name} results and its site export\n\nCommitted by the nightly pipeline (gpu/pipeline/publish.py): '
           f'{SITE}/ and {rel_report} only.')
    # Paths after "--" make this an --only commit: anything else a person had staged stays staged and is not committed.
    code, out = _git(repo, 'commit', '-m', msg, '--', SITE, rel_report)
    if code != 0:
        log(f'publish: git commit failed ({out[:300]}); the files are staged, nothing committed')
        return 'failed'
    log(f'publish: committed {len(changed)} file(s) for {pipe.name}')
    # Put the commit on top of whatever was pushed meanwhile, so tomorrow's pull is a fast-forward. A conflict leaves it as it was.
    code, out = _git(repo, 'pull', '--rebase', '--quiet')
    if code != 0:
        _git(repo, 'rebase', '--abort')
        log(f'publish: could not rebase onto the remote ({out[:200]}); the commit stays local, on the old base')
        return 'committed'
    if not push:
        log('publish: not pushed (push it with: git push origin main)')
        return 'committed'
    code, out = _git(repo, 'push', '--quiet', 'origin', 'HEAD')
    if code != 0:
        log(f'publish: push failed ({out[:300]}); the commit stays local')
        return 'committed'
    log('publish: pushed')
    return 'pushed'


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pipeline', required=True, help='the nightly folder, for example gpu/runs/pipeline/20261201T181656Z_nightly')
    ap.add_argument('--push', action='store_true', help='also push to origin (off unless asked)')
    a = ap.parse_args(argv)
    pipe = Path(a.pipeline)
    if not pipe.is_absolute():
        pipe = (REPO / pipe) if (REPO / pipe).exists() else (RUNS / 'pipeline' / pipe)
    result = publish(pipe, push=a.push)
    return 0 if result in ('committed', 'pushed', 'nothing to commit', 'nothing new') else 1


if __name__ == '__main__':
    sys.exit(main())
