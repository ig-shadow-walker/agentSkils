---
name: z3d-aaa-debug
description: Finding and fixing what's wrong in a z3d game, fast - from the symptom to the first thing to check (a crash, a blank or black picture, nothing visible, input that does nothing, physics that misbehaves, an animation that doesn't play, effects that don't show, a look that's wrong, slow frames), the triage order, and profiling one change at a time. Use when a game crashes, shows nothing, behaves wrongly or runs slowly.
---

# Debugging (AAA)

Reproduce first, then find the part that owns the problem, fix the cause there, and prove the
fix on the exact path that broke. The tools are in z3d-project, z3d-testing and each area's
skill; this skill is where to look first.

## Triage

1. Reproduce it the way the user did: the same command, scene and input. Write it as a
   playtest when you can, so the fix can be proved and stays fixed.
2. Read the errors: `z3d check`, then the game's log (`z3d run --json` events, or
   `.z3d/background.log` for the background game). Fix the first error first.
3. Make sure the game you're looking at is the code you changed: a window opened with
   `z3d run` is never rebuilt for code changes (`z3d stop`, then run again).
4. Find the owning part: settings, scene files, the game's code, physics, rendering and the
   look, animation, effects, input, sound, interface.
5. Fix the cause in that part, then rerun the exact path that broke (the playtest, the
   picture), and the playtests around it.

## Symptom, then first check

| Symptom | Likely cause | First check |
| --- | --- | --- |
| "The game stopped before it could answer" | it crashed while starting | the end of `.z3d/background.log`; settings in `[input]`, `[audio]` and `[text]` are read as the game starts |
| Picture is blank (`z3d shot` says "blank") | no camera, nothing loaded yet, or the camera points at nothing | `z3d query Camera`; wait a few steps after starting; `z3d shot --from 0,20,-20 --at 0,0,0` |
| Picture is black or very dark | no light, lights without shadows set wrongly, fog over everything, or an effect returning black | `z3d query DirectionalLight`; `z3d render` (look, effects); `z3d render set effect.<name>.enabled false` one at a time |
| Something isn't visible | not spawned, hidden, too small or far, behind the camera, wrong layer | `z3d query name:<name>` then `z3d describe <address>` (its `Transform`, `Visibility`); `z3d shot --colliders` |
| Model doesn't show | wrong path or still loading | `z3d check` (missing files); `z3d model assets/models/<file>.glb`; wait steps before the shot |
| Input does nothing | the action isn't bound, the context isn't active, or code reads the wrong action | `z3d input`; `z3d press <action>` then `z3d query` on what should change (z3d-input) |
| Falls through the floor, or flies off | no collider, a collider of the wrong size or place, spawned overlapping, too fast for its collider | `z3d shot --colliders`; `z3d physics`; continuous collision for fast bodies (z3d-physics) |
| Trigger never fires | not a sensor, the layers don't meet, no events read | `z3d physics touching <address>` (z3d-physics) |
| Animation doesn't play | clip name, state machine stuck, model not loaded | `z3d anim show <address>` (z3d-animation) |
| Effect doesn't show | still loading, too small or far for the camera, budget, washed out by blending | `z3d fx show <address>` (z3d-particles' pitfalls) |
| Look or shader wrong | a shader mistake leaves the effect out; MSAA turns off depth effects | `z3d check` (shader line numbers); `z3d look show <look>`; the log's warnings |
| Text shows boxes | no font has those characters | `z3d text` |
| A playtest passes once, fails the next time | randomness or system order | `z3d playtest <file> --twice` lists the differences (z3d-testing) |
| Slow frames | GPU, render thread or the game's own update | profiling, below |

## Profiling

Measure the game as players get it: `z3d run --release`, at the busiest moment.

1. Fix the scenario: the window size, the level (`z3d render level <level>`), the place in the
   game, what the camera sees.
2. Uncap it: `z3d render set target_fps max` and `z3d render set vsync false`, then
   `z3d profile --seconds 10`. It says what limits the frame rate.
3. The GPU limits it: render scale, anti-aliasing, ambient occlusion, shadow map size, bloom,
   image effects, overlapping transparent particles. The render thread: too many separate
   things drawn, shadowed lights (`shadows.max_lights`), unshared materials (z3d-aaa-art's
   technical art). The update: the game's own systems and physics; render settings won't help.
4. Change one thing, profile the same scenario again, then check pictures and playtests for
   what the change broke.

In order of payoff, usually: share meshes and materials for repeated things · reuse spawned
things (bullets, effects, pickups) instead of spawning and despawning each frame · fewer
shadowed lights and smaller shadow maps · fewer image effects · simpler versions of far
things · fewer, smaller particles · simpler colliders · no allocation in systems that run every
frame. Try those before cutting what makes the hero readable.

## Common mistakes

Guessing without reproducing · profiling a debug build · cutting visual detail before checking
render scale, effects, shadows and sharing · ignoring warnings in the log because the picture
looks fine · fixing a symptom in the interface when the game's state is wrong · shipping an
imported model without checking its scale, colliders, clips and cost.
