# Lagoon 1.0.0

Host a browser quiz on a Windows PC for up to ten players. Use the TV for questions and scores, phones for buzzing and private entries, and a separate host screen for judging.

## Start here

For play away from home, see [Lagoon Portable for Windows x64](PORTABLE.md). The portable ZIP includes its own runtime, launchers and offline guide. The installation steps below apply to the original Windows edition.

Extract the entire Windows ZIP to a writable folder before running the installer. If you already host Lagoon, [back up your games](RECOVERY.md#back-up-the-entire-windows-installations-game-data) and follow the [update instructions](INSTALL.md#update-an-existing-installation).

1. Install Node.js 24 or newer with npm. Run [Install-Lagoon.bat](Install-Lagoon.bat) once with internet access.
2. Run [Start-Lagoon.bat](Start-Lagoon.bat) for a local practice game or [Start-Lagoon-Home.bat](Start-Lagoon-Home.bat) on trusted private Wi-Fi.
3. Open the host link, select **Friday Night** or your own board, choose a preset and create a room. Open the TV tab and let players scan the QR code.

Once installed, local play uses the host PC and uploaded media. Internet access is unnecessary during play. Docker is optional for future deployments.

| Task | Guide |
|---|---|
| Install, update or run tests | [Installation](INSTALL.md) |
| Run a game night | [Host guide](HOST_GUIDE.md) |
| Manage saves or move game data | [Recovery and backup](RECOVERY.md) |
| Resolve startup, media or connection problems | [Troubleshooting](TROUBLESHOOTING.md) |
| Review changes and release checks | [Changelog](CHANGELOG.md) · [Plan](PLAN.md) |
| Understand scope and implementation | [Specification](SPEC.md) · [Architecture](ARCHITECTURE.md) |

Keep the console, host page, full TV link, saved games, backups and test artifacts private. Remote hosting is outside the Windows setup. See [network limits](REMOTE.md).

Lagoon builds on Henrik Palm’s application. See the [upstream MIT notice](app/LICENSE) and [baseline record](M0.md). The bundled Danish intro retains its separate [recording credit and rights notice](app/frontend/public/audio/README.md). Use the guides in this folder for Lagoon.
