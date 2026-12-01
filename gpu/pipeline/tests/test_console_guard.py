"""A console that stops accepting text must not stop the pipeline (gpu/run_pipeline.py ConsoleGuard; 2026-12-01, Task Scheduler 0x8007042B).

  python3 -m pytest gpu/pipeline/tests/test_console_guard.py -q
"""
import subprocess
import sys
import textwrap

from gpu.common import REPO
from gpu.run_pipeline import ConsoleGuard


class _Dies:
    """A stream that accepts `ok` writes (or `ok` flushes), then fails on the next write (or flush)."""

    def __init__(self, ok, on='write'):
        self.ok, self.on, self.got, self.flushes = ok, on, [], 0

    def write(self, text):
        if self.on == 'write' and len(self.got) >= self.ok:
            raise OSError(22, 'Invalid argument')
        self.got.append(text)
        return len(text)

    def flush(self):
        self.flushes += 1
        if self.on == 'flush' and self.flushes > self.ok:
            raise BrokenPipeError(32, 'Broken pipe')

    def isatty(self):
        return False


def test_a_failed_write_moves_the_text_to_the_file(tmp_path):
    g = ConsoleGuard(_Dies(ok=2), tmp_path / 'c.log')
    for i in range(5):
        print(f'line {i}', file=g, flush=True)
    text = (tmp_path / 'c.log').read_text(encoding='utf-8')
    assert 'the console stopped accepting text (OSError)' in text
    assert all(f'line {i}' in text for i in (2, 3, 4))   # nothing after the loss is dropped


def test_a_failed_flush_keeps_the_unflushed_line(tmp_path):
    g = ConsoleGuard(_Dies(ok=1, on='flush'), tmp_path / 'c.log')
    print('first', file=g, flush=True)
    print('second', file=g, flush=True)   # written into the stream's buffer, then the flush fails
    print('third', file=g, flush=True)
    text = (tmp_path / 'c.log').read_text(encoding='utf-8')
    assert 'BrokenPipeError' in text and 'second' in text and 'third' in text and 'first' not in text


def test_attributes_pass_through(tmp_path):
    g = ConsoleGuard(sys.__stdout__, tmp_path / 'c.log')
    assert g.encoding == sys.__stdout__.encoding


def test_a_real_closed_pipe_does_not_stop_the_program(tmp_path):
    """The child prints through a pipe whose reader goes away after the first line, as when the PowerShell that started the nightly
    ends. Without the guard the second print raises BrokenPipeError and the child dies."""
    child = textwrap.dedent(f'''
        import sys, time
        sys.path.insert(0, {str(REPO)!r})
        from gpu.run_pipeline import guard_console
        guard_console({str(tmp_path)!r})
        for i in range(6):
            print(f'progress {{i}}', flush=True)
            time.sleep(0.2)
        open({str(tmp_path / 'finished.txt')!r}, 'w').write('ok')
    ''')
    p = subprocess.Popen([sys.executable, '-c', child], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    assert p.stdout.readline().strip() == b'progress 0'
    p.stdout.close()                      # the reader is gone
    assert p.wait(timeout=30) == 0
    assert (tmp_path / 'finished.txt').read_text() == 'ok'
    text = (tmp_path / 'console_after_host_exit.log').read_text(encoding='utf-8')
    assert 'progress 5' in text and 'the console stopped accepting text' in text
