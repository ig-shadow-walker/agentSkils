# Generating models

`z3d zetta generate` makes a 3D model from a text prompt, one picture, or several views. It's
paid: price it with `--dry-run`, then spend with `--max-credits N` (SKILL.md, Money). Each run
makes a new asset in the person's library and prints its id.

## Inputs

Give one of these, never two:

| Input | Flag | Example |
| --- | --- | --- |
| Text (up to 1,024 characters) | `-p`, `--prompt` | `-p "a stylised wooden treasure chest"` |
| One picture | `-i`, `--image` | `-i chest.png`, `-i https://…/chest.jpg`, `-i image:812` |
| Several views | `--view slot=picture`, repeated | `--view front=f.png --view back=b.png` |

- Pictures: a local file (PNG, JPEG or WebP, 128–5000 px per side, at most 8 MB), an `https://`
  URL, or `image:<id>` from the image library. Local files are checked and uploaded for you.
- Views: slots `front`, `back`, `left`, `right`. A `front` and at least one other are required;
  `--draw-missing` draws the missing sides with AI from what you gave.
- Text: on `n3` (the default) and `n2` the prompt goes straight to the engine; no picture is
  drawn. `--negative-prompt "…"` says what to leave out (up to 255 characters; `n3` only, with a
  prompt alone). On the other engines a picture is drawn from the prompt first (after the spend
  is approved), then the model from it. For control over the design, draw the picture yourself
  first (`z3d zetta image generate` with `--for-3d`) and build from it.

## Engines

| `--engine` | Inputs | Quality | Texture | Polygons |
| --- | --- | --- | --- | --- |
| `n3` (default on a paid plan) | text (straight to the engine), picture, views | `high`, `ultra` | standard, detailed, extreme (8K) | high 20,000–2M (opens at 1M); ultra up to 5M (opens at 2M); triangles only; `--parts`, `--upscale`, `--negative-prompt` |
| `n2.5` | text, picture, views | `lowpoly`, `high`, `ultra` | standard, detailed | low-poly 1,000–20,000; high up to 1M; ultra up to 2M; quads 500–10,000 on low-poly, up to 150,000 otherwise; `--parts` |
| `n2` (free accounts' default) | text (straight to the engine), picture, views | `high`, `ultra` | standard | high 1,000–1.5M (opens at 1M); ultra up to 2M (opens at 2M); triangles only; no parts, no tuning options |
| `np1` | text, picture, views | — | standard, detailed, extreme | 48–20,000 triangles |
| `np1.5` | text, picture, views | — | standard, detailed, extreme | 48–50,000 triangles, or 48–25,000 quads |

- **Zetta N3** is the newest engine: the sharpest detail and 8K textures. With no `--engine` it's
  what a paid plan uses. It has no low-poly level and no quads (refused before anything is
  spent): for game budgets use `np1` / `np1.5` (clean topology to a polygon count) or
  `n2.5 --quality lowpoly`, or generate on N3 and `refine retopo` it.
- **Zetta N2** is the engine a free account uses, and its default there. Text, a picture or
  views, high or ultra, textured or geometry only, PBR, its own polygon count (open to every
  account), and all four views. None of the tuning options (`--texture-alignment`, `--auto-size`,
  `--delight`, `--autofix`, `--compress`, `--no-uv`, `--fast-texture`, `--seed`,
  `--texture-seed`), no detailed or 8K textures, no `--parts`, `--quads` or low-poly: each is
  refused before anything is spent.
- N1 is retired (`--engine n1` is refused).

`z3d zetta catalog engines` has the exact live limits (and marks the default and the free
accounts' default); `z3d zetta catalog entitlements` what the plan allows (`threeD.paidPlan`,
and `threeD.engines`, where `n2` is true on every account).

### Free accounts

A free account spends its free credits on plain Zetta N2 models: from text, a picture or views,
high or ultra, textured or not (geometry only is cheaper; ultra and a polygon count of its own
cost more; `--dry-run` shows the price). Everything else stops with PLAN_REQUIRED (exit code 4)
before anything is spent: the other engines (`--engine n3` says to use `--engine n2`), the
finishing tools (`refine *`), pipelines and private models. Pictures drawn for 3D
(`--draw-missing`) come out of its 10 free pictures. The model still imports like any other:
`z3d zetta import <id> --size <m>`.

## Options

| Flag | What it does |
| --- | --- |
| `--quality lowpoly\|high\|ultra` | High-res (default) or ultra detail (a paid extra) on n3, n2.5 and n2; low-poly on n2.5 only |
| `--no-texture` | Geometry only (cheaper) |
| `--pbr` / `--no-pbr` | PBR materials; on by default for textured models |
| `--texture-quality standard\|detailed\|extreme` | Texture detail; `extreme` (8K) on n3, np1 and np1.5 |
| `--faces N` | Polygon budget, within the engine's range; defaults to the most allowed, except n3 and n2, which open at 1M on high and 2M on ultra; another count is a paid extra |
| `--quads` | Quad topology (n2.5 and np1.5; not n3 or n2) |
| `--parts` | Split into separate editable parts (n3 and n2.5, geometry only, not low-poly) |
| `--negative-prompt "…"` | What the model should leave out, up to 255 characters (n3, with `--prompt` alone) |
| `--upscale` | Upscale a small input picture before building (n3, with `--image` or `--view`) |
| `--texture-alignment image\|geometry` | Fit the texture to the picture or to the mesh (default). This and the options below, up to `--texture-seed`, are not on n2 |
| `--auto-size` | Scale the model to real-world size |
| `--delight` | Remove baked-in lighting from the picture before texturing |
| `--autofix` | Clean up the picture before building (slower) |
| `--compress` | Smaller files with geometry compression (local exports can't read these) |
| `--no-uv` | Skip UV unwrapping |
| `--fast-texture` | Faster texturing, on a textured model at standard texture quality |
| `--seed N`, `--texture-seed N` | Reproducible results |
| `--remove-bg` | Remove the picture's background first (photos) |
| `--draw-missing` | With `--view`: draw the missing sides |
| `--title`, `--tag` (repeat), `--visibility public\|private` | Library details (private needs a paid plan) |

Options that don't work together are refused before anything is uploaded or spent (exit code 2),
with a message saying what to change. Options the plan doesn't allow, and anything but a plain
n2 model on a free account: exit code 4.

## Budgets for games

Pick by how close the camera gets and how many there are, not by how good the preview looks:

| Asset | Settings |
| --- | --- |
| Small props, pickups, set dressing (many on screen) | `--engine np1 --faces 1500` to `5000`, or `--engine n2.5 --quality lowpoly` |
| Hero props, weapons, vehicles | `--engine np1.5 --faces 8000` to `20000` (`--quads` if wanted), or n3 then `refine retopo` |
| Characters (to rig) | generate on n3 (the default), then `refine retopo --faces 8000 --quads` |
| Buildings, large pieces | `--engine n2.5 --quality lowpoly --faces 10000` to `20000`; split with `refine segment` if parts move |
| Cinematic close-ups, showcase pieces | n3 at `--quality ultra --texture-quality extreme`, retopologised for the game |
| Phones and the web | stay at the low end; check the game's budgets (z3d-render) |
| Stylised, toon or pixel looks | `--engine n2.5 --quality lowpoly`, simple shapes in the concept; `--texture-quality standard` |
| A free account | `--engine n2` (its default there); N2 is high-poly, so keep counts few and far from the camera, or move to a plan for retopology |

## Waiting and downloading

| Flag | Behaviour |
| --- | --- |
| *(none, for agents)* | Returns at once with the id; then `z3d zetta asset wait <id> --timeout 90s` |
| `--wait` | Waits for the job to finish |
| `--timeout 90s` | Stops waiting after this long; exit code 10, the job keeps running |
| `--out <folder>` | Waits, then downloads the result files there |
| `--format glb` | When downloading: only these formats |
| `--no-wait` | Returns at once, without downloading |

To put a model in the game, use `z3d zetta import <id>` rather than `--out`: it also sizes and
grounds it and records how it was made.

## Examples

```bash
# Text to a detailed model on N3 (the default), leaving out what isn't wanted
z3d zetta generate -p "a carved wooden treasure chest" --negative-prompt "text, logos" --dry-run

# Text to a low-poly prop (not on N3)
z3d zetta generate -p "a low-poly fox, stylised" --engine n2.5 --quality lowpoly --faces 3000 --dry-run

# A small photo of an object, cleaned up and upscaled first, at ultra with 8K textures
z3d zetta generate -i shoe.jpg --remove-bg --upscale --quality ultra --texture-quality extreme --max-credits 200

# A free account: a plain textured model on Zetta N2
z3d zetta generate -p "a ceramic teapot" --engine n2 --max-credits 50

# Four views, with the missing back drawn by AI
z3d zetta generate --view front=f.png --view left=l.png --view right=r.png --draw-missing --max-credits 150

# Quads at a fixed budget for a game
z3d zetta generate -i robot.png --engine n2.5 --quality lowpoly --quads --faces 8000 --max-credits 100

# The finest texture detail
z3d zetta generate -i vase.jpg --engine np1.5 --texture-quality extreme --max-credits 200
```
