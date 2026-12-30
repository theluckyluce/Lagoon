# Lagoon implementation plan

**Lagoon 2.0.0 · M11 complete.** Automated checks and physical testing passed. See the [host guide](HOST_GUIDE.md#build-a-board) for reusable categories, drag-and-drop editing and four room themes.

**Lagoon 1.0.0 · Windows release complete.** M0 through M9 are complete. See [installation](INSTALL.md) and the [host guide](HOST_GUIDE.md) to start playing.

**M10 · [Lagoon Portable](PORTABLE.md) is complete.** Windows x64 automation and physical USB testing passed.

Read [the product specification](SPEC.md) and [technical design](ARCHITECTURE.md) together. For current Windows use, see [home hosting](M5.md), [live rules](#m6--complete-live-rules-and-presentation) and [saved games](RECOVERY.md#manage-saved-games). Earlier milestone notes describe the build at that stage.

## M0 — Establish a reproducible baseline

- [x] Copy tracked files at Henrik revision `4acd19c6f74bcbfaa16a9a0c28a36ea352e86cce` into `app/`. Retain the MIT notice and exclude generated and private files.
- [x] Install locked dependencies, record the Windows environment and use disposable data on loopback.
- [x] Run builds and both test suites. Isolate the existing Windows file-link failure.
- [x] Verify QR joining, individual and team reconnect, simultaneous buzzing, judging and a board backup round-trip.

Run from the new application directory after the copy exists.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
npm run build
npm test --prefix backend
npm test --prefix frontend
node backend/dist/index.js --loopback
```

**Exit check** — Both research folders remain untouched. Baseline results, dependency versions and any reproducible failures are recorded. An isolated server can load a local sample board.

## M1 — Play one clue end to end

Completed for individual text play on loopback. The optional finale is covered by schedule tests only. See [M1 limits and verification](M1.md).

The first demo uses one host, a TV and two independent phones. Load a short game with one regular board and one custom board. Use one playable buzzer clue and an existing fixture for the custom board. No complete editor redesign is required for this demo.

| Order | Work | Evidence |
|---|---|---|
| 1 | Define board roles, effective rules and the schedule builder in shared TypeScript. Keep the legacy loader read-only. | Unit tests for one or two regular boards × board or sequence × final on or off. Assert correct IDs, numbering, values and optional finale. |
| 2 | Snapshot the board, establish the room command handler, save committed revisions and derive host, TV and phone views. | Inspect initial, update and rejoin payloads. Phones contain no prompt. Public views contain no hidden type, answer or private stake. |
| 3 | Adapt existing buzz and scoring logic to opening IDs, one ruling per attempt, retry eligibility and the host-controlled clock. | Fake-clock tests for simultaneous taps, stale events, a repeated ruling and a valid response after zero. |
| 4 | Apply the [Lagoon TV and phone design](concepts/lagoon/index.html) and [Layout A](concepts/host/game-night.html) to the playable flow. | Record the interaction below in a browser test with isolated contexts and screenshots. |

**Exit check** — Reveal a $300 clue and buzz from two phones. Show one winner, conceal the TV prompt and wait past zero. Mark the winner wrong, restore the prompt and let the other phone win. Award points once, undo and rejudge. Verify scores on all screens. Advance to Custom as Round 2 with no skipped content appearing. Repeat with the normal three-round schedule.

## M2 — Author and configure a full game

- [x] Implement Layout A for the library, board editing and game setup. Preserve media editing, import, export and existing board ownership. Add custom type fields, ranking validation and sequence ordering.
- [x] Save owner-scoped presets independently from the board. Implement the [basic rules and advanced settings](concepts/host/game-night.html), including rule dependencies, timer modes, schedule summary and temporary overrides.
- [x] Support lobby practice, team assignment, captain selection and late join policy. Keep practice actions out of live scores.

**Exit check** — Create, export, reimport and host the same content twice with different presets. Reload the server and verify saved rules and both layouts. Editing the board or a preset during play leaves the active game unchanged.

## M3 — Complete buzzer, team and media play

[M3](M3.md) records the local checks and limits. [M5](M5.md) records the completed physical rehearsal.

- [x] Add timed discussion, team lockout, configurable penalties, manual opening, end-on-miss and score correction. Exercise the no-eligible-player case.
- [x] Cover the TV frame and pause audio or video on the winning buzz. Resume from the saved position after a miss. Test image concealment, recording completion, replay and delayed callbacks.
- [x] Run ten independent phone contexts. Log server receipt, winner selection and display update times. Separate local measurements from real Wi-Fi observations.

**Exit check** — Under repeated simultaneous taps only one contestant wins each opening. An ineligible teammate cannot steal a retry. TV audio stops and the picture disappears on buzz. A wrong answer restores both without returning to the beginning.

## M4 — Finish custom play and optional wagers

[Local walkthrough and test results](M4.md) cover both custom layouts, both schedules and all four wager combinations.

- [x] Implement numerical, text and ordering submissions using the same private collection and closure rules. Exercise both custom formats. Keep the prompt exclusively on the TV and host screens.
- [x] Test tied nearest guesses, blanks, answer overrides, invalid ranking orders, repeat submissions, disconnects and captain reassignment.
- [x] Adapt the existing hidden and final wager flows. Preserve private stakes and implement host-paced reveals. Replace the inherited automatic final cutoff with the session policy.

**Exit check** — Exercise all four wager toggle combinations. Repeat submissions just before, at and after zero under each timer policy. A late submission succeeds only while input remains open. Complete both game lengths with correct totals.

## M5 — Recovery and home deployment

**Complete for Windows home hosting.** See [M5 home setup and rehearsal](M5.md) and [recovery instructions](RECOVERY.md). Remote play remains disabled.

- [x] Restart between reveal and buzz, after a miss, while collecting drafts, after locking wagers and just after scoring. Reconnect host, TV and players. Verify no duplicate scoring, lost locked entries or premature reveal.
- [x] Test both Windows launchers, backup and restore, QR and room-code joining, offline rendering, protected media and simulated reconnect. Document host setup, recovery and optional remote access separately.
- [x] Complete six-client browser rehearsals on loopback and the private home IP. Check controls, scores, TV viewport and phone touch targets.
- [x] Complete a physical rehearsal on real devices. The host reported that the game worked well.

**Exit check** — A host can start on the home network, finish both schedules, recover an interrupted game and reuse their saved boards without a paid domain. No public deployment is part of this plan.

## M6 — Complete live rules and presentation

**Complete for Windows home hosting.**

- [x] Show who chooses the next board clue on the host, TV and phones. Players call their choice aloud and the host operates the board. With **Host**, the host chooses every clue. **Last correct** starts with the host and keeps the previous chooser after a miss or pass. **Lowest score** and **Take turns** use roster order, counting each team once. Use the first correct contestant in roster order for multiple correct entries. Sequences stay in editor order.
- [x] When enabled, pause between rounds for ranked standings until the host advances. Keep this independent of the TV scoreboard. Go directly to results after the last round.
- [x] Play optional TV buzzer and countdown cues. Apply countdown volume only to the timer. Leave uploaded media unchanged.
- [x] Show only the upcoming category and value on the sequence TV before reveal, plus any type the host announces. Use Lagoon branding and the selected board title. Keep Friday Night as sample content.
- [x] Verify rule behavior, undo, privacy and recovery with automated tests and a disposable Windows regression run.

### Host walkthrough

Choose **Next selector** under **Hosting**. Under **Presentation**, set **Standings between rounds**, **Sound effects** and **Countdown volume**. If the TV browser blocks audio, click **Enable sounds**. Listen for a winning buzz and timer cues at three, two, one and zero. With standings enabled, choose **Show standings** after the last ruling, then **Next round** when everyone is ready. Tied scores share a rank.

### Verification

The disposable Windows build passed. All 66 frontend tests and 93 of 94 backend tests passed. The existing Windows symlink fixture in `mcpBoards.test.ts` still failed with EPERM. The baseline, Lagoon, studio, buzzer, entries, loopback recovery and private LAN browser runs passed. Recovery included a restart during standings. Chromium checked the audio gain changes and mute setting. Physical speaker levels were not measured. The Linux deployment unit tests require `fcntl`, which is unavailable on Windows.

## M7 — Manage saved games and improve live hosting

**Complete for Windows home hosting.**

- [x] Give hosts a searchable saved-game list with room names, status, storage use, reopen, archive and restore.
- [x] Require an offline archived room and a matching code to delete. Check ownership, revisions and other snapshots before removing private media copies. Preserve original uploads, boards and presets.
- [x] Summarize effective rules before play, show live TV and phone connections, and confirm score changes and undo.
- [x] Test persistence, access, cleanup and reconnects. Run the Windows regression suite on disposable data.

### Host walkthrough

Review the schedule, selector, penalties, buzzer rules and timers in **Game summary**. The host sees TV and phone connection status while playing. An offline player keeps their score and can return with the same browser identity. The latest score change shows the contestant, signed adjustment and new total. Expand **Score history** to review prior rulings.

Follow [saved-game management](RECOVERY.md#manage-saved-games) for reopening games, archiving, restoring and deleting. Run `npm run saved --prefix tools` after building to exercise these actions with a disposable board and media upload.

### Verification

The disposable Windows production build and all eight browser runs passed, including saved games, six-player LAN play and restart recovery. All 66 frontend tests and 98 of 99 backend tests passed. Windows still denied symlink creation in the existing MCP fixture. Cleanup tests covered shared files, linked directories, malformed saves and invalid paths. Both deployment shell scripts passed syntax checks. Linux deployment tests still require `fcntl`.

## M8 — Stabilization and release readiness

**M8 complete.**

- [x] Close late registration at the last scheduled clue and explain waiting during a collection. Preserve rejoin access.
- [x] Retain playback checkpoints through the interval between a buzz and a TV pause report.
- [x] Keep a previous save, expose storage failures, pause safely, and support host recovery. Protect pinned copies during creation, recovery and deletion.
- [x] Isolate the Windows file symlink fixture. Exercise failure paths, ten players, long content, reconnects and simultaneous entries.
- [x] Rehearse a fresh Windows install, verify launcher rebuilds, consolidate guides and run the disposable regression suite.
- [x] Complete the [final physical rehearsal](HOST_GUIDE.md#final-physical-rehearsal). The host reported that everything worked well.

### M8 release checks

A fresh installation using the application lockfiles passed. The launcher detected changed inputs and a missing frontend, rebuilt each time and served a healthy loopback endpoint. The Windows suite passed 66 frontend and 106 backend tests with one additional backend fixture skipped because Windows denied file symlink creation. The remaining MCP assertions ran. Both deployment shell scripts passed syntax checks. The optional Linux Python suite requires `fcntl`, unavailable on Windows.

All nine browser runs passed with disposable data. The new walkthrough used ten Chromium phone contexts, two buzzer rounds, a simultaneous written round, long content, reconnects and a final score check. The saved-game run blocked a backup write, verified the primary remained intact, resumed after retry, and recovered a truncated save from the previous copy. Backup and restore verified seven files. A separate 12 MB shared-media test preserved the clip through repeated archive cycles and removed it only after deleting the last referencing room.

## M9 — Lagoon 1.0.0 Windows release

**Complete.** The release preserves the gameplay and save format from the M8 physical sign-off. The release tag is `v1.0.0`.

- [x] Freeze gameplay and document the confirmed custom scoring defaults in [SPEC.md](SPEC.md#custom-mechanics).
- [x] Set Lagoon package names and versions, preserve dependency versions and update the browser and console branding.
- [x] Retain the upstream MIT notice and separate audio credits. The project owner confirmed the rights for the bundled recording.
- [x] Update the release notes, installation instructions and technical references.
- [x] Install from a clean archive of tracked files and run the Windows regression suite on disposable data.
- [x] Check backup and restore, private LAN play, restart recovery and build consistency.
- [x] Package the Windows source ZIP and SHA-256 checksum. Exclude credentials, live data, backups, research, installed dependencies and generated output.

### Release verification

The clean Windows install used Node.js 26.15.0 and npm 11.21.3. All 59 application output files matched the workspace build byte for byte. All 66 frontend tests and 106 backend tests passed. Windows denied file symlink creation, so the linked-media fixture was skipped. No Windows test failed.

All nine Chromium runs passed, covering the upstream baseline, Lagoon, studio, buzzers, entries, saved games, ten players, loopback recovery and private LAN play. Backup and restore each verified seven files. The recovery walkthrough resumed media, timers, a miss, scoring, standings, drafts, locked entries and wagers. The release uses the M8 physical sign-off.

The optional deployment shell scripts passed syntax checks. Linux deployment tests require `fcntl`, unavailable on Windows. Docker was deferred.

## M10 — Lagoon Portable

The portable ZIP is a separate distribution of the 1.0.0 game. The original release, tag and private backup stay separate.

- [x] Package a signed Windows x64 Node runtime, production dependencies, compiled application, licenses and offline instructions. Start with empty Data and Backups folders.
- [x] Provide standalone LAN and practice launchers, private adapter selection, host passcode, browser launch and connection checks.
- [x] Resolve files relative to the extracted folder. Keep saves, boards, presets and media on the portable drive.
- [x] Wait for pending saves when stopping. Support verified backups on shutdown and through a standalone launcher. Prevent overlapping portable sessions and backups.
- [x] Exercise the extracted ZIP with a restricted PATH, spaces, a second drive letter, backup and restore, and a private LAN. Run the full Windows regression suite on disposable data.
- [x] Produce the ZIP and SHA-256 checksum under `portable-dist/`. Verify the original release, backup and live data against their pre-M10 hashes.
- [x] Complete the [physical USB rehearsal](PORTABLE.md#physical-usb-rehearsal). The host reported that everything worked well.

### M10 verification

The Windows production build passed with Node.js 26.15.0. All 66 frontend and 107 backend tests passed, including the symlink fixture. All nine existing browser runs passed, including the ten-player walkthrough and private LAN recovery. Loopback recovery verified seven backup files. Both optional shell scripts passed syntax checks. The Linux Python suite could not import `fcntl` on Windows. Docker remains deferred.

The [portable test](tools/test-portable.cjs) passed on the extracted ZIP with no system Node or npm on the launchers’ PATH. It covered a queued stop during startup, offline host assets, an uploaded image, judging, a verified backup with clients connected, standalone backup, restore and overwrite refusal. A temporary Windows drive mapping tested a new drive letter, host authentication, guest joining address and access to the same data. The test suppresses automatic browser launch and uses Chromium directly.

## M11 — Lagoon 2.0 (complete)

- [x] Preserve v1 separately and verify a fresh rollback backup.
- [x] Store reusable categories by host account with cross-browser refresh, edit conflict checks and additive ZIP import including uploaded media.
- [x] Support batch entry, filtering, drag and button controls, independent board copies, explicit library updates and automatic A/B values. Retain the custom round and sequence.
- [x] Apply Lagoon, Atlantic, Violet and Mulberry throughout the studio and persist the room choice across host, TV and phones.
- [x] Build both editions with Node 26.15.0. Pass 69 frontend and 107 backend tests, baseline, Lagoon, studio, composer, buzz, entries, saved games, ten-player release, recovery, LAN and portable checks on disposable data. Verify 30-category search, stale edits, insertion moves, isolated copies, room colors, uploaded media ZIP transfer, authenticated portable access and restore after a drive-letter change.
- [x] The host completed physical testing of Lagoon 2.0 and reported that everything worked well.

## Future home-server migration

Docker is optional. Revisit these checks only if a container deployment is chosen. Windows hosting has no Docker dependency.

- [ ] Build the Node 24 Alpine image on the home server and compare its behavior with the Windows baseline.
- [ ] Run the [Docker volume backup and restore check](RECOVERY.md#docker-verification) with disposable data.
- [ ] Back up the Windows data, migrate a copy and verify saved boards, presets, media and phone joining before switching hosts.
