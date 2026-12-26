# Lagoon technical architecture

[Lagoon 1.0.0](SPEC.md) runs one Node process on the Windows host. It serves the private host interface, a TV display and up to ten phones on a trusted LAN. After installation, local play needs no external service.

## Implementation map

The [upstream baseline](M0.md) supplies React, TypeScript, Socket.IO, [board storage](app/backend/src/storage/boardStorage.ts), [board backups](app/backend/src/storage/boardBackup.ts) and the original library. The [MIT notice](app/LICENSE) and [audio credits](app/frontend/public/audio/README.md) remain with the application. Research checkouts are separate from the release.

| Area | Source |
|---|---|
| Schedule, settings and commands | [Shared types and defaults](app/backend/src/shared/lagoon.ts) |
| Hosting and editing | [Studio](app/frontend/src/lagoon/Studio.tsx), [editor](app/frontend/src/lagoon/Editor.tsx), [presets](app/backend/src/lagoon/presets.ts) |
| Room access, ordered commands and persistence | [Server](app/backend/src/lagoon/server.ts), [saved games](app/backend/src/lagoon/saved.ts) |
| Buzzers, scoring, role-specific views and wagers | [Game](app/backend/src/lagoon/game.ts), [collection](app/backend/src/lagoon/collection.ts) |
| Host, TV and phone screens | [Live views](app/frontend/src/lagoon/Lagoon.tsx), [entries](app/frontend/src/lagoon/Entries.tsx), [playback](app/frontend/src/lagoon/Playback.tsx) |

## Content, rules and a live game

Keep three separate records under the configured data directory. Use versioned JSON and one writer per record. For this scale, retaining the existing file store avoids a database migration. Reconsider storage if measured disk latency delays buzz feedback or if multiple server processes become necessary.

1. **Board.** Each round has a stable ID and a regular or custom role. Question IDs survive edits and reordering. Store point values with the board. A custom round stores both a category grid and an ordered list of question IDs. Validate the order as a permutation with no duplicates or missing references. Switching views preserves edits. Store media references separately from answer mechanics.
2. **Preset.** Save named, owner-scoped rules independently from boards. Include regular count, custom format, timers, expiry policy, team rules, scoring and independent wager switches. Apply built-in defaults, then the selected preset, then temporary overrides. Starting a game never overwrites the preset. The mockup’s browser storage is disposable.
3. **Session.** When opening the lobby, pin the selected board revision and required media. Snapshot the rules and scheduled rounds when creating the room. Validate the roster at start. Record player and team IDs, captains, scores, active phase, attempted contestants, played IDs, timer and media positions, pending inputs, private wagers, correction history and command receipts. Keep media referenced by live games available until those games close. Store neither uploaded binary data nor socket objects in the session JSON.

### Schedule example

| Choice | Ordered references | Display |
|---|---|---|
| Short | A, custom | Round 1, Round 2 |
| Standard | A, B, custom | Round 1, Round 2, Round 3 |

The optional finale follows the schedule and has no grid number. A hidden wager is a property of a buzzer clue. Disabling it makes that clue a normal buzzer. Format and point values follow the source round ID. Selecting short play never removes B or rescales custom values. Advance a sequence by its saved order. Complete a board when all scheduled clues are resolved.

**Board compatibility.** Interpret legacy questions without a type as buzzers. Keep existing IDs and media. For boards with no explicit custom round, require the owner to assign or create one before starting a mixed game. Keep older boards editable and exportable without destructive conversion. Flag missing rounds, invalid answer data, broken media and an enabled finale without a configured question before launch.

## Server decisions and client views

Receive commands through Socket.IO. Stamp them at server receipt and serialize them per room. Authenticate the socket and check its role, room, active attempt and expected stage. Room commands carry an ID. The server ignores duplicate receipts and rejects stale attempts. Bind a buzz to the current opening ID so an old tap cannot win a reopened question. Use the opening ID instead of an exact global revision for simultaneous player input. Unrelated submissions must not invalidate each other.

Compute the next state without mutating the committed copy. Persist a versioned snapshot through a temporary file in the same directory, flush and replace it before acknowledging a durable action. Keep the last valid recovery copy. On failure retain the last committed state, pause play and show the host a retry message. Publish the resulting revision separately to each audience. Clients request a fresh view after reconnecting.

| Audience | Allowed view |
|---|---|
| Host | Private board, type, answers, controls, roster and submissions for authorized judging. Only the owner can mutate a game. |
| TV | Category and value grid, public scores, visible prompt or buzz winner, disclosed type and deliberate reveal steps. Pair the TV with a room-scoped display grant. |
| Phone | Own identity, team and score, eligibility, timer, input controls, own submission status and publicly revealed results. Rankings receive shuffled choices with opaque IDs. No question text or answer key. |

Construct explicit allowlists for initial joins, updates and reconnects. Keep private records out of shared game broadcasts, public media metadata and logs. A QR code joins the player route only. Require host access for editing, backups, presets and display pairing. Keep LAN play independent of internet access by bundling fonts, QR generation and local media. Lagoon requires local uploads for live playback. Replace external links before creating the room.

## Gameplay transitions

| Stage | Trigger and result |
|---|---|
| Private preview | Host selects a clue. Optionally disclose only the type. Wager clues first collect a stake before showing the prompt. |
| Visible | One transition reveals the prompt and opens eligible buzzers by default. Manual mode waits for the host. Simultaneous questions open their input forms instead. |
| Answering | First valid buzz locks the group, hides the TV prompt and starts the individual or team countdown. TV immediately covers the frame, pauses playback and reports its position for that attempt. Keep the active media element mounted while hidden. |
| Miss | Apply one server-calculated penalty. Exclude the player or team as configured. If eligible contestants remain and retries are enabled, restore the prompt, resume the clip and create a fresh opening. Otherwise return control to the host. |
| Collecting | One submission per player or designated team captain. Preserve drafts separately from locked entries. On explicit closure or hard cutoff freeze inputs and send private results to the host. |
| Judging and reveal | Compute scores from the frozen clue, wager or accepted submissions. Record the ruling and the actual delta after score floors. Host controls reveals and progression. Undo restores the previous eligibility, media, timer and scores together and invalidates obsolete callbacks. |
| Round complete | Carry scores and roster forward. Host advances to the next scheduled round, optional final wager or results. |

For Closest Guess validate finite numeric entries and compare absolute distances at the clue’s precision. For Everyone Answers keep the host’s judgment authoritative. For Rankings validate the submitted permutation on the server. The [scoring defaults](SPEC.md#custom-mechanics) are covered by [entry tests](app/backend/test/entries.test.ts). Team captains submit shared answers. Capture the contestant’s stake privately for wagers and calculate the delta once. The final wager collects stakes before revealing the prompt and reveals results one contestant at a time.

### Clock and recovery

Each timed phase has a unique ID, server start time, optional deadline and expiry policy. The client renders the clock from server time. Only the server closes input. Check expiry on receipt as well as on timer callbacks. Reject stale callbacks after undo, pause, rejoin or phase changes.

- **Wait for host** changes the label at zero. Players may still submit. Locked responses stay locked. The host can allow discussion to finish.
- **Auto-close** rejects input arriving at or after the deadline even if the callback is late. It never advances or awards points automatically.
- **Off** has no deadline. Keep the host close action available.

Persist acknowledged drafts and locked submissions. Start recovered active rooms paused. Authenticate reconnects against the restored room before sending a fresh view. Preserve closed stages, restore remaining time from the last checkpoint and require host confirmation before restarting playback or timers. The [restart walkthrough](tools/recovery.cjs) tests this policy on loopback and LAN.
