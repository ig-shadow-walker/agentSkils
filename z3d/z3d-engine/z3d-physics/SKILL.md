---
name: z3d-physics
description: Physics in z3d games - z3d.toml's [physics] (Jolt or PhysX in 3D, Rapier in 2D), rigid bodies, colliders, sensors and trigger zones, collision layers, joints (hinges, sliders, ropes), the character controller, ray and shape casts, collision messages, and z3d physics to look into and push a running game. Use for anything that falls, bounces, collides, gets pushed, jumps, walks into walls or is hit by a ray.
---

# Physics

One set of components (`RigidBody`, `Collider`, `Joint`, `CharacterController`, ...) works the
same on every physics engine. z3d.toml's `[physics]` picks the engine and z3d builds only that
one into the game. Scene files say what is solid; game code reads velocities, pushes bodies,
casts rays and reacts to collisions.

## Files

- `z3d.toml`: `[physics]` (`engine`, `dimensions`, `gravity`, `steps_per_second`, `length_unit`).
  Without it there's no physics engine; colliders still load and still shape navmeshes and 2D shadows.
- Scene files: bodies, colliders, joints, characters. `src/lib.rs`: systems using
  `LinearVelocity`, `PhysicsCommands`, the `Physics` parameter and `CollisionStarted` (all in
  `z3d_engine::prelude`). `playtests/*.toml`: push, gravity and touching steps.

## How it works

- `RigidBody::Dynamic` is moved by gravity and collisions; `RigidBody::Kinematic` moves only by
  its `LinearVelocity` and pushes dynamic bodies; `RigidBody::Static` never moves. A `Collider`
  with no `RigidBody` on it or above it is static too (floors, walls).
- A body's shape is its colliders: on the body's entity, or on its children for a body made of
  several shapes. Sizes are in the entity's units and its `Transform` scale applies.
- 3D games use the `Collider` shapes Sphere, Cuboid, Capsule, Cylinder, Cone, ConvexHull,
  TriMesh, ConvexHullFromMesh and TriMeshFromMesh (the last two from the entity's `Mesh3d`),
  and Heightfield for terrain: `heights` row after row (`columns` along X, `rows` along Z),
  `scale` the spacing (x, z) and height multiplier (y), centred on the entity, and `holes`
  empty or one `true`/`false` per sample. Heightfields are for static or kinematic bodies.
  2D games (`dimensions = 2`) use Circle, Rectangle, Capsule2d, ConvexPolygon and Polyline.
  2D positions are still x,y,z; z is ignored.
- Physics runs in fixed steps (`steps_per_second`, 60 by default) in `FixedPostUpdate`. After
  each step z3d writes `LinearVelocity` and `AngularVelocity` back; write them to set a body moving.
- Units are metres, kilograms and seconds. A 2D game in pixels sets `length_unit = 100.0`
  (100 pixels a metre): the default gravity and the engine's tolerances scale with it.
- Engines: 3D games use `jolt` (the default) or `physx`, both built from C++ source the first
  build downloads (`z3d setup jolt` fetches it ahead). 2D games (`dimensions = 2`) use
  `rapier`. With `engine` left out a game gets the default for its dimensions. Switching
  between Jolt and PhysX is one line in z3d.toml.
- PhysX on a graphics card: `gpu = "auto"` under `[physics]` (with `engine = "physx"`) simulates
  the bodies on an NVIDIA card when the PC has one, and on the CPU everywhere else: Windows
  PCs only, never Mac, Linux, phones, or AMD and Intel graphics. `"off"` is the default; `"on"`
  is `"auto"` with a warning when it can't. Only for a game whose design depends on huge
  numbers of moving bodies on NVIDIA PCs: on one test PC, piles of 4,000 and 8,000 boxes took
  9 and 13 ms a frame on the card where that PC's 4-thread CPU took 59 and 612; with 2,000
  boxes or fewer the CPU was faster. Every other game leaves it off, and games for every
  platform pick `jolt`. `z3d physics` says which it runs on ("Runs on the graphics
  card" or "Runs on the CPU"); `Z3D_PHYSICS_GPU=off` (or `auto`) overrides it for one run.
  Exports for Windows take NVIDIA's `PhysXGpu_64.dll` along, next to the game.
- Speed with many bodies (boxes tumbling onto a pile, physics time per frame on an M4 Pro;
  `benchmarks/big-scenes` in the engine): 1,000 boxes: Jolt 0.9 ms, PhysX 1.8. 4,000: Jolt
  4.3, PhysX 4.5. 10,000: Jolt 11.8, PhysX 11.9. Once a pile settles, Jolt's bodies sleep and
  cost almost nothing.
- A `CharacterController` stops short of what it walks into, so the physics engine has no
  contact for it; z3d counts what's within 2 cm of its collider as touching, so
  `z3d physics touching Player` and `expect_touching = ["Player", "Wall"]` work for characters.
- `z3d docs physics` lists every type with its fields; `z3d docs physics Joint` shows one.
  `z3d types Collider` shows each shape's fields (`Cylinder { radius: f32, half_height: f32 }`).

## Doing common things

1. Pick the engine. A 2D game in pixels (then `z3d check`, which updates Cargo.toml and rebuilds):
   ```toml
   # z3d.toml
   [physics]
   engine = "rapier"
   dimensions = 2
   length_unit = 100.0
   ```
2. Something that falls and bounces, and a trigger zone:
   ```bsn
   #Crate
   RigidBody::Dynamic
   Collider::Cuboid { half_size: Vec3 { x: 0.5, y: 0.5, z: 0.5 } }
   Mass(20.0)
   Restitution(0.3)
   Transform::from_xyz(0.0, 4.0, 0.0)
   --
   #Coin
   Sensor
   Collider::Sphere { radius: 0.4 }
   Tags(["coin"])
   Transform::from_xyz(3.0, 1.0, 0.0)
   ```
3. React to collisions. `CollisionStarted` and `CollisionEnded` are messages; `a` and `b` are
   the colliders, `body_a` and `body_b` their bodies (the collider itself when it has none):
   ```rust
   fn pick_up(mut commands: Commands, mut started: MessageReader<CollisionStarted>, tags: Query<&Tags>, players: Query<(), With<CharacterController>>) {
       for hit in started.read() {
           for (coin, other) in [(hit.body_a, hit.body_b), (hit.body_b, hit.body_a)] {
               if tags.get(coin).is_ok_and(|t| t.has("coin")) && players.contains(other) {
                   commands.entity(coin).try_despawn();
               }
           }
       }
   }
   ```
4. A player that walks, climbs steps and jumps. `CharacterController` makes its body kinematic;
   the collider goes on the same entity:
   ```bsn
   #Player
   CharacterController { step_height: 0.4 }
   Collider::Capsule { radius: 0.3, half_length: 0.5 }
   Transform::from_xyz(0.0, 1.0, 0.0)
   ```
   Set the horizontal velocity every frame and `y` only to jump; z3d adds gravity, slides along
   walls and keeps `CharacterState.grounded` up to date:
   ```rust
   fn walk(actions: Res<Actions>, mut players: Query<(&mut LinearVelocity, &CharacterState), With<CharacterController>>) {
       for (mut velocity, state) in &mut players {
           let stick = actions.axis("move");
           velocity.x = stick.x * 4.0;
           velocity.z = -stick.y * 4.0;
           if state.grounded && actions.just_pressed("jump") {
               velocity.y = 5.0;
           }
       }
   }
   ```
5. Moving platforms, lifts and turntables: kinematic bodies moved by their velocity. A
   character standing on one rides it (moved along, turned round with a turntable); its own
   `LinearVelocity` stays its walking speed.
   ```rust
   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct Platform {
       travel: Vec3,
       period: f32,
       start: Option<Vec3>,
       clock: f32,
   }

   fn move_platforms(time: Res<Time>, mut platforms: Query<(&mut Platform, &Transform, &mut LinearVelocity)>) {
       let dt = time.delta_secs();
       for (mut platform, transform, mut velocity) in &mut platforms {
           let start = *platform.start.get_or_insert(transform.translation);
           platform.clock += dt;
           let phase = (1.0 - (std::f32::consts::TAU * platform.clock / platform.period).cos()) * 0.5;
           if dt > 0.0 {
               velocity.0 = (start + platform.travel * phase - transform.translation) / dt;
           }
       }
   }
   // app.add_systems(FixedUpdate, move_platforms)
   ```
   In the scene: `#Lift RigidBody::Kinematic Collider::Cuboid { ... } Platform { travel: Vec3 { x: 0.0, y: 3.0, z: 0.0 }, period: 4.0 }`;
   a turntable is a kinematic body with `AngularVelocity`. A platform moved by setting its
   `Transform` teleports, and doesn't carry anyone.
6. A door on a hinge, opened by its motor up to its limit (degrees). Without `to` it's joined
   to the world; `to: Some(#Frame)` joins it to another entity of the scene:
   ```bsn
   #Door
   RigidBody::Dynamic
   Collider::Cuboid { half_size: Vec3 { x: 0.5, y: 1.0, z: 0.05 } }
   Joint { kind: JointKind::Hinge, anchor: Vec3 { x: -0.5, y: 0.0, z: 0.0 }, limits: Some(Vec2 { x: 0.0, y: 90.0 }), motor: Some(JointMotor { speed: 45.0, max_force: 1000.0 }) }
   Transform::from_xyz(3.0, 1.0, 0.0)
   ```
   `JointKind::Slider`, `JointKind::Ball`, `JointKind::Distance` (a rope; `to_anchor` is its
   other end) and `JointKind::Fixed` work the same way. `JointState.angle` and
   `JointState.position` say where a joint is now.
7. Ask the world with the `Physics` parameter (also `cast_ray_all`, `cast_shape`, `overlaps`,
   `touching`), and push with `apply_impulse` from `PhysicsCommands` (kg·m/s):
   ```rust
   fn kick_from_above(mut commands: Commands, physics: Physics, players: Query<(Entity, &GlobalTransform), With<CharacterController>>) {
       for (player, at) in &players {
           if let Some(hit) = physics.cast_ray(at.translation(), Dir3::NEG_Y, 10.0, &PhysicsFilter::excluding([player])) {
               commands.entity(hit.body).apply_impulse(Vec3::Y * 2.0);
           }
       }
   }
   ```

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

- Bodies are light: `Density` defaults to 1 kg per cubic metre, so a ball of radius 0.25 weighs
  about 65 g and an impulse of 3 sends it off at over 40 m/s. An impulse is mass times the
  change of speed: give bodies you push a `Mass`, or set `LinearVelocity` instead.
- A 2D shape in a 3D game (or the reverse) doesn't collide; the log says "is a 2D shape, and
  this game's physics is 3D". `z3d new --look pixel` or `hd2d` makes a 2D game (`dimensions =
  2`, sizes in pixels with `length_unit` pixels to a metre); the other looks make 3D ones.
- `CharacterController` writes `LinearVelocity` every step with how the character really moved,
  so a speed set once is lost when a wall stops it: set it every frame. Its `step_height`
  (default 0.3) is separate from navigation's `climb`.
- Moving a body by its `Transform` teleports it, through walls too. Move dynamic and kinematic
  bodies by velocity. Small fast bodies pass through thin walls between steps: add `Ccd`.
- `CollisionLayers`: two colliders collide only when each one's `member_of` shares a bit with
  the other's `collides_with`. Rays and casts filter on `member_of` only.
- Rays, casts and overlaps skip sensors unless asked (`PhysicsFilter.include_sensors`, `--sensors`).
- A playtest's `gravity` step stays after the playtest ends; the next playtest resets it,
  `z3d reload` doesn't.
- 3D games: the first build downloads Jolt's (or PhysX's) source and compiles it for several
  minutes, once.
- `z3d build --target web` doesn't build Jolt or PhysX (see z3d-export).
