---
name: threejs-terrain
description: Big landscapes in any three.js game - hills, mountains, islands, rivers, roads, craters and cave openings generated from a recipe or imported from a heightmap, drawn with a clipmap that stays detailed near the camera and cheap far away, blended ground textures, scattered grass, rocks and trees with LODs and wind, ground height and normal queries, clicking on the ground, and colliders for Rapier or any physics library. Use for terrain, landscapes, open worlds, heightmaps, islands, hills, ground textures, scattering vegetation, or keeping a character on uneven ground.
---

# Terrain for three.js

A port of Terrain3D (by Cory Petkovsek, Roope Palmroos and contributors, MIT) by Zetta 3D. The terrain is a folder of
files on the site. Scripts in this skill make the files, and code copied into the game draws them.

**Check first: the game must use `WebGPURenderer`** (`import * as THREE from "three/webgpu"`). It falls back to WebGL2 by
itself in browsers without WebGPU, and the terrain looks the same there. The older `WebGLRenderer` can't draw it. Moving
an existing game over is a real change: custom `ShaderMaterial`s, `onBeforeCompile` patches and `EffectComposer` passes
have to be rewritten in TSL. If the game has those, tell the user before switching. Tested with three 0.187.

## Add it to a game

`SKILL` below is this skill's folder. The scripts need Node 18 or newer and nothing else.

```bash
node SKILL/scripts/add_terrain.mjs --to src/terrain
node SKILL/scripts/terrain.mjs new public/terrain/hills --size 512
```

The first copies the code: plain JavaScript with TypeScript types, for either kind of game. Running it again updates the
code and leaves files the game changed alone. The second makes a terrain with a starter recipe, ready to load:

```js
import * as THREE from "three/webgpu";
import { Terrain } from "./terrain/index.js";

const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();
const terrain = await Terrain.load("terrain/hills", { scene });
camera.far = 3000; // landscapes are seen from far away
camera.updateProjectionMatrix();

renderer.setAnimationLoop((time) => {
  terrain.update(camera, time / 1000); // every frame, after moving the camera
  renderer.render(scene, camera);
});
```

- Give the scene a sun (`DirectionalLight`), a `HemisphereLight` and fog in the sky's colour. Fog hides where the land
  ends and makes distances read. Keep the sun's shadow camera around the player, not over the whole land.
- `target: player` in the options makes the detail follow the player instead of the camera.
- `base: import.meta.env.BASE_URL` is for a Vite game that isn't at the root of its site.
- Don't turn or scale the terrain's parent: it draws along the world's axes.

## Make the land

`recipe.toml` in the terrain's folder says how the land is made: layers in order, then textures by slope and height, then
scattered meshes. Read `references/recipe.md` before writing one. The loop:

```bash
node SKILL/scripts/terrain.mjs generate public/terrain/hills
node SKILL/scripts/terrain.mjs map public/terrain/hills height --out height.png
node SKILL/scripts/terrain.mjs map public/terrain/hills texture --out texture.png
```

1. Plan it around the game: where the player starts, where they go, what they see on the way. A landmark that shows from
   the start (a peak, a crater, a tower's hill) matters more than noise.
2. Write the layers from big to small: the overall shape, then mountains, then erosion, then flat sites, rivers and roads.
3. Generate, then **look at the maps**. They show coordinates, so a road that misses its bridge is easy to spot. Fix the
   recipe and go again; it takes about a second for 512 m.
4. Reload the page and look from the player's height, not only from above.

`generate` replaces the land in the recipe's area. The same recipe and seed always give the same land; `--seed 7` tries
another. The other commands (`--help` lists every option):

| Command | What it does |
| --- | --- |
| `import <folder> <file> --scale 300` | Heights from a `.png` (16-bit best), `.r16`, `.raw` or `.r32` heightmap. `generate` then only lays textures and meshes on it |
| `generate <folder> --keep-land` | Lays the recipe's textures and meshes again and keeps the heights |
| `export <folder> <file.png>` | The heights as one picture, for another tool |
| `info <folder>` | Size, heights, textures, meshes, holes |
| `map <folder> slope` | Green flat, yellow 30°, red 45° and steeper: where can the player walk? |

For land that differs on every visit, generate in the browser. 512 m takes about a second and the page stands still meanwhile,
so do it behind a loading screen:

```js
import { Terrain } from "./terrain/index.js";
import { generate } from "./terrain/generator/index.js";

const recipe = await (await fetch("terrain/hills/recipe.toml")).text();
const terrain = await Terrain.create(generate(recipe, { seed: 42, scatter: false }).data, { scene });
```

With `scatter: true` also pass `settings: parseSettings(text)` of a `terrain.toml` that has the `[[meshes]]`.

## Ground textures

With no `[[textures]]` in `terrain.toml`, the terrain draws its own: 0 rock, 1 grass, 2 dirt, 3 snow. They are fine for a
prototype. For real ones, this fetches a free (CC0) material from ambientCG and packs it. It downloads about 20 MB, so ask
the user first if they haven't asked for textures:

```bash
node SKILL/scripts/terrain.mjs texture public/textures/grass Ground037 --size 1024
```

`--color c.png --height h.png --normal n.png --roughness r.png` packs the user's own maps instead. Either way it prints the
`[[textures]]` block for `terrain.toml`. A texture's id is its place in that list, and the recipe uses those ids. Once one
is listed the four built-in ones are gone, so list all that the recipe uses, all at the same size.

## Scatter grass, rocks and trees

A `[[meshes]]` entry in `terrain.toml` is a mesh; a `[[scatter]]` rule in the recipe places it.

```toml
# terrain.toml
[[meshes]]
name = "pine"
scene = "models/pine.glb"        # from the site's root; meshes named *_LOD0, *_LOD1... are its LODs
lod_ranges = [40.0, 90.0, 200.0] # metres each LOD is drawn to; past the last it's gone
wind_strength = 0.05
```

Without `scene` it's a card with a grass picture, sized by `generated_size`. Instances are drawn in a few calls however
many there are, culled and given their LOD by 32 × 32 cells. They have no colliders: for trees or rocks that block the
player, go through `terrain.data.instances(meshId)` (position, rotation, scale) and add colliders for them.

## Stand on it, click on it, collide with it

```js
if (!terrain.snap(player, 0.9)) respawn(player); // feet on the ground, or false off the edge and over holes
const y = terrain.height(x, z);                  // null off the edge and in holes
const up = terrain.normal(x, z);                 // tilt a car or a prop with the slope
raycaster.setFromCamera(pointer, camera);
const point = terrain.raycast(raycaster.ray);    // where a click or a shot lands, or null
const [base, overlay, blend] = terrain.textureId(x, z) ?? []; // for footstep sounds: the ids and how they mix
```

Use `terrain.raycast`, not `raycaster.intersectObject`: the shader lifts the meshes, so three would miss.

Many games need no physics library, only `snap` and a slope check (`terrain.normal(x, z).y < 0.7` is steeper than 45°).
With Rapier, one line makes the ground solid, holes included:

```js
import { rapierGround } from "./terrain/rapier.js";
rapierGround(terrain, RAPIER, world);
```

`references/physics.md` has other libraries, collision only around the player for big worlds, and speed.

## Change it while the game runs

`terrain.data` holds the heights and settings. Change them, then `await terrain.refresh()` builds everything again,
colliders too. That takes a moment, so it's for an explosion's crater or a settings menu, not for every frame.
`terrain.dispose()` takes the terrain out and frees its memory. `references/format.md` has the files, every setting and
the control map.

## When something is wrong

- **Nothing shows:** `terrain.update(camera)` isn't called each frame, the renderer is a `WebGLRenderer`, or `camera.far`
  is too short.
- **`couldn't load ...`:** paths are from the site's root (`public/` in Vite). Set `base` for a site in a sub-folder.
- **A flat, single-colour patch:** the recipe uses a texture id that `terrain.toml` doesn't list.
- **Rivers look dry:** they are only beds. Add the water as a mesh of your own at the right height.
- **Steps in imported hills:** the heightmap has 8 bits. Use a 16-bit PNG, `.r16` or `.r32`.
- **To see what the ground is doing:** `terrain.data.settings.material.debug_view = "heightmap"` (or `"lod"`,
  `"autoshader"`, `"control_texture"`), then `terrain.refresh()`.

## Credit

Terrain3D is by Cory Petkovsek, Roope Palmroos and contributors (https://github.com/TokisanGames/Terrain3D), MIT; the
three.js port is by Zetta 3D, under the same licence. Keep `LICENSE.txt`, which the script copies beside the code.
