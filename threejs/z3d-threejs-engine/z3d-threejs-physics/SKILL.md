---
name: z3d-threejs-physics
description: Physics in a three.js game made with z3d - z3d's physics (src/z3d/physics, Jolt Physics in WebAssembly, the same settings, components and commands as Z3D's engine) with z3d.toml's [physics], rigid bodies, colliders, sensors and trigger zones, collision layers, joints (hinges, sliders, ropes), the character controller, ray and shape casts, collision callbacks, z3d physics to look into and push a running game, and the push, gravity and expect_touching playtest steps. Use for anything that falls, bounces, stacks, rolls, collides, gets pushed, jumps, walks into walls or is hit by a ray.
---

# Physics (three.js)

z3d's physics makes three.js objects solid: bodies that fall and collide, joints, a character
controller, rays and collision callbacks. It's in z3d's runtime (`src/z3d/physics/`, imported
from `"../z3d/physics"`). It's Jolt Physics, the engine Z3D's own games use, in WebAssembly
(`jolt-physics`, in package.json), behind the same components and `z3d physics` commands. A
game that doesn't import physics doesn't download it; one that does loads about 0.9 MB
(gzipped; 3 MB unpacked) when `Physics.create` runs.

## Files

- `z3d.toml`: `[physics]` (`gravity`, `steps_per_second`, `length_unit`), the same table as a
  Z3D game's. Physics reads it when the game starts (the page loads again after you change it).
- `src/game/`: `Physics.create(game)` once, and the components on objects: `rigidBody`,
  `collider`, `sensor`, `collisionLayers`, `joint`, `character` and the rest.
- `playtests/*.toml`: `push`, `gravity`, `expect_touching` and `expect_not_touching` steps.

## How it works

- Components are plain data in `userData` (`RigidBody`, `Collider`, `LinearVelocity`, `Mass`,
  `Joint`, `CharacterController`, ... with Z3D's names and fields), so `z3d query`,
  `z3d describe`, `z3d set --live` and playtests see them. The helper functions write them;
  `src/z3d/physics/components.ts` lists every one with its fields and defaults.
- `rigidBody(object, "Dynamic")` is moved by gravity and collisions; `"Kinematic"` moves only by
  its `LinearVelocity` and pushes dynamic bodies; `"Static"` never moves. A collider with no
  body on it or above it is static too (floors, walls).
- A body's shape is its colliders: on the body's object, or on objects under it for a body made
  of several shapes. Sizes are in the object's units and its scale applies. Shapes: `Sphere`,
  `Cuboid`, `Capsule`, `Cylinder`, `Cone`, `ConvexHull`, `TriMesh`, `"ConvexHullFromMesh"` and
  `"TriMeshFromMesh"` (from the object's own mesh), and `Heightfield` for ground from a grid of
  heights. Triangle meshes and heightfields are for bodies that don't move.
- Physics runs in fixed steps (`steps_per_second`, 60 by default) on the game's clock, in the
  game's tick where `Physics.create` was called. Each step: bodies whose components changed are
  made again, objects the game moved are teleported, velocities it set are passed on,
  characters move, Jolt steps, and objects get their bodies' places and velocities back.
  `physics.beforeStep((dt) => ...)` and `physics.afterStep` run code once a step.
- `linearVelocity(object)` and `angularVelocity(object)` are the body's live velocities
  (`THREE.Vector3`): read them, or write them to set it moving.
- Units are metres, kilograms and seconds; angles in joints are degrees.
- A character (`character(object)`) stops short of what it walks into, so Jolt has no contact
  for it; z3d counts what's within 2 cm of its collider as touching, so
  `z3d physics touching Player` and `expect_touching = ["Player", "Wall"]` work for characters.
- Bodies sleep once they rest, and cost almost nothing until something wakes them.
- Jolt itself is there for what z3d doesn't wrap: `physics.Jolt` (the module), `physics.system`,
  `physics.bodyInterface`, `physics.body(object)`, and `physics.beforeSolve` to run right before
  Jolt's own step.
- z3d's terrain makes its own colliders (`terrain.colliders()`, z3d-threejs-terrain), and
  navigation walks on colliders that don't move (z3d-threejs-navigation).

## Doing common things

1. Turn it on (every key has a default; the table can be empty):
   ```toml
   # z3d.toml
   [physics]
   gravity = [0.0, -9.81, 0.0]
   steps_per_second = 60
   ```
2. Something that falls and bounces, a trigger zone, and collisions. `a` and `b` are the
   colliders' objects, `bodyA` and `bodyB` their bodies' (the collider's own when it has none):
   ```ts
   import * as THREE from "three/webgpu";
   import type { Game } from "../z3d";
   import { Physics, collider, other, rigidBody } from "../z3d/physics";

   const box = (name: string, size: [number, number, number], at: [number, number, number], color: number) => {
     const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }));
     mesh.name = name;
     mesh.position.set(...at);
     return mesh;
   };

   export async function setup(game: Game) {
     const floor = box("Floor", [20, 1, 20], [0, -0.5, 0], 0x556070);
     collider(floor, { Cuboid: { half_size: [10, 0.5, 10] } }); // no body: it stays where it is
     game.scene.add(floor);

     const crate = box("Crate", [1, 1, 1], [0, 4, 0], 0xb08040);
     rigidBody(crate, "Dynamic", { mass: 20 });
     collider(crate, { Cuboid: { half_size: [0.5, 0.5, 0.5] } }, { restitution: 0.3 });
     game.scene.add(crate);

     const coin = new THREE.Mesh(new THREE.SphereGeometry(0.4), new THREE.MeshStandardMaterial({ color: 0xffd040 }));
     coin.name = "Coin";
     coin.position.set(3, 1, 0);
     collider(coin, { Sphere: { radius: 0.4 } }, { sensor: true });
     game.scene.add(coin);

     const physics = await Physics.create(game);
     physics.onCollisionStarted((hit) => {
       const picker = other(hit, coin); // what touched the coin, or null
       if (picker?.userData.CharacterController) coin.removeFromParent();
     });
     return physics;
   }
   ```
   `Physics.create` is async (it loads the WebAssembly): `await` it before `game.start()`.
   An object taken out of the scene loses its body.
3. A player that walks, climbs steps and jumps. `character` makes its body kinematic; the
   collider goes on the same object. Set the horizontal velocity every tick and `y` only to
   jump; z3d adds gravity, slides along walls and keeps `CharacterState.grounded` up to date:
   ```ts
   import * as THREE from "three/webgpu";
   import type { Game } from "../z3d";
   import { character, characterState, collider, linearVelocity } from "../z3d/physics";

   export function player(game: Game) {
     const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: 0x40a0d0 }));
     hero.name = "Player";
     hero.position.set(0, 1, 0);
     character(hero, { step_height: 0.4 });
     collider(hero, { Capsule: { radius: 0.3, half_length: 0.5 } });
     game.scene.add(hero);

     const velocity = linearVelocity(hero);
     const state = characterState(hero);
     game.each(() => {
       const stick = game.input.axis("move");
       velocity.x = stick.x * 4;
       velocity.z = -stick.y * 4;
       if (state.grounded && game.input.justPressed("jump")) velocity.y = 5;
     });
     return hero;
   }
   ```
4. Moving platforms, lifts and turntables: kinematic bodies moved by their velocity, set once a
   step. A character standing on one rides it (moved along, turned round with a turntable); its
   own `LinearVelocity` stays its walking speed.
   ```ts
   import type { Object3D, Vector3 } from "three/webgpu";
   import { collider, linearVelocity, rigidBody, type Physics } from "../z3d/physics";

   /** Moves `lift` along `travel` and back every `period` seconds. */
   export function platform(physics: Physics, lift: Object3D, travel: Vector3, period: number) {
     rigidBody(lift, "Kinematic");
     collider(lift, { Cuboid: { half_size: [1.5, 0.15, 1.5] } });
     const start = lift.position.clone();
     const velocity = linearVelocity(lift);
     let clock = 0;
     physics.beforeStep((dt) => {
       clock += dt;
       const phase = (1 - Math.cos((2 * Math.PI * clock) / period)) * 0.5;
       velocity.copy(start).addScaledVector(travel, phase).sub(lift.position).divideScalar(dt);
     });
   }
   ```
   A turntable is a kinematic body with `angularVelocity(object).y = 1`. A platform moved by
   setting its position teleports, and doesn't carry anyone.
5. A door on a hinge, opened by its motor up to its limit (degrees). Without `to` it's joined
   to the world; `to: frame` joins it to another object's body:
   ```ts
   import * as THREE from "three/webgpu";
   import type { Game } from "../z3d";
   import { collider, joint, jointState, rigidBody } from "../z3d/physics";

   export function door(game: Game) {
     const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), new THREE.MeshStandardMaterial({ color: 0xa07040 }));
     leaf.name = "Door";
     leaf.position.set(3, 1, 0);
     rigidBody(leaf, "Dynamic");
     collider(leaf, { Cuboid: { half_size: [0.5, 1, 0.05] } });
     joint(leaf, { kind: "Hinge", anchor: [-0.5, 0, 0], axis: [0, 1, 0], limits: [0, 90], motor: { speed: 45, max_force: 1000 } });
     game.scene.add(leaf);
     return () => jointState(leaf).angle; // where it is now, in degrees
   }
   ```
   `"Slider"`, `"Ball"`, `"Distance"` (a rope; `to_anchor` is its other end) and `"Fixed"` work
   the same way. `JointState.angle` and `JointState.position` say where a joint is now.
6. Ask the world, and push (an impulse is in kg·m/s). Points and directions are in the world,
   as `[x, y, z]` or a `THREE.Vector3`:
   ```ts
   import type { Object3D } from "three/webgpu";
   import type { Physics } from "../z3d/physics";

   export function kickFromAbove(physics: Physics, player: Object3D) {
     const hit = physics.castRay(player.position, [0, -1, 0], 10, { exclude: [player] });
     if (hit) physics.applyImpulse(hit.body, [0, 2, 0]); // hit.object, hit.point, hit.normal, hit.distance
     const near = physics.overlaps({ Sphere: { radius: 2 } }, player.position); // colliders within 2 m
     const ahead = physics.castShape({ Sphere: { radius: 0.3 } }, player.position, null, [0, 0, -1], 5, { exclude: [player] });
     return { near, ahead, touching: physics.touching(player) };
   }
   ```
   Also `castRayAll`, `applyImpulseAt` (at a point, which turns the body too) and
   `applyAngularImpulse`. `physics.gravity` is a `THREE.Vector3`: change it in place.
7. Layers: `collider(wall, shape, { layers: { member_of: 0b10, collides_with: 0b01 } })`. Two
   colliders collide only when each one's `member_of` shares a bit with the other's
   `collides_with`. Rays and casts take `{ layers: 0b10 }` and filter on `member_of` only.

## Inspect and check

- `z3d physics`: the engine, gravity, and how many bodies, colliders, sensors, joints and characters.
- `z3d shot --colliders`: a picture with every collider outlined (dynamic green, kinematic
  yellow, static blue, sensors pink). Look at it after changing shapes or sizes.
- `z3d physics ray <from> <direction>` (`z3d physics ray Player 0,-1,0` says what's under the
  player), with `--all`, `--sensors`, `--layers 0b101`, `--exclude <address>`, `--max 20`.
- `z3d physics cast "Sphere { radius: 0.5 }" <from> <direction>` and
  `z3d physics overlaps "Sphere { radius: 1.0 }" <at>`: does it fit through, is the spot free.
- `z3d physics touching <address>` (`--with <address>`: exits with 1 if they don't touch), and
  `z3d physics events`: the collisions that started and ended since you last asked.
- `z3d physics push <address> 0,3,0` and `z3d physics gravity 0,-20,0` change the running game.
- Watch it move: `z3d pause`, `z3d step 30`, `z3d query "name:Crate" --show LinearVelocity`.
- Playtests (the clock is paused, so runs repeat; `gravity = "0,-20,0"` is a step too):
  ```toml
  # playtests/ball.toml
  description = "The ball lands, and a push lifts it off the floor"
  [[steps]]
  seconds = 3.0
  [[steps]]
  expect_touching = ["Ball", "Floor"]
  [[steps]]
  push = { address = "Ball", impulse = "0,3,0" }
  [[steps]]
  wait = 10
  [[steps]]
  expect_not_touching = ["Ball", "Floor"]
  ```
  `z3d playtest playtests/ball.toml --twice` proves the physics gives the same result every run.

## Pitfalls

- Bodies are light: density defaults to 1 kg per cubic metre, so a ball of radius 0.25 weighs
  about 65 g and an impulse of 3 sends it off at over 40 m/s. An impulse is mass times the
  change of speed: give bodies you push a `mass`, or set the velocity instead.
- A character's `LinearVelocity` is written every step with how it really moved, so a speed set
  once is lost when a wall stops it: set it every tick. Its `step_height` (default 0.3) is
  separate from navigation's `climb`.
- Moving a body by its position teleports it, through walls too. Move dynamic and kinematic
  bodies by velocity. Small fast bodies pass through thin walls between steps: `{ ccd: true }`.
- A collider's size is what you give it, not its mesh's. After changing an object's scale,
  where a collider sits under its body, or a long list in place (a `TriMesh`'s vertices, a
  heightfield's heights), call `physics.changed(object)`; changes to components are seen
  without it.
- Triangle meshes of detailed models are slow and catch on edges: use primitives, several
  colliders under one body, or `"ConvexHullFromMesh"`, and `"TriMeshFromMesh"` only for level
  geometry that doesn't move.
- Rays, casts and overlaps skip sensors unless asked (`includeSensors: true`, `--sensors`).
- Changing gravity doesn't wake bodies that are asleep; a push does.
- A playtest's `gravity` step stays in the running game after the playtest ends, until the
  game restarts.
- A step works out up to 10,240 touching pairs, and colliders can have up to 128 different
  `member_of`/`collides_with` pairs. Jolt runs on one thread in the browser.
- `z3d build --target web` prints that `node:module` was externalized (from Jolt's loader);
  the build is fine.
