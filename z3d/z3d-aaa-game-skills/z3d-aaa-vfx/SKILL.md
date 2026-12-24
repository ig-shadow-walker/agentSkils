---
name: z3d-aaa-vfx
description: Making game effects that read like a studio's in z3d - hits, abilities, spells, weapon fire, slashes, explosions, shields, portals, boosts and weather - with five-beat timing (wind-up, warning, impact, payload, aftermath), a distinct shape per effect, layered particles (.fx.toml), meshes and tweens, sockets on models, screen effects driven by the game (shockwaves, flashes) through EffectValues, budgets per level, and checking motion with picture sequences. Use when adding or upgrading effects; models and lighting are z3d-aaa-art, hitstop and shake are z3d-aaa-design.
---

# Effects (AAA)

Effects that read like crafted studio work: bold shapes, disciplined timing, contact with the
world, and bloom only where it belongs. The tools are z3d-particles (`.fx.toml` effects),
meshes and tweens (z3d-scenes, z3d-animation) and the look's image effects (z3d-render); this
skill is how to use them well.

## References

`references/vfx-recipes.md`: recipes per kind of effect (slash, projectile, beam, explosion,
shield, portal, boost, pickup), the screen effects for shockwaves and flashes (WGSL, driven
from code), and sockets. Read it when you build effects.

## Six rules

1. **Shape and value before bloom.** Every effect reads as a crisp dark-to-bright shape with
   bloom off (the look's `bloom = 0` while you check). Then add bloom so only hot cores, impact
   edges and flares glow: `glow` above 1 on those particles only, `emissive` above 1 on those
   meshes only, and the look's `bloom` kept modest (0.15 to 0.3).
2. **Five beats.** Signature effects are never flat loops or instant pop-ins:
   - wind-up (15 to 25% of it): energy gathers where the action starts, pulled inward;
   - warning (10 to 20%): the shape and place it will cover, readable in time to react;
   - hold and impact (5 to 12%): 50 to 110 ms of near-stillness, then a peak of one to three
     frames (a flash, a shockwave, a hitstop from z3d-aaa-design);
   - payload (30 to 45%): the effect's signature shape doing its job (a beam, a zone, a shield);
   - aftermath (15 to 25%): scorch, embers, settling smoke; nothing pops out.
   Impacts open in 30 to 70 ms and fade unevenly over 0.4 to 1.2 s, not as a symmetric fade.
3. **A distinct shape per effect.** Different abilities, weapons and hazards get different
   shapes: straight rails and beams, cones and wedges, square cages and grids, growing
   tendrils, chains and tethers, cresting waves, swarms, things dropped from above, curved
   walls and domes, dark cores pulling things in, jagged ground ruptures, branching arcs. Never
   recoloured spinning rings.
4. **Contact with the world.** Smoke, shields, beams and domes fade where they meet floors and
   walls instead of cutting through them: `soft` in an effect's `[look]` (0.2 to 0.5). Ground
   effects leave a mark: a scorch decal, dust, cracks.
5. **Repeatable and cheap.** Effects come from the game's clock (`Res<Time>`) and `Random`, so
   playtests and pictures repeat. Spawn pooled or one-shot effects, never one entity per frame;
   one-shots end with `Particles::once` or `TweenEnd::Despawn`.
6. **Tied to the character, camera and sound.** Wind-ups start at sockets on the model (a
   hand, a muzzle, a blade tip, a thruster: named children). The impact triggers hitstop,
   shake and a field-of-view punch (z3d-aaa-design) and its sound on the same frame
   (z3d-audio).

## Workflow

1. **Look at the game first.** Camera distance and angle, the look and its bloom, the palette,
   and the gameplay events that need effects (cast, hit, pickup, death, boost).
2. **Write a short brief per effect** in `design/effects.md`: its shape family (rule 3), three
   colours (a dark edge, a mid body, a hot core), its length and the five beats' timings, its
   sockets, and what it must never cover (hit areas, warnings, the next decision).
3. **Set up what's shared once:** the effect files in `assets/fx/`, the screen effects in the
   look (`references/vfx-recipes.md`), and a small Rust module that spawns effects on gameplay
   events.
4. **Layer each signature effect, three to five layers:** a dark backing for contrast, the main
   shape (particles or meshes), sparks or debris, the wind-up at the socket, a short light (a
   `PointLight` whose intensity tweens to 0), and a screen effect at the peak if it's big.
5. **Wire it to the game:** spawn on the event, end when done, and let players turn down
   flashes and shake (a setting that scales `Shake.strength` and the flash's strength).
6. **Check it in motion** (below), with bloom on and off, at the desktop and mobile levels.

## Budgets at the busiest moment

| | Desktop and high | Mobile |
| --- | --- | --- |
| Particles alive (CPU) | up to the look's `particles.cpu` budget | 10 000 or so (`[render.mobile]`) |
| Short-lived lights for effects | 3 at once, intensity back to 0 after | 0 to 1 (prefer a glowing plate on the ground) |
| Overlapping transparent layers covering the screen | 3 | 1 to 2 |
| Screen effects for impacts | shockwave and flash | flash only, or none (`enabled = false` at `[mobile]`) |

`z3d fx` shows every effect's particles against the budget; `z3d profile` shows the frame time.

## Checking it

A still can't show timing. Capture the motion:

1. `z3d pause`, trigger the effect (`z3d press <action>`, or a playtest step).
2. `z3d step 3` then `z3d shot -o design/shots/blast-01.png`; repeat through the effect's
   length (about 10 pictures for a one-second effect).
3. Look at them in order: wind-up, warning, the hold, the peak, the payload, the aftermath. Fix
   pop-ins, flat stretches and anything covering the play.
4. The same with bloom off (`z3d render set bloom 0`, then `z3d render reset bloom`): the
   shapes must still read.
5. `z3d render level mobile` and once more: still readable within the mobile budget.

In playtests, `expect_particles` checks an effect started and ended.

## Mistakes

- Spinning glowing rings and sphere bursts standing in for designed effects.
- Low bloom thresholds or high bloom washing out the whole scene.
- Smoke, domes or beams cutting hard into the floor (no `soft`).
- An effect spawned every frame, or effects that never end.
- Random numbers from anything but `Random`: pictures stop repeating.
- Effects covering the player's view, or lights and screen-effect strengths left above 0 after
  an effect ends or the game restarts.

## Report

The effects made (shape, colours, beat timings), what's shared (files, screen effects, the
spawning module), the picture sequences through the motion with bloom on and off, particle
counts and frame times at the busiest moment, and any less-motion or budget trade-offs.
