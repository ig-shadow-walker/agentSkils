# Pipelines and batches

A pipeline is a saved recipe of steps, for example: picture → remove background → model →
retopology → rig. Each run starts from one seed (a picture, pictures of each side, or a model)
and runs every step on Zetta's servers. A batch starts one run per seed: a folder of concept
pictures becomes a folder of rigged characters, priced as one total.

Pipelines are the same ones as in the pipeline editor on zetta3d.ai (`/pipelines`), so a recipe
made in either place opens in the other.

## Write a recipe

A recipe is a YAML file. Steps have ids; `from:` names the step each one follows.

```yaml
version: 1
title: Enemy from concept art
steps:
  photo: { kind: seed_picture }
  clean: { kind: remove_background, from: photo }
  model: { kind: generate_3d, from: clean, engine: n25, quality: high }
  topo:  { kind: retopology, from: model, faces: 8000 }
  rig:   { kind: rigging, from: topo, rigType: biped, format: fbx }
```

- Settings use friendly names (`quality: high`, `polygonType: quad`); anything left out keeps
  the editor's default. `from: split.each` picks one output of a step that has several.
- One picture goes to `generate_3d` / `generate_smart_3d`; pictures of each side (`seed_views`,
  `draw_views`) go to the `*_multiview` steps.
- `z3d zetta pipeline schema` lists every step kind with its settings and four complete
  examples; `--json` adds the JSON Schema. It needs no connection.

## Check, save and price

```bash
z3d zetta pipeline validate pipelines/enemy.yaml
z3d zetta pipeline create --file pipelines/enemy.yaml
z3d zetta pipeline estimate 12 --seeds 20
```

- `validate` is free: it checks the recipe here and, when connected, on the server (with the
  price per run). Exit 2 lists each problem with its step; it also says what each run must give.
- `create` refuses a recipe that can't run, before saving anything, and prints the new id.
- `estimate` takes a pipeline id or a recipe file. Steps that fan out (isolating parts) cost more
  for each part found, so the price is a minimum.

## Draft one from a description

```bash
z3d zetta pipeline draft "a game-ready character from a photo, cut out, low-poly, rigged for Unity" --output text
z3d zetta pipeline draft "products from photos of each side, retextured" --create
z3d zetta pipeline draft "use quads everywhere" --from pipelines/enemy.yaml --output text
z3d zetta pipeline draft "add AI texturing at the end" --update 12
```

- An AI drafts the recipe and z3d prints it. It uses AI tokens (not credits) and needs a paid
  plan; at most 10 a minute.
- Nothing is saved unless `--create` (a new pipeline) or `--update <id>`. With `--output text`
  the printed recipe (its notes as `#` comments) can be saved straight into a recipe file, then
  checked and edited like any other.
- `--from` (a pipeline id or a recipe file) changes that recipe as asked instead of starting over.

## Change one

```bash
z3d zetta pipeline get 12 --output text
z3d zetta pipeline update 12 --file pipelines/enemy.yaml
z3d zetta pipeline update 12 --title "Enemy, rigged"
```

`pipeline get` shows a pipeline as a recipe (also one made in the editor): save its text into a
file, edit it, then `update`. `--raw` gives the stored graph instead.

## Run

```bash
z3d zetta pipeline run 12 art/concepts/goblin.png --dry-run
z3d zetta pipeline run 12 art/concepts/goblin.png --max-credits 300
z3d zetta pipeline batch 12 art/concepts/enemies --max-credits 3000
```

- A batch takes files, a folder of pictures, `image:<id>` pictures, or library model ids (for a
  pipeline that starts from a model). A pipeline that starts from pictures of each side takes
  `--views front=a.png,back=b.png` (a new `front=` starts the next run) or folders holding
  `front.png`.
- The whole batch is priced and checked against `--max-credits` before anything starts: show the
  person the total and get one yes for it.
- Runs and batches need a paid plan. With an API key a run uses the pipeline as saved.

## Draft runs: inputs given per run

AI texturing (and AI edit set to ask on each run) takes its description, reference picture or
pictures of each side from each run, not from the recipe. Such a run starts as a draft:

```bash
z3d zetta pipeline batch 12 art/concepts/enemies --draft
z3d zetta run set-input 88 paint --prompt "weathered bronze armour"
z3d zetta run set-input 88 paint --reference art/swatches/bronze.png
z3d zetta run set-input 88 paint --views front=f.png,back=b.png
z3d zetta run start 88 --max-credits 300
```

- `--draft` makes the runs without starting them, so it spends nothing. Without it, a pipeline
  that needs per-run input stops with RUN_NEEDS_INPUT.
- `run get` on a draft names each step still waiting for its input, with the `set-input` command.
- `set-input` takes `--prompt`, `--reference`, `--views`, or `--set key=value` for any other
  setting (recipe names, for this run only).
- `run start` is paid: the run's remaining estimate, under the same spend rules.

## Follow runs

```bash
z3d zetta run get 88
z3d zetta run wait 88 --timeout 90s
z3d zetta run outputs 88 --out downloads
```

- `run get` lists every step: status, asset id, error, and what the run is waiting for (with the
  next command), if anything.
- `run wait`: exit 0 when done (or waiting on you), 9 failed (refunded), 10 still running.
- A failed step: `z3d zetta run step-retry 88 <stepId> --set quality=ultra --max-credits 100`
  retries it, as it was or with changed settings (recipe names).
- Bring each output into the game with `z3d zetta import <id>`.

## When to use a pipeline

- The same steps for several assets (a set of enemies, a furniture kit): one batch, one price,
  consistent settings.
- A one-off model: run the commands directly (`refining.md`, Chaining).
