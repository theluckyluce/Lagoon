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

[Local checks and limits](M3.md) are recorded. The physical phone and TV rehearsal remains open before release.

- [x] Add timed discussion, team lockout, configurable penalties, manual opening, end-on-miss and score correction. Exercise the no-eligible-player case.
- [x] Cover the TV frame and pause audio or video on the winning buzz. Resume from the saved position after a miss. Test image concealment, recording completion, replay and delayed callbacks.
- [x] Run ten independent phone contexts. Log server receipt, winner selection and display update times. Separate local measurements from real Wi-Fi observations.

**Exit check** — Under repeated simultaneous taps only one contestant wins each opening. An ineligible teammate cannot steal a retry. TV audio stops and the picture disappears on buzz. A wrong answer restores both without returning to the beginning. Repeat with a real phone and TV on the target LAN before release.

## M4 — Finish custom play and optional wagers

[Local walkthrough and test results](M4.md) cover both custom layouts, both schedules and all four wager combinations.

- [x] Implement numerical, text and ordering submissions using the same private collection and closure rules. Exercise both custom formats. Keep the prompt exclusively on the TV and host screens.
- [x] Test tied nearest guesses, blanks, answer overrides, invalid ranking orders, repeat submissions, disconnects and captain reassignment.
- [x] Adapt the existing hidden and final wager flows. Preserve private stakes and implement host-paced reveals. Replace the inherited automatic final cutoff with the session policy.

**Exit check** — Exercise all four wager toggle combinations. Repeat submissions just before, at and after zero under each timer policy. A late submission succeeds only while input remains open. Complete both game lengths with correct totals.

## M5 — Recovery and home deployment

See [M5 home setup and rehearsal](M5.md) and [recovery instructions](RECOVERY.md).

- [x] Restart between reveal and buzz, after a miss, while collecting drafts, after locking wagers and just after scoring. Reconnect host, TV and players. Verify no duplicate scoring, lost locked entries or premature reveal.
- [x] Test both Windows launchers, backup and restore, QR and room-code joining, offline rendering, protected media and simulated reconnect. Document host setup, recovery and optional remote access separately.
- [x] Complete six-client browser rehearsals on loopback and the private home IP. Check controls, scores, TV viewport and phone touch targets.
- [ ] Repeat with 6–10 people and real devices. Check phone sleep, Wi-Fi latency, audible media pause and TV legibility. Remote play remains disabled.

**Exit check** — A host can start on the home network, finish both schedules, recover an interrupted game and reuse their saved boards without a paid domain. No public deployment is part of this plan.

## Future home-server migration

Docker verification is deferred until the move to the home server. Windows game nights can proceed independently.

- [ ] Build the Node 24 Alpine image on the home server and compare its behavior with the Windows baseline.
- [ ] Run the [Docker volume backup and restore check](RECOVERY.md#docker-verification) with disposable data.
- [ ] Back up the Windows data, migrate a copy and verify saved boards, presets, media and phone joining before switching hosts.
