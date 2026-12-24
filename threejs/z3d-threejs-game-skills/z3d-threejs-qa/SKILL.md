---
name: z3d-threejs-qa
description: Proving a three.js game made with z3d works the way a player will meet it, finding what's wrong, and shipping it to the web - playtests (TOML steps on a paused clock, --twice), pictures at every target size with their measurements, picture sequences for motion, the WebGL2 fallback, frame times in a window, debugging from symptom to first check, and z3d build --target web with its size and hosting. Use before saying a game or feature is done or ready to release, and when something is broken or slow.
---

# Proof, debugging and release (three.js)

## References

| File | Read it when |
| --- | --- |
| `references/evidence.md` | a full pass or a release: `design/evidence.md`, playtests that play like a player (and bot-style sweeps), states worth pictures, motion, phones, release checks and traps |
| `references/debug.md` | something is broken or slow: symptoms and first checks, a blank picture in order, assets, sound, input, profiling and the biggest wins |

## Playtests

A playtest is a TOML file of steps run on a paused clock (1/60 s a step) in a fresh browser
with the game seeded, so it gives the same result every run:

```toml
# playtests/loop.toml
description = "Collect a core, fail, retry"
seed = 4

[[steps]]
press = "move"
value = [1.0, 0.0]
hold = 40

[[steps]]
wait = 40

[[steps]]
expect = "Run.score >= 1"
message = "moving right collects the first core"

[[steps]]
shot = "collected.png"

[[steps]]
seconds = 20.0

[[steps]]
expect = "Run.phase == \"over\""
message = "standing still, the run ends"

[[steps]]
click = "Retry"

[[steps]]
wait = 2

[[steps]]
expect = "Run.score == 0 && Run.phase == \"playing\""
message = "retry starts a fresh run"
```

Steps: `wait` (steps), `seconds`; `press` (an action, a key such as `"Space"`, or a gamepad
button such as `"gamepad:South"`) with `hold` and `value`, `release`, `stick` with `value`;
`expect` (a query; `count` for exactly n), `expect_none`; `expect_sound` (a sound's name, with
z3d-threejs-audio's `Sound`); `set = { address = "Cube", target = "Spin.speed", value = "2.0" }`;
`click` (an element marked `data-z3d`); `shot` (saved next to the playtest file). At the top,
`scene = "systems/telekinesis"` plays that system's sandbox in place of the game
(z3d-threejs-systems); `z3d open systems/telekinesis` does the same by hand.
Press steps take no time: `hold = 40` holds for the next 40 steps, which a `wait` (or
`seconds`) then runs. `z3d playtest playtests/loop.toml` runs it;
`--twice` runs it in two fresh games and compares every entity at the end.

## The pass, scaled to the change

A whole game gets all of it; a narrow change checks what it affects.

1. `z3d check`: z3d.toml, the TypeScript, and the game starting without browser errors.
2. Pictures of active play at every target size (`z3d shot --size 1920x1080`; phones:
   `--size 390x844`, `--size 844x390`). Look at every one and read its measurements.
3. Playtests through real input: the verb, the objective, failing, retrying, and what changed
   last. `--twice` passes.
4. The interface in every state (z3d-threejs-ui); sound where it changed (z3d-threejs-audio).
5. Motion: picture sequences through animation and signature effects (`references/evidence.md`).
6. The fallback: `[web] renderer = "webgl2"` in z3d.toml, then pictures and the loop's
   playtest again; set it back to `"auto"`.
7. Draw calls and triangles at the busiest moment: `z3d profile` (accurate headless). Frame
   times only count from a window (`z3d run`, play there, `z3d profile`): it opens on the
   person's screen, so ask them to run it, or report frame times as not measured.
8. For a release: the web build (below).

## Debugging

1. Reproduce it the way the user did; write it as a playtest when you can.
2. Read the errors: `z3d check` (file, line and column), then `.z3d/background.log` (the
   browser's console from z3d's game).
3. Find the owning part (input, rules, camera, rendering, effects, interface, sound), fix it
   there, rerun the exact path that broke.

| Symptom | First check |
| --- | --- |
| Picture is blank, or only the HUD shows | `z3d call z3d.hello` (is it drawing?); a camera inside something; the scene empty; an exception in `.z3d/background.log` |
| Picture is black or flat | lights (`z3d query DirectionalLight`), `castShadow` on everything, fog, an effect returning black |
| Something isn't there | `z3d query "name:<name>"`, then `z3d describe <address>` (its `Transform`, `Visibility`) |
| Input does nothing | the action's bindings in `src/main.ts`; `z3d press <action>` then `z3d query` on what should change |
| A playtest passes once, not twice | `Math.random`, `performance.now()`, `setTimeout`, or iteration over things in changing order |
| Works with WebGPU, wrong with WebGL2 | a compute shader or a WebGPU-only feature: give it a WebGL2 way |
| Slow | `z3d profile` in a window: update (the game's systems) or render (draw calls, shadows, post-processing, pixel ratio) |

## Release: `z3d build --target web`

- It typechecks, runs Vite's production build into `dist/web`, and checks z3d's development
  bridge isn't in it. It prints the size: every model, texture, font and package counts.
- Try the build itself: `npx vite preview --outDir dist/web` in the game's folder, and play it
  once in a browser.
- Host `dist/web` on any static host: itch.io (zip the folder), Netlify, GitHub Pages, the
  person's own server. Uploading or publishing is the person's to do; give them the folder and
  the steps.

## Report

Lead with the result and the defects still open. Put the commands, playtests, pictures, motion
sequences, frame times and the release notes in `design/evidence.md` and point to it.
