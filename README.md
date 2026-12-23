# Lagoon

Host a browser quiz on a Windows PC for up to ten players. Use the TV for questions and scores, phones for buzzing and private entries, and a separate host screen for judging.

## Start here

1. Install Node.js 24 or newer with npm. Run [Install-Lagoon.bat](Install-Lagoon.bat) once with internet access.
2. Run [Start-Lagoon.bat](Start-Lagoon.bat) for a local practice game or [Start-Lagoon-Home.bat](Start-Lagoon-Home.bat) on trusted private Wi-Fi.
3. Open the host link, select **Friday Night** or your own board, choose a preset and create a room. Open the TV tab and let players scan the QR code.

Once installed, local play uses the host PC and uploaded media. Docker is optional at project finalization.

| Task | Guide |
|---|---|
| Install, update or run tests | [Installation](INSTALL.md) |
| Run a game night | [Host guide](HOST_GUIDE.md) |
| Manage saves or move game data | [Recovery and backup](RECOVERY.md) |
| Resolve startup, media or connection problems | [Troubleshooting](TROUBLESHOOTING.md) |
| Review changes and release checks | [Changelog](CHANGELOG.md) · [Plan](PLAN.md) |
| Understand scope and implementation | [Specification](SPEC.md) · [Architecture](ARCHITECTURE.md) |

Keep the console, host page, full TV link, saved games, backups and test artifacts private. Remote hosting is outside the Windows setup. See [network limits](REMOTE.md).

Lagoon builds on Henrik Palm’s application. See the [upstream MIT notice](app/LICENSE) and [baseline record](M0.md). The documents under `app/` describe the upstream software. Use the guides here for Lagoon.
