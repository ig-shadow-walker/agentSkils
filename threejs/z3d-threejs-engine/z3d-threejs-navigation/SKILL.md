---
name: z3d-threejs-navigation
description: Pathfinding in a three.js game made with z3d - z3d's navigation (src/z3d/navigation, Recast and Detour in WebAssembly, the same settings, components and commands as Z3D's engine) baking a navmesh at runtime in tiles from meshes marked NavSurface and a terrain's ground, agents (NavAgent) that walk to a point or follow an object around walls, up ramps and over links, crowds that steer around each other, areas that cost more, moving obstacles that cut holes, path and reachability questions, the debug view, z3d nav, and the nav, expect_arrived and expect_reachable playtest steps. Use for enemies that chase, guards that patrol, units that walk to a click, NPCs, AI movement, pathfinding or navmeshes.
---

# Navigation (three.js)

z3d's navigation finds ways around a level: a navmesh, built in tiles while the game runs from
what's marked in the scene (and a terrain's ground), rebuilt tile by tile when that changes, and
agents that walk it and steer around each other. It's in z3d's runtime (`src/z3d/navigation/`,
imported from `"../z3d/navigation"`). It's Recast and Detour, the library Z3D's engine uses, in
WebAssembly (`@recast-navigation/core`, in package.json): a game that doesn't import
navigation doesn't download it; one that does loads about 240 KB (gzipped) when
`Navigation.create` runs.

## Files

- `z3d.toml`: `[navigation]` (`cell`, `cell_height`, `tile`, `bounds`, `dimensions`),
  `[navigation.agents.<kind>]` and `[navigation.areas]`, the same table and keys as a Z3D game's.
  Navigation reads it when the game starts (the page loads again after you change it).
- `src/game/`: `Navigation.create(game)` once, and the components on objects:
  `navSurface`, `navIgnore`, `navObstacle`, `navArea`, `navLink`, `navAgent`.
- `playtests/*.toml`: `nav`, `expect_arrived` and `expect_reachable` steps.

## How it works

- The mesh is built from what's solid and from meshes you mark. With z3d's physics
  (z3d-threejs-physics), every collider that doesn't move is walked on or in the way, as in
  Z3D's engine: sensors and colliders of dynamic and kinematic bodies are left out.
  `navSurface(level)` takes every mesh under `level` (instanced meshes too, each instance), for
  games without colliders, and every collider under it, moving ones too (a parked lift). An
  object with a collider gives its collider, not its mesh. Recast decides what's
  walkable by slope and room: flat tops are walked on, walls and steep sides are in the way.
  Subtrees marked `navIgnore` are left out, and so are agents, obstacles and areas.
- A terrain: `Navigation.create(game, { terrain: terrain.data })` walks its ground, the same
  triangles as its colliders, without holes. Once any of it is painted walkable (the control
  map's navigation bit), only what's painted is; with nothing painted, all of it is.
- Each kind in `[navigation.agents]` gets its own mesh: `radius` (it keeps this far from walls),
  `height`, `climb` (highest step), `slope` (degrees) and `avoid` (areas it never enters).
- Tiles build a few each tick (6 ms a tick, at least one), the tiles under agents first; while
  z3d steps the clock (playtests, `z3d step`) it's 8 tiles a tick, so every run is the same. Until
  its tile is built an agent is `Waiting`. `nav.buildAll()` builds everything at once (at a
  level's start, behind a loading screen).
- Marked meshes are looked at four times a second: one that moves, appears or goes rebuilds the
  tiles under it. Obstacles, areas and links are looked at every tick.
- `navAgent(object, { ... })` gives it a `NavAgent` (plain data in `userData`, so `z3d query` and
  `z3d set --live` see it) and a `NavAgentStatus` beside it. Fields: `target` (`[x, y, z]`, an
  object's name or address, followed as it moves, or `null`), `speed` (3.5), `acceleration` (10),
  `stopDistance` (0.2), `avoid` (true: steers round other agents), `kind` (`""`: the first),
  `offset` (from the mesh up to the object's origin) and `turn` (turns its +Z toward where it's
  going, as `lookAt` does). `mode: "transform"` moves the object; `"report"` only fills in the
  status, for a game that moves it itself (`status.velocity` is where it would go).
- `NavAgentStatus`: `state` (`Waiting`, `Idle`, `Moving`, `Arrived`, `Unreachable`, `Stuck`),
  `velocity`, `target` (on the mesh), `distance`, `path` (the next corners), `partial`.
  `nav.onArrived((object) => ...)` hears arrivals.
- Steering runs in the game's tick (a `game.each` system added by `Navigation.create`), so with
  the clock paused it repeats exactly.
- Moving an agent's position yourself (a respawn, a teleport) moves it in the crowd too.
- 2D games (`dimensions = 2`) walk the XY plane: the floor is all of `bounds`, marked meshes'
  shapes are walls, and sizes are in the game's units (set `bounds` and every kind's `radius`).

## Doing common things

1. Turn it on:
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
   Defaults without the table: one `default` kind of that size, `cell` half its radius.
2. The level, an agent, and the bits it uses:
   ```ts
   import * as THREE from "three/webgpu";
   import type { Game } from "../z3d";
   import { Navigation, navAgent, navArea, navLink, navObstacle, navSurface } from "../z3d/navigation";

   const box = (name: string, size: [number, number, number], at: [number, number, number], color: number) => {
     const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }));
     mesh.name = name;
     mesh.position.set(...at);
     return mesh;
   };

   export async function setup(game: Game) {
     // Floors, walls and ramps that don't move.
     const level = new THREE.Group();
     level.name = "Level";
     level.add(box("Floor", [30, 0.2, 30], [0, -0.1, 0], 0x556070));
     level.add(box("Wall", [1, 2, 20], [0, 1, 0], 0x8890a0));
     level.add(box("Door", [1, 2, 1], [4, 1, 12], 0xa07040));
     navSurface(level);
     game.scene.add(level);

     const pond = box("Pond", [4, 0.1, 4], [-4, 0.05, 4], 0x3070c0);
     navArea(pond, "water"); // costs 4 to cross; ogres never do
     game.scene.add(pond);

     const crate = box("Crate", [1.2, 1.2, 1.2], [3, 0.6, -2.5], 0xb08040);
     navObstacle(crate); // cuts a hole that follows it
     game.scene.add(crate);

     const ledge = new THREE.Object3D();
     ledge.name = "JumpDown";
     ledge.position.set(-1.5, 2, 0);
     navLink(ledge, { to: "Door", bothWays: false }); // a drop: one way
     game.scene.add(ledge);

     const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: 0xd04040 }));
     guard.name = "Guard";
     guard.position.set(-5, 0.8, -5);
     const agent = navAgent(guard, { speed: 3, offset: 0.8 });
     agent.target = "Door";
     game.scene.add(guard);

     const nav = await Navigation.create(game);
     nav.onArrived((object) => {
       if (object === guard) agent.target = null;
     });
     return nav;
   }
   ```
   `Navigation.create` is async (it loads the WebAssembly): `await` it before `game.start()`.
3. Ask the mesh. `""` is the first kind; points are `[x, y, z]`:
   ```ts
   import type { Navigation } from "../z3d/navigation";

   export function look(nav: Navigation, from: [number, number, number], to: [number, number, number], seed: number) {
     if (!nav.ready()) return;                    // every tile built
     const path = nav.path(from, to, "ogre");     // { points, complete, length } or null
     const there = nav.reachable(from, to);       // all the way there
     const near = nav.nearest(to);                // the nearest point on the mesh, or null
     const seen = nav.lineOfSight(from, to);      // true, or where a walker would be stopped
     const wander = nav.randomPoint(from, 8, seed); // the same point for the same seed
     return { path, there, near, seen, wander };
   }
   ```
   A patrol: when an agent is `Idle` or `Arrived`, give it `nav.randomPoint(at, 8, ++seed, agent.kind)`.
4. Click to walk: raycast the floor under the pointer, then `agent.target = [p.x, p.y, p.z]`.
5. A character the game moves itself (its own physics, animation-driven feet): `mode: "report"`,
   then each tick move it along `status.velocity` and let the agent follow (moving it moves it in
   the crowd).

## Inspect and check

- `z3d nav`: the settings, each kind's tiles and polygons, problems, and every agent's state,
  place, target and distance left. `z3d nav show <address>` for one agent.
- `z3d nav draw` draws each kind's mesh, agents' paths (white) and links (red arcs) over the
  game; `z3d shot` then shows them. `z3d nav hide` stops. In code: `nav.show(true)`.
- `z3d nav path <from> <to>` (addresses or x,y,z; `--kind ogre`): the path, its length, and
  whether it gets all the way.
- `z3d nav go <address> <to>` sends an agent in the running game; leave out `<to>` to stop it.
- `z3d query "NavAgentStatus.state == \"Stuck\""` finds agents in trouble.
- Playtests (`to` is an address or `[x, y, z]`; leave it out to stop the agent):
  ```toml
  # playtests/guard.toml
  description = "The guard gets to the door"
  [[steps]]
  wait = 30
  [[steps]]
  expect_reachable = { from = "Guard", to = "Door" }
  [[steps]]
  expect_reachable = { from = "Guard", to = "Island", reachable = false }
  [[steps]]
  nav = { address = "Guard", to = "Door" }
  [[steps]]
  wait = 400
  [[steps]]
  expect_arrived = "Guard"
  ```
  The first `wait` lets the tiles build. `z3d playtest --twice` compares two runs.

## Pitfalls

- Nothing solid or marked, nothing walked: a floor without a collider that isn't under a
  `navSurface` object (or the terrain passed in) isn't in the mesh, and agents stay `Waiting`.
- An agent whose origin is at its middle floats or sinks: `offset` is from its feet to its origin
  (for `CapsuleGeometry(radius, length)`: half the length plus the radius).
- A target off the mesh (on a wall top, outside the bounds) is `Unreachable`; one in a pocket
  walled off by slopes steeper than `slope` is too. `z3d nav draw` and `z3d shot` show why.
- Moving level pieces marked `navSurface` rebuild tiles four times a second: mark moving things
  `navObstacle` instead, and keep moving platforms out of the mesh.
- `NavArea` and `NavObstacle` use the object's box (`Box3.setFromObject`), so a rotated thin
  object covers its whole box.
- `target` and `NavLink.to` find objects by address or by a unique end of one (`Door` for
  `Level/Door`); two objects named `Door` match neither.
- Debug drawing adds an object named `NavDebug` to the scene; it isn't walked on.
- `z3d nav go` changes only the running game; playtests start again from the code.
