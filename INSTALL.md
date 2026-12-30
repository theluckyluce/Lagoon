# Windows installation and updates

## First installation

Use a writable folder and Node.js 24 or newer with npm. Lagoon 2.0.0 was tested on Windows with Node.js 26.15.0 and npm 11.21.3. The Windows ZIP includes the application source, dependency lockfiles, launchers, guides and tests. Install dependencies once per installation.

If you received the ZIP and its checksum together, compare the following result with the first field in `Lagoon-2.0.0-Windows.zip.sha256`. If they differ, obtain a fresh copy.

```powershell
Get-FileHash .\Lagoon-2.0.0-Windows.zip -Algorithm SHA256
```

Extract the entire ZIP. From PowerShell in the folder containing this guide, run

```powershell
node --version
npm --version
.\Install-Lagoon.bat
.\Start-Lagoon.bat
```

The installer uses both application lockfiles, replaces their installed dependencies with `npm ci`, disables dependency lifecycle scripts and builds the application. Allow internet access for missing packages. Wait for the ready message before starting. Open [local practice](http://127.0.0.1:43780/), create a sample game and verify that the TV opens. Stop with Ctrl+C before starting [home play](HOST_GUIDE.md).

## Update an existing installation

1. Stop the launcher. Make a [verified backup](RECOVERY.md) of the actual data folder. Keep the prior installation until you have tested the update.
2. Extract v2 to its own folder. Restore a copy of the verified data into a fresh `app/backend/data` in v2. Leave v1 and its data together. If you set `LAGOON_DATA`, make sure v2 uses a different location. Run `Install-Lagoon.bat` again, especially after lockfile or Node changes.
3. Open local practice and check a saved board, preset and uploaded clue. Check the home URL from a phone before game night. If changing folders, use the restore procedure with a new destination.

The launchers check application inputs and generated outputs. Stale or missing builds trigger a rebuild. A missing dependency or failed build stops launch. For a manual build use `npm run build --prefix app`. Use a single server per data directory.

## Automated checks

Use a disposable project copy and a normal Windows terminal. Run the installer first. The browser scripts make fresh rooms under `.baseline/`. They launch and stop their own servers. Keep ports 43767–43769 and 43771–43776 and 43783 free. The LAN variant uses a private address. Run it only on a trusted network.

```powershell
npm ci --prefix tools --ignore-scripts
.\tools\node_modules\.bin\playwright.cmd install chromium --only-shell
npm test --prefix app/frontend
npm test --prefix app/backend
npm test --prefix tools
foreach ($suite in 'lagoon','studio','composer','buzz','entries','saved','release','recovery') {
  npm run $suite --prefix tools
  if ($LASTEXITCODE -ne 0) { throw "$suite failed" }
}
node tools/recovery.cjs --lan
```

If Windows denies file symlink creation, the backend report marks that fixture skipped. Verify that specific rejection check on a system supporting symlinks. The Linux deployment helpers require a separate Linux environment.
