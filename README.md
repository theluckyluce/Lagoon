# Lagoon 2.0

Host a quiz night for up to ten players on a trusted local network. Run Lagoon on a Windows PC, show the questions on a TV and let guests scan a QR code to play in their phone browsers. The host sees answers and judging controls privately.

## Choose an edition

Download an edition below and extract the full ZIP into a new folder. The [2.0.0 release](https://github.com/theluckyluce/Lagoon/releases/tag/v2.0.0) includes SHA-256 checksums. See [building a board](HOST_GUIDE.md#build-a-board) for categories, themes and USB transfers.

| Edition | Best for | First launch |
|---|---|---|
| [Portable for Windows x64](https://github.com/theluckyluce/Lagoon/releases/download/v2.0.0/Lagoon-Portable-2.0.0-win-x64.zip) | Playing from a writable USB drive or folder | Run **Start Lagoon.bat** for network play or **Start Practice.bat** on one PC. No installation needed. See the [portable guide](PORTABLE.md). |
| [Windows home edition](https://github.com/theluckyluce/Lagoon/releases/download/v2.0.0/Lagoon-2.0.0-Windows.zip) | A regular host PC | Install Node.js 24+ with npm. Run **Install-Lagoon.bat** once with internet access, then **Start-Lagoon-Home.bat** or **Start-Lagoon.bat** for practice. |

Version 1.0 remains available for [Windows home](https://github.com/theluckyluce/Lagoon/releases/tag/v1.0.0) and [Portable](https://github.com/theluckyluce/Lagoon/releases/tag/portable-v1.0.0). Keep the two versions in separate folders with separate copies of your saved games.

If you already host Lagoon, [back up your games](RECOVERY.md#back-up-the-entire-windows-installations-game-data) before [updating](INSTALL.md#update-an-existing-installation).

## Play a game

1. Connect the host and phones to the same private network. Open the printed host page and enter the passcode for network play.
2. Select **Friday Night** or build your own board with text, images, audio and video. Choose a preset and create a room.
3. Select **Open TV** and move that tab to the display. Let players scan the QR code, join individually or in teams and try the practice buzzer.

Play one or two regular boards followed by a custom board or sequence. Mix buzzer clues, closest guesses, written answers and rankings. Optional wagers, timers, score corrections and saved rooms let the host manage the pace and resume interrupted games.

Both editions work offline with uploaded media. They use separate data folders. Docker and public hosting are outside the verified Windows setup.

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
