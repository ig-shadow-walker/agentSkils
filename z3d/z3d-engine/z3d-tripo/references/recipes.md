# Tripo recipes and options

Game-asset recipes with `z3d tripo`, then every option and error. Prices are in Tripo credits
(1 credit = $0.01); add `--dry-run` to any paid command for its estimate and exact request.
Each recipe is: price with `--dry-run`, ask, then run with `--max-credits` at the agreed price.

## Choosing a model

| Model | Use it for | Faces |
| --- | --- | --- |
| v3.5-20261108 (H3.5, default) | hero props, detailed characters, anything shown close up; triangles only | 20,000–2,000,000; up to 5,000,000 with `--geometry-quality detailed` |
| v3.1-20260211 (H3.1) | H quality with quads or smart low-poly | up to 1,500,000; 2,000,000 with `--geometry-quality detailed` |
| v3.0-20250812 (H3.0) | the previous H model, for matching older assets | up to 1,000,000; 2,000,000 detailed |
| P1-20260311 (P1) | low-poly props and mobile or web games | 50–20,000 |
| P2-20260801 (P2) | clean game topology, native quads, characters to rig | 48–50,000 triangles, 48–25,000 quads |

Budgets that work in games: small props 500–3,000 faces, large props 3,000–10,000, characters
5,000–20,000. The H series with `--faces` left out picks its own count (often very high): for
a game, give `--faces`, use the P series, or reduce later with `retopo`.

H only: `--geometry-quality`, `--smart-low-poly`, `--parts`, `--compress`. `--quad` works on
H3.1, H3.0 and P2 (not H3.5 or P1); H quads come back as FBX (convert before importing, or use
P2). H3.5 also refuses `--smart-low-poly`; for a lighter H3.5 model give `--faces` (20,000 at
least) or `retopo` it afterwards. `--delight` strips the lighting baked into the reference from
the textures (not with `--no-texture`). The H3.5 geometry model (v3.5-20261108) and the texture
model (`--texture-version v3.5-20260815`) are different things.

## Low-poly props

```bash
# P1: cheapest clean low-poly (40 textured from text)
z3d tripo text-to-model -p "a low-poly wooden barrel with iron hoops" --model P1-20260311 --faces 800 --dry-run
# P2 with quads (115, the quad add-on is an assumption)
z3d tripo text-to-model -p "a sci-fi supply crate" --model P2-20260801 --quad --faces 2000 --dry-run
# H with smart low-poly topology for simple shapes (20 + 10)
z3d tripo text-to-model -p "a simple stone well" --model v3.1-20260211 --smart-low-poly --faces 3000 --dry-run
# A whole kit: run the props one by one after one yes for the total
z3d tripo task wait <id> --timeout 90s
z3d tripo import <id> --name barrel --size 1.0 --height
```

From the person's own picture (PNG, JPEG or WebP, up to 20 MB, uploaded only once spending is
approved): `z3d tripo image-to-model -i <file> --model P1-20260311 --faces 1500`. Add
`--autofix` for a weak picture. With 2–4 views of the same object (front required):
`z3d tripo multiview-to-model --view front=<file> --view left=<file> --view back=<file>`.

A model that came out too dense: `z3d tripo retopo <id> --model v3.0 --faces 3000` (35; 40 with
`--quad`; `--smart-uv` unwraps in the same task for free). v2.0 (the default, 30) and v1.0
(basic, 10) also exist.

## Rigged and animated characters

```bash
# 1. The character, standing in a T- or A-pose, arms away from the body
z3d tripo text-to-model -p "a knight in plate armour, T-pose, full body" --model P2-20260801 --faces 15000 --max-credits 110
z3d tripo task wait <id> --timeout 90s
# 2. Can it be rigged, and as what? (free)
z3d tripo rig-check <id> --wait
# 3. The skeleton (25). v3.0 is best for humanoids and needed for the preset:idle style presets
z3d tripo rig <id> --model v3.0-20260909 --rig-type biped --max-credits 25
z3d tripo task wait <rig-id> --timeout 90s
# 4. Animations, up to 5 per task (10 each)
z3d tripo retarget <rig-id> --animation preset:idle --animation preset:walk --animation preset:run --max-credits 30
z3d tripo task wait <retarget-id> --timeout 90s
# 5. Into the game, 1.8 m tall
z3d tripo import <retarget-id> --name knight --size 1.8 --height
```

- Rig models: v1.0-20240301 (Tripo's default if `--model` is left out; humanoids, 90+
  preset:biped:<name> presets), v2.5-20260210 (creatures), v3.0-20260909 (humanoids; also
  `--rig-type others` and `--spec actorcore|unity|unreal|vrm`).
- `--rig-type`: biped, quadruped, hexapod, octopod, avian, serpentine, aquatic, others. Use what
  `rig-check` returned (`output.rig_type`).
- `--spec` (bipeds): tripo (default), mixamo, actorcore, unity, unreal, vrm: the bone names.
- Presets on a v3.0 biped: preset:idle, preset:walk, preset:run, preset:dive, preset:climb,
  preset:jump, preset:slash, preset:shoot, preset:hurt, preset:fall, preset:turn. Creatures:
  preset:quadruped:walk, preset:hexapod:walk, preset:octopod:walk, preset:serpentine:march,
  preset:aquatic:march. A v1.0 rig takes preset:biped:<name> (walk, run, idle, jump, slash,
  wave_goodbye_01 and 90 more; see Tripo's retarget docs).
- `--in-place` keeps the root still (for game-driven movement); `--no-geometry` exports the
  animation alone; `--out-format fbx` for other engines (import needs glb).
- One retarget task holds all its animations: import that task, then the game plays them by
  name (z3d-animation in a Z3D game; three's animation mixer in a three.js game).

## Stylised models

Tripo's v3 API has no separate stylize task. Put the style in the words, then restyle the
texture if it isn't right:

```bash
z3d tripo text-to-model -p "a chunky cartoon mushroom house, hand-painted, bright colours, toy-like proportions" --model P1-20260311 --faces 2500 --dry-run
# A new texture on the same shape (10; detailed 20; extreme 30)
z3d tripo texture <id> -p "hand-painted cel-shaded wood and red cap with white spots" --dry-run
# Follow the art style of a reference picture
z3d tripo texture <id> -p "painterly fantasy" --style-image <file> --dry-run
# Or texture from reference views of the same object
z3d tripo texture <id> --view front=<file> --view back=<file> --dry-run
```

The same shape with a different texture: keep `--seed` and change `--texture-seed`.
`--no-pbr` gives flat colour maps (good for toon shading); `--delight` removes lighting baked
into the reference picture.

## Converting formats

```bash
# FBX for Unity, Unreal or Blender (5)
z3d tripo convert <id> --format FBX --fbx-preset blender --dry-run
# FBX with the textures as separate files in a .zip
z3d tripo convert <id> --format FBX --texture-packaging zip --dry-run
# USDZ for Apple AR, 2K textures, pivot at the bottom centre (10: advanced options)
z3d tripo convert <id> --format USDZ --texture-size 2048 --pivot-to-center-bottom --dry-run
z3d tripo download <convert-id> --out exports
```

Convert options: `--quad` (FBX only) and `--force-symmetry`, `--faces`, `--flatten-bottom`
and `--flatten-bottom-threshold`, `--texture-size`, `--texture-format JPEG|PNG|WEBP|…`,
`--no-bake`, `--pack-uv`, `--vertex-colors` (OBJ, GLTF), `--pivot-to-center-bottom`,
`--scale`, `--no-animation`, `--in-place`, `--part`, `--export-orientation`,
`--fbx-preset blender|3dsmax|mixamo|bake_scale`, `--texture-packaging embedded|zip` (FBX). Any of quad,
faces, flatten, texture size or format, pivot or scale makes it the advanced price (10).

## Parts

```bash
# Split an existing model into parts (40); v2.0-20260430 (beta) labels them
z3d tripo segment <id> --model v2.0-20260430 --granularity detailed --dry-run
# Fill in the hidden geometry where parts touched (50; quick_cap seals holes for 30)
z3d tripo complete <segment-id> --mode ai_completion --dry-run
# Retexture or reduce only some parts
z3d tripo texture <id> --part tripo_part_0 -p "rusted iron" --dry-run
# Picture to a model in parts in one go (85), or a GLB to parts (55)
z3d tripo smart-segment <file> --seg-type image --hint "character with sword and shield" --dry-run
```

Generating straight into parts: `--parts --no-texture` on an H model (+20), then texture it.

## UVs

`z3d tripo uv <id>` (20) unwraps again and carries the textures, rig and animation onto the new
layout; the result has a UV preview (`output.uv_render_url`): download it with
`z3d tripo download <id> --out <folder> --all`. The model must be at most 80,000 triangles:
`retopo` first if it's denser.

## Waiting and downloading

- `z3d tripo task get <id>`: status (queued, running, success, failed, cancelled), progress
  0–100, `creditsConsumed`, `output` (model_url, rendered_image_url and others).
- `z3d tripo task wait <id> --timeout 90s`: exit 10 when still running (run it again), 9 when it
  failed (not charged). `--out <folder>` downloads the model when it's done.
- `z3d tripo download <id> --out <folder>`: the model; `--all` adds the previews; `--format fbx`
  checks the model is FBX and otherwise says how to convert.
- Result addresses expire after a while; download soon after the task finishes.

## Errors

| Code | Exit | What to do |
| --- | --- | --- |
| NOT_CONNECTED | 3 | the person runs `z3d connect tripo` (or suggest Zetta 3D: `z3d connect zetta`) |
| INVALID_API_KEY | 3 | the key was refused: a new key, `z3d connect tripo` again |
| SPEND_NOT_CONFIRMED, SPEND_LIMIT | 5 | show the price, ask, repeat with `--max-credits N` |
| INSUFFICIENT_CREDITS | 5 | `details.balance` shows what's left; the person buys credits on Tripo's site |
| INVALID_INPUT, BAD_REQUEST, USAGE | 2 | fix the options (`details.problems` lists them) |
| CONTENT_REJECTED | 2 | change the prompt or picture |
| MODEL_TOO_COMPLEX | 2 | reduce the polycount first (`retopo`) |
| NOT_FOUND | 6 | the task id is wrong or belongs to another key |
| TASK_NOT_READY | 7 | wait for the task, then import or download |
| RATE_LIMITED | 8 | wait (`details.retryAfter`), or for a running task of the same kind to finish |
| JOB_FAILED | 9 | the task failed or was cancelled; nothing was charged. Change the input and try again |
| WAIT_TIMEOUT | 10 | still running: wait again |
| NETWORK_ERROR | 11 | for a paid command, the task may have started: check before running it again |

Concurrency: Tripo runs a limited number of tasks of each kind at once per account (P series
5, image tasks 1, model processing 5, others 10); more fail with RATE_LIMITED until one ends.
