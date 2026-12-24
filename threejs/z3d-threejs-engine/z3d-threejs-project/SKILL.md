---
name: z3d-threejs-project
description: How a three.js game made with z3d is laid out and run - the Vite + TypeScript project, z3d's runtime in src/z3d (Game, systems and the clock, input actions, seeded random numbers, components, state and data-z3d elements z3d's tools see), and z3d's commands for it (run, check, shot, query, describe, set --live, pause, step, press, click, nav, physics, playtest, profile, build --target web). Use when starting work in a three.js game, adding code, finding things in the running game, or when a command doesn't do what you expect.
---

# three.js projects

A three.js game made with z3d is a Vite + TypeScript project. Its code is in `src/`, and it
runs in a browser. z3d gives it a small runtime (`src/z3d/`) and drives it with the same
commands as Z3D's own games: pictures, queries, a paused clock, presses and playtests.

## Files

- `src/main.ts`: makes the `Game` with its input actions and starts it.
- `src/game/`: the game's code. Split it by owner: player, threats, rules and score, camera,
  feedback, HUD. Reusable mechanics are systems in `src/game/systems/`, each with a sandbox
  that `z3d open systems/<name>` plays (z3d-threejs-systems).
- `src/z3d/`: z3d's runtime. `z3d skills update` keeps it up to date; don't edit it. It has the
  VFX kit in `src/z3d/vfx/` (z3d-threejs-vfx), terrain in `src/z3d/terrain/`
  (z3d-threejs-terrain), navigation in `src/z3d/navigation/` (z3d-threejs-navigation), physics
  in `src/z3d/physics/` (z3d-threejs-physics) and `dispose()`, which frees what removed things
  hold on the GPU.
- `public/`: models, textures, sounds, fonts, served as they are: `public/models/ship.glb` is
  loaded as `models/ship.glb`.
- `index.html`, `src/style.css`: the page, the canvas and the HUD's layer.
- `z3d.toml`: `engine = "threejs"`, the name, the window size, `[web] renderer`.
- `playtests/*.toml`, `design/`: proof and notes. `.z3d/`: z3d's own (pictures, the session).
- `package.json`: three.js 0.187, Vite, TypeScript, pinned. `dist/web/`: the web build.

## How it works

- `Game.create(canvas, { input })` makes the renderer (`WebGPURenderer`: WebGPU where the
  browser has it, WebGL2 otherwise), the scene, a camera, the clock, input and random numbers.
- `game.each((time) => ...)` adds a system: it runs once a tick, in the order added.
  `time.delta` is the game's clock in seconds (0 during a full hitstop); `time.feelDelta` is
  the same without the game's speed, for feedback that keeps moving through a hitstop.
- Input is actions: `game.input.justPressed("jump")`, `game.input.pressed("fire")`,
  `game.input.axis("move")` (x right, y up). Bindings are in `src/main.ts` (see
  `src/z3d/input.ts` for every binding name: keys, `"WASD"`, `"Arrows"`, gamepad buttons, sticks
  and `"gamepad:DPad"` as a direction, mouse buttons). z3d presses any of them
  (`z3d press gamepad:South`).
- Random numbers come from `game.random` (`next`, `range`, `int`, `chance`, `pick`, `shuffle`),
  never `Math.random`: playtests seed it and expect the same game every run.
- What z3d's tools see:
  - every object in the scene, by its address: the names from the scene down (`Arena/Player`);
    give objects names;
  - `Transform` (translation, rotation, scale), `Visibility`, and its three.js type (`Mesh`,
    `DirectionalLight`...);
  - the game's own data: `component(object, "Health", { current: 3 })`, kept in `userData`;
  - tags: `tag(object, "enemy")`, found with `tag:enemy`;
  - game state outside the scene: `state("Game", { phase: "playing", score: 0 })`;
  - HTML elements marked `data-z3d="Name"`: their `Text.0` and `Element.visible`, and
    `z3d click Name` presses them.
- While z3d holds the clock (`z3d pause`, playtests), the game doesn't tick by itself: each step
  is exactly 1/60 s, and frames are still drawn, so pictures work.
- z3d's bridge (`src/z3d/bridge.ts`) loads only in development; `z3d build --target web`
  leaves it out and checks it did.

## Doing common things

1. A thing with data the tools can read, and a system that uses it:
   ```ts
   import * as THREE from "three/webgpu";
   import { component, tag, type Game } from "../z3d";

   interface Health {
     current: number;
     max: number;
   }

   export function addEnemy(game: Game, at: THREE.Vector3): THREE.Mesh {
     const enemy = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 6), new THREE.MeshStandardMaterial({ color: 0xc0392b }));
     enemy.name = "Enemy";
     enemy.position.copy(at);
     component<Health>(enemy, "Health", { current: 3, max: 3 });
     tag(enemy, "enemy");
     game.scene.add(enemy);
     return enemy;
   }

   export function spinEnemies(game: Game): void {
     game.each((time) => {
       game.scene.traverse((object) => {
         if (object.userData.tags?.includes("enemy")) object.rotation.y += 2 * time.delta;
       });
     });
   }
   ```
   Then `z3d query "tag:enemy && Health.current < 2"`.
2. Game state and a HUD the tools can read:
   ```ts
   import { state, type Game } from "../z3d";

   export function score(game: Game): void {
     const run = state("Run", { score: 0, phase: "playing" });
     const hud = document.querySelector<HTMLDivElement>("#hud")!;
     hud.insertAdjacentHTML("beforeend", `<div class="score" data-z3d="Score">0</div>`);
     const text = hud.querySelector<HTMLDivElement>("[data-z3d=Score]")!;
     game.each(() => {
       if (game.input.justPressed("jump") && run.phase === "playing") {
         run.score += 1;
         text.textContent = String(run.score);
       }
     });
   }
   ```
   Then `z3d query "Run.score > 0"` and `z3d query 'Text.0 == "1"'`.
3. Look at it: `z3d shot` (`--size 1920x1080`, `--size 390x844` for a phone), then open the PNG.
   Every picture is measured (colour variety, main colour, edges, contrast).
4. Drive it by hand: `z3d pause`, `z3d press jump`, `z3d step 10`, `z3d query <query>`,
   `z3d shot`, then `z3d resume`. `z3d press move --hold 30` holds an action; keys work too
   (`z3d press Space`).
5. Try a value without changing code: `z3d set --live Cube Spin.speed 3.0` (it lasts until the
   game restarts; then change the code).
6. Play it: `z3d run` opens a browser window a person plays in; every command above works on
   that window's game too. `z3d stop` closes it.

## Inspect and check

- `z3d check`: z3d.toml, the TypeScript (errors with file, line and column), and the game
  starting and playing 30 steps in a browser without errors. Fix what it reports first.
- `z3d query "<query>" --show <Component.field>` and `z3d describe <address>`: the same
  query language as Z3D games (`name:`, `tag:`, `in:`, comparisons, `&&`, `||`, `!`).
- `z3d playtest <file>` and `--twice` (z3d-threejs-qa); `z3d profile` (z3d-threejs-render);
  `z3d nav` once the game makes navigation (z3d-threejs-navigation); `z3d physics` once it
  makes physics (z3d-threejs-physics).
- `z3d call z3d.hello`: whether the game draws with `webgpu` or `webgl2`.
- `.z3d/background.log`: the browser's console from the game z3d runs in the background.

## Pitfalls

- An object without a name gets its position as its address (`Arena/3`), which changes when
  objects are added: name what tools or playtests look for.
- Data in `userData` under a lowercase name, or holding functions, isn't seen: components are
  capitalised plain data.
- Timing from `performance.now()`, `Date.now()` or `setTimeout` instead of `time.delta`, and
  `Math.random`, break playtests' repeatability: `--twice` shows the difference.
- `game.each` systems run in the order added; one that reads input must come after nothing
  that consumes it, and one that moves the camera before the frame is drawn (every system is).
- Code changes restart z3d's background game (the commands say so); a `z3d run` window reloads
  by itself, losing its state.
- Load files from `public/` by relative paths (`models/ship.glb`), never from the root
  (`/models/ship.glb`): the web build is made to work from any folder (`base: "./"` in
  `vite.config.ts`), and many hosts (itch.io) serve games from a sub-folder.
- Ask the person before `npm install <package>`: everything the game imports is downloaded by
  players.
