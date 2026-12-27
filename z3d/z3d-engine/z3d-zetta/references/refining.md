# Refining models

The finishing tools work on a model from the library (its asset id), a local `.glb`, or a URL
to a `.glb`, `.obj` or `.fbx`. Each run makes a new asset and leaves the original alone, and
prints the new id, so tools chain. They're paid, with the same flags as generating:
`--dry-run`, `--max-credits`, `--yes`, `--idempotency-key`, `--wait`, `--timeout`, `--out`,
`--format`, `--title`, `--tag` and `--visibility`.

## Retopology: `z3d zetta refine retopo`

Rebuilds the mesh as clean topology at an exact polygon count (Zetta R1). Do this before
rigging, and to bring a heavy model down to the game's budget.

| Flag | What it does |
| --- | --- |
| `--faces N` | 500–20,000 triangles, or 500–10,000 quads (default 8,000) |
| `--quads` | Quad topology (best for characters that bend) |
| `--no-bake` | Bare geometry; by default the textures are carried onto the new mesh |
| `--unwrap-uvs` | Fresh UVs in the same job, at no extra cost |
| `--part <name>` | Only these parts of a segmented model |

## Parts: `z3d zetta refine segment`

Splits a model into separate parts: a door that opens, a wheel that turns, a crate that breaks.

| Flag | What it does |
| --- | --- |
| `--smart` | Better parts, costs more |
| `--granularity simple\|balanced\|detailed` | How finely to split |
| `--no-split-by-connectivity` | Keep disconnected pieces together |
| `--prompt "lid, body, lock"` | With `--smart`: which parts you want |

## UVs: `z3d zetta refine uv`

Unwraps clean UVs, for models up to 80,000 triangles.

| Flag | What it does |
| --- | --- |
| `--bake` | Bake the existing texture onto the new UVs (off: bare UVs) |
| `--orientation as-is\|+x\|-x\|+y\|-y` | Which way the model faces in the export |
| `--compress` | Compress geometry |

## Texturing: `z3d zetta refine texture`

Repaints the texture from a reference picture, a description, both, or pictures of several sides.

| Flag | What it does |
| --- | --- |
| `--reference <picture>` | A file, URL or `image:<id>` showing the look |
| `--prompt "…"` | A description (turned into a reference picture first) |
| `--view side=picture` (repeat) | Pictures of several sides instead: `front` required, `back`, `left`, `right` |
| `--tier standard\|hd\|8k` | 2K, 4K or 8K, each at its own price |
| `--alignment image\|geometry` | Follow the picture (default) or the mesh |
| `--pbr` / `--no-pbr` | PBR materials (on by default) |
| `--no-bake` | Don't bake material effects into the base texture |
| `--no-delight` | Keep the lighting in the reference (removed by default) |
| `--fast` | The faster setting of the standard tier |
| `--remove-bg` | Remove the reference pictures' backgrounds first |
| `--part <name>`, `--seed N` | Only these parts; reproducible results |

Variants of one model (a red team and a blue team, a rusty and a new crate) are cheaper as
retextures than as new models.

## Rigging: `z3d zetta refine rig`

Adds a skeleton so the model can be animated. Retopologise first.

| Flag | What it does |
| --- | --- |
| `--rig-type biped\|quadruped\|hexapod\|octopod\|avian\|serpentine\|aquatic\|others` | Body plan (default `biped`) |
| `--rig-spec standard\|mixamo\|unity\|unreal\|vrm\|actorcore` | Bone naming, bipeds only (default `standard`) |
| `--rig-format glb\|fbx` | The rigged file's format (default `glb`; z3d games load GLB) |

Not sure which body plan? `z3d zetta asset rig-check <id>` looks at the model and suggests one
with a reason (paid plans). Give it 1–4 `--frame <picture>` renders from different angles for a
better guess.

## Animating a rigged character

`z3d zetta` rigs a model but doesn't animate it. There are two ways to get animations, both paid
per animation, and both on a model that `z3d zetta refine rig` made:

- **The Zetta 3D command-line tool** (`zetta`, a separate program), if the person has it. Price
  it first, as with every paid step:

  ```bash
  zetta refine animate 1236 --animation idle,walk,run --dry-run
  zetta refine animate 1236 --animation idle,walk,run --max-credits 60
  ```

- **The website:** the person opens the rigged model in the 3D Animation tab.

Either way a new asset comes back with every animation in it. Bring that one into the game
(`z3d zetta import <id>`, with the new asset's id) and play its clips: z3d-animation in a Z3D
game, three.js's own animation mixer in a three.js one.

Which animations a model takes depends on the body it was rigged as: `biped` takes idle, walk,
run, jump, climb, dive, slash, shoot, hurt, fall and turn; `quadruped`, `hexapod` and `octopod`
take walk; `serpentine` and `aquatic` take march; `avian` and `others` have none yet. A dressed
character is animated before it is dressed.

## Converting

- Free, on this computer: `z3d zetta asset export <source> --format obj`
  (an asset id or a local `.glb`; `obj` or `stl`; FBX needs `refine convert --to FBX`).
  Transforms are baked in. Models with compressed geometry are refused: convert those on the
  server.
- On the server (paid): `z3d zetta refine convert <id> --to usdz` (`gltf`, `fbx`, `usdz`, `obj`,
  `stl` or `3mf`), with
  `--quad`, `--faces N`, `--pivot-bottom`, `--scale X`, `--orientation`, `--texture-size`,
  `--texture-format`, `--flatten-bottom`, `--with-animation`.

z3d games use GLB: convert only for other tools.

## Chaining a game-ready character

```bash
z3d zetta generate -i hero-front.png --view back=hero-back.png --quality high --max-credits 80
z3d zetta asset wait 1234 --timeout 90s
z3d zetta refine retopo 1234 --faces 8000 --quads --max-credits 60
z3d zetta asset wait 1235 --timeout 90s
z3d zetta asset rig-check 1235
z3d zetta refine rig 1235 --rig-type biped --rig-format glb --max-credits 30
z3d zetta asset wait 1236 --timeout 90s
z3d zetta import 1236 --name hero --size 1.8
```

Price the whole chain with `--dry-run` on each step and get one yes for it. For the same chain
over many inputs, use a pipeline (`pipelines.md`).
