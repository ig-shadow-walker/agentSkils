---
name: z3d-threejs-gameplay
description: Designing and building a three.js game's play with z3d - the design brief, the core loop contract proved through real input, level and encounter plans, systems with game.each, movement, camera follow, arcade collisions of your own (or z3d's physics for real simulation), game state, failing and retrying, and game feel (hitstop, trauma shake, FOV punch, squash and stretch, flashes, rumble). Use for a first playable slice, mechanics, levels, waves, difficulty, or when the game works but doesn't feel good.
---

# Gameplay (three.js)

Make a loop that can be played, with clear decisions, responsive controls and a space that
shapes what the player does.

## References

| File | Read it when |
| --- | --- |
| `references/game-feel.md` | tuning hits, jumps, pickups, dashes, explosions: hitstop, shake, FOV punch, squash, flashes, rumble, sound timing |
| `references/genre-design.md` | designing levels, arenas, tracks, waves, puzzles or bosses, difficulty, or checking it's fun |
| `references/physics.md` | choosing between your own collisions and z3d's physics, and how physics fits the game |

## Design first

For a new game or a big change, write three short files in `design/` (or update them):

- **`design/brief.md`**: the promise in one sentence · the feeling · the main verb · other
  verbs · what the player repeats every 5 to 30 seconds · what changes over 1 to 5 minutes ·
  how they lose, learn and restart · what's rewarded and what's risky · what a better player
  does differently · what this slice leaves out.
- **`design/loop.md`**, the core loop contract: "The player does [verb] to reach [objective]
  while [pressure] makes it risky; success gives [reward], failure costs [cost] and they
  retry." Prove every clause in the game, each with a playtest step: the verb is an input
  action; the objective shows in the world or HUD; pressure arrives in the first minute; the
  reward changes state; failure shows what happened; retry is quick.
- **`design/levels.md`**: the space · what the camera sees · start, first decision, first
  threat, first reward · landmarks · how the challenge grows every 20 to 60 seconds · moments
  to recover · how dangers are warned of.

## Build

1. Split the code by owner in `src/game/`: `player.ts`, `threats.ts`, `rules.ts` (score, phase,
   fail and retry), `camera.ts`, `feel.ts`, `hud.ts`; `main.ts` wires them in order. Every
   mechanic more than one place uses (an ability, health, doors, pickups) is a system: built
   once in `src/game/systems/` with its own sandbox and playtest, then used by giving objects
   its components (z3d-threejs-systems; `systems.md` lists them).
2. Build in playable steps (input, state, one entity, collisions, feedback, HUD, sound),
   proving each with `z3d check` and a playtest or `z3d shot`.
3. One representative encounter at the real camera distance before adding more content.
4. Tune feel (`references/game-feel.md`).
5. Systems that run every tick allocate nothing: keep scratch vectors at module level.
6. Every random choice from `game.random`; every time from `time.delta`.

Gameplay code tells the rest what happened through small event lists or callbacks (hit,
pickup, fail), and effects, sound and the HUD react; rules don't reach into each.

## Movement, camera, collisions

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";

const ahead = new THREE.Vector3();
const target = new THREE.Vector3();
const behind = new THREE.Vector3(0, 6, 8);

// The player moves with the "move" action on the ground plane; the camera follows a little
// behind and above, looking slightly ahead of where the player is going.
export function movePlayer(game: Game, player: THREE.Object3D, speed: number): void {
  game.each((time) => {
    const move = game.input.axis("move");
    player.position.x += move.x * speed * time.delta;
    player.position.z -= move.y * speed * time.delta;
    ahead.set(move.x, 0, -move.y).multiplyScalar(1.5);
    target.copy(player.position).add(ahead).add(behind);
    // Part of the way each tick: smooth, and the same whatever the frame rate.
    game.camera.position.lerp(target, 1 - Math.exp(-6 * time.feelDelta));
    game.camera.lookAt(player.position.x + ahead.x, player.position.y, player.position.z + ahead.z);
  });
}

// Spheres touch when their centres are closer than their radii added: enough for most arcade
// games (pickups, bullets, enemies). Boxes use THREE.Box3.intersectsBox.
export function touching(a: THREE.Object3D, ra: number, b: THREE.Object3D, rb: number): boolean {
  return a.position.distanceToSquared(b.position) < (ra + rb) * (ra + rb);
}
```

- Arcade collisions (spheres, boxes, a floor height) are your own code, download nothing and
  repeat exactly.
- Real simulation (stacking, rolling, slopes and steps, moving platforms, joints, ragdolls)
  uses z3d's physics (z3d-threejs-physics; `references/physics.md` says which to pick). It adds
  about 0.9 MB to the download.

## Failing and retrying

Keep the run's state in one place (`state("Run", { phase: "playing", lives: 3, score: 0 })`).
Failing sets the phase and shows what happened; retry puts every piece back: positions, score,
spawned things, effects, timers, sounds. Things spawned during a run are freed on retry with
`dispose(object)` from z3d's runtime (geometries, materials and textures; pass `keep` for
shared ones), or GPU memory grows with every run. A retry that leaves anything behind shows in a
playtest that fails, retries and checks the start state again.

## What goes wrong

A scene to look at instead of a loop to play · a loop never proved through real input,
pressure, failure and retry · a level that decorates instead of shaping decisions · a camera
that lags or hides the next decision · state changes that never reach the HUD, sound or
effects · `Math.random` or wall-clock timing (playtests stop repeating).

## Report

What plays and how (controls), the design files for a broad build, the tuned values that
matter, the files changed, the playtests that prove the loop, and pictures you looked at.
