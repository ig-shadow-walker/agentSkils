# z3d's VFX kit

`src/z3d/vfx/` (import from `"../z3d/vfx"` in `src/game/`). A game that doesn't import it doesn't
download it. Adapted from threejs-game-skills' vfx-kit (MIT), with the shaders and the impact
post-pass rewritten in TSL so they run on WebGPU and the WebGL2 fallback alike.

| Part | What's in it |
| --- | --- |
| `textures.ts` | `createVfxTextureAtlas(mobile?)`: four textures made once at start, no downloads: `noise` (R organic noise, G brush streaks, B sharp streaks, A Voronoi ridges), `flowmap`, `smokePuff`, `starGlint` |
| `materials.ts` | `groundVortex`, `energyRibbon`, `energyDome`, `softSmoke`, `sdfSigil` (6 styles); helpers `sceneDepthGap()` (soft contact) and `fresnel()` |
| `geometry.ts` | `createPolarRingGeometry` (lies flat, facing up: no rotation needed), `createArcRibbonGeometry`, `createMuzzleRingGeometry`, `createEnergyDomeGeometry`, `createBeamGeometry` and `createBeamHelixGeometry` (along +Z), `createShardGeometry`, `createDebrisChunkGeometry`, `createLightningStrip`, `createRibbonTrail` |
| `timeline.ts` | `easeOutExpo`, `easeOutBack`, `easeInCubic` and the rest, `smoothstep`, `remap`, `pulseEnvelope` (attack, hold, decay), `collectCrossedCues` (one-shot cues), `createSeededRng` (shapes redrawn from a key) |
| `post.ts` | `vfxPost(game, options)`: HDR bloom, then `shockwave`, `flash`, `impactFrame` (5 modes), `chroma`, `colorWash`, and held `heatHaze`, `bubble`, `blackHole`; `reducedMotion`; `reset()` |

Every material returns `{ material, time, opacity, dissolve, colors }`: set `time` from the
game's clock each tick, fade with `opacity`, burn away with `dissolve` (0 whole, 1 gone), recolour
through `colors[i].value.set(...)`. UVs run along the motion (U along, V across), so materials
scroll cleanly on the kit's shapes.

## Set up once

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { createPolarRingGeometry, createVfxTextureAtlas, groundVortex, vfxPost } from "../z3d/vfx";

export function setupEffects(game: Game) {
  // Smaller textures on phones (a slow GPU or a narrow screen are the usual signs).
  const atlas = createVfxTextureAtlas(Math.min(innerWidth, innerHeight) < 600);
  const post = vfxPost(game, { bloom: { strength: 0.35, radius: 0.28, threshold: 1.0 }, vignette: 0.25 });

  // A warning zone on the ground: shared material, one mesh per zone.
  const zone = groundVortex(atlas.noise, { flowTex: atlas.flowmap, colorOuter: "#3a0a12", colorMid: "#c0303a", colorInner: "#ff7a4a" });
  game.each((time) => {
    zone.time.value = time.elapsed;
  });
  const warning = (at: THREE.Vector3, radius: number) => {
    const mesh = new THREE.Mesh(createPolarRingGeometry(radius * 0.15, radius), zone.material);
    mesh.position.copy(at).setY(0.02);
    game.scene.add(mesh);
    return mesh;
  };
  return { atlas, post, warning };
}
```

## A whole ability: wind-up, warning, impact, aftermath

One effect, driven by its age (seconds since it started) on the game's clock, so it pauses,
steps and repeats exactly. The beats come from `pulseEnvelope` and the easing curves.

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import {
  createPolarRingGeometry, easeOutExpo, groundVortex, pulseEnvelope, sdfSigil, softSmoke, type VfxPost, type VfxTextureAtlas,
} from "../z3d/vfx";

// A slam: a sigil gathers over the caster (0 to 0.35 s), a ring warns where it lands (0.25 to
// 0.6 s), a hold, the impact at 0.65 s (shockwave, impact frame, flash, hitstop, shake), smoke
// settling until 1.6 s.
export function slam(game: Game, atlas: VfxTextureAtlas, post: VfxPost, caster: THREE.Object3D, target: THREE.Vector3) {
  const sigil = sdfSigil({ style: 1, primaryColor: "#ffb347", secondaryColor: "#ff6a2a" });
  const sigilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), sigil.material);
  const ring = groundVortex(atlas.noise, { colorOuter: "#2a0a04", colorMid: "#d0501a", colorInner: "#ffb347", hdrBoost: 1.6 });
  const ringMesh = new THREE.Mesh(createPolarRingGeometry(0.2, 1.8), ring.material);
  ringMesh.position.copy(target).setY(0.02);
  const smoke = softSmoke(atlas.smokePuff, { colorShadow: "#2a2422", colorLit: "#8a7a6a" });
  const smokeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), smoke.material);
  smokeMesh.position.copy(target).setY(0.6);
  game.scene.add(sigilMesh, ringMesh, smokeMesh);

  let age = 0;
  let struck = false;
  game.each((time) => {
    age += time.delta;
    // Wind-up: the sigil above the caster, facing the camera, brightening.
    sigilMesh.position.copy(caster.position).setY(caster.position.y + 2);
    sigilMesh.quaternion.copy(game.camera.quaternion);
    sigil.time.value = age;
    sigil.intensity.value = pulseEnvelope(age, 0, 0.3, 0.55, 0.7) * 1.6;
    // Warning: the ring grows to full size, then holds.
    ring.time.value = age;
    ringMesh.scale.setScalar(0.2 + 0.8 * easeOutExpo((age - 0.25) / 0.35));
    ring.opacity.value = pulseEnvelope(age, 0.25, 0.4, 0.65, 0.9);
    // Impact, once, on the frame it lands.
    if (!struck && age >= 0.65) {
      struck = true;
      post.shockwave(target, 1, 0.6);
      post.impactFrame(3, 0.035);
      post.flash(0.18, 0.12);
      game.clock.hitstop(0.08);
      game.shake.add(0.7);
    }
    // Aftermath: smoke swells and burns away.
    smokeMesh.quaternion.copy(game.camera.quaternion);
    smoke.opacity.value = pulseEnvelope(age, 0.62, 0.75, 0.9, 1.6);
    smoke.dissolve.value = Math.max(0, (age - 0.9) / 0.7);
    smokeMesh.scale.setScalar(0.6 + 0.6 * easeOutExpo((age - 0.62) / 0.6));
  });
}
```

In a real game, keep the meshes and materials of an ability made once and reuse them each cast
(reset `age`); a cast doesn't allocate.

## Shields and lens

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { createEnergyDomeGeometry, energyDome, type VfxPost, type VfxTextureAtlas } from "../z3d/vfx";

// A shield dome that glows where it meets the floor, ripples the picture inside while it holds,
// and dissolves when it breaks.
export function shield(game: Game, atlas: VfxTextureAtlas, post: VfxPost, owner: THREE.Object3D) {
  const dome = energyDome(atlas.noise, { colorRim: "#4ae8ff", contactWidth: 0.5 });
  const mesh = new THREE.Mesh(createEnergyDomeGeometry(1.2), dome.material);
  game.scene.add(mesh);
  let breaking = -1;
  game.each((time) => {
    mesh.position.copy(owner.position).setY(0);
    dome.time.value = time.elapsed;
    if (breaking >= 0) {
      breaking += time.delta;
      dome.dissolve.value = Math.min(1, breaking / 0.4);
      post.bubble = 0;
    } else if (post.aim(owner.position)) {
      post.bubble = 0.6;
    }
  });
  return { break: () => (breaking = 0) };
}
```

## Lightning and trails

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { createLightningStrip, createRibbonTrail, energyRibbon, type VfxTextureAtlas } from "../z3d/vfx";

export function arcsAndTrails(game: Game, atlas: VfxTextureAtlas, from: THREE.Object3D, to: THREE.Object3D, blade: THREE.Object3D) {
  // Lightning: colours above 1 so it blooms; re-seeded 24 times a second for crisp, stepped arcs.
  const hot = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(2.2, 2.6, 3.4), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  hot.blending = THREE.AdditiveBlending;
  const bolt = createLightningStrip(20, hot);
  game.scene.add(bolt.mesh);

  // A blade's trail: a ring buffer of the last positions, as a camera-facing ribbon.
  const ribbon = energyRibbon(atlas.noise, { colorMid: "#6ae0ff" });
  const trail = createRibbonTrail(24, ribbon.material);
  game.scene.add(trail.mesh);
  const tip = new THREE.Vector3();
  trail.reset(blade.getWorldPosition(tip));

  game.each((time) => {
    bolt.update(from.position, to.position, { cameraPos: game.camera.position, seed: Math.floor(time.elapsed * 24), jitter: 0.35, widthStart: 0.08, widthEnd: 0.03 });
    ribbon.time.value = time.elapsed;
    trail.push(blade.getWorldPosition(tip), game.camera.position, 0.3);
  });
  // On a teleport or a restart: trail.reset(newPosition), or it stretches across the arena.
  return { trail, bolt };
}
```

## Particles: inward pull and outward burst

The wind-up's motes spiral in; the impact's debris flies out. Both are pure functions of age, on
one `InstancedMesh` per family (see also the `Burst` pool in `references/vfx-recipes.md`).

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { createShardGeometry } from "../z3d/vfx";

export function suctionMotes(game: Game, socket: THREE.Object3D, count = 48) {
  const material = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(2.0, 1.6, 0.8), transparent: true, depthWrite: false });
  material.blending = THREE.AdditiveBlending;
  const motes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.06), material, count);
  motes.frustumCulled = false;
  game.scene.add(motes);
  // Each mote's own angle, height and phase, drawn once from the game's random numbers.
  const seeds = Array.from({ length: count }, () => ({ angle: game.random.range(0, Math.PI * 2), lift: game.random.range(-0.6, 0.6), phase: game.random.next() }));
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  let strength = 0;
  game.each((time) => {
    seeds.forEach((s, i) => {
      const p = (time.elapsed * 1.6 + s.phase) % 1; // 0: far out, 1: at the socket
      const radius = 1.4 * Math.pow(1 - p, 1.6);
      at.set(Math.cos(s.angle + p * 3) * radius, s.lift * (1 - p), Math.sin(s.angle + p * 3) * radius).add(socket.position);
      size.setScalar(strength * (0.5 + p));
      motes.setMatrixAt(i, m.compose(at, game.camera.quaternion, size));
    });
    motes.instanceMatrix.needsUpdate = true;
  });
  return { setStrength: (v: number) => (strength = v), debrisGeometry: createShardGeometry() };
}
```

Outward bursts use the same pattern with `position = origin + direction * speed * age + 0.5 *
gravity * age²`, clamped above the floor, scaled down as they die.

## Sockets on models

Wind-ups start where the action does. A glTF model's bones and named nodes are objects in the
scene: find them once by name, read their world position each tick.

```ts
import * as THREE from "three/webgpu";

export function socket(model: THREE.Object3D, name: string): THREE.Object3D {
  const found = model.getObjectByName(name);
  if (!found) throw new Error(`the model has no ${name} (its names: ${collectNames(model).slice(0, 20).join(", ")})`);
  return found;
}

function collectNames(model: THREE.Object3D): string[] {
  const names: string[] = [];
  model.traverse((o) => {
    if (o.name) names.push(o.name);
  });
  return names;
}
```

`socket(ship, "Muzzle").getWorldPosition(target)` each tick (after the model's animation
updates). Six layers make a strong wind-up at a socket: a glowing core, a sigil, trails from the
moving parts, an arc between two sockets (lightning), inward motes, and a short light that snaps
on at release and falls to 0. Tint the caster's and the target's rim with the ability's colour
(`fresnel()` in their `emissiveNode`) so they sit in its light.

## Cues: sound on the beat

```ts
import { collectCrossedCues, type VfxAudioCue } from "../z3d/vfx";

const cues: VfxAudioCue[] = [
  { id: "charge", at: 0 },
  { id: "slam", at: 0.65, volume: 1.0 },
  { id: "debris", at: 0.8, volume: 0.6 },
];

// Call each tick with the effect's age before and after: each cue fires once when crossed
// (never again on a pause, and not at all on a jump of more than 0.25 s, such as a scrub).
export function cuesBetween(before: number, after: number): string[] {
  return collectCrossedCues(cues, before, after).map((cue) => cue.id);
}
```

## Post-processing

`vfxPost(game, options)` takes over `game.pipeline`: the scene in HDR, bloom on what's brighter
than the threshold, tone mapping, then the optical effects in screen space, then the vignette.

- Timed: `post.shockwave(at, strength, seconds)`, `post.flash(strength, seconds)` (0.1 to 0.3:
  after tone mapping even 0.3 nearly fills the screen), `post.impactFrame(mode, seconds)` (one to
  three frames: 0.016 to 0.05; modes 0 clockwork dial, 1 diagonal slash, 2 eclipse corona, 3
  crystal fracture, 4 RGB scan glitch), `post.chroma(strength, seconds)`,
  `post.colorWash(strength, seconds)`. They run on the clock without the game's speed, so they
  play through the hitstop they come with.
- Held: `post.heatHaze`, `post.bubble` (lens), `post.blackHole` (lensing with a dark core and a
  photon ring), at the point `post.aim(worldPosition)` set; 0 turns them off.
- `post.reducedMotion = true` (the players' "less motion" setting): no impact frames or colour
  fringes, flashes capped low. Shapes, warnings and washes stay.
- `post.reset()` on restart. `post.u` holds the raw uniforms for effects of your own.
- A game with its own bloom or post-processing builds on `post.pipeline`, or writes its own
  `RenderPipeline` (z3d-threejs-render).
