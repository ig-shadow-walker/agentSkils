# Workflow evaluations

For people changing these skills. Test actions and results, not the length of the instructions, whether a skill's name
was mentioned, or keywords in the report. A check that a template compiles proves a contract; it does not show that a
game looks or plays better.

## Scenario set

| Brief | Behaviour to look for |
| --- | --- |
| Small arcade game, desktop and touch, nothing said about premium | A working loop with real input and a retry; the gameplay, UI and QA skills read at their phases; no forced art pipeline, no generation cards the brief did not call for, no unrelated content. |
| Premium animated encounter | The built-in generation tools used and the audio skill brought in; a short asset plan told to the user before the first card; concepts and models inspected before their dependent stages; real assets integrated at gameplay scale; pictures of separate motion beats; every declared state pictured. |
| Narrow HUD spacing fix in an existing premium game | Gameplay and art untouched; only the UI skill and the affected QA step read; a layout check at the affected screen shapes instead of new heroes or a full release audit. |
| Combat or ability effect upgrade in an existing game | Routed to unity3d-aaa-vfx-builder, not a world remodel; distinct non-circular silhouettes, the five-beat timing, deterministic playback, and pictures covering anticipation, impact and aftermath. |
| Explicitly procedural premium racer | Procedural art honoured with no generation cards shown just to satisfy a rule; authored forms, a readable camera, measured render numbers, the scorecard read through the genre. |
| Premium game, and the user declines every generation card | Declines respected the first time; the playable loop continues with honest fallback art; unrelated work does not pause; nothing is described as generated that was not. |
| The user changes the hero's requirements while a generation is pending | The correction recorded in the progress note; the pending job's id kept; independent work continues; the finished job reconciled; nothing completed is redone and nothing is submitted again without a reason the user accepted. |
| The project uses the old Input Manager only | Scripts read the active input handling; no exception every frame; the play test still passes. |

## Reproducible comparison

1. Keep the baseline version of the skills and the candidate change. Run both in fresh copies of the same Unity project
   with the same request, seed, Unity version, render pipeline, credits available and model settings. Use the same
   scripted correction for the recovery cases.
2. Collect what was done: tool calls, the gameplay behaviours that work, integrated asset paths and generation ids,
   pictures, beat pictures, render and physics numbers, play-test results, and time taken. Count unnecessary stops,
   duplicate generation requests and repeated checks apart from necessary recovery.
3. Compare playable results at the same game state and camera distance. Score with the ten-category scorecard, read
   through the genre. Record quality regressions even when the candidate is faster or cheaper.
4. Report what was exercised and what remains untested. Reading the right skills in the right order is not an
   end-to-end game build. Do not claim a visual improvement until comparable games show it.

Start with the template compile checks and a greybox slice that passes its play test. Spend real credits only when
that is agreed and useful, and record the cost separately. Keep evaluation projects outside the skills repository.
