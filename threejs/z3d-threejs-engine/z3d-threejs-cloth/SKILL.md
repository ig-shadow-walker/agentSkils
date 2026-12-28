---
name: z3d-threejs-cloth
description: Cloth in a three.js game made with z3d - z3d's cloth (src/z3d/cloth, on Jolt's cloth in the game's physics or on z3d's own solver on the CPU or the graphics card, the same .cloth.toml files, behaviour and commands as Z3D's engine) with Cloth.add on a model's mesh, pin rules (bones, an edge, vertex colours), colliders fitted to the wearer's body, the wind and z3d.toml's [wind], the cpu and gpu solvers, cloth that keeps off itself, a detailed mesh drawn over a coarse simulated one (sim), sleeping far from the camera, capes made by z3d cloth cape, reset and hold, status readouts, z3d cloth and the wind, cloth and expect_cloth playtest steps, and characters dressed on Zetta 3D (their outfit, worn by itself on Zetta's own cloth solver). Use for capes, cloaks, skirts, coat tails, scarves, hair ribbons, flags, banners, curtains, anything that should hang, swing, trail behind a runner or blow in the wind.
---

# Cloth (three.js)

`Cloth.add` turns a mesh into simulated cloth. A cloth file (`.cloth.toml` in public/) says
how the cloth behaves and which of its vertices are held; the rest fall, swing with their
wearer, feel the wind, and collide with the game's physics bodies and with shapes fitted to
the wearer's body. It's in z3d's runtime (`src/z3d/cloth/`, imported from `"../z3d/cloth"`)
and is simulated at the game's physics step (z3d-threejs-physics), by Jolt's own cloth or by
z3d's solver on the CPU or the graphics card: the file's `solver` chooses. Cloth files,
numbers and commands are the ones Z3D's own games use. A game that doesn't import cloth
doesn't download it; one that does gets about 43 kB more (gzipped) beside its physics.

## Files

- `z3d.toml`: `[wind]`, the same table as a Z3D game's. The game reads it when it starts.
- `public/cloth/<name>.cloth.toml`: one kind of cloth. Several meshes can share a file.
- `public/models/<model>-cape.glb`: a model `z3d cloth cape` gave a cape.
- `src/game/`: `await Cloth.add(physics, object, { file, mesh, sim })`, and `wind`.
- `playtests/*.toml`: `wind`, `cloth` and `expect_cloth` steps.

## How it works

- The cloth's mesh is part of the model: a separate mesh (a glTF node of its own, named "Cape"
  say), with enough vertices to fold (a cape: 15 by 20 or more) and skinned to the body's bones
  like the rest of the model. `Cloth.add` goes on the object that is the model (the loader's
  `gltf.scene`) or one above it, with `mesh` naming the mesh or its node. Left out, it takes
  the object's own mesh, or the model's only one.
- A mesh skinned to a skeleton follows its bones; a mesh with no skeleton follows its own
  object (a flag on a pole, a curtain, a `THREE.Mesh` made in code).
- While a cloth lives, a plain mesh stands in for the model's own in the same place in the
  scene, with its name, material and `userData`; `cloth.remove()` puts the model's own back.
  Look the mesh up after `Cloth.add` if the code needs the one that's drawn.
- `[pin]` chooses the held vertices, which stay where the animation puts them. Any of: `bones`
  (vertices those bones move by at least `bone_weight`), `edge` (a side of the mesh: top,
  bottom, left, right, front, back, and `amount`, the share of its size), `color` (a vertex
  colour channel painted 0 held to 1 free). With nothing held the whole cloth falls.
- `reach` keeps free cloth within that many metres of where the animation puts it (0: anywhere),
  growing over `falloff` metres of cloth from the held part. A skirt wants a small reach; a
  cape none.
- It collides with the game's physics bodies (`[collide] world`), and with capsules and
  spheres fitted to the wearer's body when it starts (`[collide] body`): one for each bone
  that moves enough of the body's other meshes. It passes through its wearer's own physics
  body (the character's capsule: the body on the object or above it). Cloth doesn't collide
  with other cloth, and passes through itself unless its file says `[collide] self = true`.
  Only Jolt's cloth meets the game's physics bodies; z3d's solver meets the cloth's own
  shapes alone (see `solver` below). `z3d cloth` says which a cloth does.
- `sim` names a second, coarser mesh of the same model to simulate in the mesh's place. The
  coarse one is hidden while the cloth lives (`cloth.remove()` shows it again as it was);
  `mesh` is drawn riding it, each of its vertices tied to the nearest triangle of the coarse
  mesh. `[pin]` and the step's cost go by the coarse mesh's vertices.
- A cloth file's `sleep_distance` (metres) stops simulating a cloth that is further than that
  from the game's camera: it follows its animation like the rest of its model, and starts
  again at rest when the camera comes within nine tenths of the distance.
- `wind` is one wind for the whole game: `direction` (a `THREE.Vector3`), `speed`, `gusts`,
  `gust_seconds`, `turbulence`, `drift`. Each cloth feels it through its file's `[wind] drag`
  and `lift`, and the same drag makes it trail behind a runner.
- A wearer that jumps far in one step (a teleport, a respawn) takes its cloth along as it
  hangs. `cloth.reset()` puts a cloth back on its animation, at rest.
- `cloth.enabled = false` holds the whole cloth on its animation (a cutscene, a cloth packed
  away); `true` lets it go again.
- `cloth.status` (the object's `ClothStatus` component, which `z3d describe Hero/Model` shows)
  reports `ready`, `error`, `solver` ("jolt", "z3d" or "gpu"), `world` (it meets the game's
  physics bodies), `self_distance` (metres its vertices keep from each other; 0 when it passes
  through itself), `vertices`, `shown_vertices` (of the mesh drawn over a `sim` mesh; 0
  without one), `pinned`, `colliders`, `stretch` (the most any edge is stretched, as a
  share), `mean_stretch`, `speed` (against its wearer), `settled` (still for half a second),
  `asleep` (past its `sleep_distance`) and `inside_body` (vertices inside its body shapes).
- `Cloth.add` doesn't throw: what's wrong with the file, the mesh or the pins is in
  `cloth.status.error` and in the console, and `z3d cloth` shows it.
- Changing a cloth file while the game runs from `z3d run` starts its cloths again with the
  new values within a second.
- `src/z3d/cloth/def.ts` lists the whole file format, with every default.

## Doing common things

1. Start a cloth file (`--kind cape`, `skirt`, `flag` or `curtain`), then put it on a model:
   ```sh
   z3d cloth new cape --kind cape
   ```
   ```ts
   import * as THREE from "three/webgpu";
   import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
   import type { Game } from "../z3d";
   import { Cloth } from "../z3d/cloth";
   import { Physics, character, collider } from "../z3d/physics";

   export async function setup(game: Game) {
     const physics = await Physics.create(game);

     // The player: a character's capsule, with its model under it.
     const hero = new THREE.Object3D();
     hero.name = "Hero";
     hero.position.set(0, 0.9, 0);
     character(hero, { step_height: 0.3 });
     collider(hero, { Capsule: { radius: 0.3, half_length: 0.6 } });
     game.scene.add(hero);

     const gltf = await new GLTFLoader().loadAsync("models/hero.glb");
     const model = gltf.scene;
     model.name = "Model";
     model.position.set(0, -0.9, 0);
     hero.add(model);

     const cape = await Cloth.add(physics, model, { file: "cloth/cape.cloth.toml", mesh: "Cape" });
     return { physics, hero, model, cape };
   }
   ```
   A wrong `mesh` says which names the model has; a wrong bone in `[pin] bones` lists the bones
   that move the mesh.
2. A cape's file. Hold the collar by the bones that move it:
   ```toml
   # public/cloth/cape.cloth.toml
   weight = 0.3        # kilograms a square metre: silk 0.08, cotton 0.2, wool 0.4, leather 0.9
   stretch = 0.005     # how much longer a hanging metre gets under its own weight
   bend = 0.6          # 0 stiff as card ... 1 folds freely
   damping = 0.4       # how fast it stops swinging

   [pin]
   bones = ["Chest"]
   bone_weight = 0.95  # only vertices the chest alone moves: the collar

   [collide]
   world = true
   body = true

   [wind]
   drag = 0.6          # 1 streams out behind a runner, 0.3 barely lifts
   lift = 0.2
   ```
3. A flag or a curtain: `Cloth.add` on the object that has the mesh, held by a side.
   ```ts
   import * as THREE from "three/webgpu";
   import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
   import { Cloth } from "../z3d/cloth";
   import type { Physics } from "../z3d/physics";

   export async function flag(scene: THREE.Scene, physics: Physics) {
     const banner = (await new GLTFLoader().loadAsync("models/flag.glb")).scene;
     banner.name = "Flag";
     banner.position.set(4, 3.9, -3);
     scene.add(banner);
     return Cloth.add(physics, banner, { file: "cloth/flag.cloth.toml" });
   }

   // A curtain made in code: a plane with enough segments to fold, drawn from both sides.
   export async function curtain(scene: THREE.Scene, physics: Physics) {
     const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.4, 24, 28), new THREE.MeshStandardMaterial({ color: 0x8a2030, side: THREE.DoubleSide }));
     sheet.name = "Curtain";
     sheet.position.set(0, 1.4, -2);
     scene.add(sheet);
     return Cloth.add(physics, sheet, { file: "cloth/curtain.cloth.toml" });
   }
   ```
   ```toml
   # public/cloth/flag.cloth.toml
   weight = 0.12
   bend = 0.85
   damping = 0.15

   [pin]
   edge = "left"       # the side at the pole
   amount = 0.03

   [collide]
   world = false
   body = false

   [wind]
   drag = 1.0
   lift = 0.6          # flags flutter with more lift
   ```
4. The wind, in z3d.toml and from code:
   ```toml
   # z3d.toml
   [wind]
   direction = [1, 0, 0.3]   # where it blows to
   speed = 5.0               # metres a second: 2 a breeze, 8 a strong wind, 20 a storm
   gusts = 0.5               # 0 steady ... 1 rising and falling by its whole speed
   ```
   ```ts
   import type { Game } from "../z3d";
   import { wind } from "../z3d/cloth";

   export function storm(game: Game) {
     game.each((time) => {
       wind.speed = 6 + 4 * Math.sin(time.elapsed * 0.2);
     });
   }
   ```
5. Hold, release and reset from code (`hold` and `reset` are actions in `src/main.ts`):
   ```ts
   import type { Game } from "../z3d";
   import { Cloth } from "../z3d/cloth";
   import type { Physics } from "../z3d/physics";

   export function cutscene(game: Game, physics: Physics) {
     game.each(() => {
       if (game.input.justPressed("hold")) for (const cloth of Cloth.all(physics)) cloth.enabled = !cloth.enabled;
       if (game.input.justPressed("reset")) for (const cloth of Cloth.all(physics)) cloth.reset();
     });
   }
   ```
   `Cloth.of(object)` is the cloth on one object; `cloth.remove()` takes it off.
6. Body shapes of your own. `z3d cloth colliders Hero/Model` lists the fitted ones;
   `--write` puts them in the cloth's file as `[[collider]]` tables and sets `body = false`,
   to change by hand:
   ```toml
   # public/cloth/cape.cloth.toml
   [[collider]]
   bone = "Hips"
   shape = "capsule"   # sphere, capsule or box
   radius = 0.14
   length = 0.2        # between the centres of its round ends, along its own Y
   offset = [0, 0.05, 0]
   rotation = [0, 0, 90]
   ```
7. A skirt or a coat tail: `reach = 0.25` and `falloff = 0.4` in `[pin]` keep it near its
   animation, and `[collide] backstop = 0.02` stops it going more than that behind where the
   animation puts it (into the legs), which is cheaper and steadier than leg shapes alone.
8. Cloth that lies on itself (a banner that drops in a heap, a curtain that gathers, a flag
   that wraps round its pole): `self = true` keeps its layers off each other.
   ```toml
   # public/cloth/banner.cloth.toml
   [collide]
   self = true
   # self_distance = 0.03   # metres between its vertices (left out: its triangles' average side)

   [[collider]]             # what it lands on: such a cloth meets only its own shapes
   shape = "box"
   size = [4, 0.1, 4]
   offset = [0, -1.3, 0]    # from the cloth's own object: here just under its lowest edge
   ```
9. A cape for a character whose model has none. It reads the model's skeleton and body, and
   writes a copy of the model with a mesh named "Cape" on the same skeleton (as wide as the
   shoulders, hung off the back) and a cloth file that holds its top row:
   ```sh
   z3d cloth cape --character hero --length 1.2
   z3d cloth cape --character public/models/knight.glb --length 0.9 --width 0.7 --name Cloak --spacing 0.04
   ```
   `--character` is a .glb's path or its name in public/models/. It writes
   `public/models/hero-cape.glb` and `public/cloth/hero-cape.cloth.toml`, and prints the
   `Cloth.add` line; load the new model in the character's place. `--in-place` writes into
   the model's own file instead and keeps the old one as `hero.glb.bak`. `--spacing` is the
   metres between its vertices (0.06: about 170 vertices for 1.2 m; 0.03: about 600). When
   the shoulders can't be told from the bones' names it lists the bones: name two with
   `--left` and `--right`. Lengths are at the model's own size: a character scaled in the
   scene has its cape scaled with it.
10. A detailed cape (a hem, a lining, embroidery) on a coarse simulated one. Model both in
    the same file on the same skeleton, the coarse one a plain sheet in the same place:
    ```ts
    import type * as THREE from "three/webgpu";
    import { Cloth } from "../z3d/cloth";
    import type { Physics } from "../z3d/physics";

    export function cape(physics: Physics, model: THREE.Object3D) {
      return Cloth.add(physics, model, { file: "cloth/cape.cloth.toml", mesh: "Cape", sim: "CapeSim" });
    }
    ```
    `[pin]` goes by the coarse mesh (its bones, its sides, its colours). Two meshes made in
    code work the same way: both under one object, neither skinned.
11. A cloth that sleeps when the camera is far (a row of banners down a long hall):
    ```toml
    # public/cloth/hall-banner.cloth.toml
    sleep_distance = 40.0   # metres from the camera; 0 simulates it always

    [pin]
    edge = "top"
    amount = 0.03
    ```

## Settings and what they trade

- `weight`: heavier cloth swings slower and the wind moves it less.
- `stretch`: lower is stiffer. Under 0.002 it needs more `iterations` to hold.
- `bend`: lower keeps big smooth folds (leather), higher makes many small ones (silk).
- `iterations` (6): more passes stretch less and settle faster; each costs the same again.
- `damping`: higher stops swinging sooner and makes it feel heavier in air.
- `settle` (2.0): how fast slow movement dies away, as cloth's own friction does. At 0 a limp
  cloth can keep turning slowly for ever.
- `thickness`: how far it keeps from what it touches. Too small and fast movement gets
  through a thin shape; too big and it floats above the body.
- `tether`: `"along"` stops it stretching in fast moves; `"none"` is cheaper and stretchier.
- `inherit_motion` (0 to 1): how much of its wearer's movement it's given for free. 0 trails
  fully; 0.5 keeps a long cape from streaming out at a sprint.
- `[wind] drift` in z3d.toml (0.08): the air's faint stirring with no wind. It lets a flag
  droop when the wind drops; at 0 a side-held flag stands out like a board.
- `solver`: what simulates it. `z3d cloth` shows what a cloth got: "on jolt", "on z3d" or
  "on gpu". (Times: Chrome on an M4 Pro.)
  - `"cpu"`: Jolt's own cloth, in the game's physics. It meets the game's physics bodies and
    pushes the ones that move. Its cost grows with the cloth: about 0.2 ms a step for 300
    vertices, 0.7 ms for 1,000, 2 ms for 3,000, 7 ms for 10,000. A cloth that keeps off
    itself runs on z3d's solver on the CPU instead (Jolt's can't do it).
  - `"gpu"`: z3d's solver (Jolt's cloth, ported; the shader a Z3D game runs) on the graphics
    card. A step takes about 0.2 ms of the card's time and 0.1 ms of the page's own, for
    300 vertices and for 10,000 alike. It meets only its own shapes (the fitted ones
    and its `[[collider]]`s, 64 at most): `[collide] world` does nothing, a wall or the
    ground doesn't stop it, and it pushes nothing. It's drawn, and `cloth.status` reads, a
    frame or two behind its simulation. Pressed hard it stretches a few points more than
    Jolt's (18% where Jolt's reads 13%). Two graphics cards don't give the same cloth to the
    millimetre.
  - `"auto"` (the default): `"gpu"` for a cloth of 3,000 vertices or more that loses nothing
    by it (`[collide] world = false`), and for one of 1,000 or more that keeps off itself;
    `"cpu"` for the rest.
  Where the graphics card can't compute (the game draws with WebGL2: a browser without
  WebGPU, or `[web] renderer = "webgl2"`), and in a game z3d starts with no window (`z3d
  playtest` and `z3d check` when `z3d run`'s window isn't open), `"gpu"` runs the same solver
  on the CPU: "on z3d", for about 0.13 ms a step for 300 vertices, 0.5 ms for 1,000, 1.5 ms
  for 3,000, 5 ms for 10,000. `z3d profile` with and without a cloth shows what one takes in
  the game.
- `[collide] self`: the cloth keeps off itself, so its folds and layers lie on each other.
  Only z3d's solver does it: the cloth then runs "on z3d" or "on gpu" whatever `solver`
  says, and no longer meets the game's physics bodies. On the CPU a step costs about twice
  as much (0.23 ms for 300 vertices, 1 ms for 1,000, 3 ms for 3,000, 10 ms for 10,000), on
  the graphics card half as much again (0.26 ms for 1,000, 0.33 ms for 10,000). Each vertex
  goes by the 24 others nearest it, and vertices nearer each other than `self_distance` in
  the mesh itself never push each other.
- `[collide] self_distance`: metres its vertices keep from each other. Left out, its
  triangles' average side (`z3d cloth` prints it): the least that stops a vertex slipping
  between its neighbours. Less lets layers lie closer, and through each other sooner; the
  cloth lies this thick on itself either way, so a finer mesh lies flatter.
- `sim` in `Cloth.add`: the step costs what the coarse mesh costs, whatever is drawn. The
  drawn mesh costs a pass over its vertices each frame (about 0.07 ms for every 1,000, in
  Chrome on an M4 Pro) and being tied to the coarse one once when the cloth starts (20 ms
  for 3,000 vertices over a coarse mesh of 300; 250 ms for 10,000 over 1,000). It folds only
  as finely as the coarse one, and parts of it far from the coarse mesh swing wider than
  they should.
- `sleep_distance`: a sleeping cloth costs only its animation. It wakes at rest, so a short
  distance shows cloth snapping from its animated pose to hanging as the camera nears.

## Inspect and check

- `z3d cloth`: every cloth with its vertices, held vertices, collider shapes, how stretched it
  is, how fast it moves, whether it has settled, vertices inside its body shapes, and the wind.
  It says what simulates each, whether it keeps off itself, what mesh is drawn over a `sim`
  mesh, and "asleep" for one past its `sleep_distance`. `z3d cloth show Hero/Model` for one.
- `z3d cloth draw`, then `z3d shot`: edges, held vertices (red), fitted shapes (green) and the
  file's own (yellow). `z3d cloth hide` stops. Look here first when a cape misbehaves: the red
  vertices are what holds it, the green shapes what it rests on.
- `z3d cloth wind --speed 8 --direction 1,0,0` changes the wind while the game runs;
  `z3d cloth reset Hero/Model`, `z3d cloth hold Hero/Model`, `z3d cloth release Hero/Model`.
- `z3d cloth check` and `z3d check` read every cloth file and say what's wrong with each.
- A playtest:
  ```toml
  # playtests/cape.toml
  [[steps]]
  wind = { speed = 0.0 }
  [[steps]]
  wait = 180
  [[steps]]
  expect_cloth = { address = "Hero/Model", settled = true, max_stretch = 0.08, inside_body = 0 }
  [[steps]]
  press = "W"
  hold = 90
  [[steps]]
  wait = 60
  [[steps]]
  expect_cloth = { address = "Hero/Model", moving = true, max_stretch = 0.15, inside_body = 0 }
  [[steps]]
  shot = "cape-running.png"
  ```
  Good numbers: a hanging cloth under 3% stretched, a running one under 15%, `inside_body` 0.
  A cloth that hangs from one corner (a drooped flag) reads 20% or more at that corner.

## Characters dressed on Zetta 3D (outfits)

A model dressed in Zetta's Outfit tab comes with an outfit config, which `z3d zetta import` puts
in the GLB (scene extras, `zettaOutfit`). Its cloth runs on Zetta's own solver
(`src/z3d/outfit/`, the platform's loader as it is), not on `Cloth.add`, and needs no physics,
no cloth file and **no code**: the model wears its outfit by itself on the tick after it goes
into the scene. Load, add and animate it like any other model:

```ts
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Game } from "../z3d";
import { outfitOf, wornOutfit } from "../z3d/outfit";

export async function setup(game: Game) {
  const gltf = await new GLTFLoader().loadAsync("models/generated/witch.glb");
  game.scene.add(gltf.scene);                 // its outfit is worn from the next tick
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations[0]).play();
  game.each((time) => mixer.update(time.delta));
  // Only when the game needs the outfit itself (null: the model has no cloth to wear):
  const outfit = await wornOutfit(game, gltf.scene);
  // Later, after moving the character by hand (jumps over 0.75 m reset by themselves):
  outfitOf(game, gltf.scene)?.reset();
  void outfit;
}
```

- Don't call `wearOutfit` for an imported model: it's already worn. `wearOutfit(game, root,
  "models/x.glb")` is for a model whose config is only in a sidecar file beside it
  (`x.outfit.json` next to `x.glb`), which the scene can't find by itself.
- Off: `Game.create(canvas, { ..., outfits: false })` for the whole game;
  `model.userData.Outfit = { enabled: false }` before adding it, for one model.
- It steps in the game's late phase (`game.late`): after every `game.each` system, so after
  the game's `mixer.update`, whatever order they were added in.
- Hands and forearms stay outside the cloth: a hand resting on a robe or a skirt presses it in
  rather than going through it. Automatic, nothing to set: the arms are read off the skeleton
  by its bones' names (`hand` or `wrist`; the fingers; `foot` or `ankle`, and `head`, for the
  body's middle). Sleeves, and a closed cloak worn over the arms, are left out of it.
- The cloth lies on the character's real skin, as the pose bends it, and on what's worn under it.
  Automatic, with a choice of how much work that may be: `"full"`; `"light"`, fewer points and
  part of it every second frame; `"off"`, only the outfit's simple shapes round the body, the
  cheapest, where skin shows through now and then; or `"automatic"`, the default: light where the
  game is played with a finger, full elsewhere.
  - The whole game: `Game.create(canvas, { ..., skinContact: "light" })`.
  - One model, before adding it: `model.userData.Outfit = { skin_contact: "off" }` (a crowd in the
    background, say, with the hero on full).
  - While it runs: `outfit.skinContact = "full"`. The cloth is made again, still, on the body, so
    do it in a menu or on a cut rather than in the middle of a move.
- Don't also `Cloth.add` the same garment. Leave the outfit's numbers alone: they're the
  platform's, and the garment moves as it does there.
- A walk played on the spot: set `outfit.travel` (a Vector3, how far the character has really
  moved) so the cloth still trails. `outfit.enabled = false` holds it on the body;
  `outfit.remove()` takes it off.
- `z3d query "Outfit"` finds dressed models; `z3d describe <address>` shows `Outfit` (its file,
  garments and `skin_contact`) and `OutfitStatus` (each cloth part's handles, held and free, and how far its
  free cloth hangs from the body in metres: `swing`, `swing_most`).

## Gotchas

- Cloth needs the game's physics: `await Physics.create(game)` first, and pass it to
  `Cloth.add`. `Cloth.add` is async too (it reads the file): `await` it before
  `game.start()`, or the first frames draw the mesh as the model has it.
- "its file didn't load: ... isn't in public/": `file` is the path under public/
  (`cloth/cape.cloth.toml`), as models are loaded.
- "its model has no mesh named ...": the error lists the names the model does have. A mesh
  merged into the body can't be cloth; it has to be its own mesh in the model.
- The whole cloth falls off: `[pin]` holds nothing. `bone_weight` too high, the wrong bone
  names, or an `edge` on the wrong side. `z3d cloth draw` shows no red vertices.
- A stiff board that doesn't move: everything is held. Lower `amount`, or raise `bone_weight`.
- It goes through the body: `z3d cloth colliders` shows which bones got shapes; a body in one
  mesh with the cloth has none. Raise `thickness`, write `[[collider]]`s, or add `backstop`.
- A wide cape's edge ends up tucked between an arm and the body after a hard turn or a run
  with swinging arms (`z3d cloth` reads 10% or more stretched once it has settled, on a few
  edges): the arm's shape holds it there. Keep the cape shoulder-wide (what `z3d cloth cape`
  makes without `--width`), give `[pin]` a `reach`, or write the shapes out (`--write`) and
  drop the forearms' and hands'.
- It falls through the floor or a wall: `z3d cloth` reads "it doesn't meet the game's
  physics bodies". Its file has `world = false`, `solver = "gpu"` or `self = true`. Change
  those, or give it `[[collider]]`s where it should rest. If it reads "it meets the game's
  physics bodies too", the floor has no collider.
- `z3d cloth` reads "on z3d" where the file says `solver = "gpu"`: the game draws with WebGL2
  (`z3d check` and `z3d profile` say what it draws with), or z3d started it with no window.
  If the console says "Cloth can't run on the graphics card here", the card refused the
  shader, and the line says why.
- A playtest passes and the game on screen differs: with no window open the playtest ran a
  `"gpu"` cloth on the CPU. The two agree to a few centimetres, not exactly (a cape in
  mid-jump reads 3.3% stretched on the CPU and 4.9% on the graphics card). Run the playtest
  while `z3d run`'s window is open to test the cloth as it is on screen.
- A cloth on the graphics card ignores some of its shapes: it takes the first 64, and the
  console says so. Write fewer `[[collider]]`s, or use `solver = "cpu"`.
- Layers still pass through each other with `self = true`: a `self_distance` under the
  triangles' average side lets vertices slip between their neighbours. Leave it out.
- A cloth hangs hooked on a `[[collider]]`, stretched far where it crosses it (`z3d cloth`
  reads 60% or so): it started with the shape through it, and each side is pushed out its
  own way. Move the shape clear of where the cloth starts.
- `sim`: "its `mesh` and its `sim` are on different skeletons" (or one follows a skeleton and
  the other doesn't): skin both to the same armature, or neither. The coarse mesh must be
  its own mesh in the model, like the drawn one. Code that looks the coarse mesh up finds it
  with `visible = false` while the cloth lives; `cloth.remove()` shows it again as it was.
- `z3d cloth cape` says the model "already has a mesh named ...": give the new one another
  `--name`, or start from the model without it (the `.glb.bak` an `--in-place` run kept).
- A one-sided material shows the cloth from one side only: give the cloth's material
  `side: THREE.DoubleSide`.
- It stretches like rubber in fast moves: lower `stretch`, raise `iterations`, keep `tether`.
- It streams straight out behind a walking character: lower `[wind] drag`, or raise `weight`.
- A wearer that turns right round in a few frames wraps its cape round its own body for a
  moment: `stretch` reads several hundred percent for some ten steps, then it hangs free
  again by itself. It is the same on every solver. In a playtest, check `max_stretch` after
  such a turn, not during it.
- A finer cloth stretches more at its corners in wind with the same `iterations` (a cape of
  37 rows read 27 to 39% in a gusty 5 m/s wind at 6, and 21% at 12; one of 19 rows read 16%
  at 6). `z3d cloth cape` writes more `iterations` into the file of a finer cape.
- Moving the wearer by hand over a short distance drags the cloth through the air; call
  `cloth.reset()` after placing a character if it should start at rest.
- Cloth runs at the physics rate; between steps its free end is drawn where the last step
  left it, carried along with its wearer.
