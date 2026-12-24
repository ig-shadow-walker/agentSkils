---
name: z3d-threejs-terrain
description: Big landscapes in a three.js game made with z3d - z3d's terrain (src/z3d/terrain, a port of Terrain3D and of the Z3D engine's terrain) loading the same terrain files as Z3D games (terrain.toml and each region's height, control and colour maps), made with z3d terrain new and generated from a recipe (z3d terrain generate, import, export, info, map), the clipmap that follows the camera, ground textures from the terrain pack or z3d's procedural ones, the autoshader, holes, debug views, height and normal queries for standing things on the ground, colliders for z3d's physics, and keeping it fast on the web. Use for terrain, landscapes, heightmaps, hills and mountains, ground snapping, or open worlds.
---

# Terrain (three.js)

z3d's terrain draws big landscapes from heightmaps: a geometry clipmap of rings around the camera,
lifted to the heightmap and textured on the GPU, lit by three's standard lighting (shadows and
fog included), on WebGPU and the WebGL2 fallback. It's in z3d's runtime (`src/z3d/terrain/`,
imported from `"../z3d/terrain"`; a game that doesn't import it doesn't download it), ported
from the Z3D engine's terrain, which is Terrain3D's (MIT).

**The same files as Z3D games.** A terrain is a folder, usually `public/terrain/<name>/`
(`assets/terrain/<name>/` in a Z3D game): `terrain.toml` and, per region, `<location>.height.r32`,
`.control.u32` and `.color.png`. Copy the folder between a Z3D game's `assets/` and a three.js
game's `public/` and it looks the same in both: the same regions, heights, texture blending,
autoshader, holes and settings. Paths inside `terrain.toml` (`[[textures]]`) are relative to
`public/` here and `assets/` there, so they match too. `terrain.toml`'s `[files]` lists which
files each region has, so a deployed game asks its server only for those (no 404s for colour
maps or instances a region doesn't have); z3d writes it.

## Making one: z3d terrain

The commands that work on a terrain's files work in three.js games, in `public/terrain/<name>/`
(a name with a slash is a path in `public/`). z3d.toml needs nothing for a terrain here:

```bash
z3d terrain new hills --size 512
z3d terrain generate hills
z3d terrain generate hills --seed 4
z3d terrain map height
z3d terrain map texture --out shots/texture.png
z3d terrain info
z3d terrain import height.r16 --scale 400 --offset -20
z3d terrain export out.r32
```

- `new` writes flat regions covering `--size` metres and a starter `recipe.toml`, and prints the
  line that loads it. `--region-size 512` for fewer, bigger regions; `--spacing 2` for coarser
  ground.
- `generate` makes the land and paint from `recipe.toml`: noise, islands, mountains, plateaus,
  terraces, craters, rivers, paths, flattened sites, erosion, holes, then texturing rules by
  height, slope and noise. The same recipe and seed make the same land. Every layer is in the
  Z3D terrain docs (`z3d docs terrain`; recipes are the same in both kinds of game). It replaces
  the land in the recipe's `size` and removes regions outside it.
- A recipe's `[[scatter]]` rules (grass, rocks) need Z3D's engine, which runs the instancer:
  here `generate` says it skipped them and leaves the regions' `.instances.bin` as they are. To
  scatter, generate the folder in a Z3D game and copy it here.
- `pack-texture` makes a ground texture from any PBR set (the pair `[[textures]]` names; every
  texture in a terrain the same size); the terrain pack has ten ready ones:
  ```bash
  z3d terrain pack-texture --albedo color.png --height height.png --normal normal_gl.png --roughness rough.png --size 1024 --out public/terrain/textures/moss
  ```
- `map` draws the files from above (height, slope, control, texture), one pixel a vertex, with
  the corners' coordinates; `info` prints regions, bounds, heights, textures, holes.
- Sculpting and painting live (`z3d terrain raise`, `paint`, `hole`, `instances`...) are Z3D's:
  change the recipe and generate again, or edit in a Z3D game and copy the folder.
- The game shows a generated terrain when its page loads again.

## Loading it

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { Terrain } from "../z3d/terrain";

export async function world(game: Game) {
  // public/terrain/hills/terrain.toml and its region files, put in the scene.
  const terrain = await Terrain.load(game, "terrain/hills");
  // The camera sees far over a landscape: raise its far plane.
  game.camera.far = 2000;
  game.camera.updateProjectionMatrix();
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(30, 100, 20);
  sun.castShadow = true;
  game.scene.add(sun, new THREE.HemisphereLight(0xcfe0ff, 0x404030, 1));
  return terrain;
}
```

- `Terrain.load(game, source, { target, parent })`: `target` is what the detail follows (the
  player; default the camera as it draws, so pictures from `z3d shot --from 0,400,1 --at 0,0,0` show the detail where they look).
- It shows in z3d's tools as `Terrain` (`z3d describe Terrain`: regions, size, height range,
  textures), its pieces under `Terrain/Clipmap`.
- `terrain.data` holds the regions and maps (`TerrainData`), `terrain.data.settings` what
  `terrain.toml` says. After changing either, `terrain.refresh()` builds the maps and material
  again (`terrain.data.settings.material.debug_view = "heightmap"`).
- `terrain.dispose()` takes it out and frees its GPU memory.

## Standing things on the ground

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import type { Terrain } from "../z3d/terrain";

export function walkers(game: Game, terrain: Terrain, player: THREE.Object3D) {
  const up = new THREE.Vector3();
  game.each(() => {
    // Feet on the ground: the height as drawn, between vertices too. False over holes and
    // outside the terrain (fall, respawn, or stop at the edge).
    if (!terrain.snap(player, 0.9)) player.position.y -= 0.2;
    // Tilt a vehicle or a prop with the slope.
    const normal = terrain.normal(player.position.x, player.position.z, up);
    if (normal) player.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  });
  // Spawning on the ground: null outside the terrain and in holes.
  const y = terrain.height(10, -20);
  return y ?? 0;
}
```

`terrain.height(x, z)`, `normal`, `ground(x, z)` (the point), `isHole`, `control(x, z)` (the
control pixel's textures, blend, hole, navigation flag) and `textureId(x, z)` (the textures
shown there, the autoshader's pick included: footstep sounds, grass only on grass). The maths is
the Z3D engine's, so the same terrain answers the same in both.

## Ground textures

Without `[[textures]]`, z3d draws its procedural set: rock (0), grass (1), dirt (2), snow (3),
and the autoshader puts rock on slopes and grass on the flat. Real textures come from the
`terrain` pack: `z3d pack add terrain` copies them into `public/packs/terrain/textures/` (with
rock and tunnel models and a demo landscape; its z3d-pack-terrain skill):

```toml
# public/terrain/hills/terrain.toml
version = 2
region_size = 256
regions = ["_00_00", "-01_00"]

[[textures]]
name = "rock"
albedo = "packs/terrain/textures/rock023_alb_ht.png"
normal = "packs/terrain/textures/rock023_nrm_rgh.png"

[[textures]]
name = "grass"
albedo = "packs/terrain/textures/ground037_alb_ht.png"
normal = "packs/terrain/textures/ground037_nrm_rgh.png"
uv_scale = 0.1
detiling_rotation = 0.1
```

Textures are packed as Terrain3D packs them: albedo RGB with height in alpha (it drives the
height blending), normal (OpenGL, +Y) with roughness in alpha. Every albedo the same size, every
normal the same size, square, a power of two. The control map's texture ids index this list;
ids past its end draw as plain colour, so list as many textures as the map uses.

`[material]` holds Terrain3D's settings: `auto_shader` (with `auto_slope`, `auto_height_reduction`,
`auto_base_texture`, `auto_overlay_texture`), `projection` (textures sideways on cliffs),
`dual_scaling`, `macro_variation`, `world_background` (`"none"`, `"flat"` or `"noise"` hills
between regions), `blend_sharpness`, the debug views (`debug_view = "heightmap"`, `"lod"`,
`"control_texture"`, `"autoshader"` and the rest) and overlays (`show_slope`, `show_contours`,
`show_region_grid`, `show_vertex_grid`). Unknown keys are refused, as in the Z3D engine.

## Collisions

The terrain doesn't need physics: `terrain.height` is the ground for characters that snap to
it. With z3d's physics (z3d-threejs-physics), `terrain.colliders()` makes the ground solid:

```ts
import type { Game } from "../z3d";
import { Physics } from "../z3d/physics";
import { Terrain } from "../z3d/terrain";

export async function ground(game: Game) {
  const terrain = await Terrain.load(game, "terrain/hills");
  terrain.colliders(); // static heightfields under `Terrain/Collision`
  return Physics.create(game);
}
```

The colliders are the ground Z3D's engine makes from the same files: the drawn surface, holes
cut out, seams closed. `terrain.toml`'s `[collision]` applies: `mode = "full"` makes a piece
per region, `"dynamic"` only pieces of `shape_size` vertices within `radius` vertices of the
terrain's `target` (the camera without one), added and dropped as it moves, and `"off"` none;
`friction`, `restitution`, `member_of` and `collides_with` go on every piece. After the
terrain's data changes, `terrain.refresh()` makes them again. On a test terrain balls came to
rest within 1 cm of the drawn ground. `z3d shot --colliders` shows the pieces.

## Scattered meshes

`[[meshes]]` in `terrain.toml` and each region's `<location>.instances.bin` (grass, rocks,
bushes placed with Z3D's instancer) are drawn as in Z3D games: a glTF file per mesh (`scene`,
LODs from meshes named `*LOD0`, `*LOD1`...; or `lods`, a file per LOD), or the generated grass
card with z3d's grass picture; each 32×32-pixel cell at the LOD its distance picks
(`lod_ranges`, `last_lod`), wind sway (`wind_strength`, `wind_speed`, `wind_direction`), the
instance's tint, `[meshes.material]`. One `THREE.InstancedMesh` per mesh, LOD and part: a few
draw calls however many instances. `z3d describe Terrain/Instances` shows `InstancerStats`
(instances, those drawn, cells per LOD). `terrain.data.instances()` (or `instances(meshId)`)
lists every instance's mesh id, world position, rotation, scale and tint, for gameplay (rocks
to hide behind). glTF paths are relative to `public/`; the pack's rocks are in
`packs/terrain/models/`.

## Fast on the web

- **Draw calls:** the clipmap is 24 + 20 per extra LOD pieces (144 at `lods = 7`), each culled on
  its own; shadows draw them again. `z3d profile` shows draw calls and triangles (about 190 and
  550,000 for the default mesh with shadows). On phones lower `[mesh] size` (32) and `lods` (5),
  and set `cast_shadows = false` if the terrain's shadows on itself don't matter.
- **Scattered meshes:** thousands of grass cards are cheap; keep `lod_ranges` short for grass
  (it's drawn only out to its last LOD's range, 128 m by default) and give rocks glTF LODs.
- **Shader cost:** each pixel blends up to four vertices' textures (6 to 12 lookups). Turn off
  what a game doesn't use (`dual_scaling`, `macro_variation`, `projection`, the `noise`
  background); they're built into the shader only when on.
- **Memory and loading:** heights and control are `region_size²` × 4 bytes each: a 256 region
  is about 0.5 MB to download (plus its colour PNG) and under 1 MB on the GPU. Regions load in
  parallel. Ground textures at 1024² are 4 MB each on the GPU (plus mips); 512² is plenty for
  most web games. The procedural set takes about half a second to make on first load.
- **The fallback:** the WebGL2 fallback draws the same picture (check it with `[web] renderer =
  "webgl2"` in z3d.toml); the control map is stored as RGBA8 texels there and on WebGPU alike.

## Checking it

`z3d pause`, `z3d step 30`, then `z3d shot` and `z3d shot --from 0,400,1 --at 0,0,0` from above;
`debug_view = "lod"` shows the rings (no cracks between colours), `"heightmap"` the heights.
Compare with the same terrain in a Z3D game from the same camera when both exist.
