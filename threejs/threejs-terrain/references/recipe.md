# recipe.toml

`terrain.mjs generate <folder>` reads it. Distances and heights are metres, angles are degrees, places are `[x, z]`. X goes
east and Z goes south, so north is -Z and is up on the maps. An unknown key or a wrong type stops it with a message that
names the key.

```toml
seed = 1               # added to every layer's own seed
size = 512             # metres across, or [width, depth]
center = [0.0, 0.0]
base_height = 0.0      # the height before the first layer
```

Land comes in whole regions (256 m each by default), so a `size` of 600 makes 1024. Without `size` it keeps the regions
`terrain.toml` has. With no `[[layers]]` the heights stay as they are, which is how to dress an imported heightmap.

## [[layers]]: the land, in order

Each works on what the ones before made. Defaults are in brackets; keys without one are needed.

| `type` | Keys |
| --- | --- |
| `noise` | `scale` [200] metres from hill to hill, `height` [40], `low` [0], `kind` ["fbm"], `octaves` [5], `gain` [0.5], `lacunarity` [2], `warp` [0] metres it bends, `power` [1] above 1 for flat valleys and sharper tops, `blend` ["add"], `offset` [0, 0], `seed` |
| `island` | Sinks the land to `floor` [-10] outside `radius` [40% of the size] over `falloff` [40% of the radius]. `coast_noise` [0.25] how ragged the coast is, `center`, `seed` |
| `mountain` | `at`, `radius` [100], `height` [80], `sharpness` [1], `roughness` [0.4] from smooth to ridged, `seed` |
| `plateau` | Flattens everything above `height`. `strength` [1], `smoothness` [3]; with `at` only within `radius` [50] and `falloff` [20] |
| `terraces` | `step` [8] metres each, `sharpness` [0.7], `range` [low, high] heights it works on |
| `crater` | `at`, `radius` [30], `depth` [10], `rim` [a third of the depth], `rim_width` [40% of the radius] |
| `erosion` | `kind` ["hydraulic"]: rain that cuts gullies, `strength` [0.5], `amount` drops [a quarter of the pixels], `radius` [3]. `kind = "thermal"`: slopes steeper than `talus` [35] crumble, `amount` rounds [40]. `seed` |
| `flatten` | A building site: `at`, `radius` [50], `falloff` [20], `height` [the land's own there], `texture` |
| `path` | A road: `points` [[x, z], ...], `width` [6], `falloff` [5], `depth` [0.2], `smooth` [40] metres its slope is evened over, `curve` [true], `texture` |
| `river` | A bed that only runs downhill, from the first point to the last: `points`, `width` [10], `depth` [3], `banks` [8], `smooth` [60], `curve` [true], `texture`, `bank_texture` |
| `hole` | `at`, `radius` [3]: an opening for a cave or a tunnel. Put the cave's mesh behind it |

`kind` for noise is `fbm` (rolling hills), `ridged` (mountain ranges), `billow` (dunes, rounded lumps), or one of the
others the error message lists. `blend` is `add`, `subtract`, `max`, `min`, `multiply` or `replace`.

**Order matters.** Put `erosion` before `flatten`, `path` and `river`, or it wears them away. Put `flatten` before the `path` that leads to it, so the road meets the site.

## [[textures]]: what the ground shows

Each rule paints over the ones before. Where none applies, the autoshader picks by slope.

```toml
[[textures]]
texture = 1               # an id: its place in terrain.toml's [[textures]] (or auto = true)
slope = [0.0, 30.0]       # 0 is flat, 90 a wall
height = [5.0, 1000.0]
softness = 4.0            # how gradually it ends, in degrees and metres
strength = 1.0
at = [0.0, 0.0]           # only within radius of a place
radius = 50.0
noise = { scale = 40.0, threshold = 0.5, softness = 0.1 }   # in patches
```

All but `texture` can be left out. `uv_scale` (-60 to 80, percent) and `uv_angle` change how the texture lies. The `texture` of
a `path`, `river` or `flatten` goes on top of every rule. A pixel mixes at most two textures, so where three meet the two
strongest show.

## [[scatter]]: grass, rocks, trees

```toml
[[scatter]]
mesh = "grass"            # a [[meshes]] name in terrain.toml
density = 0.4             # a square metre, before the filters
slope_range = [0.0, 25.0]
height_range = [2.0, 60.0]
textures = [1]            # only where these show
noise = { scale = 30.0, threshold = 0.45, softness = 0.15, invert = false }   # in patches
spacing = 0.0             # at least this far from others of the same mesh
at = [0.0, 0.0]           # only within radius of a place
radius = 50.0
scale = [0.7, 1.3]        # random between these
rotation = 360.0          # random turn; fixed_rotation adds a set one
tilt = 0.0                # random lean; fixed_tilt adds a set one
align_to_normal = false   # true for rocks, false for trees
height_offset = 0.0       # sink a rock with -0.2
random_darken = 0.25
random_hue = 6.0
color = [255, 255, 255, 255]
```

Only `mesh` is needed. `generate` replaces every scattered mesh. Starting densities: grass 0.3 to 1, bushes 0.02, trees
0.005 to 0.02 with `spacing = 4.0`, boulders 0.002. An instance is 44 bytes to download, so 50,000 are 2.2 MB: keep dense
grass to where the player walks, with `at`, `textures` or `noise`.

Two rules with opposite `noise` (`invert = true` and the same `seed`) make clearings of one thing in another.
