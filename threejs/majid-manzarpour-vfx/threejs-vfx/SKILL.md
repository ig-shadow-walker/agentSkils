---
name: threejs-vfx
description: "Add ready-made spell and ability effects to a three.js game: one hundred of them in fifteen schools (ice, fire, lightning, stone, plants, void, arcane, blood, air, water, machines, light, ink, time, swarms), each with its own shapes, particles, light, floor marks, camera shake and timing. Copies only the chosen effects into the game and casts them with one call. Use when a three.js or WebGL browser game needs a spell, skill, ultimate, area attack, projectile, beam, explosion, summon, shield dome, telegraph or aiming marker, or when someone asks for one of these effects by name. Not for ambient scenery effects or for Unity."
---

# Three.js VFX

[threejs-vfx](https://github.com/majidmanzarpour/threejs-vfx) by Majid Manzarpour, built on
[mohamedachrefelouafi's sandbox](https://github.com/achrefelouafi/LinearAbiltyCastingThreeJS), modified by Zetta 3D to
drop into any three.js game. See `LICENSE.txt`.

`<skill>` below is the folder this file is in.

## Before you start

- The game renders with `WebGLRenderer` and a `PerspectiveCamera`. The effects are GLSL and do not run on `WebGPURenderer`.
- three.js 0.185 or newer is what they were tested with. On an older version, upgrade first or test each effect you add.
- **The floor is flat and at height 0**, and one unit is one metre. The effects draw their marks there. In a level with
  hills or several storeys, use them only where the floor is at 0.
- Camera layers 1, 2 and 3 are the effects' own. Everything solid in the game stays on layer 0.

## Add effects to a game

1. Pick them. The ids are below; `references/effects.md` says what each looks like, its range and its radius.
2. Copy them in, with only the code they need:

   ```bash
   node <skill>/scripts/add_effects.mjs --to src/vfx meteor glacier
   ```

   Run it again to add more. `--school frost` adds a school, `--remove meteor` takes one out, `--list` shows them all. It
   never overwrites a file you edited unless you pass `--force`. Keep `LICENSE.txt` in the folder: the licence asks for it.
3. Create them once, after the scene has its lights:

   ```ts
   import { createVfx } from './vfx/index.js';

   const vfx = createVfx({ renderer, scene, camera });
   await vfx.load(['meteor', 'glacier']); // on the loading screen: it compiles the shaders too
   ```

4. Every frame, move them on and let them draw the picture:

   ```ts
   vfx.update(dt); // seconds; 0 while the game is paused
   vfx.render();   // in place of renderer.render(scene, camera) or composer.render()
   ```

5. Cast. The game decides who can cast, when, and who is hurt:

   ```ts
   vfx.cast('meteor', {
     from: player.position,
     to: target,                          // pulled into the effect's range
     onImpact: (cast) => hurtAround(cast.position, 4),
   });
   ```

6. Look at each effect in the game, from the game's own camera, at the start, the landing and the end.

## The effects

| school | ids |
| --- | --- |
| frost | ice, glacier, blackice, avalanche, shatterlance, rime, hail |
| flame | meteor, firewalk, wildfire, magma, dragonbreath, sunspear, firewhip, pyroclasm, emberflock |
| storm | thunder, snare, sheetlightning, thunderclap, stormwall, railcoil, chainarc, balllightning |
| stone | obsidian, tectonic, boulder, stonespine, sinkhole, petrify |
| verdant | mycelium, bloomburst, sporefall, grovecall, vinelash, thornwake |
| void | silence, unmake, soulchain, umbralspears, nightfall, singularity, voidrift |
| arcane | beam, astralgate, spellbreak, runeseal, glyphstorm, prismlance, arcanevolley, starfall, chronofracture |
| blood | bonecage, sanguinepact, hemolance, plaguebloom, crimsontide |
| aether | featherfall, mirage, skyfracture, cyclone, resonance, aurora, slipstream |
| tide | geyser, undertow, torrent, brinelock, bubblecage, tiderush |
| forge | pistondrive, shrapnel, sawline, gearlock, quench, anvilfall |
| lumen | refractcascade, photonlattice, solarlens, godspear, dawnbreak, eclipse |
| ink | splatterbrand, sealscript, scrollward, origami, inkbloom, sumistroke |
| chrono | entropy, rewind, afterimage, hourglass, stasisfield, echostep |
| hive | broodburst, waspfunnel, carapace, locusttide, hivecolumn, webline |

Choose by shape first: a **line** effect runs from the caster to the target (bolts, waves, walls); a **zone** opens around
the target (storms, domes, pools). Then choose by what the game needs to say: a slow heavy landing for an ultimate, a quick
line for a skill used every second. Three effects that look different read better than three from one school.

## What `vfx` can do

| | |
| --- | --- |
| `load(ids)` | Loads effects and compiles their shaders. A cast before that returns `null` and starts loading. |
| `cast(id, { from, to, onImpact, onEnd })` | Returns the running cast: `position` (the travelling front), `target`, `radius`, `progress`, `phase`, `active`, `cancel()`. Four run at once; a fifth ends the oldest. |
| `aim(id, from, to)` | Where it would land, and `inRange`. |
| `showAim(id, from, to)`, `hideAim()` | The arrow or circle on the floor while the player aims. Call `showAim` every frame. |
| `update(dt)`, `render()` | Every frame. |
| `seeThrough(object)` | For the game's own glass, water, sprites and particles: effects no longer fade against them. |
| `setCamera(camera)`, `clear()`, `dispose()` | Another camera, end everything now, remove it all. |
| `settings` | Every number and colour, live. |
| `listEffects()` (import) | Names, shapes, ranges, radii and suggested cooldowns, for a skill bar. |

Options of `createVfx`: `sun` (the light Dawnbreak, Eclipse and Sheet Lightning take over for a moment; found by itself
when it casts shadows), `ground` (the floor's mesh, for Entropy Wave's rust and moss), `caster` (the player's rigged
character, facing +Z, for Echo Step and Mirage; set it before `load`), `environmentMap` (a flat panorama for ice, glass and
water to reflect), `post`, `look`, `samples`.

### Damage

`onImpact` runs once, on the frame the effect lands. For a zone, use `cast.position` and `cast.radius`. A line effect also
sweeps the ground on its way: each frame while `cast.phase === 'travel'`, hurt what is close to `cast.position`, once per
target. Keep hit tests in the game's own code; never read them from the picture.

### A game that has its own composer

`vfx.render()` brings its own: heat haze, bloom, tone mapping, the screen flash. With it, a plain colour background is tone
mapped too and can come out darker. Add the game's passes to `vfx.composer`, or keep the game's composer:

```ts
const vfx = createVfx({ renderer, scene, camera, post: false });
vfx.render(() => composer.render());
```

`render` still draws the depth the effects fade against, shakes the camera and draws the shadows once. Without the built-in
composer there is no heat haze and no colour change, so Mirage is invisible and Eclipse keeps the scene's colours; draw `vfx.flash` (`strength`,
`color`) as an overlay if you want the flash. Give the game's bloom a threshold near 0.9 and low strength: the effects are
drawn for that.

## Make them fit the game

Change `src/vfx/config/abilities/<id>.js` for good, or `vfx.settings` while the game runs. Every size, colour and time has a
comment. Common ones: `range`, `speed`, `zoneRadius`, `lifetime`, `cooldown`, `lightIntensity` and the `color…` lines.
`vfx.settings.global` changes all effects at once:

- `cameraShake: 0` and `vfx.settings.post.flashStrength = 0` for a "reduce motion" option. Offer one: several effects flash.
- `particleCount: 0.5`, `lightIntensity`, `glow`, `timeScale` (slow motion).

On phones: pixel ratio at most 1.5, two effects at once, `particleCount` 0.5, and test Caustics, water and smoke effects
(Tiderush, Undertow, Quench, Wyrm's Breath, Plague Bloom) on a real phone, since they fill the screen with costly pixels.

## Make a new one

Read `references/own-effect.md`: a whole small effect, and where it goes. `references/building-blocks.md` documents the
renderers the hundred are made of (growing crystals, shockwaves, liquids, swarms, lightning, light shafts, portals).

## When something is wrong

| What you see | Why |
| --- | --- |
| Smoke, glow and ground marks missing | The frame was drawn with `renderer.render`. Draw it with `vfx.render()`. |
| Effects cut out in a box or behind glass | Something see-through is in the scene depth. Pass it to `vfx.seeThrough()`. |
| Marks float or sink | The floor is not at height 0. |
| The game stalls on the first cast | `await vfx.load([...])` on the loading screen. |
| Mirage or Echo Step shows no copies | Pass the rigged character as `caster`, before `load`. |
| "already running" error | `dispose()` the old one when a level restarts or a component unmounts. |
