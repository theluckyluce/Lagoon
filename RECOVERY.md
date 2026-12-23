# Lagoon · Recovery and backup

## Resume after interruption

Restart with the same launcher, data folder and network address. Leave existing tabs open to reconnect or reopen the original links. If the browser has lost its host key, open the printed host setup URL, authenticate, expand **Saved rooms** and choose the matching code. The home launcher prints a new passcode each time unless you set HOST_PASSCODE. Use that new passcode for setup. The owner can reopen the TV from the restored room.

An interrupted live room opens paused. Wait for the displays and players, then choose **Resume game**. The server restores scores, exclusions, private entries, stakes, ruling history and the last saved media and clock checkpoints. A restored deadline can differ by roughly a second or two. Time offline does not count against a saved timer. A previously closed input stays closed. The lobby and finished results need no resume step.

Players should use the same device, browser profile and URL. Their room key is stored under that browser origin. Clearing site data or changing the server IP can lose the player identity. A captain can be reassigned from the host during collection. Wait for the locked confirmation before leaving a page. An edit that has not reached the server can be lost. If a browser blocks audio, use the TV playback button.

## Back up the entire Windows installation’s game data

Stop the launcher first. From the project root, choose a **new folder** for every backup. The example uses a private subdirectory in the workspace.

```powershell
New-Item -ItemType Directory -Force -Path .\backups
node tools/archive.cjs backup .\backups\game-night-01
```

The tool copies the default data directory and verifies each copied file against its SHA-256 digest. The backup includes room access keys, private answers, board data, presets, original uploads and pinned media. Store it privately. Keep another copy off the PC. Never send this folder to players. Use **Export ZIP** for an individual board without room credentials.

## Restore without overwriting existing games

Choose a destination that does not exist. This example starts a local preview using the restored directory. The old installation remains unchanged.

```powershell
node tools/archive.cjs restore .\backups\game-night-01 .\restored-night-01
if ($LASTEXITCODE -eq 0) {
  $env:LAGOON_DATA = (Resolve-Path .\restored-night-01).Path
  .\Start-Lagoon.bat
}
```

To use restored data on the home network, stop the preview and run `.\Start-Lagoon-Home.bat` from the same terminal with LAGOON_DATA set. Supply that same data directory as the third argument on future backups, for example `node tools/archive.cjs backup .\backups\game-night-02 .\restored-night-01`. A new terminal defaults to the original folder. Restoring to the default location requires it to be absent. Verify the board, preset and a media clue before relying on the copy.

## Docker verification

Run `node tools/docker-check.cjs` on a Docker host with Linux containers. The [check](tools/docker-check.cjs) builds the production image, binds a temporary port on loopback, creates a board authenticated with a disposable passcode, stops the container, archives the source volume, extracts to a second volume and compares the board through a fresh server. It cleans up only its own generated containers, volumes and image. It uses no existing game volume. This check is prepared and syntax-checked, but Docker was unavailable for execution here.
