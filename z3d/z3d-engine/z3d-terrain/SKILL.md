---
name: z3d-terrain
description: Terrain in z3d games - big landscapes from heightmap regions (a port of Terrain3D), made with z3d terrain new, generated from a recipe (noise, islands, mountains, rivers, roads, craters, terraces, erosion, texturing rules, scattered grass and rocks), seen from above with z3d terrain map, sculpted and painted live in the running game with brushes (raise, lower, smooth, flatten, slope, textures, colour, wetness, holes, navigation), undone and saved; ground textures and brushes from the terrain pack; collision, navigation, TerrainHeight and GroundSnap for gameplay; performance. Use for landscapes, open worlds, hills, islands, roads and rivers, caves and holes in the ground, or anything standing on the ground.
---

# Terrain

A `[terrain]` table in z3d.toml builds the engine's terrain into the game: landscapes made of
square **regions** of heightmap, drawn as a clipmap (detailed near the camera, coarse far
away), textured by a control map, with holes, navigation marks, colour and wetness. It's a port
of Terrain3D's core; `z3d terrain` is its editor, as commands. A terrain is a folder,
`assets/terrain/<name>/`, put in a scene with `Terrain { source: "terrain/<name>" }`.

## Files

- `assets/terrain/<name>/terrain.toml`: region size, vertex spacing, the region list, `[mesh]`,
  `[material]` (the autoshader, world background, debug views), `[[textures]]`, `[collision]`,
  `[[meshes]]` (instanced grass and rocks). `z3d docs terrain` lists every setting.
- `assets/terrain/<name>/recipe.toml`: how `z3d terrain generate` makes the land.
- Per region (`_00_00`, `-01_02`: its location): `.height.r32`, `.control.u32`, `.color.png`,
  `.instances.bin`. Written by z3d; don't edit them by hand. terrain.toml's `[files]` lists which
  of them each region has (a colour map that's all default and empty instances get no file);
  z3d keeps it up to date.
- `assets/packs/terrain/`: the terrain pack's ground textures, rock and tunnel models, brushes
  and a demo landscape with its scene (`z3d pack add terrain`; its z3d-pack-terrain skill).
- `src/lib.rs`: `use z3d_engine::terrain::{GroundSnap, Terrain, TerrainHeight};` (not in the
  prelude; only there while z3d.toml has `[terrain]`).

## How it works

- Regions are `region_size` pixels square (64-2048, default 256), one pixel a vertex,
  `vertex_spacing` metres apart (default 1). Region (0, 0)'s corner is at the world origin; up
  to 32 × 32 regions, -16 to 15 each way. Places are world X and Z in metres; +Y is up.
- The control map gives each vertex a base texture, an overlay texture and the blend between
  them, a UV angle and scale, and three flags: hole, navigation, autoshader. Where the
  autoshader is on, the material picks textures itself: `auto_base_texture` on slopes,
  `auto_overlay_texture` on flat ground (`[material] auto_slope`, `auto_height_reduction`).
- Without `[[textures]]`, z3d draws its own four: 0 rock, 1 grass, 2 dirt, 3 snow.
- The game reloads the terrain when its files change, so `z3d terrain generate` shows in a
  running game at once. Live edits change only the running game until `z3d terrain save`.
- Collision (with a `[physics]` engine) and the navmesh are built from the same data and follow
  every change, live edits included: they rebuild once edits pause for `[collision]
  rebuild_delay` (0.25 s), skipping pieces that didn't change.

## Doing common things

1. Add a terrain: `z3d terrain new island --size 1024` makes `assets/terrain/island/` (flat
   regions covering 1024 m around the origin and a starter `recipe.toml`), adds `[terrain]` to
   z3d.toml and prints the scene line:
   ```bsn
   #Ground
   Terrain { source: "terrain/island" }
   --
   #Sun
   DirectionalLight { illuminance: 12000.0, shadow_maps_enabled: true }
   Transform::from_xyz(0.0, 10.0, 0.0).looking_at(Vec3::new(-0.6, -1.0, -0.4), Vec3::Y)
   ```
   `--region-size 512` for bigger worlds (fewer regions), `--spacing 2` for coarser, cheaper
   ground.
2. The recipe workflow: write `recipe.toml`, then `z3d terrain generate island`, look at it with
   `z3d terrain map height` and `z3d terrain map texture` (pictures from above, with the
   coordinates of their corners), then in the game with `z3d shot`; change the recipe and
   generate again. The same recipe and seed always give the same land; `z3d terrain generate
   island --seed 5` tries another. Layers apply in order, each to what the ones before made:
   ```toml
   # assets/terrain/island/recipe.toml
   seed = 7
   size = 1024            # metres across (or [width, depth]), centred on `center`
   center = [0.0, 0.0]
   base_height = 4.0

   [[layers]]
   type = "noise"         # kind: fbm (hills), ridged (crests), billow (bumps), value
   kind = "fbm"
   scale = 300.0          # metres across the biggest features
   height = 40.0          # the noise spans 0 to this (low = 0.0 moves the bottom)
   octaves = 6
   warp = 40.0            # bends the pattern, metres
   blend = "add"          # add, subtract, max, min, multiply, replace

   [[layers]]
   type = "mountain"
   at = [200.0, -150.0]
   radius = 150.0
   height = 120.0
   roughness = 0.6        # 0 a smooth cone, 1 all ridges

   [[layers]]
   type = "island"        # falls to `floor` beyond `radius`, over `falloff`, wandering coast
   radius = 450.0
   falloff = 120.0
   floor = -12.0

   [[layers]]
   type = "crater"
   at = [-200.0, 180.0]
   radius = 30.0
   depth = 10.0           # rim = 3.0, rim_width = 12.0

   [[layers]]
   type = "terraces"      # steps every `step` m; sharpness 0 smooth to 1 hard
   step = 4.0
   sharpness = 0.6
   range = [8.0, 26.0]

   [[layers]]
   type = "plateau"       # presses down everything above `height` (or near `at`)
   height = 90.0
   strength = 0.8

   [[layers]]
   type = "flatten"       # a flat site, painted
   at = [60.0, 80.0]
   radius = 35.0
   falloff = 25.0
   texture = 2

   [[layers]]
   type = "river"         # source to mouth: the bed only runs downhill, and only cuts
   points = [[120.0, -120.0], [20.0, 0.0], [-30.0, 160.0], [60.0, 500.0]]
   width = 10.0
   depth = 3.5
   banks = 12.0
   texture = 2            # bank_texture = 1

   [[layers]]
   type = "path"          # levelled to a smoothed height along it, cut, painted
   points = [[-350.0, 60.0], [-150.0, 40.0], [60.0, 80.0]]
   width = 5.0
   falloff = 5.0
   smooth = 40.0          # metres averaged along it: more is gentler
   texture = 2

   [[layers]]
   type = "erosion"       # hydraulic (raindrops cut gullies) or thermal (cliffs crumble)
   kind = "hydraulic"
   strength = 0.5

   [[layers]]
   type = "hole"          # a cave's mouth or a well: no ground within radius (drawn,
   at = [-60.0, 30.0]     # collision and navmesh); put a mesh there
   radius = 3.0

   [[textures]]           # rules in order; later ones paint over earlier ones
   texture = 1            # grass on gentle ground
   slope = [0.0, 28.0]

   [[textures]]
   texture = 2            # dirt patches
   slope = [0.0, 20.0]
   noise = { scale = 30.0, threshold = 0.72 }

   [[textures]]
   texture = 0            # rock on steep ground
   slope = [30.0, 90.0]

   [[textures]]
   texture = 3            # snow up high, fading in over 6 m
   height = [110.0, 1000.0]
   softness = 6.0

   [[scatter]]            # the instancer's rules, for a mesh in terrain.toml's [[meshes]]
   mesh = "grass"
   density = 0.4
   slope_range = [0.0, 25.0]
   height_range = [3.0, 60.0]
   textures = [1]

   [[scatter]]
   mesh = "rock"
   density = 0.004
   slope_range = [10.0, 50.0]
   scale = [0.6, 1.8]
   ```
   Where no texturing rule paints, the autoshader stays on (`auto = true` in a rule turns it
   back on there). Scatter rules are applied by the engine's instancer in the game (z3d starts it
   in the background if it isn't running) and saved; `--no-scatter` leaves them. Generating
   replaces the land and paint of every region in `size`, and removes regions outside it:
   live sculpting since is lost, so put lasting changes in the recipe, or sculpt last.
3. Sculpt and paint live (in the running game, started in the background if needed). Every
   brush command takes a place `x,z`, more places with `--to x,z` to stroke through them,
   `--size` (metres across), `--strength`, `--falloff` (0 hard edge to 1 soft), `--brush`,
   `--slope min,max` (only ground at those slopes), `--gamma`, `--angle`, `--spin`, `--jitter`
   and `--repeat` (dabs at each place):
   ```bash
   z3d terrain raise 40,60 --size 30 --strength 3
   z3d terrain lower -20,10 --size 12 --repeat 4
   z3d terrain smooth 40,60 --size 40
   z3d terrain flatten 60,80 --size 50 --falloff 0.3
   z3d terrain height 0,0 --height 12 --size 20
   z3d terrain slope 60,80 --to 120,40 --size 8
   z3d terrain paint 60,80 --texture 2 --size 20
   z3d terrain paint 100,-40 --texture 0 --mode spray --slope 35,90 --size 60
   z3d terrain color 10,10 --color 0.55,0.5,0.4 --size 25 --strength 0.5
   z3d terrain wetness 20,140 --size 15 --to 40,180
   z3d terrain hole -60,30 --size 6
   z3d terrain nav 60,80 --size 80
   z3d terrain auto 0,0 --size 30
   z3d terrain instances 60,80 --mesh grass --size 20 --density 0.5
   z3d terrain instances 60,80 --erase --size 20
   z3d terrain undo
   z3d terrain save
   ```
   Raise and lower move `--strength` metres at the brush's middle (default 1); the others go
   that far towards their target (0-1). Paint modes: `replace` (the texture alone), `spray` (blend
   it in), `erase` (blend it out), `smooth`. `--erase` takes colour, wetness, holes,
   navigation, the autoshader and instances away again. Sculpting past the edge adds regions
   (`--no-new-regions` stops it). The last 10 edits undo (`z3d terrain redo`).
4. Brushes: `circle` and `square` are built in. `z3d pack add terrain` adds Terrain3D's brush
   pictures to `assets/packs/terrain/brushes/` (`--brush hill1`, `mountain2`, `peak1`, `stones`,
   `terrain3`, ...: `z3d terrain` lists them); PNGs in `assets/brushes/` are brushes too, by name.
5. Textures from the pack, in terrain.toml:
   ```toml
   # assets/terrain/island/terrain.toml (beside the regions z3d writes)
   [[textures]]
   name = "grass"
   albedo = "packs/terrain/textures/ground037_alb_ht.png"
   normal = "packs/terrain/textures/ground037_nrm_rgh.png"
   uv_scale = 0.1

   [[textures]]
   name = "rock"
   albedo = "packs/terrain/textures/rock023_alb_ht.png"
   normal = "packs/terrain/textures/rock023_nrm_rgh.png"
   ```
   Texture ids are their order here (grass 0, rock 1), so set `auto_base_texture = 1` and
   `auto_overlay_texture = 0` under `[material]`, and use these ids in recipes and brushes.
   The pack has ten ground types (grass, dry grass, dirt, mud, sand, gravel, forest floor, snow,
   two rocks: its z3d-pack-terrain skill lists the files). A texture of your own from any PBR
   set (ambientCG, Poly Haven, your own) writes `<name>_alb_ht.png` and `<name>_nrm_rgh.png`
   (`--normal-dx` for DirectX normals, `--smoothness` for gloss maps; every texture in a
   terrain must be the same size):
   ```bash
   z3d terrain pack-texture --albedo color.png --height height.png --normal normal_gl.png --roughness rough.png --size 1024 --out assets/terrain/textures/moss
   ```
6. Holes for caves and tunnels: `z3d terrain hole` (or a recipe's `hole` layer, which lasts
   through generating) removes the ground's triangles around each pixel in it (drawn, collision
   and navmesh alike); put a cave mesh there and rocks round the opening to hide the seams. The
   terrain pack's demo has a tunnel through a cliff done this way.
7. Navigation: with `[navigation]` in z3d.toml the navmesh is baked from the terrain's own
   triangles (no physics needed). Once anything is painted with `z3d terrain nav`, only painted
   ground is walkable; holes never are. Then `z3d nav draw` and `z3d shot` to see it.
8. Collision: with a `[physics]` engine, `[collision]` in terrain.toml: `mode = "full"`
   (default, every region), `"dynamic"` (only within `radius` vertices of the target, in
   pieces of `shape_size`; for big worlds) or `"off"`; `member_of`, `collides_with`, `friction`,
   `restitution`, `rebuild_delay`. The pieces carry `TerrainCollider`.
9. Gameplay height queries, and keeping things on the ground:
   ```rust
   fn plant_trees(ground: TerrainHeight, mut trees: Query<&mut Transform, Added<Tree>>) {
       for mut t in &mut trees {
           if let Some(h) = ground.height(t.translation) {
               t.translation.y = h;
           }
       }
   }
   ```
   `TerrainHeight` also has `normal`, `ground` and `is_hole`. `GroundSnap { offset: 0.9 }` on an
   entity keeps it on the ground every frame (`only_up: true` lets it jump and fall; `align:
   true` tilts it with the slope); for entities moved by their `Transform`, not physics bodies.

## Inspect and check

- `z3d terrain`: the running game's terrain: regions (and which are unsaved), bounds, height
  range, textures, painted pixels, holes, instances per mesh, undo depth, brushes.
- `z3d terrain at 40,60`: one point: height, slope, the texture that shows (the autoshader's
  pick worked out), colour, roughness, hole and navigation.
- `z3d terrain info`, `z3d terrain map height` (or `slope`, `control`, `texture`): the files,
  no game needed.
  Maps are one pixel a vertex (up to `--size` pixels), -Z up, region edges as dark lines,
  the origin a pink cross; the command prints the corners' coordinates. Save live edits first.
- `z3d shot --from 300,200,600 --at 0,20,0` for the game's view; `[material] debug_view =
  "heightmap"` (or `control_texture`, `autoshader`, `colormap`) shows the maps on the terrain.
- `z3d terrain import height.r16 --scale 400 --offset -20` and `z3d terrain export out.r32` move
  heightmaps between tools (`.r32` is metres; `.r16`, `.raw` and 16-bit `.png` are 0-1 times
  `--scale`).

## Performance

- Cost is mostly pixels on screen and `[mesh] lods`/`size`, not world size: the clipmap draws
  the same number of vertices anywhere. Regions cost memory: each 256 region is about 0.75 MB,
  a 1024 region 12 MB.
- Use `vertex_spacing` 2 or more for distant or huge land, and fewer, bigger regions.
- `[collision] mode = "dynamic"` for big worlds; `full` builds every region.
- Instances: keep grass density modest (0.3-1 per square metre) with short `lod_ranges`.
- Live edits re-upload the maps: fine for editing, not for every frame of a game.

## Pitfalls

- A normalised heightmap (0-1) imported with `--scale 1` is flat (under 2 m): use `--scale`.
- Brush places are X and Z, not X and Y: `x,y,z` is only for a slope's ends, to give heights.
- `z3d terrain generate` overwrites live edits and paint in its area; `z3d terrain save` before
  generating doesn't keep them either. Saved files reload in the running game.
- Texture ids past the textures there are draw as the last one; check `z3d terrain`'s list.
- Painting navigation anywhere makes everything unpainted unwalkable.
- Outside the regions the material draws a flat background at `[material] ground_level` (0):
  an island whose sea floor is lower shows a step at the edge. Set `ground_level` to the
  island's `floor`, or `world_background = "none"`.
- `z3d terrain map` shows the files: unsaved live edits aren't in it.
