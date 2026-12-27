# Making an effect of your own

An effect is a class that draws, and a block of numbers it reads. Yours go in `own-effects.js`, in the folder the effects
were copied into. `add_effects.mjs` wrote that file once and never touches it again, so adding more effects later is safe.

Start from the closest existing effect: copy its file from `abilities/`, its block from `config/abilities/`, and change
them. When nothing is close, start from this one, a ring of light that opens on the floor.

`own/PulseAbility.js`:

```js
import { AdditiveBlending, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { Ability } from '../abilities/Ability.js';
import { LAYER } from '../core/Layers.js';
import { getColor } from '../utils/color.js';

export class PulseAbility extends Ability {
  constructor(context) {
    super('pulse', context); // the id in own-effects.js
  }

  // Runs once per object. Objects are reused, so build here and only move things later.
  createShaders() {
    this.material = new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    this.ring = new Mesh(new RingGeometry(0.85, 1, 96).rotateX(-Math.PI / 2), this.material);
    this.ring.layers.set(LAYER.VFX); // everything see-through goes on this layer
    this.group.add(this.ring);
  }

  onSpawn() {
    this.ring.visible = false;
  }

  onImpact() {
    this.ring.visible = true;
    this.ctx.shake.add(0.3);
    this.lightBoost = this.config.lightIntensity;
  }

  // t runs 0 to 1 while it stands, then 1 to 2 while it fades. Read sizes from this.config here, every frame.
  onFade(_dt, t) {
    const c = this.config;
    const open = 1 - (1 - Math.min(1, t)) ** 3;
    this.ring.position.copy(this.position).setY(0.05);
    this.ring.scale.setScalar(Math.max(0.01, open * c.zoneRadius));
    this.material.color.copy(getColor(c.color)).multiplyScalar(c.glow);
    this.material.opacity = Math.max(0, 1 - t / 2);
  }

  get impactDuration() {
    return this.config.lifetime;
  }

  get fadeDuration() {
    return this.config.fadeTime;
  }

  dispose() {
    this.ring.geometry.dispose();
    this.material.dispose();
    super.dispose();
  }
}
```

`own-effects.js`:

```js
import { CastShape } from './config/castShape.js';

const pulse = {
  range: 14, minRange: 1, zoneRadius: 4, // metres
  speed: 40, // metres a second to the landing point
  lifetime: 0.6, fadeTime: 0.5, cooldown: 1, // seconds
  lightColor: '#7fd6ff', lightIntensity: 30, lightRadius: 10,
  color: '#7fd6ff', glow: 1.6,
};

export const OWN_EFFECTS = [
  {
    id: 'pulse', label: 'Pulse', school: 'own', accent: '#7fd6ff', cast: CastShape.ZONE,
    blurb: 'A ring of light opens on the floor.',
    settings: pulse,
    load: () => import('./own/PulseAbility.js').then((m) => m.PulseAbility),
  },
];
```

`vfx.cast('pulse', { from, to })` works like any other effect after that.

## What the class can use

| | |
| --- | --- |
| `this.origin`, `this.direction`, `this.side`, `this.length` | The cast: start, unit direction, sideways, metres. |
| `this.position`, `this.u` | The travelling front, and 0..1 along the way. `this.pointAt(u, out)` gives any point. |
| `this.age` | Seconds since the cast. |
| `this.config` | The effect's settings, live. |
| `onSpawn`, `onTravel(dt)`, `onImpact`, `onFade(dt, t)`, `onDestroy` | The beats, in order. |
| `this.ctx.particles`, `.decals`, `.fissures`, `.bursts` | Shared particles, floor marks, floor cracks, shockwaves. Search the effects for a use to copy. |
| `this.ctx.shake.add(0..1)`, `this.ctx.flash.trigger(color, strength)`, `this.lightBoost` | Camera, screen and light. |

Keep to twelve draw calls and 1,500 live particles per cast. The renderers in `vfx/` do most of the work: see
`building-blocks.md`. A file your class imports that no copied effect uses is not there yet: copy it, and what it imports,
from the skill's `assets/threejs-vfx/`.
