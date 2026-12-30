# Lagoon troubleshooting

| Symptom | What to check |
|---|---|
| Installer stops | Run `node --version` and `npm --version` in a fresh terminal. Use Node.js 24 or newer. Check internet access, free disk space and folder permissions. Close running Lagoon processes before running the installer again. |
| Launcher reports a missing or outdated build | Wait for the rebuild to finish. If it fails, run [the installer](INSTALL.md) and review the first reported error. |
| Port already occupied | Stop the old launcher with Ctrl+C. Do not start a second server against the same data. The default port is 43780. |
| Phones cannot connect | Use the home launcher. Check the selected private network adapter, the guest URL, and whether Wi-Fi isolates guests. Loopback links work on the host PC only. |
| Host sign-in fails after restart | Use the new passcode printed in the private console. The home launcher generates a new one unless HOST_PASSCODE is set. |
| TV is silent | Select **Enable sounds** for game cues or **Play media** for blocked playback. Check the TV output, browser tab mute, and the preset’s sound and countdown settings. Use browser-compatible uploaded files. |
| Player lost connection | Return to the same URL with the original device and browser profile. Check the host’s online list. A new player arriving during collection may need to wait until the next clue. |
| Game paused after restarting | Reconnect the original tabs and choose **Resume game**. If the host tab lost its key, use **Saved games** from setup. |
| Save failed | Keep the server running. Check write permissions, disk space and locked files. Use **Retry save and resume**, then check the current phase and score history before repeating an unconfirmed action. |
| A room is unreadable | Stop the launcher and back up the full data folder to a new destination. Follow [damaged save recovery](RECOVERY.md#storage-errors-and-damaged-saves). |
| Archive controls are disabled | Close the TV, host and player tabs for the room. Open setup separately and refresh **Saved games**. |

For a persistent problem, record the affected phase, device, browser and exact error. Keep passcodes, private TV links, saved rooms and player responses out of shared diagnostics.
