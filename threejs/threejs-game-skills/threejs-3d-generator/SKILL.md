---
name: threejs-3d-generator
description: "Generate, texture, rig, animate, split, retopologise, convert, and download 3D assets for Three.js games with the Zetta 3D API. Use for text-to-3D, image-to-3D, game-ready GLB/FBX hero characters, creatures, vehicles, buildings, props, weapons, auto-rigging, ready animations, model retexturing, UV unwrapping, and clean low-poly topology; not for procedural kits (threejs-aaa-graphics-builder) or real-time VFX (threejs-aaa-vfx-builder). Pair with threejs-image-generator for concepts first."
---

# Three.js 3D Generator

Production 3D assets for browser games, prepared for Three.js. Models are made with the Zetta 3D API (`https://api.zetta3d.ai/api`).

From Majid Manzarpour's [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills), modified by Zetta 3D to use its own API. See `LICENSE.txt`.

Resolve `<this-skill-dir>` from the actual loaded skill file. Resolve sibling skills beside it first, then use the runner's discovered paths. Do not mix installed versions or assume a particular home directory.

## References

| File | Read it when |
| --- | --- |
| `references/api-notes.md` | choosing an engine, a polygon count or a tool; calling the API without the script; reading an error |
| `references/threejs-integration.md` | importing outputs into a browser game, GLB/FBX loading, root motion, animation wiring |
| `references/image-generator-workflows.md` | pairing `threejs-image-generator` for concepts, textures, UI art, or image-to-3D inputs |

## API key

The script needs only Python 3.10 or later. It reads `ZETTA_API_KEY` (or `--api-key`). The person makes a key at https://zetta3d.ai/api-keys; keys come with a paid plan. Keys never go in skill files, game code, or reports.

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py probe             # ZETTA_API_KEY=SET|MISSING
python3 <this-skill-dir>/scripts/threejs_3d_asset.py probe --validate  # also prints the plan and the credits left
```

Keys defined only in a shell profile can be absent from the process env. If the plain probe unexpectedly prints MISSING, use `threejs-game-director/scripts/probe_asset_credentials.sh`, which sources the profile and probes all the keys at once.

If the person has Zetta 3D connected to their agent as an MCP server, or the `zetta3d` command line, either can make the same models; use whichever is already set up.

## Money first

Models cost credits (1 credit is €0.01), and the credits are the person's. Every paid command follows the same steps:

1. Run it with `--dry-run`. It prints the price and uploads and spends nothing.
2. Tell the person the price and the credits they have, and get a yes. One yes can cover a list of assets with a total.
3. Run it again with `--max-credits` set to what they agreed to. Without it the script refuses to spend.

`--yes` skips the limit; use it only when the person said to spend freely. A failed job is refunded by itself. Never buy credits or change a plan for them.

## Commands

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py --help
```

Text to 3D, priced and then made:

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py text \
  --prompt "game-ready sci-fi hover bike, sleek armored panels, strong readable silhouette, layered hard-surface detail, front facing, no text" \
  --engine n3 --faces 60000 --texture hd --dry-run

python3 <this-skill-dir>/scripts/threejs_3d_asset.py text \
  --prompt "game-ready sci-fi hover bike, sleek armored panels, strong readable silhouette, layered hard-surface detail, front facing, no text" \
  --engine n3 --faces 60000 --texture hd --max-credits AGREED \
  --checkpoint artifacts/hover-bike-job.json --download --out-dir assets/models/hover-bike
```

Image to 3D from a generated concept, and from several views of the same object:

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py image \
  --image assets/concepts/hover-bike-front.png --engine n3 --faces 60000 \
  --texture-alignment original_image --delight --max-credits AGREED \
  --download --out-dir assets/models/hover-bike

python3 <this-skill-dir>/scripts/threejs_3d_asset.py views \
  --front front.png --left left.png --back back.png --max-credits AGREED --download
```

`--engine`:

| Engine | Choose it for |
| --- | --- |
| `n3` *(default)* | hero assets: the most detail, 20,000 triangles and up |
| `np1` | anything drawn many times, or on a phone: a clean mesh built to `--faces`, 48–20,000 triangles |
| `np1.5` | the same up to 50,000 triangles, or quads |
| `n2.5` | low-poly (`--kind lowpoly`) and quads at any size |

Rework a finished model. `--input` is a model's id, a link, or a file; a file is added to the person's library for free:

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py tool retopo  --input ID --faces 8000 --max-credits AGREED --download
python3 <this-skill-dir>/scripts/threejs_3d_asset.py tool texture --input ID --image assets/concepts/rusty.png --texture hd --max-credits AGREED --download
python3 <this-skill-dir>/scripts/threejs_3d_asset.py tool parts   --input ID --detail balanced --max-credits AGREED --download
python3 <this-skill-dir>/scripts/threejs_3d_asset.py tool uv      --input ID --max-credits AGREED --download
python3 <this-skill-dir>/scripts/threejs_3d_asset.py tool convert --input ID --format GLB --texture-size 1024 --texture-format WEBP --pivot-to-center-bottom --max-credits AGREED --download
```

Look, fetch and tidy up, all free:

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py list --search bike
python3 <this-skill-dir>/scripts/threejs_3d_asset.py status ID
python3 <this-skill-dir>/scripts/threejs_3d_asset.py download ID --out-dir assets/models
python3 <this-skill-dir>/scripts/threejs_3d_asset.py cancel ID      # only before it starts; refunded
```

Look in the library before making something again: a model that is already there is free to download.

Animated character: model, free rig check, skeleton, a check of that skeleton, then animations. Use a checkpoint and stop between stages to look before spending on the next:

```bash
python3 <this-skill-dir>/scripts/threejs_3d_asset.py character \
  --prompt "stylized cyber runner character, T-pose, full body, arms and legs apart, game-ready outfit, readable silhouette" \
  --animations idle,walk,run,jump --dry-run

python3 <this-skill-dir>/scripts/threejs_3d_asset.py character \
  --prompt "stylized cyber runner character, T-pose, full body, arms and legs apart, game-ready outfit, readable silhouette" \
  --animations idle,walk,run,jump --max-credits AGREED \
  --checkpoint artifacts/cyber-runner-job.json --stop-after model --out-dir assets/models/cyber-runner

# After looking at the downloaded model and its preview:
python3 <this-skill-dir>/scripts/threejs_3d_asset.py resume artifacts/cyber-runner-job.json --max-credits AGREED --stop-after rig
# After looking at the rigged model:
python3 <this-skill-dir>/scripts/threejs_3d_asset.py resume artifacts/cyber-runner-job.json --max-credits AGREED

python3 <this-skill-dir>/scripts/threejs_3d_asset.py character \
  --prompt "stylized wolf, standing on all fours, four legs planted and separated, full body" \
  --rig-type quadruped --animations walk --max-credits AGREED \
  --checkpoint artifacts/wolf-job.json --stop-after model --out-dir assets/models/wolf
```

`--max-credits` is the limit for the whole character, every stage together.

## Resuming and Recovery

`--checkpoint PATH` works on `text`, `image`, `views`, every `tool`, and `character`. It records each job's id as soon as it is accepted, each stage's status, and the files saved; no API key and no file links go in it. Use a separate checkpoint per job. An existing checkpoint is resumed, not overwritten, and only one process can use it at a time.

To let a single job run in the background, leave `--wait` and `--download` out, keep the printed id or the checkpoint, and `resume CHECKPOINT` later. Resuming a character reuses the finished stages and carries on to the animations unless `--stop-after model|rig|animations` says otherwise. A stage that failed was refunded, and resuming makes it again. The checkpoint holds absolute local paths, so keep the files it points at in place.

Each stage is sent with its own idempotency key, saved before anything is sent. If the connection drops at the worst moment, resuming sends the same key and gets the job that was already made: nothing is paid for twice. Without a checkpoint, run `list` before sending a job again.

The script says what went wrong in one line of JSON on stderr, with a `category`: `missing_credentials`, `credentials`, `plan`, `exhausted_credits`, `spend_not_confirmed`, `busy` (the plan's number of jobs is already running), `invalid_input`, `job_failed`, `pending` (still running when the wait ended) and `transient`.

For coordinated games follow `threejs-game-director/references/asset-recovery.md`; continue independent implementation while generation runs. Explicitly procedural or no-external-service requests override generated-asset defaults. Record pending jobs and user corrections in the project note, preserving completed assets instead of repeating generation.

## Rigging and animation guardrails

| Rule | Requirement |
| --- | --- |
| Source mesh | One fused mesh in a full-body, symmetric T-pose or A-pose: arms away from the body, legs apart, head to feet in frame, nothing held or stuck to it. Leave `--quads`, `--parts` and `--kind untextured` out. Look at the preview before rigging. |
| Rig check | `rig-check ID` is free and says which body it sees. `character` runs it by itself and stops when it can't tell or disagrees with `--rig-type`. An unclear pose means making the model again, not `--force-rig`. |
| Skeleton check | `character` runs `validate-rig` on every skeleton before it pays for animations, and tries once more when one comes back unusable (`--rig-retries`). Run it yourself after `tool rig`. |
| What to animate | `tool animate` takes the id of the **rigged** model, not of the model it was made from. |
| Animations | Bipeds: idle, walk, run, jump, climb, dive, slash, shoot, hurt, fall, turn. Quadrupeds, hexapods and octopods: walk. Serpentine and aquatic: march. Avian and others: none yet, so move their bones in code. Up to five at a time, each charged. |
| Clip names | The clips come back in one GLB, in the order asked for, with names that mean nothing. Match them by position (`references/threejs-integration.md`). |
| Root motion | Prefer leaving `--in-place` off and taking the horizontal part out at import (`references/threejs-integration.md`). |
| Bone names | `--bones mixamo`, `unity`, `unreal`, `vrm` or `actorcore` names a biped's bones for clips from elsewhere. For the ready animations leave it out. |
| After download | Run `validate-animation FILE` and look at the track counts before wiring an `AnimationMixer`. |

## Quality

Improve the user's prompt with material, silhouette, camera readability, scale, and game-use constraints. Match the polygon count and texture size to the performance budget: give `--faces` up front, or run `tool retopo` for a clean runtime mesh, which keeps the look by baking the old textures onto it. Use generated 3D as hero content and build the surrounding prop kit procedurally.

Inspect unpaused in-game motion after integration: clip transitions, deformation, root motion, foot sliding, and attack/contact timing. Use the QA motion pass for animated work; a successful download or skeleton check is not proof of good animation.

Report model ids, checkpoint and output paths, engine, polygon count, texture setting, animations, credits spent, Three.js import notes, renderer diagnostics before and after import, active-play screenshots, observed motion, and anything that failed. Put detailed evidence in the project artifact for the lead's consolidated report.
