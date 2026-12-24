# Pictures

`z3d zetta image` draws, edits and combines pictures (concept art to agree on a design,
references to build models from, turnarounds for multi-view models), runs the Image Studio's
picture tools (cut-outs, sprites, layers, upscaling, reframing), and removes backgrounds.
Results are saved as files and kept in the person's image library as `image:<id>`, which any
command that takes a picture accepts. Pictures are far cheaper than models, so iterate on
pictures, not models.

**Plans.** A paid plan makes pictures without limit. A free account has 10 free pictures in all
(generated, edited, combined, tool results and pictures drawn for 3D alike), on flash at 1K:
z3d sends 1K by itself there, refuses a bigger `--resolution` (IMAGE_RESOLUTION_REQUIRES_PLAN)
and stops once they're used (FREE_IMAGES_USED), both before anything is sent. Each result on a
free account carries `freeImagesLeft`; `z3d zetta catalog entitlements` shows
`images.freeImagesLeft` too. Spend free pictures on what decides the design, not on variations.

## Draw

```bash
z3d zetta image generate -p "a red vintage armchair, studio light, plain background" --for-3d --out art/concepts
```

| Flag | What it does |
| --- | --- |
| `-p`, `--prompt` | What to draw |
| `--for-3d` | A clean, square 1K picture made to be turned into 3D (it picks the size and engine itself, so not with `--engine`) |
| `--subject object\|environment` | With `--for-3d`: an object on a plain background (default), or a whole place |
| `--aspect-ratio 16:9` | `9:16`, `2:3`, `3:4`, `4:5`, `1:1`, `5:4`, `4:3`, `3:2`, `16:9`, `21:9` |
| `--resolution 1K\|2K\|4K` | Free accounts make 1K only; 4K needs the `pro` engine and a paid plan |
| `--engine flash\|pro` | The image engine (default: the best the plan allows, flash on a free account); `z3d zetta catalog engines --images` lists them |
| `--fast` | Prefer the faster engine |
| `--style <file>` (up to 3) | Style reference pictures: pass the project's style references (z3d-concept-style) |
| `--out <folder>` | Where to save |
| `--no-download` | Keep it in the image library only |

## Edit

```bash
z3d zetta image edit art/concepts/chair.png -p "make it dark green velvet" --out art/concepts
z3d zetta image edit image:812 -p "the same chair seen from the back, same lighting" --for-3d
```

Edits keep the design and change what you ask: colourways, damage states, the same character
from the side and back (turnarounds for multi-view 3D).

## Combine 2–14 pictures

```bash
z3d zetta image compose sofa.png lamp.png rug.png -p "a cosy living room with these items" --aspect-ratio 16:9
```

Files, URLs or `image:<id>`, in any mix. Good for mood boards and placing designed pieces
together to check they belong to the same game.

`edit` and `compose` take the same `--aspect-ratio`, `--resolution`, `--engine`, `--for-3d`,
`--subject`, `--fast`, `--out` and `--no-download` flags as `generate`.

## Picture tools

`z3d zetta image tool` takes a tool's name and a picture, and runs one of the Image Studio's exact
jobs. Prefer it to `image edit` when the job has a name: the result keeps everything else in the
picture as it was.
Each result is a new picture in the library, saved like `edit`; `--engine`, `--resolution`,
`--out` and `--no-download` work as above.

```bash
z3d zetta image tool cutout art/concepts/sword.png --target "the sword"
z3d zetta image tool select image:812 --action replace --target "the sky" --instruction "a stormy sunset"
z3d zetta image tool select image:812 --action remove --target "the barrel on the left"
z3d zetta image tool scene image:812 --scene "in a torch-lit dungeon, low warm light"
z3d zetta image tool effect image:812 --instruction "paint the crest on the shield" --graphic art/crest.png
z3d zetta image tool sticker --description "a cartoon heart pickup, thick outline"
z3d zetta image tool layers image:812 --names castle --names trees
z3d zetta image tool vector art/ui/icon.png
z3d zetta image tool upscale art/textures/stone_albedo.png --size 4K
z3d zetta image tool reframe image:812 --aspect-ratio 21:9
```

| Tool | Needs | For a game |
| --- | --- | --- |
| `cutout` | a picture; `--target` names the object, `--placement inPlace\|centered` | sprites, item icons, billboards, decals, the subject alone before `generate` |
| `select` | `--action edit\|remove\|replace`, `--target` or `--mask` (a black-and-white PNG; white may change), `--instruction` unless removing | damage states, colourways, fixing one part of a concept |
| `scene` | `--scene` (place, light, mood) | a designed prop or character shown in the game's world |
| `effect` | `--instruction`, optional `--graphic` (a file, URL or `image:<id>`) | lighting and mood passes, logos or crests on surfaces |
| `sticker` | `--description` (no picture) | UI art, pickups, emotes, 2D effects on transparency |
| `layers` | optional `--names`, 2–5, back to front (the background is added) | parallax backgrounds, separating a character from scenery |
| `vector` | a picture and/or `--description` | UI icons and logos that scale cleanly |
| `upscale` | `--size 2K\|4K\|8K` | textures, skyboxes and concepts at a higher resolution |
| `reframe` | `--aspect-ratio`, optional `--instruction` for the new space | wider skyboxes, banners, loading screens |

- A layer split comes back as several pictures of one id; `image:<id>/<n>` (from 0, back to
  front) picks one for another tool (`z3d zetta image tool upscale image:812/1 --size 2K`). The
  result's `layers` names them.
- Counted in pictures as on zetta3d.ai: 1 each (2 at 4K), 1 per layer, 5 for a vector picture,
  1 / 3 / 10 to upscale to 2K / 4K / 8K (the result's `pictures`). On a free account they come
  out of the 10 free pictures, and a tool that needs more than are left is refused first.
- Only `sticker` and `vector` run without a picture; `sticker` never takes one.

## Remove a background

```bash
z3d zetta image remove-bg photo.jpg --out photo-clean.png
```

`z3d zetta generate --remove-bg` does this by itself before building a model.

## The image library

```bash
z3d zetta image list --kind generate --search lamp
z3d zetta image get 812
z3d zetta image download 812 --out art/concepts
z3d zetta image delete 812 --yes
```

## Texture maps from a model's texture

`z3d zetta asset texture-map` draws PBR maps from a model's base-colour texture with AI: normal,
roughness, metalness, emissive and ambient occlusion (paid plans).

```bash
z3d zetta asset texture-map 1234 --map normal --out art/maps
z3d zetta asset texture-map 1234 --map roughness,metalness --apply
z3d zetta asset texture-map ./albedo.png --map normal
```

`--apply` puts the maps on the model and saves it (over the asset's GLB; it can't be undone).
Make roughness and metalness together: they share one packed texture.

## Pictures to models

```bash
z3d zetta image generate -p "a brass desk lamp, plain background" --for-3d --out art/concepts
z3d zetta generate -i image:812 --dry-run
```

The JSON from `image generate` has the picture's id (`image:<id>`) and its file path.
