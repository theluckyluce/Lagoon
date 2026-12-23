# Lagoon game night — product specification

This is the implementation brief for a self-hosted browser quiz for 6–10 guests. Lagoon is the design direction. Friday Night is sample content. Keep the scope to the game described here.

See the [technical architecture](ARCHITECTURE.md) for design decisions and the [implementation plan](PLAN.md) for milestone checks. These describe planned work. The interactive studies remain separate from the application.

## Session setup

The host selects a saved game and a rule preset, checks the roster and session summary, then starts play. Store board content separately from rules. Snapshot both for the session so later edits cannot change a running game.

| Regular boards | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| 1 | Regular A | Custom | — |
| 2 (default) | Regular A | Regular B | Custom |

Build the schedule from stable board IDs. Skipping B preserves its content and keeps the custom round’s clues, point values and ordering. Use consecutive display numbers everywhere. Scores carry over. The custom round can be a selectable board or a host-paced sequence in editor-defined order. An independently enabled final wager follows the last scheduled round. Otherwise go directly to results.

Presets include the board count and custom format. Provide Classic, Casual and Competitive starting points plus named user presets. Allow temporary overrides, revert, save as new, update and delete. Save custom presets on the server for reuse across boards. The browser study uses local storage only.

## Playing a clue

1. The host privately previews the clue, type, media and accepted answer. Show only categories and values on a public board. In sequence mode show only the upcoming category and value. The host can announce the type before revealing the prompt.
2. Regular boards use verbal buzzers. Mixed rounds support the four mechanics below. Text, images, audio and video are content choices. Keep prompts on the TV. Phones display controls, status and personal or team scores.
3. Default to opening buzzers with the clue. Allow manual opening. The server accepts the first eligible buzz in arrival order, locks out competitors and starts the answer timer. Reject duplicate or stale taps. An early tap affects only that player.
4. On a buzz, immediately hide the TV prompt, image and video frame, pause media, and show who buzzed. Keep the private host view available. Teams can discuss during the countdown. Everyone can buzz for their team, with shared scoring and a captain for shared submissions and wagers.
5. On a miss, apply the selected penalty once. Default to excluding the whole team or individual for the rest of the clue. Restore the prompt, resume media from the paused position and reopen together for eligible contestants. If the rules end the clue or nobody remains eligible, leave it for the host to resolve.
6. On success, award the value once. The host controls the reveal and progression. Support correcting a judgment and restoring affected scores, eligibility and clue state. Preserve the active session on reconnect and recover it after server restart.

## Custom mechanics

| Type | Phone | Host and TV |
|---|---|---|
| Buzzer | One large buzzer | Use the verbal flow above |
| Closest Guess | Number and optional unit | Keep guesses private until closed. Compare absolute distance to the target |
| Everyone Answers | Text input | Review submissions privately against accepted responses before revealing |
| Rankings | Reorder the items and submit | Show the instruction on TV. Store the correct order privately and send players shuffled items |

Proposed scoring defaults for implementation are full points to all tied closest guesses, each accepted written answer and each exactly correct ranking. A missing submission earns nothing. Keep these assumptions distinct from confirmed gameplay choices.

## Timing and rules

**Wait for host** is the default. At zero show “Time’s up” on host, TV and phone. Keep unanswered entries editable and submitted entries locked. Preserve drafts and allow late submissions until the host explicitly closes input. For verbal answers, wait for the host’s judgment. Never reveal or advance on expiry alone.

**Auto-close** locks input at zero. The host still controls judging and reveal. **Off** removes the countdown. Initial durations are 10 seconds for individual buzzes, 15 for team buzzes, 20 for numerical guesses and 30 for written answers and rankings.

- Basic rules cover individual or team play, miss penalties, retry policy, schedule, early lockout and buzzer opening.
- Advanced rules cover full or half deductions, negative scores, team lockout, repeat attempts, practice, reaction times, scoreboard, audio, reveal preferences, standings, late arrivals, team assignment, next selector, score correction and timers.
- Hidden wager clues and final wagers are independent and off by default. A hidden wager replaces the clue value with the selecting contestant’s stake. Collect it before revealing the clue. For the finale, reveal the category, collect private stakes, reveal the prompt, collect written responses and let the host reveal and judge each result.

## Interfaces and implementation baseline

Use the [interactive study](concepts/host/game-night.html) for the schedule, host-only type disclosure and timer interactions. Use the [Lagoon gallery](concepts/lagoon/index.html) for lobby, board, phone, standings and results. Use Layout A throughout setup, live hosting and editing. Keep the deep teal background, cream typography, simple rounded tiles and restrained presentation. The host needs private scoring controls and media editing even where the study uses placeholders.

Start from Henrik Palm’s [evaluated source](research/henrik/README.md) at revision 4acd19c. Preserve upstream license notices. Keep the two research checkouts intact. Reuse the existing React, TypeScript, Node and Socket.IO foundations. Make the server authoritative for phase, timers, eligibility, scoring and submissions. Restrict answers, unseen question types, private wagers and administrative actions to authorized roles. Support offline LAN play with QR and room-code joining. Remote hosting is optional and must not require a paid domain for local play.

## Acceptance walkthrough

- Switch between both schedules and both custom formats, save a preset, reload and verify content, scores, order and round numbers. Check each wager toggle independently.
- Join ten clients, race their buzzes, judge a miss and verify exactly one winner, one penalty and correct media restoration. Verify team discussion, lockout and reconnect.
- Exercise all four mechanics. Confirm no phone repeats the prompt, no premature answer disclosure occurs and the host can optionally reveal the type.
- Submit after zero with Wait for host, then try after explicit closure. Repeat with Auto-close and Off. Confirm reconnect cannot bypass closure or duplicate points.
- Check host recovery, undo, final scoring and winner display on a full local playthrough. Test physical phones, TV legibility and real media before declaring the game ready.
