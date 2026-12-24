# Meshy commands

Every paid command takes `--dry-run`, `--max-credits N`, `--yes`, `--wait`, `--timeout <duration>`,
`--out <folder>` (wait, then download) and `--format` (which files with `--out`). Local pictures
(PNG, JPEG, WebP, up to 20 MB) and models (up to 100 MB) are sent inline; an https address is sent
as it is. Prices are credits on the person's Meshy account, from https://docs.meshy.ai/en/api/pricing.

## Text to 3D: `z3d meshy text-to-3d` and `z3d meshy refine`

Meshy makes a text model in two stages: the preview (the mesh) and the refine (its texture).

`z3d meshy text-to-3d -p "<what>"`: the preview. 20 credits (meshy-7.1, meshy-6, meshy-7), 5 on
meshy-6-lite or Smart Topology; Ultra geometry +5.

| Flag | What it does |
| --- | --- |
| `-p`, `--prompt` | What to make, up to 800 characters |
| `--model` | latest (meshy-7.1, default), meshy-7.1, meshy-6, meshy-6-lite, meshy-7 (retiring 2026-12-31), meshy-t2, meshy-t2.5 |
| `--smart-topology` | Clean game topology (meshy-t2.5 unless `--model meshy-t2`); triangles only |
| `--geometry standard\|2k\|4k` | Ultra detail (2k: meshy-7.1 or meshy-7; 4k: meshy-7.1) |
| `--remesh`, `--no-remesh` | Remesh after generating (default only on meshy-6-lite) |
| `--quads` | Quad topology (remeshed standard models) |
| `--polycount N` | Faces: remeshed 100–300,000 (default 30,000); meshy-t2 100–15,000; meshy-t2.5 100–30,000 |
| `--decimation ultra\|high\|medium\|low` | A preset density instead of `--polycount` |
| `--pose a-pose\|t-pose` | For characters to rig |
| `--target-format glb` (repeat) | Only these formats (glb, obj, fbx, stl, usdz, 3mf); faster |
| `--auto-size`, `--origin bottom\|center` | Meshy guesses the real height and resizes |
| `--alpha-thumbnail`, `--moderation` | A transparent thumbnail; screen the prompt |
| `--refine` | Texture it too: waits for the preview, then starts the refine; priced together |

`--quads` or `--polycount` on a standard model turn remeshing on (they only apply to a remeshed
mesh). With `--refine`, the texture flags below go on the same command.

`z3d meshy refine <preview-id>`: textures a finished preview. 10 credits (2K, 4K), 15 at 8K.

| Flag | What it does |
| --- | --- |
| `--texture-prompt "<text>"` | Describe the texture (up to 800 characters) |
| `--texture-image <picture>` | Or texture from a picture |
| `--pbr` | Metallic, roughness and normal maps too |
| `--texture-resolution 2k\|4k\|8k` | 4K and 8K need the meshy-7, meshy-6 or latest texture model |
| `--texture-model` | latest, meshy-7, meshy-6, meshy-6-lite, meshy-n1 (2K base colour from a picture only) |
| `--keep-lighting` | Keep baked highlights and shadows (meshy-6 only) |

## Image to 3D: `z3d meshy image-to-3d` and `z3d meshy multi-image-to-3d`

`-i <picture>` (one; multi-image: 1–4 views of one object, the front first) or `--image-task <id>`
(a finished text-to-image or image-to-image task). Price: the mesh (20, or 5 on meshy-6-lite and
Smart Topology) + 10 for the texture (15 at 8K); Ultra geometry +5. Takes the mesh flags above
(`--model`, `--smart-topology` on image-to-3d only, `--geometry`, `--remesh`, `--quads`,
`--polycount`, `--decimation`, `--pose`) and:

| Flag | What it does |
| --- | --- |
| `--no-texture` | An untextured mesh (mesh price only) |
| `--texture-model` | meshy-7 (PBR, up to 8K), meshy-6, meshy-6-lite (2K), meshy-n1. Multi-image: meshy-7 or meshy-n1 |
| `--pbr`, `--texture-resolution`, `--texture-prompt`, `--keep-lighting` | As for refine |
| `--texture-image <picture>` | A texture reference (multi-image: 1–4, the front first) |
| `--no-enhance` | Use the picture as it is (meshy-6, meshy-7.1) |
| `--keep-pre-remesh` | Also keep the GLB from before remeshing |
| `--multi-view-thumbnails` | Front, right, back and left thumbnails |
| `--target-format`, `--auto-size`, `--origin`, `--alpha-thumbnail`, `--moderation` | As above |

Multi-image to 3D has no Smart Topology and no 4K geometry.

## Remesh and retexture

`z3d meshy remesh <model>`: a task id, a model file (GLB, glTF, OBJ, FBX, STL) or an address. 5 credits.
`--quads`, `--polycount N` (100–300,000), `--decimation`, `--target-format` (glb by default; fbx,
obj, usdz, blend, stl, 3mf), `--alpha-thumbnail`.

`z3d meshy retexture <model>`: 10 credits (8K 15). One look: `-p "<style>"`,
`--style-image <picture>`, or `--view-image <picture>` 1–4 times (with `--model meshy-7` or
`--model meshy-n1`).
`--model` (latest, meshy-7, meshy-6, meshy-6-lite, meshy-n1), `--keep-uv`, `--pbr`,
`--texture-resolution`, `--keep-lighting`, `--target-format`, `--alpha-thumbnail`.

## Characters: rigging check, rigging, animation, motion

`z3d meshy rig-check <task-id>`: 1 credit. Its `task.result` says `riggable`, `animatable`,
`animation_type` (biped, quadruped, other) and `reasons` (not_a_character, has_base,
not_standing, limbs_not_separated, facing_away, too_many_faces, …).

`z3d meshy rig <model>`: a task id, a .glb file facing +Z, or an address; at most 380,000
triangles. 5 credits. `--quadruped`, `--height <metres>` (bipeds default to 1.7),
`--skeleton` (meshyrig by default; mixamo, ue5_mannequin, unity_humanoid, max_biped,
maya_human_ik, blender_rigify_basic_human, cc5_hd_neutral_base, daz_genesis9), `--fingers`.
The result has the rigged character (glb, fbx) and walking and running clips
(`--format walking-glb`, `running-glb` …).

`z3d meshy animations`: the preset library, free. `--search <word>`, `--category` (bipeds:
WalkAndRun, BodyMovements, DailyActions, Fighting, Dancing; quadrupeds: the animal, such as dog
or horse), `--sub-category`, `--rig biped|quadruped`. Use each action's `action_id`.

`z3d meshy animate <rig-id> --action 4 --action 92`: 1–10 preset actions, one GLB/FBX with a
clip each, 3 credits per action. Or `--motion <motion-id>` (bipeds; priced as one action).
Then one of `--fps 24|25|30|60`, `--usdz`, `--armature`.

`z3d meshy motion -p "<the move>" --duration 4`: a clip from text, 2–10 seconds in steps of
0.5. `--mode prime` (default, FBX, 10 credits) or `--mode swift` (BVH, 3 credits).

## Pictures: text to image, image to image

`z3d meshy text-to-image -p "<what>" --model nano-banana-2`: `--model` is required: nano-banana
(3), nano-banana-2 (6), nano-banana-2-lite (3), nano-banana-2-1 (4), nano-banana-pro (9, Pro
plan), gpt-image-2, gpt-image-2-5-flare, gpt-image-2-5-sunburst, gpt-image-2-6-flare,
gpt-image-2-6-sunburst (9). `--multi-view`, `--pose a-pose|t-pose` (nano-banana with a pose runs
on nano-banana-pro), `--aspect` (1:1, 16:9, 9:16, 4:3, 3:4; 3:2 and 2:3 on gpt-image models),
`--transparent`.

`z3d meshy image-to-image -p "<change>" --model nano-banana-2 -i <picture>`: 1–5 pictures, or
`--image-task <id>`; the same models (gpt-image models 12 credits), `--multi-view`, `--aspect`,
`--transparent`.

## Tasks, files and the balance (free)

- `z3d meshy balance`: `balance`, `monthly_credits`, `permanent_credits`.
- `z3d meshy task get <id>`: status, progress, files and Meshy's own record (`task`).
- `z3d meshy task wait <id> --timeout 90s`: exit code 10 while it runs; `--out <folder>` downloads.
- `z3d meshy task list`: the newest tasks of every kind; `--kind text-to-3d`, `--page`,
  `--page-size` (up to 100), `--oldest`.
- `z3d meshy download <id> --out <folder>`: the main file (the GLB; an image task's pictures; a
  motion's clip). `--format` picks others (repeat): glb, fbx, obj, usdz, stl, 3mf, textures,
  thumbnail, images, all, or a label `z3d meshy task get` shows.
- `z3d meshy import <id> --name <name> --size <metres>`: see SKILL.md.

`--kind` names a task's kind when z3d should not look for it: text-to-3d, image-to-3d,
multi-image-to-3d, remesh, retexture, rig, rig-check, animate, motion, text-to-image,
image-to-image. Commands print it in `next`; without it z3d finds the task by itself.

## Errors

| Code (exit) | Meaning |
| --- | --- |
| NOT_CONNECTED, UNAUTHORIZED (3) | No key, or Meshy refused it: the person runs `z3d connect meshy` |
| INVALID_INPUT, BAD_REQUEST (2) | Options Meshy refuses; nothing was created |
| FORBIDDEN (4) | Moderation, a plan restriction, or an input Meshy can't use |
| INSUFFICIENT_CREDITS, SPEND_NOT_CONFIRMED, SPEND_LIMIT (5) | Credits, or no yes yet |
| NOT_FOUND (6) | No such task (Meshy keeps them 3 days) |
| RATE_LIMITED (8) | Too many requests, or too many tasks queued for the plan: wait |
| JOB_FAILED (9) | The task failed; Meshy refunded it. `details.taskError` says why |
| WAIT_TIMEOUT (10) | Still running: wait again |
