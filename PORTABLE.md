# Lagoon Portable · Windows x64

The portable edition runs on a writable USB drive or local folder. It includes Node.js, the built application, server dependencies and offline help. It starts with no personal data. A Windows x64 computer with a modern browser hosts the game. A TV, phones and a trusted private network complete the setup.

## Moving your category library

In the v2 Home editor, choose **Export ZIP** below the category list. On the portable host, open **Board library**, then **New board**, and choose **Import ZIP** below its category list. This adds categories with uploaded media and numbers duplicate names. Transfer complete boards from the Board library screen. Keep both types of ZIP private.

## First use

1. Compare `Get-FileHash .\Lagoon-Portable-2.0.0-win-x64.zip -Algorithm SHA256` with the first field of the accompanying `.sha256` file. Extract the entire ZIP near the drive root. Keep the **Lagoon Portable** folder together. Running from the ZIP will fail.
2. Connect the host and players to the same trusted private network. A travel router can provide Wi-Fi without internet. Avoid guest networks that isolate devices. No Debian server, internet connection or software installation is needed for play.
3. Double-click **Start Lagoon.bat**. Choose the correct private adapter if prompted. The launcher checks its own server, prints the host and guest addresses and opens the default browser. Use the private passcode printed in the console. For practice on this PC alone, run **Start Practice.bat**.
4. Choose Friday Night or import a board with **Board library**. Use **Open TV** on an extended display. Players scan the QR code. See the [host guide](HOST_GUIDE.md) for gameplay.
5. Finish uploads and wait for confirmation of the last action. In the console press **Enter** to stop, or type **B** and press **Enter** to stop and back up. Wait for the stopped message. Close the console and browser tabs and use Windows Eject before unplugging. If an error appears, check free space, write access and the latest saved state before relying on the copy.

The private LAN address must be in 10.x.x.x, 192.168.x.x or 172.16.x.x through 172.31.x.x. The port is 43781. If a phone cannot open the guest address, check device isolation, the selected adapter and Windows Firewall. Allow the bundled runtime only on trusted private networks. Some computers restrict running programs from removable media. The launcher changes no firewall rules.

## Data and recovery

- **Data** holds all portable saves, presets, boards and uploads. The launcher ignores installed-edition data path overrides. Moving the entire folder preserves this data. Changing networks can prevent old browser identities from reconnecting.
- **Backup Games.bat** creates a timestamped verified copy in **Backups**. Stop the game first. Only one portable operation can run on a PC at a time. Backups share the drive and cannot protect against loss of the device.
- To bring selected games, use board ZIP export and import. To bring a full installation, use a verified data backup and the included [Recovery.txt](portable/Recovery.txt) in a fresh copy. Never merge data folders. Keep backups private.
- Use only a trusted PC. Browsers can retain room credentials. On a borrowed PC set up private browsing or clear Lagoon site data afterwards. To open the printed URL yourself, set `$env:LAGOON_NO_BROWSER = '1'` in PowerShell before starting the launcher from that terminal.

## Physical USB rehearsal

- Extract to an actual writable USB drive and start practice on a second Windows x64 PC. Confirm the default browser opens and play without an internet connection.
- Join a trusted private network at the venue. Start LAN play, check the guest address on a phone, scan the QR code, use a second display and play a real media clue.
- Score a clue, stop with **B**, wait for backup verification and safely eject. Reconnect under another drive letter. Confirm the board, score and media are available. Restore the backup in a separate fresh folder and reopen the saved room.

## Building and testing

Only developers need the build tools. Use a Windows Git checkout, PowerShell 7.2+, official signed x64 Node.js 24+ with npm, and internet access for missing packages and the matching Node.js license. The builder copies tracked application inputs from the working tree into a new staging folder under `.baseline`. It compiles from source and installs production server dependencies from the lockfile. It never packages installed game data.

```powershell
.\tools\Build-Portable.ps1
```

The builder refuses to replace an existing ZIP or checksum. Use `-OutputDirectory` for another destination. For a cached build, `-NodeLicense` accepts a local copy of the official LICENSE file for the exact bundled Node.js version.

Run the [ordinary regression checks](INSTALL.md#automated-checks) in a disposable checkout. With those test dependencies installed and port 43781 free, use the following command on a trusted LAN with a single active private adapter.

```powershell
node tools/test-portable.cjs ".\portable-dist\Lagoon-Portable-2.0.0-win-x64.zip"
```

Use a trusted locally built ZIP. The test extracts a new copy under `.baseline`, uses disposable data and temporarily maps an unused drive letter with `subst`. It removes the mapping when finished. No physical removable drive is required for automation.
