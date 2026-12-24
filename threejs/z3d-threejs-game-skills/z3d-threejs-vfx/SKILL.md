---
name: z3d-threejs-vfx
description: Making game effects in a three.js game made with z3d that read like a studio's - hits, abilities, spells, weapon fire, slashes, explosions, shields, portals, beams, lightning, trails, pickups - with z3d's VFX kit (src/z3d/vfx - procedural textures, motion-aligned geometry, TSL materials with soft depth contact, timing curves and cues, and post-processing with HDR bloom, shockwaves, heat haze, lensing and impact frames), five-beat timing, a distinct shape per effect, budgets and tiers, and checking motion with picture sequences. Use when adding or upgrading effects.
---

# Effects (three.js)

Effects that read like crafted studio work: bold shapes, disciplined timing, contact with the
world, and bloom only where it belongs. z3d's VFX kit (`src/z3d/vfx/`, imported from
`"../z3d/vfx"`) has the building blocks; this skill says how to use them well.

## References

| File | Read it when |
| --- | --- |
| `references/vfx-kit.md` | building effects: every part of the kit with code (textures, materials, geometry, lightning, trails, particles, sockets, timing, post-processing) |
| `references/vfx-architecture.md` | designing an effect or a set of them: the five beats and intensity curves, the 12 shape families and their layers, tiers for phones, less motion |
| `references/vfx-recipes.md` | a quick start per kind of effect (slash, projectile, beam, explosion, shield, portal, boost, pickup) |

## Six rules

1. **Shape and value before bloom.** Every effect reads as a crisp dark-to-bright shape with
   bloom off. Then bloom only the hot cores: the kit's materials push their hottest colour above
   1 (`hdrBoost`), and `vfxPost`'s bloom takes only what's brighter than its threshold (1.0),
   so lit walls stay crisp. Strength 0.25 to 0.45, radius 0.22 to 0.34.
2. **Five beats.** Wind-up (15 to 25%) · warning (10 to 20%) · hold and impact (5 to 12%: 50 to
   110 ms of near-stillness, then a one-to-three-frame peak) · payload (30 to 45%) · aftermath
   (15 to 25%). Impacts open in 30 to 70 ms and fade unevenly over 0.4 to 1.2 s.
3. **A distinct shape per effect.** Abilities, weapons and hazards each get their own shape
   family (`references/vfx-architecture.md`): never recoloured spinning rings.
4. **Contact with the world.** Smoke, domes and beams fade where they meet floors and walls
   (`softSmoke`, `energyDome`, the kit's `sceneDepthGap`) and light a seam where they touch.
5. **Repeatable and cheap.** Effects are pure functions of their age on the game's clock, from
   pools and materials made once; random numbers from `game.random` (lightning re-seeds from
   its quantized age). Nothing allocated or spawned per frame. Watch fractional powers of
   possibly negative numbers in TSL: a single invalid pixel can black out bloom (`max(x, 0.0001)`
   first; the kit does).
6. **Tied to the character, camera and sound.** Wind-ups start at named sockets on the model; the
   impact triggers hitstop, shake, a field-of-view punch (z3d-threejs-gameplay) and its sound on
   the same tick (cues, z3d-threejs-audio).

## Workflow

1. Look at the game: camera distance, palette, the events that need effects.
2. A brief per effect in `design/effects.md`: its shape family, three colours (dark edge, mid
   body, hot core), length and beat timings, sockets, what it must never cover.
3. Set up what's shared once: `createVfxTextureAtlas()`, `vfxPost(game, ...)`, the materials by
   role, the particle pools.
4. Layer each signature effect, three to five layers (`references/vfx-architecture.md` has each
   family's stack).
5. Drive each from its age with the kit's curves; trigger hitstop, shake, sound and the
   post-processing on the same tick.
6. Check it in motion, with bloom off, on the WebGL2 fallback, and with less motion on.

## Budgets at the busiest moment

| | Desktop | Phone |
| --- | --- | --- |
| Extra draw calls for effects | 45 or fewer | 20 or fewer |
| Particles alive | a few thousand (pools) | about 1000 |
| Short-lived lights | 3 or fewer, back to 0 after | 0 to 1 (a glowing plate on the ground instead) |
| Overlapping full-screen transparent layers | 3 | 1 to 2 |
| Kit textures | the four, made once (320 px) | the four, smaller (`createVfxTextureAtlas(true)`) |
| Post-processing | bloom, all optical effects | bloom; shockwave and wash only, or none |

`z3d profile` reports draw calls and triangles; compare the busiest moment with and without
effects.

## Checking it

A still can't show timing:

1. `z3d pause`, trigger it (`z3d press <action>`).
2. `z3d step 2`, then `z3d shot -o design/shots/blast-01.png`; repeat through the effect.
3. Look at them in order: wind-up, warning, hold, peak, payload, aftermath. Fix pop-ins, flat
   stretches and anything covering the play.
4. Again with bloom off (`vfxPost(game, { bloom: false })` for the check), with
   `[web] renderer = "webgl2"` in z3d.toml, and with `post.reducedMotion = true`.

## Mistakes

Spinning glowing rings and point bursts standing in for designed effects · bloom washing out
the scene · smoke and domes cutting hard into floors · effects spawned every frame, or never
ending · effects on the wall clock or `Math.random` · screen effects, lights or uniforms left on
after an effect ends or the game restarts (`post.reset()`) · effects hiding the player, a threat
or the next decision.

## Report

The effects made (shape family, colours, beat timings, layers), what's shared, the picture
sequences with bloom on and off, on WebGL2 and with less motion, and draw calls at the busiest
moment.
