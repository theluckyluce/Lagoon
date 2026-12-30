# Lagoon changelog

## 2.0.0 · Categories and themes

Prepare reusable categories in the sidebar, drag them onto independent boards and reorder questions with automatic regular-round scoring. Transfer a library with its uploads by ZIP. Pick one of four room themes. Home uses port 43780 and portable uses 43781. Keep v1 on its original port and data folder. See the [host guide](HOST_GUIDE.md).

## M10 · Lagoon Portable for Windows x64

The separate portable package runs from a writable folder with a bundled runtime. It includes practice and LAN launchers, offline instructions, verified backups and a shutdown command that waits for pending saves. The original v1.0.0 distribution remains available. See [portable setup and testing](PORTABLE.md).

## 1.0.0 · Windows home release

The first Lagoon release supports a host, a TV and up to ten phones on a trusted local network. The host can create boards, upload media, save rule presets and run an individual or team game. Both game lengths support custom boards or ordered sequences, four clue types and independent hidden and final wagers.

The host can undo rulings, correct scores, reconnect players and restore interrupted sessions. Saved games include private media copies. See [installation and updates](INSTALL.md), [hosting](HOST_GUIDE.md) and [backup and recovery](RECOVERY.md).

M9 establishes Lagoon’s own version numbering, browser icon and startup branding. The inherited package version was 1.0.2. The release preserves the existing save format, dependency versions and M8 gameplay. Docker remains optional. Earlier entries record development milestones.

## M8 · Release preparation

- Closed new registration at the last custom clue and explained when late arrivals can participate.
- Preserved the most recent playback checkpoint if the exact TV pause report is lost.
- Added a previous room snapshot, host recovery for damaged data, a visible pause on failed saves and cleanup of newly pinned copies after failed creation.
- Added a Windows installer, launcher build checks, improved TV text layout and a ten-player regression rehearsal.
- Isolated the platform-dependent file symlink test. The host completed the final physical rehearsal and reported no issues.

## M7 · Saved games

Hosts can search, reopen, rename, archive, restore and delete saved games. The host sees connection status, a rules summary and score changes.

## M6 · Live presentation

Added selector policies, inter-round standings, TV effects and volume controls, sequence previews and game titles.

## M5 · Windows hosting

Added local and home-network launchers, recovery, verified backup and restore, and a physical home rehearsal.

## M0–M4 · Foundations

Established the upstream baseline and built the playable game, board editor, presets, team buzzers, media, private submissions and independent wager options. See [the milestone plan](PLAN.md) for the original checks.
