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
- Frame times (z3d profile in a window, busiest moment): p95 9.4 ms; WebGL2 fallback checked.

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
(z3d-threejs-render's scorecard, when premium was asked for)

## Open defects and risks
- ...

## Release
z3d build --target web: dist/web, 1.9 MB; played the build (vite preview) through wave 2.
```

Only list what you ran this time, on this version of the game. Old pictures and old results
aren't evidence for new code.

## Playtests that play like a player

- Drive the real actions (`press` with the action's name), not `set` on positions: shortcuts
  can hide broken input. Use `set` only to reach a later state quickly, and keep a separate
  playtest that gets there by playing.
- Check progress (score, objective), failure (it happens when it should) and retry (everything
  resets: score, enemies, effects, sounds, timers).
- A game that can't be failed has no pressure; a failure that can't be retried blocks release.
- `--twice` must pass: anything that differs is randomness or timing outside the game's clock.

## Bot-style sweeps

A playtest can play like a careless player to find softlocks and unfairness: hold the main
directions in turn for a few seconds each, press the verb on a rhythm, and check at the end what
happened. The questions, each a step:

- Did the game keep running (`expect` on a tick counter or the clock in your state)?
- Did input move the player (position changed: `expect` with `>`)? Near zero under held keys
  means broken input bindings.
- How soon did the first score come (the step it changed)? A sweep that never scores means the
  objective is unreachable, unreadable or broken.
- Were there long stretches where input was held but nothing moved and nothing progressed? That's
  stuck-on-geometry, a dead input state, or an unrecovered failure.
- A reckless run that walks into danger: failure must trigger, and retry must restore play.
- No browser errors in `.z3d/background.log` for the whole run.

## Pictures worth keeping

Two to five states, taken the same way every time (a playtest that reaches each and `shot`s it),
compared after changes that touch them: active play at desktop size (player, objective, threat,
reward and HUD all in view), active play at a phone's size with touch controls, pause or
settings (layout, safe areas, text fit), fail and retry, and a hero model in the game's real
lighting at the real camera distance. A title screen only when the title is what changed. While
z3d holds the clock nothing moves between steps; turn off what still depends on the wall clock
(CSS animations) for those pictures.

## Picture sequences for motion

A still can't show timing. For an animation, a hit or a signature effect:

1. `z3d pause`.
2. Set it up and trigger it: `z3d press <action>` (or `set --live`, or a playtest left `--paused`).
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
- A phone's frame times come from a real phone's browser: build it (`z3d build --target web`),
  host it where the phone can reach it, and play.
- Touch controls trigger their actions; keyboard and gamepad still work.

## Release checks

- `z3d build --target web` passes, and the build itself is played (`npx vite preview --outDir
  dist/web`), not only the development server.
- Paths work from any folder (relative paths; the template's `base: "./"`).
- Debug overlays, cheat keys and logging are off for players.
- The download is reviewed: `z3d build` prints it; big models and textures are compressed.
- No keys or secrets in the game's code or files.
- The person gets the folder, where to host it, and what was checked; they publish it.

## Traps that ship broken games

- The development build tested, the web build never played (`npx vite preview --outDir dist/web`).
- Pictures of the title screen or an idle moment instead of active play.
- A HUD that passes a picture while its buttons or touch controls do nothing.
- Collisions that look right while the restart's clean-up was never exercised.
- Evidence from an older version of the game passed off as current.
- A premium claim without the scorecard or frame times.
- A debug overlay or cheat key left on for players.
- Files loaded from the site's root (`/models/x.glb`): they break when the game is hosted in a
  sub-folder.
