# Run Formulation Designer on a computer, without the internet

The app is a web page whose models run in the browser. `run_local.py` hands that page to the browser from the same computer, so it
works with no connection, no account and no server. `scripts/package_local.py` puts everything needed into one folder and one ZIP
that can be copied to another computer.

**Status: a portable preview.** It was built and checked on Linux only (2026-11-28). It has not been started on Windows or macOS
yet; the first person to do so should follow "Check it on a new computer" below and report what happens.

## Run it from the repository

```
npm ci
npm run build
python run_local.py
```

The page opens at an address that starts with `http://127.0.0.1`. Other computers cannot reach that address. Press Ctrl+C in the
terminal to stop. `--no-open` prints the address without opening a browser; `--port 8080` picks the port.

## Make the portable folder

```
npm ci
npm run build
python scripts/package_local.py <a new folder>
```

That writes `<folder>/FormulationDesigner/` and `<folder>/FormulationDesigner-portable.zip` (1.9 MB when measured on 2026-11-28). The script refuses a folder
that already exists; it never overwrites anything. The portable folder holds:

| File | What it is |
| --- | --- |
| `dist/` | the built page and every model and data file the page reads |
| `run_local.py` | the local server (Python standard library only) |
| `Start Formulation Designer.bat` | double-click starter for Windows |
| `README.txt` | how to start and stop it, and what it is not |
| `DATA_SOURCES.md` | the datasets inside and how to credit them |
| `BUILD.txt` | when it was packaged, when the site in `dist/` was built, the repository commit at packaging time, and a warning if files were in no commit |

On the other computer: unpack the whole ZIP (starting the `.bat` from inside the ZIP does not work), install Python 3.8 or later if
it is missing, then double-click the `.bat` file (Windows) or run `python3 run_local.py` in that folder (Mac, Linux). The packaging
step does not run the build: run `npm run build` first, or the folder holds whatever build was there.

## What works offline, and what does not

- **Works:** the concrete designer ("Design mixes"), the 3D view, every other simulation page, and the experiment-plan downloads.
  All of it runs in the browser.
- **Does not work:** "Ping server for a new batch". The button stays on the page; the hosted site has a server route behind it, this
  copy has none, and pressing it shows a message that says so.
- **Nothing leaves the computer.** The page makes no network request other than to `127.0.0.1`. The experiment plan is built in the
  browser and saved as a file.

## Check it on a new computer

1. Start it. The terminal must print `Formulation Designer is running on this computer at http://127.0.0.1:<port>/`.
2. The page must show the concrete designer, not a blank page. A blank page on Windows meant, in an earlier version, that script
   files were served as plain text; `run_local.py` now states the file types itself to prevent that.
3. Type a strength, press "Design mixes", and download both "Lab sheet (CSV)" and "Experiment plan (JSON)". Open the CSV in a
   spreadsheet: one row per candidate, with empty columns at the end for the lab. The file separates columns with commas and writes
   decimals with a point; if everything lands in one column, the spreadsheet expects a decimal comma, so import the file and choose
   those two settings. Both files of one list carry the same time in their names and inside, which is how a sheet is matched to its plan.
4. Open two other simulations from the three-bar menu.
5. Turn the network off and repeat step 3.

## Limits

- It is not an installer and not signed software. Windows may warn about the `.bat` file. The `.bat` tries `py -3`, then `python`,
  and was written to step past the Microsoft Store placeholder that a new Windows calls `python`; none of that has been run on
  Windows yet.
- It needs Python on the computer. A version that needs nothing installed is step 7 of `docs/PRODUCT_AND_COMPANY_ROADMAP.md`.
- The models are the ones shipped with the app. The experiment plan records the SHA-256 of the two concrete model files, so a plan
  can be traced to the exact models that made it, but there is no reviewed release number yet (`docs/MODEL_RELEASE_CONTRACT.md`).
- **Do not hand the folder to anyone outside the team yet.** The app's code has no licence stated, and the data inside must be
  credited as `DATA_SOURCES.md` says.
