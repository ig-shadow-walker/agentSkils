# Effect recipes (three.js)

Quick starts per kind of effect. The parts are z3d's VFX kit (`references/vfx-kit.md`); the
design behind them is in `references/vfx-architecture.md`.

## A pooled particle burst

One `InstancedMesh` holds every particle of a kind; bursts reuse free slots. Particles face the
camera, move, shrink and fade, all on the game's clock and random numbers, so pictures and
playtests repeat.

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";

interface Particle {
  life: number;
  length: number;
  size: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
}

export class Burst {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();

  constructor(private readonly game: Game, count: number, color: THREE.ColorRepresentation) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, count);
    this.mesh.name = "Sparks";
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.particles.push({ life: 0, length: 1, size: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() });
      this.mesh.setMatrixAt(i, this.matrix.makeScale(0, 0, 0));
    }
    game.scene.add(this.mesh);
    game.each((time) => this.update(time.delta));
  }

  // Sends `count` particles out from `at`, at up to `speed` metres a second.
  emit(at: THREE.Vector3, count: number, speed: number, size: number): void {
    const random = this.game.random;
    for (const p of this.particles) {
      if (count === 0) break;
      if (p.life > 0) continue;
      p.length = random.range(0.3, 0.6);
      p.life = p.length;
      p.size = size * random.range(0.6, 1.2);
      p.position.copy(at);
      p.velocity.set(random.range(-1, 1), random.range(0.2, 1.5), random.range(-1, 1)).normalize().multiplyScalar(speed * random.range(0.4, 1));
      count -= 1;
    }
  }

  private update(delta: number): void {
    this.particles.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= delta;
      p.velocity.y -= 9.8 * delta;
      p.position.addScaledVector(p.velocity, delta);
      const left = Math.max(p.life / p.length, 0);
      this.scale.setScalar(p.size * left);
      this.matrix.compose(p.position, this.game.camera.quaternion, this.scale);
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
```

Use one pool per look (sparks, embers, smoke), made once at start. For tens of thousands of
particles, a WebGPU compute version (TSL `instancedArray` and `compute`) is possible, but only
with WebGPU: keep the CPU pool for the WebGL2 fallback.

## Screen effects

Shockwaves, flashes, impact frames, heat haze and lensing are the kit's post-processing:
`vfxPost(game, ...)` once, then `post.shockwave(at)`, `post.flash(0.2)`,
`post.impactFrame(3)` and so on (`references/vfx-kit.md`). Keep flashes low (0.1 to 0.3) and
short: a screen full of colour for a whole hitstop hides the play.

## The other layers

- **Wind-up:** particles born around the socket and pulled inward (velocity toward the centre),
  a growing glowing core (an emissive sphere scaled up), a rising sound.
- **Warning:** a flat mesh just above the floor (`CircleGeometry`, `RingGeometry`, a long
  plane), transparent, a crisp bright edge and a faint inside, growing to full size over the
  warning time; in the game's danger colour.
- **Impact:** a flash core (a few big, very short particles), sparks flung out with gravity, a
  ground ring scaling fast while fading, lingering smoke (normal blending, slow, growing), a
  `PointLight` whose intensity falls to 0 over 0.2 to 0.4 s, hitstop and shake from gameplay.
- **Aftermath:** embers drifting up, smoke thinning, a scorch decal fading over seconds.

## Per kind of effect

- **Slash:** an `energyRibbon` on `createArcRibbonGeometry` (banked, tapered), scaling and
  dissolving in 0.1 to 0.2 s; a `createRibbonTrail` from the blade tip; sparks where it hits.
- **Projectile:** a bright core, a `createRibbonTrail` behind it, a `createMuzzleRingGeometry`
  flash at the socket when fired, an impact (burst, shockwave) at the end.
- **Beam:** `createBeamGeometry` for a hot core and a wider dark shell, a
  `createBeamHelixGeometry` wrap in `energyRibbon`, sparks at both ends, its width flickering.
- **Explosion:** the impact layers at full size: flash core, debris (`createDebrisChunkGeometry`
  and `createShardGeometry` on an `InstancedMesh`), `post.shockwave`, `post.impactFrame`, lingering
  `softSmoke`, a scorch (`groundVortex` darkening and dissolving).
- **Shield or dome:** `energyDome` on `createEnergyDomeGeometry` (rim, caustics, a seam where it
  meets the floor), `post.bubble` while it holds, a ripple where it's hit, `dissolve` to break it.
- **Portal or vortex:** a `groundVortex` with the flowmap, an `sdfSigil` over it, motes pulled in,
  `post.blackHole` for a dark one.
- **Boost or dash:** streaks (stretched particles), a field-of-view punch (z3d-threejs-gameplay),
  a short stretch, `post.chroma` for a moment.
- **Pickup:** a small burst in its colour, a pop, a `starGlint` sparkle, the HUD counter punching.
- **Lightning:** `createLightningStrip` re-seeded from `Math.floor(age * 24)`, with HDR colour so
  it blooms, sparks at the ends.

## Colour

Three values per effect: a dark edge, a mid body, a hot core (the only part that blooms).
Threats and rewards differ by shape and motion too, not only by colour.
