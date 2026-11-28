"""Make a portable folder and ZIP of the built app, to run on another computer without the repository.

  npm ci && npm run build
  python scripts/package_local.py <a new output folder>

Writes <output>/FormulationDesigner/ (the built site, run_local.py, a double-click starter for Windows, a README and the data-source
list) and <output>/FormulationDesigner-portable.zip. Refuses an output folder that already exists: it never overwrites anything.
The other computer needs Python 3.8 or later and a browser, nothing else. See docs/LOCAL_APP.md for what this preview is and is not.
"""
import argparse
import datetime
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]

README = """Formulation Designer: portable preview

Start
  Unpack the whole ZIP first; starting it from inside the ZIP does not work.
  Windows:      double-click "Start Formulation Designer.bat"
  Mac or Linux: open a terminal in this folder and run:  python3 run_local.py
The page opens in your browser at an address that starts with http://127.0.0.1 . Keep the window that started it open.
Stop: press Ctrl+C in that window, or close it.

Needs: Python 3.8 or later (python.org) and a web browser. No internet connection, no account.

What it is
  The app as described in BUILD.txt. Everything runs on this computer: the page and its models run in the browser, and this
  program only hands the files to it on 127.0.0.1, which other computers cannot reach. Nothing you type or download leaves the computer.

What it is not
  - Not an installer and not signed software.
  - Every candidate it lists is an untested prediction. It narrows the list of experiments; it does not replace one.
  - The models are the ones shipped with the app; they carry no reviewed release number yet.
  - "Ping server for a new batch" has no server to reach here, and says so. "Design mixes" runs the same search in the browser.
  - The lab sheet (CSV) separates columns with commas and writes decimals with a point. If your spreadsheet expects a decimal
    comma, import the file and choose those two settings instead of double-clicking it.
  - Not safety, structural or code-compliance advice.

Before you pass this folder on: read DATA_SOURCES.md. The data inside comes from the sources listed there and must be credited as it
says. The app's own code has no licence stated yet, so share it only with people the project's owners agree to. File paths named in
DATA_SOURCES.md are in the project's repository, not in this folder.
"""

# Each launcher is tried by running it, not by looking for it: a new Windows has a "python" that is only a link to the Microsoft Store,
# and a "py" can exist with no Python 3 behind it. Not yet run on Windows (docs/LOCAL_APP.md).
BAT = """@echo off
rem Starts Formulation Designer on this computer and opens it in the browser.
if not exist "%~dp0run_local.py" (echo Unpack the whole ZIP first, then start this file from the unpacked folder. & goto :done)
py -3 -c "" >nul 2>nul && (py -3 "%~dp0run_local.py" & goto :done)
python -c "" >nul 2>nul && (python "%~dp0run_local.py" & goto :done)
echo Python was not found. Install Python 3 from https://www.python.org/downloads/ and tick "Add python.exe to PATH", then try again.
:done
pause
"""


def git_state():
    """(short commit or 'unknown', True if the working folder holds changed or untracked files, None if that could not be read)."""
    def git(*args):
        try:
            done = subprocess.run(['git', '-C', str(REPO), *args], capture_output=True, text=True)
        except OSError:   # git is not installed, for example a repository downloaded as a ZIP
            return None
        return done.stdout.strip() if done.returncode == 0 else None
    commit, status = git('rev-parse', '--short', 'HEAD'), git('status', '--porcelain')
    return commit or 'unknown', None if status is None else bool(status)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output', type=Path, help='a NEW folder for the portable folder and the ZIP')
    args = parser.parse_args(argv)

    site = REPO / 'dist'
    if not (site / 'index.html').is_file():
        parser.error('the built site was not found (dist/index.html). Run "npm run build" first.')
    site = site.resolve()
    output = args.output.resolve()
    if output.exists():
        parser.error(f'{output} already exists. Choose a new folder: nothing is ever overwritten.')
    if output == site or site in output.parents:
        parser.error(f'{output} is inside the built site ({site}), which is what gets copied. Choose a folder outside it.')
    # Read before anything is written, so a computer without git cannot leave a half-made folder behind.
    commit, changed = git_state()
    built = datetime.datetime.fromtimestamp((site / 'index.html').stat().st_mtime, datetime.timezone.utc).isoformat(timespec='seconds')

    bundle = output / 'FormulationDesigner'
    bundle.mkdir(parents=True)
    shutil.copytree(site, bundle / 'dist')
    shutil.copy2(REPO / 'run_local.py', bundle / 'run_local.py')
    shutil.copy2(REPO / 'docs' / 'DATA_SOURCES.md', bundle / 'DATA_SOURCES.md')
    (bundle / 'README.txt').write_text(README, encoding='utf-8')
    with open(bundle / 'Start Formulation Designer.bat', 'w', encoding='ascii', newline='\r\n') as f:   # a .bat file wants Windows line ends
        f.write(BAT)
    packaged = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    state = {None: 'Whether it held changes that are in no commit could not be read.',
             True: 'It also held files that are changed or new and in no commit, so the commit alone does not describe this build.',
             False: 'It held no changed or new files.'}[changed]
    (bundle / 'BUILD.txt').write_text(f'Packaged {packaged} (UTC).\nThe site in dist/ was built {built} (UTC).\n'
                                      f'The repository was at commit {commit} when this was packaged. {state}\n'
                                      'The build is not re-run by the packaging step: if the site was built from an older commit, '
                                      'this file cannot tell.\n', encoding='utf-8')

    archive = output / 'FormulationDesigner-portable.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(bundle.rglob('*')):
            if path.is_file():
                zf.write(path, path.relative_to(output).as_posix())
    size = archive.stat().st_size / 2 ** 20
    print(f'Portable folder: {bundle}\nPortable archive: {archive} ({size:.1f} MB)\nRead docs/LOCAL_APP.md before sharing it.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
