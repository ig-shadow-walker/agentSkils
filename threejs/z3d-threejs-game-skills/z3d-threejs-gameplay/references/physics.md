# Physics (three.js)

three.js draws. What's solid is either a few lines of your own code or z3d's physics. Adapted
from threejs-game-skills (MIT).

## Which

1. **Your own collisions:** arcade triggers, pickups, lanes, bullets, overlap tests, rails,
   runners, transform-driven racers, sphere and box dogfights. Anywhere authored feel matters
   more than simulation. Nothing to download; repeats exactly (z3d-threejs-gameplay's
   `touching`).
2. **z3d's physics** (`src/z3d/physics`, Jolt Physics in WebAssembly; z3d-threejs-physics): real
   simulation. Mini golf, pool, pinball, marble racers, physics puzzles, platformers with
   slopes, steps and moving platforms, stacks, doors and ropes on joints, ragdolls, fast bodies
   needing continuous collision, sensor-heavy games, terrain to walk and roll on. It adds about
   0.9 MB (gzipped) to the download, loaded when `Physics.create` runs, and steps on z3d's
   clock, so playtests repeat.

Pick one per game where you can. A game with physics still uses plain distance checks for
things that don't need bodies (a magnet radius, an aggro range).

Never collide against detailed meshes: primitives, several colliders under one body, convex
hulls, simplified meshes for fixed level geometry only, and explicit sensor volumes. Imported
models get their own collision shapes.

## How it fits the game

- Physics is made once, where the game is set up (`await Physics.create(game)`), and passed to
  what needs it. Components go on objects where they're made (`rigidBody`, `collider`).
- Things are removed with their objects: an object out of the scene has no body. `dispose`
  from z3d's runtime still frees its mesh.
- Order each tick: input → physics's fixed steps → game state and collisions → effects, camera
  and HUD → drawing (z3d's `Game` draws last). Systems added with `game.each` before
  `Physics.create` run before the steps, those added after run after them.
- Code that must run once a step (a platform's velocity, a force that depends on speed) goes in
  `physics.beforeStep`; collisions arrive in `physics.onCollisionStarted`.
- Kinematic bodies for moving platforms and scripted obstacles; sensors for pickups, goals,
  holes, portals, checkpoints, damage zones.
- Bodies' components are what z3d's tools and playtests read (`LinearVelocity`, `CharacterState`,
  `JointState`): no copies needed.

## Tuning

Units that match the scene's scale, named constants. Set friction, restitution, damping, mass or
density, gravity scale and collision layers on purpose.

- Balls (golf, pool, pinball): `linearDamping` and `angularDamping` for rolling to a stop,
  restitution, cushion bounce, hole capture with a sensor, a top speed.
- Arcade vehicles: your own control code on a body (forces, impulses, locked axes), not raw
  simulation.
- Characters: `character` (a capsule, kinematic, walks slopes and steps), unless ragdolls are
  wanted.

## What goes wrong

Bodies moved by position instead of velocity (they teleport through walls and carry no one) ·
a character's speed set once instead of every tick · detailed meshes as colliders (slow or
wrong) · fast projectiles tunnelling without `ccd` · impulses on bodies without a `mass`
(density 1 makes them weigh grams) · a sensor expected to stop things, or a solid expected to
let them through · gravity changed while bodies sleep (they stay asleep until pushed).

Report the body and collider counts (`z3d physics`), the step, bodies with continuous
collision, sensors and collision layers.
