# Lagoon · Recovery and backup

## Resume after interruption

Restart with the same launcher, data folder and network address. Leave existing tabs open to reconnect or reopen the original links. If the browser has lost its host key, open the printed host setup URL, authenticate, expand **Saved rooms** and choose the matching code. The home launcher prints a new passcode each time unless you set HOST_PASSCODE. Use that new passcode for setup. The owner can reopen the TV from the restored room.

An interrupted live room opens paused. Wait for the displays and players, then choose **Resume game**. The server restores scores, exclusions, private entries, stakes, ruling history and the last saved media and clock checkpoints. A restored deadline can differ by roughly a second or two. Time offline does not count against a saved timer. A previously closed input stays closed. The lobby and finished results need no resume step.

Players should use the same device, browser profile and URL. Their room key is stored under that browser origin. Clearing site data or changing the server IP can lose the player identity. A captain can be reassigned from the host during collection. Wait for the locked confirmation before leaving a page. An edit that has not reached the server can be lost. If a browser blocks audio, use the TV playback button.

## Storage errors and damaged saves

If an update fails to save, the running game pauses at the last committed state. Keep the launcher open while checking disk space, permissions and file locks. Choose **Retry save and resume** after correcting the cause. The retry saves the paused state and resumes play. Check scores and locked entries before repeating an action. A failed operation is never replayed automatically.

Each successful replacement keeps one previous snapshot beside the current room file in `lagoon/`. Both contain private data. A new room has no previous copy until its first update. The previous copy can be a clock checkpoint or an earlier ruling. Keep full backups separately.

If a room is damaged, stop the launcher and back up the entire data folder first. Restart with the same data path. Open **Saved games** and review the title, code and timestamp. If **Recover previous copy** is available, confirm only if you accept losing changes since that copy. The server replaces the unreadable file and puts the recovered game under **Archived**. Choose **Restore**, then open the game and check the scores and stage. If no valid previous copy is available, restore a verified external backup to a separate folder. Never edit a live snapshot.

## Manage saved games

From **Game setup**, open **Saved games** and search by title or room code. **Open game** returns to the host controls. **View results** reopens a finished game. The list shows the last save time, player and connection counts, and the size of the snapshot, its previous copy and pinned media. The total includes readable saved games and archives for this host. It excludes boards, original uploads, presets and unreferenced files.

Close the room on all host, TV and phone tabs before making changes. Select **Refresh** to update connection counts. **Rename** changes the saved game's display title and leaves the board alone. **Archive** blocks access and preserves the room and media. To return, choose **Archived**, **Restore**, then open the game under **Games**. Resume an interrupted game when everyone is ready.

To free space, make a private backup first. Choose **Delete** in the archive and type the room code. **Delete permanently** removes the saved game and previous copy, including private entries and history. The server checks other saves, including other owners’ archives, before removing exclusive pinned copies. If it cannot check a required snapshot, deletion stops. It never sweeps unknown files. A locked file or interrupted cleanup can leave an unused copy behind. Restoring a deleted game requires a backup.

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

Docker is optional and unverified for v2.0. The Windows ZIP omits the container build files. If moving to Docker later, use the full source checkout and run `node tools/docker-check.cjs` on a Docker host with Linux containers. The [check](tools/docker-check.cjs) builds the production image, binds a temporary port on loopback, creates a board authenticated with a disposable passcode, stops the container, archives the source volume, extracts to a second volume and compares the board through a fresh server. It cleans up only its own generated containers, volumes and image. It uses no existing game volume.
