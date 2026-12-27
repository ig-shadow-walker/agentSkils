# Zetta 3D API Notes

Use the script for all of this; read on when choosing between options, or when calling the API yourself. The full, current reference is at https://zetta3d.ai/developer-docs, and it wins over this page.

- Base address: `https://api.zetta3d.ai/api`
- Every request: `Authorization: Bearer $ZETTA_API_KEY`
- Never call it from game code. The key would be public.

## Engines and polygon counts

| Script | API `model` | Triangles | Quads | Notes |
| --- | --- | --- | --- | --- |
| `n3` | `n3` | 20,000–2,000,000 (5,000,000 with `--ultra`) | no | the most detail; a prompt goes straight to 3D; `--negative-prompt` works here |
| `n2.5` | `n25` | 1,000–1,000,000 (2,000,000 with `--ultra`) | 1,000–150,000 | the only one with `--kind lowpoly`: 1,000–20,000 triangles or 500–10,000 quads |
| `np1` | `np1` | 48–20,000 | no | clean topology, close to the number asked for |
| `np1.5` | `np15` | 48–50,000 | 48–25,000 | as np1, larger, and quads |

Quads come back as FBX, because GLB only holds triangles. For a browser game ask for triangles.

Sensible browser budgets: a hero 20,000–60,000 triangles, an enemy on screen several times 5,000–15,000, a prop 500–5,000, anything instanced as low as it still reads.

Textures: `standard`, `hd`, and `8k` (n3, np1 and np1.5; never with quads). `8k` is for close-ups in films; a browser game wants `standard` or `hd`, shrunk with `tool convert --texture-size`.

## Making a model

`POST /3d/generations`, with an `Idempotency-Key` header of your own (up to 128 characters; the same key returns the same job and charges once):

```json
{
  "spec": { "generation": { "base": "textured", "modifiers": ["pbr", "custom_face_count"] } },
  "model": "n3",
  "prompt": "a weathered bronze fox statue",
  "faceCount": 60000
}
```

- `base`: `textured`, `geometry_only` or `lowpoly`.
- `modifiers`: `pbr`, `custom_face_count` (with `faceCount`), `detailed_geometry` (ultra), `detailed_texture` (hd), `extreme_texture` (8k), `multi_view` (with `multiViewImages`), `generate_parts`.
- One source: `prompt` (up to 1,024 characters), `imageUrl`, or `multiViewImages` with a `front` and at least two of `left`, `back`, `right`.
- Also: `polygonType: "quadrilateral"`, `delight`, `textureAlignment: "original_image" | "geometry"`, `negativePrompt`, `title`.

`POST /3d/quote` with `{ "generation": {…}, "model": "n3" }` or `{ "postProcess": ["auto_rigging"] }` answers the price without making anything.

A picture on this machine is sent first: `POST /3d/uploads` with `{ "contentType": "image/png" }` answers an `uploadUrl` to `PUT` the bytes to and a `fileUrl` to use as `imageUrl`, good for a day. Pictures go up to 32 MB, models to 512 MB.

## Following a job

`GET /3d/generations/:id` answers `generation.status`: `pending`, `queued`, `processing`, `saving`, then `success`, `failed` or `cancelled`. Ask every five seconds or so. On success `generation.result.files` lists what came back (`type`, `label`, `url`, `bytes`) and `generation.result.thumbnail.url` is a preview picture. The links last about 15 minutes; asking again gives fresh ones, any time, for free.

Each plan runs a set number of jobs at once. One more answers `409 JOB_LIMIT_REACHED`: wait, don't retry in a loop.

## Tools

One tool per job, on a finished model (`sourcePostId`) or a file's address (`sourceFileUrl`), up to 150 MB: `{ "spec": { "postProcess": ["smart_topology"] }, "sourcePostId": 1234, … }`.

| Script | API tool | Its fields |
| --- | --- | --- |
| `tool retopo` | `smart_topology` | `faceCount` 500–20,000 (quads 500–10,000) or `faceLevel`, `polygonType`, `bake`, `unwrapUvs` |
| `tool parts` | `ai_segmentation`; `smart_segmentation` with `--rebuild` | `segmentGranularity` simple, balanced or detailed; `prompt` |
| `tool uv` | `smart_uv` | under 80,000 triangles; `bake` |
| `tool texture` | `retexture`, `retexture_hd`, `retexture_8k` | `imageUrl` (needed), `enablePBR`, `delight`, `textureAlignment` |
| `tool rig` | `auto_rigging` | `rigType`, `rigSpec`, `rigOutFormat` |
| `tool animate` | `animation_retarget` | `animations` (1–5, each charged), `animationOutFormat`, `animateInPlace` |
| `tool convert` | `convert_format` | `outputFormat`, `faceCount`, `textureSize` 128–4096, `textureFormat`, `scaleFactor`, `pivotToCenterBottom`, `flattenBottom`, `exportOrientation` |

`POST /ai/rigging-precheck` with one to four pictures of a model says what body it has: `biped`, `quadruped`, `hexapod`, `octopod`, `avian`, `serpentine`, `aquatic`, `others` or `unknown`, with a confidence and a reason. Free.

## Errors

JSON with a `code` and a `message` written to be shown to a person.

| Answer | What to do |
| --- | --- |
| `401 INVALID_API_KEY` | the key is wrong or was revoked; the person makes a new one |
| `402` / `INSUFFICIENT_CREDITS` | say how many are needed and how many there are; don't buy any |
| `403 PLAN_REQUIRED`, `PLAN_CAPABILITY_REQUIRED` | the plan doesn't include this; say so once |
| `400 MODEL_CAPABILITY_UNSUPPORTED` | that engine can't do that option; see the tables above |
| `409 JOB_LIMIT_REACHED` | too many jobs at once; wait for one |
| `409 GEN3D_NOT_READY` | the model a tool should work on isn't finished |
| `429 RATE_LIMITED` | wait for `Retry-After` seconds |
| `5xx` | try again with the same `Idempotency-Key` |
