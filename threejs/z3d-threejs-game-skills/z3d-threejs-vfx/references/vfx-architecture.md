# Effect design: timing, shapes, tiers

Adapted from threejs-game-skills (MIT), with each layer stack mapped to z3d's VFX kit.

## The five beats

Effects are music in 3D: contrast between stillness, compression and release makes simple shapes
feel explosive. Flat, constant-intensity effects feel amateur whatever the shader.

| Beat | Share | What it does | With the kit |
| --- | --- | --- | --- |
| 1. Wind-up | 15 to 25% | Shows who acts and builds energy before the release | a glowing core at the socket, inward motes, an `sdfSigil`, a rising sound |
| 2. Warning | 10 to 20% | Shows where and what shape it will cover, in time to react | a `groundVortex` on `createPolarRingGeometry` (or a lane, a cone) with a crisp edge and a faint inside, growing to size |
| 3. Hold and impact | 5 to 12% | 50 to 110 ms of near-stillness, then a one-to-three-frame peak | intensity dips toward 0, then 2.5 to 3 times: `post.impactFrame`, `post.shockwave`, `post.flash`, `game.clock.hitstop`, `game.shake.add` |
| 4. Payload | 30 to 45% | The signature shape doing its job (a zone, a beam, a shield) | the family's layer stack (below), scrolling with flowmap materials |
| 5. Aftermath | 15 to 25% | Grounds it back into the world without popping out | `dissolve` from the faint parts (a hot edge burning to soot), a scorch on the ground, drifting embers, lights falling to 0 |

### Intensity curves

Drive every big effect from one curve of its age, so its light, bloom, camera punch and sound
stay locked together:

- Fast attack, expressive settle: `easeOutExpo` and `easeOutBack` for bursts, `easeInCubic` for
  pulls inward; `pulseEnvelope(age, start, peakStart, peakEnd, end)` for a beat.
- No symmetric sine fades for impacts: they snap open in 30 to 70 ms and decay unevenly over
  0.4 to 1.2 s.
- Pure functions of age: positions too (`p0 + v0 * t + 0.5 * g * t²`), not integrated frame by
  frame. Pause, hitstop, slow motion and z3d's stepped pictures then repeat exactly.

## A distinct shape per effect

Models drift to glowing horizontal rings and round particle clouds. Give each ability, weapon or
hazard its own family:

| Family | Silhouette | Uses | Layer stack (kit parts) |
| --- | --- | --- | --- |
| Linear rail | a long lane, a straight lance, chevron gates | railguns, sniper beams, dash lanes, piercers | `createBeamGeometry` core + `createBeamHelixGeometry` wrap (`energyRibbon`) + `createMuzzleRingGeometry` crescents + a scorched lane (`groundVortex` on a long plane, low speed) |
| Cone or wedge (45° to 75°) | a sweeping fan from the emitter | flamethrowers, breath, shotgun blasts, shock cones | layered `createArcRibbonGeometry` ribbons + `softSmoke` puffs + drifting glints (`starGlint`) |
| Square cage or grid | hard pillars, scan planes, frames | traps, hacks, stasis cells, walls | thin box frames on an `InstancedMesh` + a scrolling scanline material + `impactFrame(4)` (scan glitch) |
| Growing tendrils | snaking tapered tubes, thorns | roots, corruption, vines, snares | a `TubeGeometry` grown by its `drawRange` + `createShardGeometry` thorns bursting + a ground crack |
| Chains and tethers | sagging links from caster to target | grapples, shackles, tethers, tow beams | links on an `InstancedMesh` along a sagging curve + a flash when it locks |
| Cresting wave | a curling crest and a splash crown | water, lava and acid surges, slams | a bent mesh of your own + `groundVortex` foam with the flowmap + rings |
| Swarm | 40 to 180 bodies streaming | homing missiles, flocks, blade storms | one `InstancedMesh` of darts or shards on curving paths + `createRibbonTrail` wisps |
| Dropped from above | a monolith falling onto the target | meteors, anvils, orbital strikes | a hero mesh + a vertical trail + a debris ring (`createDebrisChunkGeometry`) + `impactFrame(3)` cracks |
| Curved wall or dome | a shell with a glowing base seam | forcefields, time bubbles, wards | `createEnergyDomeGeometry` + `energyDome` (soft seam, rim) + `post.bubble` |
| Singularity | a dark core, a warped disc, debris falling in | black holes, void rifts, implosions | a black sphere + a bright photon ring + orbiting debris + `post.blackHole` |
| Fault-line rupture | a jagged fissure, slabs erupting | earthquakes, slams, ice spikes | a zigzag of `createShardGeometry` slabs rising + `post.heatHaze` over it |
| Stepped arcs | crisp bolts jumping between points | chain lightning, tesla coils, short circuits | `createLightningStrip` re-seeded 24 times a second + sparks at each node + `post.chroma` on the jump |

## Tiers

Degrade without rewriting:

| Tier | Pixel ratio | Soft contact | Bloom | Optical post-processing |
| --- | --- | --- | --- | --- |
| Desktop and high | up to 2 | on (`softSmoke`, `energyDome`) | on, threshold 1.0 | all of it |
| Phone or mid | up to 1.5 | on, or smaller ranges | on | shockwave and wash; no impact frames or lensing |
| Low end | up to 1.25 | off (plain transparent planes) | off (`vfxPost(game, { bloom: false })`) | none; a short flash only |

Effects that read depth (`sceneDepthGap`) work on WebGPU and WebGL2 alike; check them on the
fallback (`[web] renderer = "webgl2"`).

## Repeatable, and less motion

- Every effect's randomness from `game.random` (or `createSeededRng` keyed by quantized age):
  playtests and pictures repeat.
- While z3d holds the clock, nothing moves between steps: pictures catch exact moments of an
  effect. A playtest can step to the wind-up, the peak and the aftermath and `shot` each.
- Players who ask for less motion (`post.reducedMotion = true`, and `game.shake.strength`) lose
  strobing impact frames, colour fringes, strong flashes and heavy shake; shapes, warnings and
  washes stay readable.
- Expose an effect's moments as states a playtest can reach (the boss's slam at its peak), so
  pictures of them can be compared after changes.
