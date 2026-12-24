---
name: z3d-particles
description: Particle effects in z3d games - .fx.toml effect files, the starter presets (fire, smoke, sparks, explosion, dust, rain, snow, magic, hit), the Particles component, CPU vs GPU effects, 2D and 3D, bursts, one-shots, collisions, trails, sub-effects, the particle budget, z3d fx and expect_particles. Use for fire, smoke, sparks, explosions, magic, weather, dust, impacts and any glowing or drifting bits.
---

# Particles

A `Particles` component on an entity plays an effect: a starter preset (`"preset:fire"`) or an
effect file (`.fx.toml` in assets/) that says how particles are emitted, move, change over their
lives and look. Effects work in 2D and 3D, on the CPU (the default) or the GPU.

## Files

- `assets/fx/<name>.fx.toml`: an effect. Every key is optional; `preset = "fire"` starts from
  a starter effect and the file changes only what it names. `z3d fx copy <preset>` writes a
  starter's whole file there to edit.
- Scene files: `Particles { file: "..." }` on an entity with a `Transform`.
- `z3d.toml`: `[render]` `particles = { cpu, gpu }`, the most alive at once across every effect.
- `z3d docs particles` prints the component and every key of the file format.

## How it works

- An effect file has top-level keys (`gpu`, `space`, `duration`, `looping`, `delay`, `prewarm`,
  `max`, `dimensions`) and sections: `[emit]` (rate, bursts, shape), `[start]` (speed,
  lifetime, size, rotation, spin, color: a number or `[min, max]`), `[forces]`, `[over_life]`
  (size and color curves), `[look]` (texture, blend, glow, facing), and on the CPU `[collide]`,
  `[trail]` and `[[sub]]` (another effect where particles are born, die or hit).
- Particles leave from the entity's position; cones point along its +Y. With
  `space = "world"` (the default) they stay where they were born as it moves; `"local"` they
  move with it. Sizes, speeds and forces are in the entity's units, and its scale scales them.
- CPU effects have every feature and give the same particles every run: each draws random
  numbers from the game's seed and its entity's `Name`. GPU effects (`gpu = true`) compute
  particles on the graphics card from their birth times: millions cost the CPU nothing, but
  they are always local, their alive count is an estimate, and collisions, trails, sub-effects,
  attractors, mesh shapes and particles, `inherit` and on-demand bursts need the CPU.
- 2D or 3D: `dimensions = 2` or `3`; without it, 2D when the game has only 2D cameras (and
  the effect waits for a camera to tell). The starter effects are made in metres: a 2D game
  in pixels scales the entity by 100.
- `Particles.playing = false` stops emitting; particles already out live on. An effect with a
  `duration` and `looping = false` finishes; `despawn_when_done` (`Particles::once`) then
  removes its entity.
- Past the budget (`particles.cpu`, `particles.gpu`; lower on phones) effects emit fewer and
  `z3d fx` says "held back by the budget".

## Doing common things

1. A torch, from a starter effect:
   ```bsn
   #Torch
   Particles { file: "preset:fire" }
   Transform::from_xyz(0.0, 1.5, -1.0)
   ```
2. Your own effect on a preset (or `z3d fx copy fire` for the whole file), then
   `Particles { file: "fx/torch.fx.toml" }`:
   ```toml
   # assets/fx/torch.fx.toml
   preset = "fire"
   [emit]
   rate = 40
   [start]
   size = [0.15, 0.25]
   color = ["#7ab8ff", "#3a6bff"]
   [look]
   glow = 3.0
   ```
3. A one-shot from code, gone when it's done (`explosion` and `hit` don't loop):
   ```rust
   fn explode_at(commands: &mut Commands, at: Vec3) {
       commands.spawn((Particles::new("preset:explosion").once(), Transform::from_translation(at)));
   }
   ```
4. Sparks on demand: an effect that doesn't emit by itself, burst from code (CPU effects):
   ```bsn
   #Sparks
   Particles { file: "preset:sparks", playing: false }
   Transform::from_xyz(1.0, 1.0, 0.0)
   ```
   `commands.trigger(BurstParticles { entity: sparks, count: 30 })`. Timed bursts go in the
   file: `[emit]` `bursts = [{ at = 0.0, count = 30, every = 2.0 }]`.
5. Lots of particles (rain over a level, a galaxy): add `gpu = true` to the file. If it uses a
   CPU-only key, the file says which and doesn't load.
6. A smaller budget on phones, in z3d.toml (`z3d render` shows the values in use):
   ```toml
   # z3d.toml
   [render]
   look = "realistic"
   particles = { cpu = 50000 }

   [render.mobile]
   particles = { cpu = 10000, gpu = 200000 }
   ```

## Inspect and check

- `z3d check` reads every .fx.toml (unknown keys, values, GPU limits) and checks the files they
  name (textures, meshes, sub-effects) exist.
- `z3d fx` lists every effect: CPU or GPU, 2D or 3D, particles alive of the most it holds,
  emitting or stopped, its time, collisions, the budget used. `z3d fx show <address>` for one.
- Try things on the running game: `z3d fx play <address>`, `z3d fx stop <address>`,
  `z3d fx burst <address> 50`, `z3d fx restart <address>`, `z3d fx speed <address> 0.25`.
  These don't change files; keep one with `z3d set <address> Particles.playing false`.
- Look at it: `z3d pause`, `z3d step 30`, `z3d shot`. Particles are drawn, so pictures show them.
- In a playtest, `expect_particles` checks how many are alive (`min` alone, `max` alone, or
  both; `max = 0` means none; an address with no effect fails, so check one that's gone with
  `expect_none`):
  ```toml
  # playtests/torch.toml
  description = "The torch burns and the sparks wait"
  [[steps]]
  wait = 30
  [[steps]]
  expect_particles = { address = "Torch", min = 10 }
  [[steps]]
  expect_particles = { address = "Sparks", max = 0 }
  ```
- `z3d profile` when frames get slow; `particles.cpu` is the first number to lower.

## Pitfalls

- The presets are sized for a camera a few metres away (sizes about 0.1 m). From far off they
  vanish in pictures although `z3d fx` counts them alive: copy one (`z3d fx copy sparks`) and
  raise `[start] size`. Glowing (`blend = "add"`) particles wash out over bright or mid-tone
  ground; `blend = "alpha"` with saturated colours shows there. Check with `z3d shot`.
- `Particles::once` (`despawn_when_done`) only removes effects that finish: a looping effect
  such as fire or smoke stays for ever. Give it `duration` and `looping = false`.
- GPU effects can't burst on demand: `z3d fx burst` refuses, and `BurstParticles` only logs
  a warning (the effect keeps playing). Use `[emit]` bursts there.
- "loading" in `z3d fx` for long: no camera yet (and no `dimensions`), or a texture or mesh it
  names hasn't loaded. "can't play" shows the file's error.
- A game with both 2D and 3D cameras (a 2D camera for UI over a 3D game) gets 3D effects; a
  2D game with a 3D camera too needs `dimensions = 2` in the file. `facing = "mesh"` is 3D only.
- An effect that looks like a dot or fills the screen is in the wrong units: scale the entity
  (pixels: 100) or change `[start]` size and speed.
- Two effects with the same file and no `Name` draw the same random numbers and look the
  same; give them names.
- `[collide]` `physics = true` hits the physics engine's colliders, so it needs `[physics]` in
  z3d.toml; `plane = 0.0` is a floor without one.
- `[look]` `texture` is a drawn shape (circle, spark, square, smoke, ring, star) or an image
  file in assets/ (anything with a dot). A sub-effect's texture must be a drawn one.
- With `blend = "add"` (the default) particles glow and vanish over white backgrounds; smoke
  and rain use `blend = "alpha"`. `glow` above 1 blooms only with the look's bloom on.
- The GPU alive count is an estimate: in playtests, check GPU effects with loose `min`/`max`.
