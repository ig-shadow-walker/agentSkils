---
name: z3d-testing
description: Proving a z3d game works: playtests (TOML files of steps with every step kind), repeatable runs (--twice, seeds, the paused clock, z3d pause/step/press), pictures with z3d shot and looking at them, frame times with z3d profile, and z3d check in a work loop. Use when testing, verifying or debugging gameplay, writing a playtest, checking determinism, or measuring performance.
---

# z3d testing

z3d tests a game by running it, not by reading it. `z3d check` says it builds and loads;
`z3d shot` shows what it looks like; `z3d query <query>` reads values; a playtest scripts a short
play session on a paused clock and checks what happened, the same way every run. Every change
should end with one of these, and a feature is done when a playtest covers it.

## Files

- `playtests/<name>.toml`: playtest files (any folder works; commands take the path).
- Pictures a playtest takes (`shot = "x.png"`) go next to the playtest file.
- `.z3d/shots/`: pictures from `z3d shot` without `-o`.

## How it works

A playtest pauses the game's clock, seeds its random numbers (`seed`, default 0), reloads every
scene file so it starts from them, then runs its steps in order. It plays the start scene, or
the scene its `scene` names (`scene = "scenes/systems/telekinesis.bsn"`, a system's sandbox;
z3d-systems); `z3d open <scene>` does the same by hand. Time moves only in `wait` and
`seconds` steps, in steps of exactly 1/60 s (one physics step each at the default 60 a second),
however fast the computer is: without a window, steps run as fast as the game's frames do,
so a minute of game time usually takes well under a minute. It stops at the first failing
step and exits 1. Afterwards the clock runs again, so the game plays on; `z3d playtest <file>
--paused` leaves it paused where it ended, to look at with `z3d shot` and `z3d query`.
Each run is a freshly started game with no player data (saves, volumes, bindings) from before,
so nothing your code spawned earlier carries over; `--twice` runs it twice and compares.

```toml
# playtests/ball.toml
description = "The ball drops onto the floor and settles; the cube spins"
seed = 3

[[steps]]
expect = "Spin.speed == 0.8"
count = 1

[[steps]]
seconds = 0.5

[[steps]]
expect = "name:Ball && LinearVelocity.y < -1.0 && Transform.translation.y < 2.5"
message = "physics drops the ball"

[[steps]]
seconds = 4.0

[[steps]]
expect_touching = ["Ball", "Floor"]
message = "the ball has settled on the floor"

[[steps]]
expect_none = "name:Ball && Transform.translation.y < 0.0"
message = "the ball didn't fall through"

[[steps]]
press = "Space"
hold = 5

[[steps]]
wait = 10

[[steps]]
shot = "ball.png"
```

Each step has exactly one of these (`message` can go with the checks):

- Time: `wait = 30` (steps), `seconds = 0.5`.
- Input (z3d-input): `press = "Space"` (a key, `mouse:left`, `gamepad:South`, or an action
  from z3d.toml), with `hold = n` steps (default 1); for an action, `value = [1, 0]` or a
  number and `player = 2`. `release = "Space"`. `stick = "left"` with `value = [0, 1]`.
- Checks: `expect = "<query>"` (at least one matches; `count = n` for exactly n),
  `expect_none = "<query>"`. Queries are z3d query's (see z3d-scenes).
- Changes: `set = { address = "Cube", target = "Transform.translation.y", value = "2.0" }`
  (live, like `z3d set --live <address> <target> <value>`), `shot = "name.png"`.
- Physics (z3d-physics): `push = { address = "Ball", impulse = "0,5,0" }` (also `angular`,
  `at`), `gravity = "0,-20,0"`, `expect_touching = ["Ball", "Floor"]`, `expect_not_touching`.
- Animation (z3d-animation): `anim = { address = "Hero", set = { speed = 3.0 } }` (or
  `trigger = "jump"`, or `state = "run"` with `layer`, `fade`), `expect_state = { address =
  "Hero", state = "run" }`.
- Navigation (z3d-navigation): `nav = { address = "Guard", to = "Door" }` (or `to = [x, y, z]`),
  `expect_arrived = "Guard"`, `expect_reachable = { from = "Guard", to = "Door", reachable = true }`.
- Others: `expect_light = { at = "Thief", max = 0.2 }` (z3d-lighting-2d), `expect_particles =
  { address = "Fire", min = 10 }` (z3d-particles), `expect_sound = "audio/jump.wav"`
  (z3d-audio, played since the last check), `save = "1"` and `load = "1"` (z3d-saves).
- `restart = true` closes the game and starts it again, keeping its player data: proves that
  what's saved survives the game closing (a best score, settings, a save slot).
- `z3d playtest <file> --exported` (with or without `--twice`) runs it in the game built as
  exports are (only the Bevy types it uses registered for reflection; z3d-export): run the
  playtests this way before exporting. The first such run builds the engine again. Its
  queries know only the kept types: a Bevy component the game's files don't name can't be
  queried there (the game's own components can).

## Doing common things

1. The loop after every change: `z3d check`, then prove it: `z3d shot` (and look at the
   picture), `z3d query <query> --show <COMPONENT.FIELD>`, or `z3d playtest <file>`.
2. Write a playtest for a feature: check the starting state, act (press, push, set), wait,
   check the result, take a shot. Run it with `z3d playtest playtests/<name>.toml`.
3. Prove it repeats: `z3d playtest <file> --twice` runs it in two freshly started games and
   compares every game entity's components at the end. Fix any difference it lists.
4. Explore by hand: `z3d pause`, `z3d press Space --hold 10`, `z3d step 30` (or
   `z3d step --seconds 0.5`), `z3d query <query>`, `z3d shot`, then `z3d resume`.
5. Look: `z3d shot -o shots/<name>.png`, then open the PNG and look at it. Every picture is
   measured too (colour variety, main colour share, edges, contrast; with `--json` under
   `measures`, and after each playtest `shot`): "blank" means nothing was drawn, and very low
   numbers point at a flat, empty or murky scene. Options:
   `--camera <address>` (a camera that's off is switched on for the picture), `--size
   1920x1080`, `--colliders` (physics outlines drawn), `--from 0,40,-30 --at 0,0,0` (the
   picture from that point, looking at the other; the camera goes back after).
6. Measure: `z3d profile --seconds 5` prints the CPU's update time (physics part of it), the
   render thread's time and the frame time (average, p50, p95, p99, worst), and says what
   limits the frame rate: the frame-rate goal, the GPU, the render thread or the update.

## Inspect and check

- `z3d playtest <file>`: a line per step with what matched; exit 1 at the first failure.
  `--json` prints `playtest_step` events, then `playtest` with `passed`, `steps_run` and,
  with `--twice`, `deterministic` and `differences`.
- `z3d help playtest`: the file format in short.
- `z3d check --json` for tools: `ok` and a list of `problems` with file, line and column.
- `z3d profile --json`: the same numbers as data.

## Pitfalls

- An action pressed with a `value` (mouse motion, a stick) is read by every frame of its step,
  and a step can hold more than one frame: code that adds a per-frame value (aim from mouse
  motion) moves more than the value. Scale such input by `time.delta_secs()`, or check a
  range with `<` and `>` rather than an exact value.
- With a `z3d run` window open, a playtest without `--twice` runs in that game, so you can
  watch: there, resources and entities your code spawned carry over from before. `--twice`
  and `restart` start games themselves, so they need `z3d stop` first.
- Each run's game starts with the playtest's `seed`, so random numbers drawn while the game
  starts (`Startup` systems) repeat.
- While the clock is paused, frames still run your `Update` systems, with
  `time.delta_secs()` at 0. Input handling must not skip a frame because its delta is 0, or
  presses landing there do nothing. And code that spawns things on its own (the next pickup
  when none is left) does so in those frames, before the playtest reloads the scenes: what it
  spawned survives the reload, beside what it spawns after. Spawn such things as children of
  a scene entity (`ChildOf`), so the reload takes them away, or only on a gameplay event.
- In queries, `name:` matches one entity's name, not an address path: `name:Menu/Start`
  matches nothing. Use `in:Menu && name:Start` (`in:` matches what's under an entity).
- Playtests wait for animated models to load before the first step, so their clips start on
  the same step every run.
- `--twice` matches entities by address (or name); entities sharing one (a scene file spawned
  several times) are matched by what they hold, so the same set at the end passes.
- Other sources of differences: game code reading the wall clock instead of `Res<Time>`,
  random numbers not from `Random`, `HashMap` iteration order, and systems whose order isn't
  fixed (`.chain()` or `.before()` them).
- A press lasts one step unless `hold` says more: a `just_pressed` check sees it once, a
  held-movement check needs `hold = 30` or so. Press steps take no time: a `wait` must follow.
  Pressing an action skips its bindings; press the key to test the binding too.
- `expect` without `count` passes when anything matches; with physics, compare with `<`/`>`
  rather than `==`. Whole vectors can't be compared: use `Transform.translation.y`.
- Shots taken right after a game starts can miss models and textures still loading: wait a
  few steps first. A headless picture uses z3d.toml's window size unless `--size` is given.
- `z3d profile` on a headless game has no render pass times and runs at most 60 frames a
  second; profile a game opened with `z3d run` for real frame and GPU times. Frames that keep
  to the frame-rate goal wait for it: to see how much room there is, measure with
  `z3d render set target_fps max` and `z3d render set vsync false`.
- Pictures are evidence only once you've looked at them. Open every shot you take.
