# Lagoon implementation plan

Read [the product specification](SPEC.md) and [technical design](ARCHITECTURE.md) together. The [M0 Windows baseline](M0.md) and [M1 playable slice](M1.md) are recorded. [M2 authoring and setup](M2.md) is complete for the local preview.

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

## Future home-server migration

Docker verification is deferred until the move to the home server. Windows game nights can proceed independently.

- [ ] Build the Node 24 Alpine image on the home server and compare its behavior with the Windows baseline.
- [ ] Run the [Docker volume backup and restore check](RECOVERY.md#docker-verification) with disposable data.
- [ ] Back up the Windows data, migrate a copy and verify saved boards, presets, media and phone joining before switching hosts.
