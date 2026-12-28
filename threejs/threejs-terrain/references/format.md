# The files and settings

A terrain is a folder on the site, such as `public/terrain/hills/`:

| File | What it holds |
| --- | --- |
| `terrain.toml` | Regions, textures, meshes and settings. Yours to edit; the scripts change only `version`, `regions` and `[files]` |
| `recipe.toml` | How the land is made. The game doesn't need it |
| `<region>.height.r32` | Heights in metres: 32-bit floats, little-endian, row by row from the north-west |
| `<region>.control.u32` | What each pixel shows (below) |
| `<region>.color.png` | Optional RGBA: a tint over the ground, and in alpha a roughness change (128 is none) |
| `<region>.instances.bin` | Scattered meshes, written by the scripts |

A region is `region_size` pixels a side and is named by its place: `_00_00` starts at the origin and goes east and south,
`-01_02` is one west and two south. There can be 32 × 32 (-16 to 15 each way). Pixels are `vertex_spacing` metres apart.

## terrain.toml

```toml
version = 2
region_size = 256        # 64, 128, 256, 512, 1024 or 2048. Changing it means generating again
vertex_spacing = 1.0     # metres between heights: 2 covers four times the land at half the detail
regions = ["_00_00"]     # the scripts write this

[[textures]]             # up to 32, all the same size, square, a power of two
name = "rock"
albedo = "textures/rock_alb_ht.png"    # colour, with height in alpha (it decides which texture shows through)
normal = "textures/rock_nrm_rgh.png"   # OpenGL normal, with roughness in alpha
uv_scale = 0.1           # repeats a metre
normal_depth = 1.0
roughness = 0.0          # added to the map's
detiling_rotation = 0.0  # turns repeats at random, to hide the tiling (try 0.1)
detiling_shift = 0.0
albedo_color = [1.0, 1.0, 1.0, 1.0]
ao_strength = 0.5
ao_light_affect = 0.0

[[meshes]]               # up to 256
name = "rock"
scene = "models/rock.glb"   # none: a grass card
lods = []                # or one glTF file per LOD
lod_ranges = [30.0, 120.0]  # metres each LOD is drawn to
cast_shadows = true
last_shadow_lod = 9      # LODs past this cast no shadow
density = 1.0            # when a scatter rule names none
height_offset = 0.0
wind_strength = 0.0      # metres the tops sway
wind_speed = 1.0
wind_direction = [1.0, 1.0]
generated_size = [1.0, 1.0] # the card's width and height
generated_faces = 2      # 1 to 3 crossed cards

[meshes.material]        # optional: in place of the model's own
albedo = "textures/rock_color.png"
normal_map = ""
roughness_map = ""       # green, or name the channel: "rock_nrm_rgh.png#roughness=a"
roughness = 0.8
alpha_cutoff = 0.0
double_sided = false

[mesh]                   # the ground's own mesh
size = 48                # vertices of the finest ring, 8 to 256, even: detail against triangles
lods = 7                 # rings, 1 to 10: each doubles how far it goes
cast_shadows = true

[collision]              # references/physics.md
mode = "full"
```

## [material]

| Key | Default | |
| --- | --- | --- |
| `world_background` | `"flat"` | Beyond the regions: `"flat"` ground, `"noise"` hills, or `"none"` |
| `ground_level`, `region_blend` | 0, 0.25 | The background's height, and how gradually the land meets it |
| `world_noise_height`, `world_noise_scale` | 32, 5 | The background hills |
| `auto_shader` | true | Picks textures by slope where nothing is painted |
| `auto_base_texture`, `auto_overlay_texture` | 0, 1 | Its steep and its flat texture |
| `auto_slope`, `auto_height_reduction` | 1, 0.1 | Higher: rock starts on gentler slopes; the flat texture thins out with height |
| `blend_sharpness` | 0.5 | 0 soft, 1 crisp edges between textures |
| `projection` | true | Textures don't stretch on cliffs |
| `macro_variation` | true | Large faint colour patches that hide the tiling (`macro_variation1`, `macro_variation2` are the colours) |
| `dual_scaling` | false | A texture (`dual_scale_texture`) repeats less often far away. Costs a little |
| `flat_terrain_normals` | false | A low-poly look |
| `texture_filtering` | `"linear_anisotropic"` | `"nearest"` for pixel art |
| `debug_view` | `"none"` | `"heightmap"`, `"lod"`, `"autoshader"`, `"control_texture"`, `"control_blend"`, `"texture_normal"`, `"grey"` and more |
| `show_region_grid`, `show_vertex_grid`, `show_contours`, `show_slope` | false | Lines drawn over the ground |

`settings.d.ts` lists every key. Unknown keys are refused, with a message that names them.

## The control map

One 32-bit number a pixel: base texture id (bits 27–31), overlay id (22–26), blend from base to overlay 0–255 (14–21),
texture angle (10–13), texture scale (7–9), hole (2), navigation (1), autoshader (0). `encodeControl` and `decodeControl`
from `index.js` convert it. To change land in code:

```js
const region = terrain.data.regionAt(x, z);  // its height, control and color arrays
region.height[row * terrain.data.regionSize + column] -= 2;
terrain.data.addRegion(region);              // measures its lowest and highest height again
await terrain.refresh();
```

## Land from a function

```js
import { Terrain, dataFromHeights, defaultSettings } from "./terrain/index.js";

const settings = defaultSettings();
settings.material.world_background = "none";
const data = dataFromHeights(512, (x, z) => Math.sin(x / 40) * Math.cos(z / 40) * 12, settings);
const terrain = await Terrain.create(data, { scene });
```
