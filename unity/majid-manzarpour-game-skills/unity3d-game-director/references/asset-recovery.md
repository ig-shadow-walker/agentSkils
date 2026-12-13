# Asset jobs and recovery

Read this before treating a failed or declined generation as permission to downgrade the art. The user's constraints
come first: explicitly procedural art, "no generated assets" or a fixed credit budget do not call for a generation
attempt at all. Choose asset roles from the design, not from a quota.

How generation works here: generate_3d_model, process_model, run_pipeline and the picture tools each show the user a
card with the price in credits and a Generate button. Nothing is spent until they press it; declining is their right
and not an error. A finished model or picture lands in their Zetta library with an id, is imported with
import_generation or save_image_asset, and stays in the library whatever happens in the project.

## Start early, inspect between stages

1. Look in the library first (list_generations, list_images, find_assets in the project). Reusing a model the user
   already made costs nothing and respects what they liked.
2. Tell the user the plan in one short list before the first card, so the cards are not a surprise: which assets, what
   each is for, in what order.
3. Ask only for the high-value assets the current design needs. Record each one in Assets/Game/Docs/game-progress.md
   as soon as it is submitted: what it is for, its generation id or pipeline run id, and where it will go in the
   project. Keep building gameplay and UI while it runs.
4. Inspect between stages. Look at a concept picture before building 3D from it. Look at a new model (import it and
   capture_view around it) before paying for the next stage — retopology, UVs, texture, rig. Inspecting is your work,
   not a routine question for the user.
5. Try the asset in a representative playable scene — silhouette, scale, materials, motion at the real camera
   distance — before making a family of them. When requirements change, keep what was accepted, mark the jobs that are
   no longer wanted in the progress note, and do not regenerate automatically.

## Classify before recovering

| What happened | What to do |
| --- | --- |
| The user declined the card | Carry on with independent work. Use something from their library or a deliberate procedural alternative, and say which asset is affected. Do not show the same card again unless they ask. |
| Not enough credits, or the plan does not include this engine or operation | Keep the ids you have, stop retrying, and mark only the dependent work as blocked. Do not suggest ways around the limit; say what is waiting on it. |
| The request was refused as invalid (a combination of options that is not offered, a picture that cannot be used, a rig type that does not fit the model) | Correct that request from the tool's description and what the refusal says. A refused request does not mean generation is unavailable. |
| A job is slow, or its status cannot be read right now | It is still running, not failed. Check again later with list_generations or pipeline_run_status; keep working. Never submit it a second time to "be safe". |
| It is unclear whether the request went through (an error while submitting) | Look in list_generations (or list_pipelines and pipeline_run_status) for it before asking again. If it cannot be found, say so and let the user decide whether to submit again — a duplicate costs them twice. |
| The job failed | Read the reason. Retry once if it is a passing failure; if it fails the same way again, change the request or stop and report it. |
| The job succeeded but the result is malformed or does not suit the game | Keep it, and work out which stage went wrong. A rig that does not import as a skeleton, or a Humanoid avatar that fails to configure, is a failure, not a rig. Redo only that stage, and ask the user first when the retry costs credits they did not already agree to. |

## Progress and fallback

- Never sit and wait on a job. Leave it recorded as pending in the progress note, and continue everything that does
  not depend on it.
- One passing error is not a finished recovery attempt. After a confirmed blocker, or one bounded retry, put in the
  best alternative that fits the user's design and state the quality gap that remains.
- Do not quietly call a placeholder premium. A procedural-only brief is a valid art direction, not a failure to
  generate.
- Ask only when the answer changes cost, constraints or a material visual choice.
