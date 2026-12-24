# Evidence

## `design/evidence.md`

One file per game, rewritten for each full pass (not appended to forever):

```markdown
# Evidence: <date>, <what changed>

## Result
Plays end to end; two defects open (below).

## Checks run
- z3d check: ok.
- playtests/loop.toml --twice: passed, deterministic.
- playtests/fail-retry.toml: passed.
- Frame times (z3d profile, release, busiest moment): p95 12.1 ms desktop; 15.8 ms at the mobile level.

## Pictures (looked at)
| State | Size | File | Measured |
| --- | --- | --- | --- |
| Wave 3, mid-fight | 1920×1080 | design/shots/wave3.png | variety 3.1 bits, edges 11%, contrast 141 |
| Wave 3, mid-fight | 390×844 | design/shots/wave3-phone.png | variety 2.9 bits, edges 12%, contrast 133 |
| Game over | 1920×1080 | design/shots/over.png | ... |

## Motion
design/shots/blast-01.png to blast-10.png: wind-up, hold, peak and aftermath read; smoke
cuts the floor slightly at frame 7 (open).

## Scorecard
(z3d-aaa-art's scorecard, when premium was asked for)

## Open defects and risks
- ...

## Release
z3d build --target macos; played the exported game through wave 2.
```

Only list what you ran this time, on this version of the game. Old pictures and old results
aren't evidence for new code.

## Playtests that play like a player

A playtest proves the loop when it uses the player's controls, not shortcuts:

```toml
# playtests/loop.toml
description = "Collect a core, get hit, fail, retry"
seed = 4

[[steps]]
wait = 30

[[steps]]
press = "move"
value = [0.0, 1.0]
hold = 90

[[steps]]
wait = 1

[[steps]]
expect = "Score.value >= 1"
message = "moving forward collects the first core"

[[steps]]
shot = "loop-collected.png"

[[steps]]
seconds = 20.0

[[steps]]
expect = "Game.phase == \"Over\""
message = "standing still, the storm ends the run"

[[steps]]
press = "retry"

[[steps]]
wait = 10

[[steps]]
expect = "Score.value == 0"
message = "retry starts a fresh run"
```

(The components and fields are the game's own; `z3d types <filter>` lists them.)

- Drive the real actions (`press` with the action's name), not `set` on positions: shortcuts
  can hide broken input. Use `set` only to reach a later state quickly (a late wave), and keep
  a separate playtest that gets there by playing.
- Check progress (score, objective), failure (the fail state happens when it should) and
  retry (everything resets: score, enemies, effects, sounds, timers).
- A game that can't be failed has no pressure; a failure that can't be retried blocks release.
- A reckless run (a playtest that walks into danger) proves failure triggers.
- `--twice` must pass: anything that differs is a bug in randomness or system order
  (z3d-testing's pitfalls).

## Picture sequences for motion

A still can't show timing. For an animation, a hit or a signature effect:

1. `z3d pause`.
2. Set it up and trigger it: `z3d press <action>` (or `set`, or a playtest left `--paused`).
3. `z3d step 3`, then `z3d shot -o design/shots/<name>-01.png`; repeat, numbering the files,
   through the whole motion (10 to 20 pictures).
4. Look at them in order: wind-up, contact or peak, follow-through, recovery. For walking and
   running: feet planted, no sliding, clean blends between clips. For effects: no pop-ins, no
   flat stretches, nothing covering the play.
5. `z3d resume`.

The same in a playtest: `wait = 3` then `shot = "blast-01.png"`, repeated.

## Phones

When phones are targets:

- Pictures upright and sideways (`--size 390x844`, `--size 844x390`): HUD inside the safe
  area, touch controls clear of warnings, text readable.
- `z3d render level mobile` for pictures and frame times at the phone's level.
- Touch controls trigger their actions; keyboard and gamepad still work.
- On a real phone when the user asks for it (z3d-export: `z3d run --target ios` or `--target android`).

## Traps that ship broken games

- The development build tested, the exported build never run.
- Pictures of the title screen or an idle moment instead of active play.
- A HUD that passes a picture while its buttons or touch controls do nothing.
- Physics that looks right while colliders, sensors or the restart's clean-up were never
  exercised.
- Evidence from an older version of the game passed off as current.
- A premium claim without the scorecard or frame times.
- A debug overlay or cheat key left on for players.
