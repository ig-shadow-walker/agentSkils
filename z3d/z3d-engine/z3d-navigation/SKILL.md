---
name: z3d-navigation
description: Navigation in z3d games - z3d.toml's [navigation], navmeshes baked from static colliders, agent kinds, NavAgent walking to points or entities, crowds steering round each other, costly areas (NavArea), moving obstacles (NavObstacle), jumps and ladders (NavLink), paths and reachability from code (Navigation), 2D top-down navigation, and z3d nav. Use for enemies that chase or patrol, pathfinding, AI movement, "can it get there", or units walking round walls.
---

# Navigation

A `[navigation]` table in z3d.toml turns navigation on: z3d builds Recast and Detour into the
game, bakes a navmesh from the level's static colliders for each kind of agent, and moves each
`NavAgent` along it to its target, steering round the other agents. Game code asks the mesh
questions with the `Navigation` parameter.

## Files

- `z3d.toml`: `[navigation]` (`cell`, `cell_height`, `tile`, `bounds`, `dimensions`),
  `[navigation.agents.<kind>]` and `[navigation.areas]`.
- Scene files: colliders to walk on, `NavAgent`, `NavArea`, `NavObstacle`, `NavLink`,
  `NavSurface`, `NavIgnore`.
- `src/lib.rs`: `use z3d_engine::navigation::{NavAgent, NavAgentStatus, NavArrived, NavState, Navigation};`
  (they aren't in the prelude, and only exist while z3d.toml has `[navigation]`).
- `playtests/*.toml`: `nav`, `expect_arrived` and `expect_reachable` steps.

## How it works

- The mesh is baked from colliders with no `RigidBody` or with `RigidBody::Static`, and from
  entities marked `NavSurface`. Dynamic and kinematic bodies, sensors and `NavIgnore` entities
  are left out. A `Mesh3d` alone is never walked on: the floor needs a `Collider`.
- Each kind in `[navigation.agents]` gets its own mesh: `radius` (it keeps this far from walls),
  `height`, `climb` (highest step), `slope` (degrees) and `avoid` (areas it never enters).
- The mesh is built in tiles on worker threads and rebuilt tile by tile when colliders move,
  appear or go. Until it's built, agents are `NavState::Waiting`.
- `NavAgent`: `target` (`NavTarget::Point`, `NavTarget::Entity` with an entity's name, followed as
  it moves, or `NavTarget::None`), `speed`, `acceleration`, `stop_distance`, `avoid`, `kind`,
  `offset` (from the mesh up to the entity's origin) and `mode`: `NavMove::Transform` moves the
  entity, `NavMove::Velocity` sets its `LinearVelocity` for a character controller,
  `NavMove::Report` only fills in the status.
- `NavAgentStatus` says how it's doing: `state` (Waiting, Idle, Moving, Arrived, Unreachable,
  Stuck), `distance`, `path`, `partial`. `NavArrived` is triggered when it gets there.
- Steering runs in `FixedUpdate`, so with the clock paused it repeats exactly.
- 2D games (`dimensions = 2`, the default when `[physics]` is 2D) walk the XY plane; every 2D
  collider stands as a wall. Sizes are in the game's units, so pixel games set them all:
  ```toml
  # z3d.toml
  [navigation]
  bounds = [[-640, -360], [640, 360]]
  [navigation.agents.default]
  radius = 14
  ```
  and on each agent `NavAgent { speed: 120.0, acceleration: 800.0, stop_distance: 8.0 }`.
  `cell` (the mesh's detail) defaults to half the smallest radius; `z3d docs NavConfig` lists
  every setting.
- Moving an agent's `Transform` yourself (a restart, a teleport) moves it there in the crowd too.
- `z3d docs navigation` lists every type, field and method.

## Doing common things

1. Turn it on (the first build downloads Recast's source; `z3d setup recast` does it ahead):
   ```toml
   # z3d.toml
   [navigation]
   [navigation.agents.default]
   radius = 0.4
   height = 1.8
   climb = 0.3
   slope = 45
   [navigation.agents.ogre]
   radius = 1.0
   height = 3.0
   avoid = ["water"]
   [navigation.areas]
   water = 4.0
   ```
   Then `z3d check`, `z3d nav` (tiles and polygons for each kind), `z3d nav draw` and `z3d shot`.
2. An agent that walks to an entity, and the level bits it uses:
   ```bsn
   #Guard
   Mesh3d(Capsule3d { radius: 0.3, half_length: 0.5 })
   NavAgent { speed: 3.0, offset: 0.8, target: NavTarget::Entity("Door") }
   Transform::from_xyz(-5.0, 0.8, -5.0)
   --
   #Pond
   Collider::Cuboid { half_size: Vec3 { x: 2.0, y: 0.3, z: 2.0 } }
   NavArea { area: "water" }
   Transform::from_xyz(-4.0, 0.0, 4.0)
   --
   #Crate
   Collider::Cuboid { half_size: Vec3 { x: 0.6, y: 0.6, z: 0.6 } }
   RigidBody::Kinematic
   NavObstacle
   Transform::from_xyz(3.0, 0.6, -2.5)
   --
   #JumpDown
   NavLink { to: "Landing", both_ways: false }
   Transform::from_xyz(-1.5, 2.0, 0.0)
   ```
3. Send agents from code, and hear when they get there:
   ```rust
   fn chase(mut guards: Query<&mut NavAgent>, keys: Res<ButtonInput<KeyCode>>) {
       if keys.just_pressed(KeyCode::KeyC) {
           for mut guard in &mut guards {
               guard.follow("Player");
           }
       }
   }

   fn on_arrival(arrived: On<NavArrived>, mut agents: Query<&mut NavAgent>) {
       if let Ok(mut agent) = agents.get_mut(arrived.entity) {
           agent.stop();
       }
   }
   ```
   Add the observer with `.add_observer(on_arrival)`. `go_to(point)` sends it to a point.
4. Ask the mesh. `Navigation` has `ready`, `path`, `reachable`, `nearest`, `line_of_sight` and
   `random_point` (the same point for the same seed); `""` is the first kind:
   ```rust
   fn patrol(nav: Navigation, mut agents: Query<(&mut NavAgent, &NavAgentStatus, &GlobalTransform)>, mut seed: Local<u32>) {
       if !nav.ready() {
           return;
       }
       for (mut agent, status, at) in &mut agents {
           if matches!(status.state, NavState::Idle | NavState::Arrived) {
               *seed += 1;
               if let Some(point) = nav.random_point(at.translation(), 8.0, *seed, &agent.kind) {
                   agent.go_to(point);
               }
           }
       }
   }
   ```
5. A character-controlled agent: put `CharacterController`, its `Collider` and
   `NavAgent { mode: NavMove::Velocity, offset: 0.8 }` on one entity. The agent steers, the
   character walks (and falls, and pushes things).

## Inspect and check

- `z3d nav`: the settings, each kind's tiles and polygons, problems, and every agent's state,
  place, target and distance left. `z3d nav show <address>` for one agent.
- `z3d nav draw` draws the mesh (areas in their own colours), paths and links over the game;
  `z3d shot` then shows them. `z3d nav hide` stops.
- `z3d nav path <from> <to>` (addresses or x,y,z; `--kind ogre`): the path, its length, and
  whether it gets all the way.
- `z3d nav go <address> <to>` sends an agent in the running game; leave out `<to>` to stop it.
- `z3d query "NavAgentStatus.state == NavState::Stuck"` finds agents in trouble.
- Playtests (`to` is an address or `[x, y, z]`; leave it out to stop the agent):
  ```toml
  # playtests/guard.toml
  description = "The guard gets to the door; the crate in the doorway shuts it"
  [[steps]]
  wait = 5
  [[steps]]
  expect_reachable = { from = "Guard", to = "Door" }
  [[steps]]
  nav = { address = "Guard", to = "Door" }
  [[steps]]
  seconds = 6.0
  [[steps]]
  expect_arrived = "Guard"
  [[steps]]
  set = { address = "Crate", target = "Transform.translation", value = "Vec3 { x: 0.0, y: 0.6, z: 0.0 }" }
  [[steps]]
  wait = 30
  [[steps]]
  expect_reachable = { from = "Guard", to = [-5.0, 0.0, 5.0], reachable = false }
  ```

## Pitfalls

- A 3D agent whose origin is at its middle sinks into the floor: `offset` is the distance from
  its feet to its origin (half a capsule's height). Check with `z3d shot`.
- Units: `speed` 3.5, `acceleration` 10 and `stop_distance` 0.2 are metres. A pixel game left
  at those crawls (10 pixels a second more each second): set all three, and the kinds' `radius`.
- 2D: without `bounds`, the mesh only covers a margin round the walls, so agents out in the
  open wait forever. Set `bounds = [[-640, -360], [640, 360]]`. Inside a thick wall there is a
  walkable island of its own; points there (from `random_point` too) are unreachable from outside.
- An agent's own collider with no `RigidBody` is baked in as a wall that follows it, rebuilding
  tiles all the time: give it `RigidBody::Kinematic` or `NavIgnore`.
- `NavTarget::Entity` and `NavLink.to` find the first entity with that name, not an address.
- `NavArea` marks the mesh inside its collider's bounding box; that collider isn't walked on itself.
- A `CharacterController`'s `step_height` lower than the kind's `climb` leaves the character
  `Stuck` at ledges the mesh climbs. Both default to 0.3; if you raise `climb`, raise
  `step_height` with it.
- `Unreachable`: no way there for its kind (areas it avoids count). `Stuck`: the path is fine
  but something not in the mesh (a dynamic body) blocks it for a second.
- On a 2D-lit camera, `z3d nav draw` is darkened by the lighting: `z3d light ambient 1,1,1` while looking.
- `z3d nav go` changes only the running game; `z3d reload` and playtests start again from the files.
