---
name: z3d-cloth
description: Cloth in z3d 3D games - .cloth.toml files, the Cloth component on a model's mesh, pin rules (bones, an edge, vertex colours), colliders fitted to the wearer's body, cloth that keeps off itself, a detailed mesh riding a coarser simulated one, the Wind, the cpu and gpu solvers, sleeping far from the camera, ResetCloth, ClothStatus readouts, z3d cloth (and z3d cloth cape, which gives a character's model a cape), the cloth playtest steps, and characters dressed on Zetta 3D (their outfit inside the GLB, run by Zetta's own cloth solver with nothing to set up). Use for capes, cloaks, skirts, coat tails, scarves, hair ribbons, flags, banners, curtains, anything that should hang, swing, trail behind a runner or blow in the wind.
---

# Cloth

A `Cloth` component turns a mesh into simulated cloth. A cloth file (`.cloth.toml` in assets/)
says how the cloth behaves and which of its vertices are held; the rest fall, swing with their
wearer, feel the wind, and collide with the game's physics bodies and with shapes fitted to the
wearer's body. It's simulated at the physics step, by the physics engine's own cloth (Jolt)
or by z3d's solver on the CPU or the graphics card: the file's `solver` chooses.

## Files

- `z3d.toml`: `[cloth]` (builds cloth in) and `[wind]`. `z3d cloth new <name>` adds `[cloth]`.
- `assets/cloth/<name>.cloth.toml`: one kind of cloth. Several meshes can share a file.
- Scene files: `Cloth { file: "cloth/<name>.cloth.toml", mesh: "Cape" }`.
- `assets/models/<model>-cape.glb`: a model `z3d cloth cape` gave a cape.
- `src/lib.rs`: `Cloth`, `ClothStatus`, `ResetCloth` and `Wind` are in the prelude.
- `playtests/*.toml`: `wind`, `cloth` and `expect_cloth` steps.

## How it works

- The cloth's mesh is part of the model: a separate mesh (a glTF node of its own, named "Cape" say), with
  enough vertices to fold (a cape: 15 by 20 or more) and skinned to the body's bones like the
  rest of the model. `Cloth` goes on the entity that has the model (the one with the
  `Animator` or the `WorldAssetRoot`), with `mesh` naming the mesh or its node. Left empty, it
  takes the entity's own mesh, or the model's only one.
- A mesh skinned to a skeleton follows its bones; a mesh with no skeleton follows its own
  entity (a flag on a pole, a curtain).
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
  body (the character's capsule). Cloth doesn't collide with other cloth, and with itself
  only when its file says `[collide] self = true`.
  Only Jolt's cloth meets the game's physics bodies; z3d's solver meets the cloth's own
  shapes alone (see `solver` below). `z3d cloth` says which a cloth does.
- `Cloth.sim` names a second, coarser mesh of the same model to simulate in the mesh's place.
  The coarse one isn't drawn; `mesh` is drawn riding it, each of its vertices tied to the
  nearest triangle of the coarse mesh. The cost goes by the coarse mesh's vertices.
- A cloth file's `sleep_distance` (metres) stops simulating a cloth that is further than that
  from every camera: it follows its animation like the rest of its model, and starts again at
  rest when a camera comes within nine tenths of the distance.
- `Wind` is one wind for the whole game: `direction`, `speed`, `gusts`, `gust_seconds`,
  `turbulence`, `drift`. Each cloth feels it through its file's `[wind] drag` and `lift`, and
  the same drag makes it trail behind a runner.
- A wearer that jumps far in one step (a teleport, a respawn) takes its cloth along as it
  hangs. `ResetCloth` puts a cloth back on its animation, at rest.
- `Cloth.enabled = false` holds the whole cloth on its animation (a cutscene, a cloth packed
  away); `true` lets it go again.
- `ClothStatus` reports `ready`, `error`, `solver` ("jolt", "z3d" or "gpu"), `world` (it
  meets the game's physics bodies), `vertices`, `pinned`, `colliders`, `stretch` (the most
  any edge is stretched, as a share), `mean_stretch`, `speed` (against its wearer), `settled`
  (still for half a second), `inside_body` (vertices inside its body shapes),
  `shown_vertices` (of the mesh drawn over a `sim` mesh; 0 without one), `self_distance`
  (metres it keeps from itself; 0 when it doesn't) and `asleep`.
- Changing a cloth file while the game runs starts its cloths again with the new values.
- `z3d docs cloth` lists every type and the whole file format.

## Doing common things

1. Start a cloth file (`--kind cape`, `skirt`, `flag` or `curtain`), then put it in a scene:
   ```sh
   z3d cloth new cape --kind cape
   ```
   ```bsn
   #Hero
   CharacterController { step_height: 0.3 }
   Collider::Capsule { radius: 0.3, half_length: 0.6 }
   Transform::from_xyz(0.0, 0.9, 0.0)
   Children [
       #Model
       Animator { file: "animations/hero.anim.toml" }
       Cloth { file: "cloth/cape.cloth.toml", mesh: "Cape" }
       Transform::from_xyz(0.0, -0.9, 0.0)
   ]
   ```
   `z3d model assets/models/hero.glb` lists a model's meshes and bones.
2. A cape's file. Hold the collar by the bones that move it:
   ```toml
   # assets/cloth/cape.cloth.toml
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
3. A flag or a curtain: `Cloth` on the entity that has the mesh, held by a side.
   ```bsn
   #Flag
   WorldAssetRoot("models/flag.glb#Scene0")
   Cloth { file: "cloth/flag.cloth.toml" }
   Transform::from_xyz(4.0, 3.9, -3.0)
   ```
   ```toml
   # assets/cloth/flag.cloth.toml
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
   [cloth]
   [wind]
   direction = [1, 0, 0.3]   # where it blows to
   speed = 5.0               # metres a second: 2 a breeze, 8 a strong wind, 20 a storm
   gusts = 0.5               # 0 steady ... 1 rising and falling by its whole speed
   ```
   ```rust
   fn storm(mut wind: ResMut<Wind>, time: Res<Time>) {
       wind.speed = 6.0 + 4.0 * (time.elapsed_secs() * 0.2).sin();
   }
   ```
5. Hold, release and reset from code:
   ```rust
   fn cutscene(mut cloths: Query<&mut Cloth>, mut commands: Commands, heroes: Query<Entity, With<Cloth>>, keys: Res<ButtonInput<KeyCode>>) {
       if keys.just_pressed(KeyCode::KeyH) {
           for mut cloth in &mut cloths {
               cloth.enabled = !cloth.enabled;
           }
       }
       if keys.just_pressed(KeyCode::KeyR) {
           for entity in &heroes {
               commands.trigger(ResetCloth { entity });
           }
       }
   }
   ```
6. Body shapes of your own. `z3d cloth colliders Hero/Model` lists the fitted ones;
   `--write` puts them in the cloth's file as `[[collider]]` tables and sets `body = false`,
   to change by hand:
   ```toml
   # assets/cloth/cape.cloth.toml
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
8. A cape for a character whose model has none. It reads the model's skeleton and body, and
   writes a copy of the model with a mesh named "Cape" on the same skeleton (as wide as the
   shoulders, hung 3 cm off the back) and a cloth file that holds its top row:
   ```sh
   z3d cloth cape --character hero --length 1.2
   z3d cloth cape --character assets/models/knight.glb --length 0.9 --width 0.7 --name Cloak --spacing 0.04
   ```
   `--character` is a .glb's path or its name among the game's assets. It writes
   `assets/models/hero-cape.glb` and `assets/cloth/hero-cape.cloth.toml`, and prints the
   `Cloth` line for the scene; point the character at the new model (its `Animator` file's
   `model`, or its `WorldAssetRoot`). `--in-place` writes into the model's own file instead
   and keeps the old one as `hero.glb.bak`. `--spacing` is the metres between its vertices
   (0.06: about 170 vertices for 1.2 m; 0.03: about 600). When the shoulders can't be told
   from the bones' names it lists the bones: name two with `--left` and `--right`. Lengths
   are at the model's own size: a character a scene scales has its cape scaled with it.
9. A detailed cape (a hem, a lining, embroidery) on a coarse simulated one. Model both in the
   same file on the same skeleton, the coarse one a plain sheet in the same place:
   ```bsn
   #Model
   Animator { file: "animations/hero.anim.toml" }
   Cloth { file: "cloth/cape.cloth.toml", mesh: "Cape", sim: "CapeSim" }
   ```
   `[pin]` goes by the coarse mesh (its bones, its edges, its colours).
10. A cloth that keeps off itself (a long cloak that folds over itself, a curtain bunched
    up), and one that sleeps when far away:
    ```toml
    # assets/cloth/cloak.cloth.toml
    sleep_distance = 40.0   # metres from the camera; 0 simulates it always

    [pin]
    bones = ["Chest"]

    [collide]
    body = true
    self = true             # its vertices push each other apart
    # self_distance = 0.03  # metres they keep; default: the mean side of its triangles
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
  "on gpu".
  - `"cpu"`: in a game on Jolt, Jolt's own cloth. It meets the game's physics bodies and
    pushes the ones that move. Its cost grows with the cloth: about 0.05 ms a step for 300
    vertices, 0.6 ms for 3,000, 2 ms for 10,000 (on an M4 Pro). In a game on PhysX or with
    no physics, z3d's solver on the CPU, with the limits of `"gpu"` and the same cost.
  - `"gpu"`: z3d's solver (Jolt's cloth, ported) on the graphics card. A step costs about
    0.2 ms for 300 vertices and for 10,000 alike, so it's the faster from about 1,000
    vertices. It meets only its own shapes (the fitted ones and its `[[collider]]`s, 64 at
    most): `[collide] world` does nothing, a wall or the ground doesn't stop it, and it
    pushes nothing. It's drawn, and `ClothStatus` reads, a frame or two behind its
    simulation. Pressed hard it stretches a few points more than Jolt's (20% where Jolt's
    reads 16%). Two graphics cards don't give the same cloth to the millimetre.
  - `"auto"` (the default): `"gpu"` for a cloth of 3,000 vertices or more that loses nothing
    by it (`[collide] world = false`, or a game that isn't on Jolt); `"cpu"` for the rest.
  Where the graphics card can't compute (a web export on WebGL2), and in runs with no window
  (`z3d playtest`, `z3d run --headless`), `"gpu"` runs the same solver on the CPU: "on z3d".
- `[collide] self`: the cloth keeps off itself. Only z3d's solver does it, so such a cloth
  is never on Jolt and doesn't meet the game's physics bodies (give it `[[collider]]`s for a
  floor it should lie on). It costs about 2.5 times the step on the CPU (1,000 vertices:
  0.5 ms instead of 0.2) and 1.5 times on the graphics card (0.27 ms instead of 0.18), and
  `"auto"` puts it on the graphics card from 1,000 vertices. Each vertex keeps off the 24
  nearest others; two that are nearer than `self_distance` in the mesh itself never push each
  other; folded cloth lies `self_distance` thick, not flat.
- `self_distance`: smaller lets folds lie closer and lets fast cloth slip through itself;
  larger is safer and puffier. Under the mesh's own spacing, vertices pass between each other.
- `sim` on the component: the step costs what the coarse mesh costs, whatever is drawn; the
  drawn mesh costs a pass over its vertices each frame. The drawn mesh folds only as finely
  as the coarse one, and parts of it far from the coarse mesh swing wider than they should.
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

A model dressed in Zetta's Outfit tab comes with an outfit config. `z3d zetta import` finds it
(saved with the model in the library, beside a local GLB, or given with `--outfit <file>`),
measures it for the model as it's placed, and puts it inside the GLB (its scene's extras,
`zettaOutfit`). Every 3D game then runs its garments' cloth on Zetta's own solver (`outfit` in
the engine, the platform's loader ported), as soon as the model is spawned however it's spawned:
no `Cloth`, no cloth file, no `[cloth]` table, no physics.

```text
#Witch
Animator { file: "animations/witch.anim.toml" }   // or WorldAssetRoot("models/generated/witch.glb#Scene0")
```

- A GLB without the outfit inside: `Outfit { file: "models/witch.outfit.json" }` on the entity
  above the model gives it one. `Outfit { enabled: false }` leaves the garments as their GLB
  skins them.
- It steps every frame after the animation has posed the body (PostUpdate, after transforms):
  a few hundred handles per garment, the solids from the outfit's hulls and capsules on the
  bones, the garment's mesh redrawn on the triangles of its handles. Jumps over 0.75 m start
  the cloth again by themselves.
- Hands and forearms stay outside the cloth: a hand resting on a robe or a skirt presses it in
  rather than going through it. Automatic, nothing to set: the arms are read off the skeleton
  by its bones' names (`hand` or `wrist`; the fingers; `foot` or `ankle`, and `head`, for the
  body's middle). Sleeves, and a closed cloak worn over the arms, are left out of it.
- The cloth lies on the character's real skin, as the pose bends it, and on what's worn under it.
  Automatic, with a choice of how much work that may be (`SkinContact`): `Full`; `Light`, fewer
  points and part of it every second frame; `Off`, only the outfit's simple shapes round the body,
  the cheapest, where skin shows through now and then; or `Automatic`, the default: light on a
  phone or a tablet, full elsewhere.
  - The whole game: `app.insert_resource(SkinContact::Light)`.
  - One character: `Outfit { skin_contact: SkinContact::Off }` on the entity above the model (a
    crowd in the background, say, with the hero on full).
  - Either can change while the game runs. The cloth is made again, still, on the body, so do it
    in a menu or on a cut rather than in the middle of a move.
- Don't also put `Cloth` on the same garment. Leave the outfit's numbers alone: they're the
  platform's, and the garment moves as it does there.
- `z3d query "OutfitStatus"` finds dressed models: `state` ("running", "off" when nothing is
  free cloth, "failed" with `error`), garments, meshes, handles and held, vertices tied to the
  handles' triangles, solids, `metre` (scene units in a metre), `skin_contact` (what `Automatic`
  came to) and `skin` (the points the skin is known by; 0 when it's off).

## Gotchas

- Without `[cloth]` in z3d.toml scenes don't know `Cloth` at all: `z3d cloth new` adds the
  table. Cloth runs in any 3D game; one that should rest on the ground, on walls or on
  moving bodies needs Jolt (`[physics] engine = "jolt"`, the default) and `solver = "cpu"`
  or `"auto"`.
- It falls through the floor or a wall: `z3d cloth` reads "it doesn't meet the game's
  physics bodies". Its file has `world = false` or `solver = "gpu"`, or the game isn't on
  Jolt. Change those, or give it `[[collider]]`s where it should rest.
- A playtest passes and the game on screen differs: with `solver = "gpu"` the playtest ran
  the solver on the CPU. The two agree to a few centimetres, not exactly.
- "its model has no mesh named ...": the error lists the names the model does have. A mesh
  merged into the body can't be cloth; it has to be its own mesh in the model.
- The whole cloth falls off: `[pin]` holds nothing. `bone_weight` too high, the wrong bone
  names, or an `edge` on the wrong side. `z3d cloth draw` shows no red vertices.
- A stiff board that doesn't move: everything is held. Lower `amount`, or raise `bone_weight`.
- It goes through the body: `z3d cloth colliders` shows which bones got shapes; a body in one
  mesh with the cloth has none. Raise `thickness`, write `[[collider]]`s, or add `backstop`.
- It stretches like rubber in fast moves: lower `stretch`, raise `iterations`, keep `tether`.
- It streams straight out behind a walking character: lower `[wind] drag`, or raise `weight`.
- A wearer that turns right round in a few frames wraps its cape round its own body for a
  moment: `stretch` reads several hundred percent for some ten steps, then it hangs free
  again by itself. It is the same on every solver. In a playtest, check `max_stretch` after
  such a turn, not during it.
- A finer cloth stretches more at its corners in wind with the same `iterations` (a cape of
  37 rows read 27 to 39% in a gusty 5 m/s wind at 6, and 21% at 12; one of 19 rows read 16%
  at 6). `z3d cloth cape` writes more `iterations` into the file of a finer cape.
- Moving the wearer by hand over a short distance drags the cloth through the air; trigger
  `ResetCloth` after placing a character if it should start at rest.
- Cloth runs at the physics rate; between steps its free end is drawn where the last step
  left it, carried along with its wearer.
- A cape wider than the shoulders catches swinging arms in a run and tucks under them:
  keep it shoulder-wide (what `z3d cloth cape` makes without `--width`).
- `sim`: "its `mesh` and its `sim` are on different skeletons" (or one has a skeleton and the
  other none): skin both to the same armature, or neither. The coarse mesh must be its own
  mesh in the model, like the drawn one.
- With `[collide] self = true` it falls through the floor in a game on Jolt: such a cloth is
  on z3d's solver, which doesn't meet the game's bodies. See `[collide] self` above.
- `z3d cloth cape` says the model "already has a mesh named ...": give the new one another
  `--name`, or start from the model without it (the `.glb.bak` an `--in-place` run kept).
