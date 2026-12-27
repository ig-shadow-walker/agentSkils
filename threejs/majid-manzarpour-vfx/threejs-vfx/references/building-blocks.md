# The building blocks

What the effects are made of, for making one of your own. From the library's own documentation
(`src/vfx/README.md` in [threejs-vfx](https://github.com/majidmanzarpour/threejs-vfx)), shortened by Zetta 3D. Paths are
relative to the folder the effects were copied into; `add_effects.mjs` copies only the blocks your effects use, and
`--all` copies every one.

Three rules hold everywhere, and the text below refers to them:

- **I1** Nothing keeps a copy of a size. Every metre, radian and second is read from the live settings each frame.
- **I3** Nothing allocates while a frame runs. Scratch objects sit at the top of each file.
- **I4** Draw calls are counted; the index states what each block costs.

Read one block's section here, then an effect that uses it. The header comment of each file says why it is built the way
it is.

## The three conventions

Three things vary between modules, and knowing which is which up front saves reading the source.
None of them is an accident, and none of them is going to be unified — the reasons are given.

### 1 · How you attach it

**Parent-first** — `new X(parent, options)`. The module builds its meshes and adds them to `parent`
itself, and may own several. You never see the meshes.

> `GrowthField` · `ShatterField` · `GroundField` · `FilamentPaths` · `ArcNetwork` · `Projectile` ·
> `Swarm` · `Caustics` · `LightShaft` · `BrushStroke` · `InkDiffusion` · `FoldMesh` ·
> `DissolveField` · `GhostRig` · `ColonySwarm` · `WebGraph` · `LatticeGrowth` · `PlateShell`

**Options-only** — `new X(options)`, then you add its node to your group yourself. These are the
modules that own exactly one visible thing and hand it to you.

> `Tube` (`.group`) · `Shell` (`.group`) · `VolumeHull` (`.mesh`) · `DistortionField` (`.object3D`)
> · `Portal` (`.object3D`) · `LiquidSurface` (`.object3D`) · `Curtain` (`.object3D`) ·
> `LensFlare` (`.object3D`) · `Mirror` (`.object3D`)

**Neither** — three modules attach nothing. `HardSurface` is a toolkit of generators and solvers,
`Dissolve`'s two patch modes compose into a material you already own, and `SceneHooks` is a
singleton ledger over the scene itself. `quads.js` and `prefixedBlock.js` are shared plumbing.

### 2 · How it reads settings

**Canonical names.** The module is handed a params object each frame and reads `p.someName ??
default`. Fill a scratch object from `settings[id]` (needed when you fold in `settings.global`
multipliers), or — if your block happens to use the canonical names — pass the settings block
itself, which makes breaking I1 impossible. Each of these modules exports a `xxxParams()` returning
every canonical key with its default and a unit comment; that function is the key list.

> `GrowthField` · `ShatterField` · `GroundField` · `FilamentPaths` · `ArcNetwork` · `Projectile` ·
> `Swarm` · `LiquidSurface` · `Curtain` · `DistortionField` · `Portal` · `Caustics` ·
> `LightShaft` · `LensFlare` · `Mirror` · `BrushStroke` · `InkDiffusion` · `FoldMesh` ·
> `Dissolve` · `TimeControl` · `HardSurface` · `Colony`

`SceneHooks` is the one module with neither convention: it is driven by **method calls on a
borrowed token** rather than by a params bag, because a hook is held over several frames by one
owner and a bag has nowhere to put "who is asking".

**Prefixed names.** The module is handed `settings[id]` and reads `c[keys.radius]` where
`keys.radius` is `'tubeRadius'`. Uglier, and it exists because these three are the modules an
ability plausibly wants **two** of: Pyroclasm carries an ash hull and a flame hull, and bare names
collide silently the moment it does — the second hull just quietly drives the first one's radius.
Each exports `xxxDefaults(prefix, mode, overrides)` to spread into the block and
`xxxSchema(prefix, mode)` to spread into the editor schema, and warns once naming every missing key.

> `Tube` · `Shell` · `VolumeHull`  — shared plumbing in `prefixedBlock.js`

### 3 · What its clock argument means

Most `update()` methods take `now` — **the ability's `age` in seconds**, the same clock the
records' timestamps are in. A handful take something else:

| module | first argument | note |
| --- | --- | --- |
| `ArcNetwork.update(dt, …)` | **`dt`**, not `now` | it integrates a cursor along the graph |
| `Swarm.update(_now, …)` | ignored | the flock is driven by `frame.uTime` in the shader |
| `Curtain.update(_now, …)` | ignored | same |
| `ColonySwarm.update(_now, …)` | ignored | inherits `Swarm`'s; calls `super.update()` first |
| `WebGraph.update(_now, …)` | ignored | same reason |
| `BrushStroke.update(_now, p)` | ignored | `p.progress` is the only beat a stroke has |
| `FoldMesh.update(_now, p)` | ignored | `p.fold` is the beat |
| `Caustics.update(p)` | **no clock** | takes params only; reads `frame.uTime` itself |
| `LightShaft.update(p)` | **no clock** | same |
| `LensFlare.update(p)` / `Mirror.update(p)` | **no clock** | same |
| `Tube.sync` / `Shell.sync` | no clock | time arrives on the `state` object as `state.time` |
| `VolumeHull.sync(c, g)` | no clock | reads `frame.uTime` itself |
| `LatticeGrowth` · `PlateShell` · `InkDiffusion` · `DissolveField` | `now` = the ability's age | the ordinary case, listed because their siblings are not |

---

## Index

| module | what it is | draw calls | attach | settings |
| --- | --- | --- | --- | --- |
| `GrowthField.js` | Instanced procedural geometry erupting along a line or across a zone. Generalises `IceAbility`'s crystal field. | `variants` (3) | parent | canonical |
| `ShatterField.js` | Instanced fragments that inherit a velocity and tumble, with an optional screen-space scene sample. | `variants` (2) | parent | canonical |
| `GroundField.js` | A ground quad whose fragment shader works in metres from the anchor. Ten modes. | 1 | parent | canonical |
| `FilamentPaths.js` | Instanced ribbon strip with pluggable parametric paths. Generalises `LightningMaterial` + `SnareMaterial`. | 2 | parent | canonical |
| `ArcNetwork.js` | Node graph + segment lighting for chained discharges. | 0–2 (shares a strip) | parent | canonical |
| `Projectile.js` | One or many travelling bodies on a parametric flight, each optionally carrying a trail. | 2 (1 without trail) | parent | canonical |
| `Swarm.js` | Instanced agents on a shader-evaluated flock. | 1 | parent | canonical |
| `Tube.js` | The parametric tube. Generalises `BeamMaterial`. | 3 | `.group` | prefixed |
| `Shell.js` | Expanding shells, domes, cones and ring trains. Extends `BurstSphere`. | 1 | `.group` | prefixed |
| `VolumeHull.js` | Raymarched volume inside a proxy hull. Generalises `VolumetricFireMaterial`. | 1 | `.mesh` | prefixed |
| `Distortion.js` | Writes to the distortion buffer. `HEAT`, `LENS`, `SHOCK`, `BLADE`, `REFRACT`. | 1 per emitter | `.object3D` | canonical |
| `Portal.js` | A disc/slit with a parallax interior, a fracture rim and a depth-correct edge. | 1 | `.object3D` | canonical |
| `LiquidSurface.js` | A live heightfield plane with flow-mapped crust. | 1 | `.object3D` | canonical |
| `Curtain.js` | Vertical sheets with a travelling vertex ripple and a height-dependent emission curve. | 1 (2 with `floor`) | `.object3D` | canonical |
| `Caustics.js` | A caustic net on the floor, folded out of a pluggable height field. `SCROLL` / `WAVE` / `CUSTOM`. | 1 | parent | canonical |
| `LightShaft.js` | Volumetric shafts with a real phase function, a depth-clamped integral and the ground band it implies. | 1 | parent | canonical |
| `LensFlare.js` | A screen-space flare — core, starburst, anamorphic streak, iris ring, eight ghosts — occlusion-tested against the depth prepass in the vertex shader. | 1 | `.object3D` | canonical |
| `Mirror.js` | A planar reflector: an oblique-frustum render of `LAYER.WORLD` into its own target, with a roughness blur and a per-frame budget. | 1 + one nested `render()` | `.object3D` | canonical |
| `BrushStroke.js` | Swept-ellipse strokes laid by bristles that each carry their own ink load and run dry from the outside in. | 1 | `.object3D` | canonical |
| `InkDiffusion.js` | Ink blooming on the floor: five noise octaves admitted as the front passes them, plus bounded-Pareto satellites. `BLOOM` / `SPLATTER` / `WASH`. | 1 | `.object3D` | canonical |
| `FoldMesh.js` | A creased sheet folded from one slider by a product of rigid motions, plus a scroll unrolling off a spool. | 1 | parent | canonical |
| `Dissolve.js` | `VOXEL` and `EROSION` as a material patch; `GRANULAR` — a heap at its angle of repose — as a mesh. | 0 (patch) / 1 (heap) | parent | canonical |
| `TimeControl.js` | The shared time-region field (stasis / rewind / slow), a skeletal recorder and ghost rig, and the reversible-clock helpers. | 0 (field) / 1 per ghost | pool + parent | canonical |
| `SceneHooks.js` | The borrow/restore ledger for the six pieces of the **world** an ability may edit: key light, grade, floor ageing, hole, gravity, disrupt. | 0 (2 with `HOLE`) | singleton | tokens |
| `HardSurface.js` | Six machined geometry generators (involute gear, piston, sawblade, plate, bolt, anvil), brushed anisotropic steel with a blackbody ramp, and the gear-train and grinding-spark solvers. | 0 (a toolkit) | — | canonical |
| `Colony.js` | Four Hive renderers: an SDF-targeted swarm (extends `Swarm`), a web graph with its membrane, hex lattice growth, and a Voronoi plate dome. | 1 / 2 / 1 / 1 | parent | canonical |
| `quads.js` | The two unit quads — flat and upright — that every quad-backed module in the library draws on. No renderer. | — | — | — |
| `prefixedBlock.js` | The shared plumbing behind prefixed settings blocks. No renderer. | — | — | — |


## API reference

Read back off the source. Defaults shown are the real ones. `v3` is a `THREE.Vector3`; `out` is
always a caller-supplied `Vector3` that is written into and returned, so nothing here allocates.

### `GrowthField.js`

```js
import { GrowthField, GrowthLayout, GrowthEmerge, growthParams, patchGrowthMaterial }
  from '../../vfx/GrowthField.js';

GrowthLayout = { LINE: 0, ZONE: 1 }
GrowthEmerge = { PUSH: 0, SCALE: 1 }
growthParams() -> object                        // every canonical key, default + unit comment

new GrowthField(parent, { geometry, material, shape = null, variants = 3, capacity = 288,
                          layer = LAYER.WORLD, renderOrder = 2,
                          castShadow = true, receiveShadow = true })
  // `geometry` is a FACTORY: (variant, shape) => BufferGeometry, unit-space —
  // footprint r <= 0.5 on y = 0, tip at y = 1. Throws if it is not a function.
  // `material` is required and is the ABILITY'S; dispose() does not touch it.

field.count            field.drawCalls        // === variants
field.meshes           field.records          field.material     field.factory
field.onBreach = (index, position, radius, height) => {}   // assign ONCE at construction (I3)
field.isFullyTriggered

field.plant(count, clusterShare = 0) -> number          // the only dice roll
field.clear()
field.syncGeometry(shape) -> boolean                    // Float64Array hash; rebuilds on change
field.triggerUpTo(now, limit, stagger, frontBias = 1, includeCluster = false)
field.triggerRadial(now, limit, stagger, invert = false, includeCluster = true)
field.triggerAll(now, stagger)
field.triggerIndex(now, index, delay = 0)
field.update(now, p, retract = 0)
field.positionOf(index, p, out) -> v3     field.tipOf(index, p, out) -> v3
field.heightOf(index, p) -> metres        field.radiusOf(index, p) -> metres
field.emergenceOf(index, now, p) -> 0..1
field.dispose()                                         // geometry only; material is yours

patchGrowthMaterial(material, { environment, uniforms, common, vertex, fragment }) -> material
  // varyings the patch provides: vGrowLocal, vGrowWorld, vGrowSeed, vGrowBirth
  // per-instance attributes: aSeed, aBirth
```

There is **no `object3D`** — the field owns `variants` meshes and adds them to `parent` itself.

### `ShatterField.js`

```js
import { ShatterField, ShatterLayout, shatterParams } from '../../vfx/ShatterField.js';

ShatterLayout                                   // re-export of GrowthLayout
shatterParams() -> object

new ShatterField(parent, { geometry, variants = 2, capacity = 192, material = null,
                           additive = false, depthWrite = true, layer = LAYER.VFX,
                           renderOrder = 6, castShadow = false, receiveShadow = false })
  // `geometry` is a FACTORY, as above. Throws if it is not a function.
  // Owns a ShaderMaterial unless you pass one; yours must consume aSeed / aLife.

shatter.count          shatter.drawCalls       // === variants
shatter.uniforms       shatter.material

shatter.burst(now, count, along = 1, lateral = 0) -> number
shatter.clear()
shatter.sync(look)                              // look/colour block, separate from update()
shatter.setSceneTexture(texture | null)
shatter.update(now, p) -> live count
shatter.positionOf(index, now, p, out) -> v3
shatter.dispose()
```

### `GroundField.js`

```js
import { GroundField, GroundMode, GROUND_MODE_NAMES, groundFieldParams }
  from '../../vfx/GroundField.js';

GroundMode = { PLATE:0, RUNE:1, POCK:2, RUT:3, WET:4,
               PUSTULE:5, FUNNEL:6, SCOUR:7, LATTICE:8, POOL:9 }
GROUND_MODE_NAMES : string[10]
groundFieldParams() -> object

new GroundField(parent, { mode = GroundMode.PLATE, marks = 12, additive = false,
                          depthTest = true, layer = LAYER.VFX,
                          renderOrder = null, name = null })
  // `mode` is a #define — it cannot change after construction. `additive` can, every frame.

field.object3D -> Mesh    field.drawCalls // === 1
field.mode                field.marks     field.markCount
field.setVisible(visible)
field.setAdditive(additive)                     // blend state only, no recompile
field.mark(x, z, time, strength = 1) -> Vector4 // x,z are FRACTIONS of the radius, never metres
field.clearMarks()
field.update(p)
field.dispose()
```

### `FilamentPaths.js`

```js
import { FilamentPaths, PathMode, FilamentPass, filamentLook,
         MAX_FILAMENT_ROLES, MAX_CHAIN_NODES } from '../../vfx/FilamentPaths.js';

PathMode = { LINE:0, HELIX:1, ORBIT:2, MEANDER:3, RIM:4,
             CHAIN:5, LINK:6, SPIRAL_IN:7, CRACK:8 }
FilamentPass = { CORE: 0, GLOW: 1 }
MAX_FILAMENT_ROLES = 4       MAX_CHAIN_NODES = 12
filamentLook() -> object                        // canonical look keys + defaults

new FilamentPaths(parent, { samples = 72, capacity = 48, renderOrder = 11, layer = LAYER.VFX })

paths.object3D    paths.drawCalls // === 2      paths.liveCount    paths.visible (get/set)
paths.role(i) -> Role                           // i in 0..3
paths.setNodeCount(n)     paths.nodeCount
paths.setNode(i, along, lateral, lift)          // unitless fractions
paths.nodePoint(roleIndex, i, out) -> v3
paths.sync(look, fade = 1, seed = 0)            // OVERWRITES uCount — set counts every frame
paths.clear()     paths.dispose()

// Role — every setter is positional and returns nothing; all of it is per-frame.
role.count = n                                  role.retire()
role.style(kink, width, dim, groundDamp)
role.ends(fadeStart, fadeEnd, taperStart, taperEnd)
role.draw(progress, tipLength, floorY, tipGlow) // progress defaults to 2 == "drawn whole"
role.line(from, to, sag, spreadNear, spread, spreadCurve, twist, twistSpeed, converge)
role.helix(from, to, radius, radiusEnd, turns, spin, sag, phaseSpread, taperCurve)
role.orbit(centre, pole, radius, arc, spin, wobble, tilt, tiltSpread, radiusJitter)
role.meander(centre, up, inner, reach, curve, wander, arch, hug, spin)
role.rim(centre, up, radius, span, speed, lift, jitter, hug, phase)
role.chain(from, to, scatter, lift, sag, bow, lit, hold, overlap, tip)
role.link(from, to, slack, curve, swing, swingSpeed, taut, spread)
role.spiralIn(from, to, radius, radiusEnd, turns, spin, curve, phaseSpread, wobble)
role.crack(from, to, angle, lengthFrac, depthFalloff, spread, start, sag, forkBias)
```

### `ArcNetwork.js`

```js
import { ArcNetwork, arcNetworkParams } from '../../vfx/ArcNetwork.js';

arcNetworkParams() -> object                    // graph + hops + clock; also carries filamentLook()

new ArcNetwork(parent, { paths = null, role = 0, samples = 96, capacity = 24,
                         renderOrder, layer })
  // pass { paths: existing, role: n } to share another FilamentPaths strip —
  // chain + spikes + rim then cost two draw calls in total, not six.

net.from   net.to                               // Vector3; the caller writes these each frame
net.onNode = (index, position, count) => {}
net.reset(seed)      net.reseed(seed)
net.update(dt, p, fade = 1)                     // NOTE: dt, not now
net.nodePoint(i, out) -> v3
net.clear()          net.dispose()
net.paths  net.object3D  net.drawCalls  net.nodeCount  net.segments
net.progress  net.arrived  net.firedCount  net.cursor
```

### `Projectile.js`

```js
import { Projectile, FlightMode, Stagger, spatialStagger, projectileParams }
  from '../../vfx/Projectile.js';

FlightMode = { LINE, ARC, ROLL, FALL, HOMING, LISSAJOUS, VOLLEY }   // string enum
Stagger    = { AUTO, NONE, RIPPLE, HASH }                           // string enum
spatialStagger(x, z, cell, seed) -> 0..1
projectileParams() -> object

new Projectile(parent, { geometry, material, shapeKey = null, capacity = 48, trail = true,
                         trailNodes = 28, trailAdditive = true, layer = LAYER.WORLD,
                         renderOrder = 2, castShadow = false })
  // The options object has NO default — `new Projectile(parent)` throws.
  // `geometry` may be a factory (preferred: the module owns and dresses it) or a geometry.

body.count   body.drawCalls // 2, or 1 with trail:false   body.trailUniforms
body.arrivals : Int32Array   body.arrivalCount            // crossed tau = 1 THIS frame
body.contact : Vector3       body.contactLoad             // ROLL -> GroundField(RUT)
body.roll(seed = Math.random() * 100)     body.reset()
body.setBasis(origin, direction, side, length)
body.setTrailColors(a, b, c, d)           body.syncGeometry()
body.update(now, params)
body.landPoint(index, out)   body.pointAt(index, tau, out)
body.headingAt(index, tau, out)           body.slotPosition(slot, out)
body.dispose()
```

Read `arrivals` / `arrivalCount` **immediately** after `update()`: the flag clears again if a
slider puts a body back in the air, which is what makes a paused drag re-fire it correctly.

### `Swarm.js`

```js
import { Swarm, Silhouette, LeadPath, swarmParams } from '../../vfx/Swarm.js';

Silhouette = { BIRD:0, LEAF:1, CARD:2, DROPLET:3, MOTE:4 }
LeadPath   = { POINT:0, LINE:1, ORBIT:2 }
swarmParams() -> object

new Swarm(parent, { capacity = 256, silhouette = Silhouette.BIRD,
                    additive = true, renderOrder = 12 })

swarm.count   swarm.drawCalls // === 1   swarm.uniforms
swarm.roll(seed = Math.random() * 100)   swarm.reset()
swarm.setBasis(origin, direction, side, length)
swarm.setColors(a, b, c, d)              // '#rrggbb' or THREE.Color; memoised, no per-frame alloc
swarm.update(_now, params)               // first argument is IGNORED
swarm.leadPoint(out) -> v3
swarm.dispose()
```

### `Tube.js`

```js
import { Tube, TubePath, TubeLayer, TUBE_PATH_NAMES,
         tubeDefaults, tubeKeys, tubeSchema, createTubeMaterial } from '../../vfx/Tube.js';

TubePath  = { STRAIGHT:0, WHIP:1, FUNNEL:2, VINE:3, ARC:4 }
TubeLayer = { CORE:0, SHEATH:1, HALO:2 }
TUBE_PATH_NAMES : string[5]
tubeDefaults(prefix = 'tube', path = TubePath.STRAIGHT, overrides = {}) -> 79-key fragment
tubeKeys(prefix = 'tube')       tubeSchema(prefix, path)
createTubeMaterial(layer = TubeLayer.CORE, path = TubePath.STRAIGHT)

new Tube({ path = TubePath.STRAIGHT, prefix = 'tube', nodes = 96, sides = 26, renderOrder = 11 })
  // WHIP and ARC facet visibly below ~80 nodes; a straight column is fine at 48.

tube.group   tube.materials{core,sheath,halo}   tube.meshes{...}   tube.keys   tube.geometry
tube.drawCalls // === 3      tube.visible (get/set)
tube.sync(c, state, g = settings.global)
  // state = { origin, target, side, progress, fade, widthFade, seed, time, grow, snapAge }
tube.radiusAt(t) -> metres   // THE profile fn — a dust skirt or scour uses this, never its own maths
tube.pointAt(t, out) -> v3   tube.tangentAt(t, out) -> v3
tube.span    tube.skirtRadius    tube.mouthRadius
tube.tipPoint : Vector3      tube.tipSpeed : m/s     tube.waveSpeed : m/s
tube.crack = { fired, point, speed, at }    // recomputed by sync(); poll immediately after
tube.dispose()
```

### `Shell.js`

```js
import { Shell, ShellMode, SHELL_MODE_NAMES, shellDefaults, shellKeys, shellSchema,
         createShellMaterial, BurstMode, BurstSystem } from '../../vfx/Shell.js';
         // BurstMode / BurstSystem are re-exports of ../effects/BurstSphere.js

ShellMode = { DOME:0, CONE:1, RING_TRAIN:2, SUNDISC:3, PRESSURE:4 }
SHELL_MODE_NAMES : string[5]
shellDefaults(prefix = 'shell', mode = ShellMode.DOME, overrides = {}) -> 44-key fragment
shellKeys(prefix = 'shell')     shellSchema(prefix, mode)     createShellMaterial(mode)

new Shell({ mode = ShellMode.DOME, prefix = 'shell', nodes = 48, sides = 48,
            rings = 24, segments = 96, renderOrder = 14 })

shell.group   shell.mesh   shell.material   shell.keys   shell.geometry
shell.drawCalls // === 1     shell.visible (get/set)     shell.instanceCount
shell.sync(c, state, g = settings.global)
  // state = { origin, axis, side, span, t, fade, seed }
shell.radius    shell.span    shell.nodeSpacing    shell.nodeCount
shell.standingAt(s)      shell.nodePosition(i, out)      shell.resonantSpacing(n)
shell.dispose()
```

### `VolumeHull.js`

```js
import { VolumeHull, HullShape, Medium, HULL_NAMES, MEDIUM_NAMES, VOLUME_HULL_KEYS,
         VOLUME_SAMPLE_BUDGET, volumeHullDefaults, volumeHullSchema,
         disposeVolumeHullGeometry } from '../../vfx/VolumeHull.js';

HullShape = { BOX:0, CYLINDER:1, CONE:2, DOME:3, SPHERE:4 }
Medium    = { FLAME:0, SMOKE:1, ASH:2, SPORE:3, SAND:4, MIST:5, GAS_BOIL:6, VOID:7 }
VOLUME_SAMPLE_BUDGET = 20e6
volumeHullDefaults(prefix, medium = Medium.SMOKE, overrides = {}) -> prefixed sub-block
volumeHullSchema(prefix, { label, only })       disposeVolumeHullGeometry()  // app teardown

new VolumeHull({ hull, medium, prefix = 'volume', maxSteps = 48, shadow,
                 additive = false, renderOrder = 12, seed })

hull.mesh   hull.material   hull.steps   hull.shadowTaps   hull.hull   hull.medium   hull.prefix
hull.place(position, direction = null) -> this   // yaw only; hull local +Z is the heading
hull.setSize(x, y = x, z = x) -> this            // HALF-EXTENTS in metres, every frame
hull.setFade(k) -> this                          // 0 hides the mesh
hull.sync(c, g) -> this                          // c = settings[id], g = settings.global
hull.cost(coveredPixels) -> field samples/frame
hull.dispose()
```

Scale with `setSize()` and **never** `mesh.scale`, or the march's `t` stops meaning metres. Reads
`settings.global.volumeQuality` (defaults to 1 if absent) to scale steps and shadow taps.

### `Distortion.js`

```js
import { DistortionField, DistortionMode, DistortionFacing } from '../../vfx/Distortion.js';

DistortionMode   = { HEAT:0, LENS:1, SHOCK:2, BLADE:3, REFRACT:4 }
DistortionFacing = { BILLBOARD, UPRIGHT, GROUND, WORLD }

new DistortionField({ mode = DistortionMode.HEAT, facing, geometry = null,
                      edge = false, renderOrder = 0, name })

field.object3D -> Mesh          field.visible (get/set)   // retains/releases the writer counter
field.setAnchor(v3)             field.setAnchorXYZ(x, y, z)
field.setBasis(along, up)       // WORLD facing; no matrix is touched
field.update(p)                 // every key falls back, so update({}) is legal
field.dispose()
```

Magnitudes are **screen fractions, not metres** (`perspective`/`perspectiveRef` is the opt-out).
Never multiply `global.distortion` or `post.distortion` into `strength` — the pass applies both,
once. Toggle `field.visible` rather than hiding the parent group, or the pass runs all session.

### `Portal.js`

```js
import { Portal } from '../../vfx/Portal.js';

new Portal({ billboard = false, writeDepth = false, renderOrder = 6, name = 'Portal' })

portal.object3D   portal.visible (get/set)
portal.setPlacement(anchor, along, up)
portal.update(p)                                // every key falls back
portal.dispose()
```

### `LiquidSurface.js`

```js
import { LiquidSurface, LiquidMode, liquidParams } from '../../vfx/LiquidSurface.js';

LiquidMode = { POOL: 0, WAVE: 1 }
liquidParams() -> object

new LiquidSurface({ segments = 96, mode = LiquidMode.POOL, depthWrite = true,
                    doubleSide = true, renderOrder = 3, name = 'LiquidSurface' })

s.object3D   s.uniforms   s.drawCalls // === 1   s.visible (get/set)   s.mode (get/set)
s.setPlacement(anchor, along, up)
s.ripple(u, v, strength = 1, now?) -> slot          // u,v are FRACTIONS in -1..1
s.rippleAtWorld(position, strength = 1, now?) -> slot  // call AFTER update() this frame
s.clearRipples()    s.reset()
s.update(now, p)
s.lipPosition(p, out, across = 0) -> v3      s.lipHeight(p, across = 0) -> metres
s.dispose()
```

Eight ripple slots; `ripple()` evicts the oldest. Records are `(u, v, born, strength)` — fractions
and a timestamp, nothing else. Fill-heavy: one per screen.

### `Curtain.js`

```js
import { Curtain, CurtainMode, CurtainLayout, curtainParams } from '../../vfx/Curtain.js';

CurtainMode   = { RAIN: 0, AURORA: 1, SHAFT: 2 }
CurtainLayout = { LINE: 0, RING: 1, SCATTER: 2 }
curtainParams() -> object

new Curtain({ capacity = 16, segmentsX = 32, segmentsY = 16, mode = CurtainMode.AURORA,
              layout = CurtainLayout.LINE, floor = false, renderOrder = 8, name = 'Curtain' })

c.object3D -> Group    c.uniforms    c.drawCalls // 1, or 2 with floor    c.instanceCount
c.visible (get/set)    c.mode (get/set)    c.layout (get/set)
c.setPlacement(anchor, along, up)
c.roll(seed = Math.random() * 100)    c.reset()
c.update(_now, p)                     // first argument is IGNORED
c.sheetPoint(index, p, out, across = 0, height = 0) -> v3
c.dispose()
```

`alphaCurve` must differ from `emissionCurve` (defaults 2.4 vs 0.7) or it is a hanging ribbon.
`stormwall` passes the cast's **side** vector as `along`; shafts pass a negated `frame.uLightDir`
as `up`.

### `SceneHooks.js`

```js
/* SceneHooks.js ─ a ledger, 0 draw calls (2 while HOLE is held) ─ singleton ─ tokens */
import { sceneHooks, Hook, disruptUniforms, disruptGLSL, gravityUniforms, gravityGLSL,
         patchAgeMaterial } from '../../vfx/SceneHooks.js';

Hook = { KEY_LIGHT:'keyLight', GRADE:'grade', AGE:'age', HOLE:'hole',
         GRAVITY:'gravity', DISRUPT:'disrupt' }

sceneHooks.acquire(hook, owner) -> token   // never null for a real hook; owner is `this`
sceneHooks.isHeld(hook) · driver(hook) · heldCount
sceneHooks.reclaim(owner) -> n   ·   releaseAll()
sceneHooks.gravityAt(x,y,z) -> multiplier (1 when free)   // CPU mirrors of the GLSL
sceneHooks.disruptAt(x,y,z) -> 0..1        sceneHooks.ageAt(x,z) -> 0..1
sceneHooks.observe(material) -> material   // park the live state where the pause probe looks
sceneHooks.describe() -> string            // readout only
// install() / uninstall() / apply() belong to App. Do not call them from an ability.

/* every token */                token.blend(0..1) · hold() · release()
                                 token.driving · active · owner · hook
KEY_LIGHT   t.aim(azimuth, elevation) · tint('#rrggbb'|Color) · brightness(intensity)
GRADE       t.saturate(v) · temper(v) · raise(v) · darken(v)
AGE         t.at(x,y,z) | atPoint(v3) · field(radius, edge, amount, inner = 0)
            t.wear(rust, dust, moss, pit, bleach) · scale(metres) · colours(rust, dust, moss)
HOLE        t.at(x,y,z) | atPoint(v3) · size(radius, squash = 1)
GRAVITY     t.at(x,y,z) | atPoint(v3) · well(radius, edge = 0.25) · scale(inside, outside = 1)
DISRUPT     t.at(x,y,z) | atPoint(v3) · region(radius, edge = 0.35)
            t.power(drain, fracture, dim) · shardSize(pixels)

/* opting a material into the published fields */
uniforms: sharedUniforms({ ...disruptUniforms(), ...gravityUniforms() })   // shared boxes, never cloned
vertex:   ${disruptGLSL}   vDisrupt = disruptAt(worldPos);
fragment: ${disruptGLSL}   disruptShade(colour, alpha, vDisrupt, gl_FragCoord.xy);
          ${gravityGLSL}   float g = gravityScaleAt(worldPos);   // exactly 1.0 when nothing is held
patchAgeMaterial(material)      // any MeshStandardMaterial; App does the floor
```

Acquire through **`this.borrow(sceneHooks.acquire(hook, this))`** and `Ability#destroy()` gives it
back however the cast ends. An owner holds **at most one token per hook** — re-acquiring renews.
Two owners on one hook resolve **LIFO**: the last acquirer drives, the earlier one stays live with
`driving === false` and resumes the frame the top one releases.

### `LensFlare.js`

```js
/* LensFlare.js ─ 1 draw call ─ .object3D ─ canonical */
import { LensFlare, FlareRole, MAX_FLARE_GHOSTS, lensFlareParams } from '../../vfx/LensFlare.js';

FlareRole = { CORE:0, STREAK:1, RING:2, GHOST:3 }        MAX_FLARE_GHOSTS = 8
lensFlareParams() -> object                              // 48 sliders, 9 pickers

new LensFlare({ ghosts = 8, renderOrder = 3000, layer = LAYER.VFX, name })
  // `ghosts` is the CAPACITY; params.ghosts is how many draw this frame.

f.object3D -> Mesh    f.drawCalls // 1    f.capacity    f.visible (get/set)
f.setAnchor(v3)   f.setAnchorXYZ(x, y, z)   f.anchor(out?) -> v3
f.update(p)       f.dispose()
```

### `Mirror.js`

```js
/* Mirror.js ─ 1 draw call + ONE nested renderer.render() per rendering mirror ─ .object3D */
import { Mirror, mirrorParams, mirrorBudget, setMirrorBudget } from '../../vfx/Mirror.js';

mirrorParams() -> object                    // 20 sliders, 2 pickers
mirrorBudget = { max: 2, live, rendered, skipped, calls, triangles }   // read-only readout
setMirrorBudget(n)

new Mirror({ resolution = 384, layer = LAYER.VFX, reflectLayer = LAYER.WORLD, renderOrder = 4,
             doubleSided = true, depthWrite = false, name })

m.object3D -> Mesh    m.drawCalls // 1    m.resolution    m.visible (get/set)
m.priority            m.lastCalls        m.lastTriangles   // measured, not estimated
m.setPlacement(anchor, normal, along)
m.update(p)           m.dispose()
```

### `Caustics.js`

```js
/* Caustics.js ─ 1 draw call ─ parent ─ canonical */
import { Caustics, CausticSource, CausticShape, CAUSTIC_SOURCE_NAMES, CAUSTIC_SHAPE_NAMES,
         CAUSTIC_RIPPLE_SLOTS, CAUSTIC_BOUND_KEYS, causticsParams } from '../../vfx/Caustics.js';

CausticSource = { SCROLL:0, WAVE:1, CUSTOM:2 }     CausticShape = { DISC:0, CONE:1, LANE:2 }
CAUSTIC_RIPPLE_SLOTS = 8      // === LiquidSurface.RIPPLE_SLOTS; they move together or not at all
causticsParams() -> object

new Caustics(parent, { source = CausticSource.SCROLL, shape = CausticShape.DISC, custom = '',
                       uniforms = null, additive = true, depthTest = true,
                       layer = LAYER.VFX, renderOrder = 7, name = null })
  // CUSTOM throws without `custom`: a chunk defining
  //   float causticHeight(vec2 xz)  and  float causticRidge(vec2 xz)

c.object3D -> Mesh    c.drawCalls // 1    c.boundCount    c.setVisible(v)
c.bindSource(liquid.uniforms, keys = CAUSTIC_BOUND_KEYS)   c.unbindSource()
c.ripple(u, v, strength = 1, now = 0)     c.clearRipples()   // no-ops while uRipples is bound
c.reset()   c.update(p)   c.setAdditive(bool)   c.dispose()
```

### `LightShaft.js`

```js
/* LightShaft.js ─ 1 draw call ─ parent ─ canonical */
import { LightShaft, ShaftLayout, SHAFT_LAYOUT_NAMES, lightShaftParams }
  from '../../vfx/LightShaft.js';

ShaftLayout = { SINGLE:0, LINE:1, RING:2, SCATTER:3 }
lightShaftParams() -> object

new LightShaft(parent, { capacity = 6, layout = ShaftLayout.SINGLE, sides = 14, maxSteps = 48,
                         layer = LAYER.VFX, renderOrder = 10, name = null })
  // `maxSteps` is the compile-time cap; `p.steps` is the slider inside it.

s.object3D -> Mesh    s.drawCalls // 1    s.instanceCount    s.layout (get/set)   s.visible (get/set)
s.setPlacement(anchor, along, up)   s.roll(seed = Math.random() * 100)   s.reset()
s.update(p)
s.footPoint(index, p, out) -> v3     s.mouthPoint(index, p, out) -> v3
s.irradianceAt(point, p, out = null) -> 0..1   // multiply into your own motes
s.dispose()
```

### `BrushStroke.js`

```js
/* BrushStroke.js ─ 1 draw call ─ .object3D ─ canonical */
import { BrushStroke, BrushTip, BRUSH_TIP_NAMES, brushStrokeParams }
  from '../../vfx/BrushStroke.js';

BrushTip = { FLAT:0, ROUND:1, SPLIT:2 }
brushStrokeParams() -> object

new BrushStroke(parent, { strokes = 6, bristles = 14, samples = 40, sides = 6,
                          tip = BrushTip.FLAT, depthWrite = false,
                          layer = LAYER.VFX, renderOrder = 7, name = null })

b.object3D · b.uniforms · b.drawCalls // 1 · b.count · b.strokeCount · b.tip
b.setStrokeCount(n)   b.stroke(i) -> Stroke   b.retip(tip)   b.reset()
b.setPaper(normal)    b.setColors(a, b, c, d)   b.roll(seed = Math.random() * 100)
b.update(_now, p)     // FIRST ARGUMENT IGNORED — p.progress is the only beat
b.pointAt(i, t, out) · tangentAt(i, t, out) · headOf(i) · tipPoint(i, out)
b.pressureOf(i, t) · widthAt(i, t) · dispose()

/* one stroke */
stroke.curve(p0, p1, p2, p3) · line(from, to, bow = 0, lift = 0)
stroke.pressure(entry, swell, hold, exit) · ink(load) · timing(start, span)
stroke.active · seed · index
```

### `InkDiffusion.js`

```js
/* InkDiffusion.js ─ 1 draw call ─ .object3D ─ canonical */
import { InkDiffusion, InkMode, INK_MODE_NAMES, inkDiffusionParams }
  from '../../vfx/InkDiffusion.js';

InkMode = { BLOOM:0, SPLATTER:1, WASH:2 }        // a #define, fixed at construction
inkDiffusionParams() -> object

new InkDiffusion(parent, { mode = InkMode.BLOOM, sources = 4, satellites = 16,
                           layer = LAYER.VFX, renderOrder = 6, name = null })

k.object3D · k.uniforms · k.drawCalls // 1 · k.age · k.setVisible(v)
k.setPlacement(anchor, along)   k.roll(seed = Math.random() * 100)   k.reset()
k.update(now, p)
k.frontRadius(i = 0) -> metres · sourcePoint(i, out) -> v3
k.satelliteSize(i) · satelliteReach(i) · satellitePoint(i, out) · satelliteAge(i)
k.dispose()
```

### `FoldMesh.js`

```js
/* FoldMesh.js ─ 1 draw call ─ parent ─ canonical */
import { FoldMesh, FoldPattern, FoldLayout, CREASE_PATTERNS, MAX_CREASES, VALLEY, MOUNTAIN,
         fanCreases, foldMeshParams, foldMeshSchema } from '../../vfx/FoldMesh.js';

FoldPattern = { FLAT:0, DART:1, CRANE:2, FAN:3, UNROLL:4 }
FoldLayout  = { LINE:0, ZONE:1, SINGLE:2 }
MAX_CREASES = 12    VALLEY = 1    MOUNTAIN = -1
fanCreases(count = 8, turns = 0.5) -> crease table     // the -2θ/+2θ alternation
foldMeshParams() -> object      foldMeshSchema(label = 'Paper') -> editor schema

new FoldMesh(parent, { pattern = FoldPattern.CRANE, layout = FoldLayout.LINE, capacity = 32,
                       segments = 20, segmentsV = segments, renderOrder = 4,
                       layer = LAYER.WORLD, name = 'FoldMesh' })

m.uniforms · m.count · m.drawCalls // 1 · m.visible (get/set) · m.layout (get/set)
m.setPattern(pattern)   m.setColors(paper, shade, transmit, ink, crease)
m.setBasis(origin, direction, side, length)   m.reset()
m.update(_now, p)       // FIRST ARGUMENT IGNORED — p.fold is the beat
m.sheetPoint(index, p, out) -> v3    m.spoolPoint(index, p, out) -> v3
m.dispose()
```

### `Dissolve.js`

```js
/* Dissolve.js ─ 0 draw calls (patch) / 1 (heap) ─ parent ─ canonical */
import { patchDissolveMaterial, dissolveUniforms, syncDissolve, dissolveParams, dissolveSchema,
         DissolveMode, DissolveSpace, DISSOLVE_GLSL, MAX_RUNGS,
         DissolveField, heapParams, MAX_LOBES } from '../../vfx/Dissolve.js';

DissolveMode = { VOXEL:0, GRANULAR:1, EROSION:2 }   DissolveSpace = { LOCAL:0, WORLD:1 }
MAX_RUNGS = 6    MAX_LOBES = 24
dissolveParams() -> object      dissolveSchema(label = 'Dissolve') -> editor schema

/* the patch — free, no draw call of its own */
patchDissolveMaterial(material, { mode = DissolveMode.VOXEL, space = DissolveSpace.LOCAL,
                                  uniforms = null, environment = null,
                                  vertex = '', fragment = '' }) -> material
dissolveUniforms(overrides = {}) -> uniform block     // share by IDENTITY across materials
syncDissolve(target, p)                               // every frame; target is the block or a material

/* the heap — GRANULAR */
new DissolveField(parent, { along = 72, across = 40, renderOrder = 3,
                            layer = LAYER.WORLD, name = 'DissolveField' })
d.uniforms · d.drawCalls // 1 · d.visible (get/set)
d.setBasis(origin, direction, side, length)   d.setColors(fresh, settled, face, deep)   d.reset()
d.update(now, p)
d.frontPoint(now, p, out) -> v3    d.crestHeight(now, p) -> metres
d.dispose()
```

### `TimeControl.js`

```js
/* TimeControl.js ─ the field costs 0 draw calls; a ghost costs 1 ─ pool + parent ─ canonical */
import { timeField, TimeField, TimeRegion, MAX_TIME_REGIONS, timeRegionParams,
         TimeRecorder, MAX_TRACK_SAMPLES, MAX_TRACK_BONES, recorderParams,
         GhostRig, createGhostMaterial, ghostLook, applyGhostLook, findCaster,
         TimeWarpClock, RewindGate, reverseTime, reverseRate, reverseParams }
  from '../../vfx/TimeControl.js';
import { timeWarpGLSL } from '../../shaders/lib/timewarp.glsl.js';

/* 1 · the field — four slots, shared by every shader that injects the chunk */
MAX_TIME_REGIONS = 4        timeRegionParams() -> { radius, strength, core, rate }
timeField.acquire(now = frame.uTime.value) -> TimeRegion | null   // NULL when all four are taken
timeField.release(region) · reset() · liveCount
timeField.clockAt(clock, worldPos) -> seconds     timeField.weightAt(worldPos) -> 0..1
region.lock(now?) · place(v3) · placeXYZ(x,y,z) · sync(p) · weightAt(v3) · release()
region.isLive · region.hold
// in any shader:  ${timeWarpGLSL}   float t = warpedTime(uTime, vWorldPos) - uBirth;
//                                   float held = timeRegionWeight(vWorldPos);

/* 2 · the recorder + the ghosts */
new TimeRecorder({ capacity = 120, bones = MAX_TRACK_BONES })
rec.attach(source) · detach() · clear() · sample(now, p) · trim(now, p)
rec.transformAt(t, outPosition, outQuaternion) · poseAt(t, ghost)
rec.boneCount · sampleCount · newest · oldest · span
new GhostRig(parent, { layer = LAYER.VFX, renderOrder = 4, material = null })
g.setSource(source)   // ALLOCATES — a documented I3 exception; call it from createShaders()
g.place(position, heading = 0) · setScale(s) · sync(look) · visible (get/set)
g.drawCalls // 1 per ghost · boneCount · hasSource · dispose()
createGhostMaterial(source = null) · ghostLook() · applyGhostLook(uniforms, look)
findCaster(scene) -> Object3D | null    // scene.getObjectByName('Character')

/* 3 · the reversible clock */
new TimeWarpClock(start = 0)
clk.reset(start = 0) · advance(dt, rate = 1, floor = -Infinity, ceiling = Infinity)
clk.direction · reversing · stalled · emitDt · spanDt
new RewindGate();  gate.reset() · gate.past · gate.poll(time, mark)
reverseTime(age, p) · reverseRate(age, p) · reverseParams()
```

### `Colony.js`

```js
/* Colony.js ─ 4 classes ─ 1/2/1/1 draw calls ─ parent ─ canonical */
ColonyShape={BALL:0,WALL:1,SPEAR:2,FIST:3,RING:4,COLUMN:5}; COLONY_SHAPE_NAMES:string[6]
colonySwarmParams() · webGraphParams() · latticeGrowthParams() · plateShellParams()

new ColonySwarm(parent, {…Swarm options})        // EXTENDS Swarm; splices its vertex shader
c.update(_now,params)   // FIRST ARGUMENT IGNORED; calls super.update() first
c.shapeCentre(out)      // CPU mirror of the shape's centre
  // inherited: count · drawCalls(1) · uniforms · roll · reset · setBasis · setColors · leadPoint
  // colonySwarmParams() = swarmParams() + shapeA/B · shapeBlend · condense ·
  //   shapeWidth/Height/Depth · shapeForward/Side/Up · shapeSpin · shapeFill ·
  //   shapeSteps · shapeSlack · shapeRough · waveAmp/Length/Speed/Along ·
  //   cling · floorY · crawlHeight

new WebGraph(parent,{maxRings=8,maxSpokes=16,samples=10,filmSubdiv=2,additive=false,
                     renderOrder=11})
w.drawCalls(2) · count · strands · faces · seed
w.roll(seed) · reset() · setPlacement(anchor,normal,up)   // normal is OUT of the plane
w.update(_now,params)                                     // FIRST ARGUMENT IGNORED
w.nodePoint(ring,spoke,p,out)   // ring -1 is the hub; omits the per-node jitter
w.dispose()
  // rings/spokes are LIVE but structural: changing either rewrites both index buffers

new LatticeGrowth(parent,{capacity=192,sides=6,wall=0.24,recess=0.62,renderOrder=2,
                          castShadow=true,receiveShadow=true})
g.drawCalls(1) · count · cells · capacity
g.reset() · setPlacement(anchor,forward) · update(now,params)   // now = ability age
g.cellPoint(index,p,out,height=1) · dispose()
  // cells/seed/drift/refuse/climb/outward/layers are structural — they regrow in update()

new PlateShell(parent,{capacity=64,renderOrder=2,castShadow=true})
s.drawCalls(1) · count · plates · capacity
s.reset() · setPlacement(anchor,forward) · update(now,params)   // now = ability age
s.tessellate(sites,seed,jitter)->plates   // update() calls it when sites/seed/jitter change
s.progress(now,p)->0..1 · plateCentre(index,p,out) · dispose()
  // MAX_PLATE_SIDES=12 internally; sites is clamped to 12..capacity
```

### `HardSurface.js`

```js
/* HardSurface.js ─ a toolkit, 0 draw calls ─ no attach ─ canonical */
HardShape={GEAR:0,PISTON:1,SAWBLADE:2,PLATE:3,BOLT:4,ANVIL:5}; HARD_SHAPE_NAMES:string[6]
HardAxis={Y:0,X:1,Z:2}; BrushMode={LINEAR:0,CIRCUMFERENTIAL:1,RADIAL:2}; BRUSH_MODE_NAMES:string[3]
gearShape/pistonShape/sawbladeShape/plateShape/boltShape/anvilShape(overrides)->object
hardShape(kind,overrides)->object          // every field is a NUMBER — no metres, ever

create<Kind>Geometry(shape)->BufferGeometry   // position, normal, aEdge; indexed
hardSurfaceGeometry(kind,shape)->BufferGeometry
  // unit space: max(footprint diameter, height) == 1, sits on y=0, axis centred.
  // 0.8-9 ms to build. NEVER call it speculatively — see ShapeCache.
gearPitchFraction(shape)->0..1 · gearRootFraction(shape)->0..1   // vs the ACTUAL outer radius

new ShapeCache({capacity=8})
cache.get(slot,kind,shape)->BufferGeometry  // rebuild only when a number moved; cache owns it
cache.changed · size · dispose()
  // per ability, never shared. Feeding GrowthField? Hand it the raw generator instead.

new GearTrain({capacity=12}); gearTrainParams()->object
train.plant(count,seed)->number · clear() · solve(p)      // solve() every frame, dt=0 included
train.count · teethOf(i) · pitchRadiusOf(i) · tipRadiusOf(i) · angleOf(i) · rateOf(i)
train.scaleOf(i,pitchFraction=0)->metres · yawOf(i)->radians
train.positionOf(i,p,out) · contactOf(i,p,out)            // contact is the PITCH point
  // p.teeth is a live list of unitless counts; p.module is METRES of pitch diameter per tooth

createHardSurfaceMaterial({environment=null,flatShading=false})->MeshStandardMaterial
syncHardSurfaceMaterial(material,p)->material   // == material.userData.sync(p); EVERY frame
hardSurfaceParams()->object · heatToKelvin(heat,p)->K · blackbodyColor(K,out?)->Color
  // attributes: aEdge (from the generators) · aHeat (yours, instanced, an OFFSET not an absolute)
  // uniforms parked on material.userData.uniforms — the pause test looks there

new GrindContact(); grindParams()->object
GrindContact.rimVelocity(out,axis,rate,point,centre)->out      // v = omega x r
grind.solve(contact,normal,rimVelocity,p)->this
grind.jet(index,emit)->emit    // position/direction/speed/spread/speedVariance/inherit
grind.jets · speed · rimSpeed · origin · direction · normal · binormal
  // emit's vectors are the solver's scratch: ParticleSystem#emit reads and never retains
```

### `quads.js`

Not a renderer — the two unit quads the library draws on, refcounted once instead of five times.

```js
import { acquireGroundQuad, releaseGroundQuad, groundQuadRefs, uprightQuad, disposeQuads }
  from '../../vfx/quads.js';

acquireGroundQuad() -> PlaneGeometry   // 1x1 in XZ, normal +Y. Refcounted: release in dispose().
releaseGroundQuad()                    // the last release disposes it
groundQuadRefs() -> number             // readout only
uprightQuad() -> PlaneGeometry         // 1x1 in XY, normal +Z. NOT refcounted, never disposed.
disposeQuads()                         // teardown only; a live mesh is left holding a dead buffer
```

Neither quad carries a metre. Scale the mesh; a quad built at the effect's radius is a dimension
captured in a buffer, which is the one thing I1 exists to prevent.

### `prefixedBlock.js`

Not a renderer — the shared plumbing behind the prefixed-key convention, extracted after `Tube`,
`Shell` and `VolumeHull` each independently wrote the same eight lines. You only need it if you are
writing a **new** module that wants two instances per ability.

```js
import { num, str, prefixed, buildKeys, buildDefaults, auditBlock }
  from '../../vfx/prefixedBlock.js';

num(value, fallback) -> number          // finite-or-default; the NaN test is the point
str(value, fallback) -> string
prefixed(prefix, name) -> string        // ('tube','radius') -> 'tubeRadius'; '' passes through
buildKeys(fieldNames, prefix) -> { name: prefixedKey }
buildDefaults(fieldNames, fields, tuning, prefix, overrides = {}) -> settings fragment
auditBlock(label, keys, fieldNames, block, remedy) -> string[]   // warns once, names every gap
```

---

## Budgeting a cast

The budget: **≤ 12 draw calls, ≤ 1500 live particles, ≤ 1 dynamic light** per cast,
and the manager caps at four concurrent casts. Every module's `drawCalls` getter reports its real
cost.

Some combinations that fit, for calibration:

| cast | modules | draw calls |
| --- | --- | --- |
| a beam | `Tube(STRAIGHT)` | 3 |
| a tornado | `Tube(FUNNEL)` + `GroundField(SCOUR)` + `Swarm(LEAF)` | 5 |
| a shockwave | `Shell(PRESSURE)` + `DistortionField(SHOCK)` + `GroundField(POCK)` | 3 |
| a chained bolt | `FilamentPaths` + `ArcNetwork` sharing its strip | 2 |
| an ice field | `GrowthField` (3 variants) + `ShatterField` (2) + `GroundField(PLATE)` | 6 |
| a portal | `Portal` + `DistortionField(LENS)` + `Curtain(AURORA, floor)` | 4 |
| a flooded lane | `LiquidSurface(WAVE)` + `Caustics(WAVE)` bound to it + `GroundField(WET)` | 3 |
| a shaft of light | `LightShaft(LINE)` + `LensFlare` + one particle system read through `irradianceAt` | 2 |
| a forge strike | `GrowthField` (2 variants, `HardSurface` gears) + `Shell(RING)` + sparks | 4 |
| a stasis bubble | `timeField` (0) + `Shell(DOME)` + `DistortionField(LENS)` | 2 |
| a sealscript | `BrushStroke` + `InkDiffusion(BLOOM)` + `GroundField(RUNE)` | 3 |
| a hive dome | `PlateShell` + `ColonySwarm` + `WebGraph` | 4 |

Three costs are not draw calls and are easy to miss. A **`Mirror`** adds one nested
`renderer.render()` of `LAYER.WORLD` per frame it is visible — capped at two mirrors a frame by
`mirrorBudget`, and it reports what it actually cost. A **`Caustics(SCROLL)`** is fill-bound at
around a hundred hashes a pixel; treat it like `LiquidSurface`, one per screen (`WAVE` is much
cheaper). A **`GhostRig`** is one draw call but roughly seventy `Object3D`s of skeleton, and N
poses genuinely cannot be one draw call.

`ArcNetwork` costs **nothing** if you hand it a `FilamentPaths` you already have and a spare role
index — that is the single cheapest saving in the library, and there are only four role slots.

## Traps that have already cost someone a day

Every one of these was a real bug in this library, found the hard way.

1. **A backtick inside a GLSL comment ends the template literal.** It reports as
   `SyntaxError: Unexpected identifier` pointing into the middle of your shader. Cost two agents a
   round-trip each, including the one who had just written the warning about it.
2. **Reserved words — and the list is the GLSL ES 3.00 one, not the 1.00 one.** This is worth
   getting right because the advice here used to be wrong in both directions, and the wrong half
   cost the whole ground material.

   three's `WebGLProgram` prepends `#version 300 es` to **everything that is not a
   `RawShaderMaterial`** — every built-in material and every plain `ShaderMaterial` in this
   project — and `#define`s `varying`, `attribute` and `texture2D` so that source written in the
   1.00 dialect still compiles. Two consequences, both counter-intuitive:

   - `packed` is illegal in ESSL 1.00 and **legal** in 3.00. `VolumetricFireMaterial` has had a
     `float packed` in it since the beginning and it compiles.
   - `patch` is legal in 1.00 and **reserved** in 3.00. A `float patch` in the floor's ageing
     patch took the entire ground material out of the frame — no floor, no shadow, one console
     error deep in a two-thousand-line generated shader that says `syntax error` and never says
     *why* the word is special.

   The list was built by compiling every candidate at `#version 300 es`
   on a real driver as a local, a parameter and a function name, and keeping only the words that
   failed all three. In practice the ones you will reach for are `patch`, `sample`, `filter`,
   `input`, `output`, `flat`, `smooth`, `layout`, `common`, `active`, `this`, `interface`.

   Shadowing a built-in *function* with a local is fine — `float round = …` compiles — but
   **defining** a function with a built-in's name does not, whatever its signature.
3. **Uniform arrays may be indexed only by a loop counter** — the obvious `uFrom[role]` does not
   compile on ANGLE. `FilamentPaths` loops with `if (float(i) == role)` for exactly that reason; do
   not "simplify" it. (`cosh` is present in 3.00 and the old warning about it is stale, but the
   `coshf` helpers already written against it are harmless and stay.)
4. **Value noise piles up at 0.5**, so a ridged octave `1 - |2n - 1|` piles up at 1 and your embers
   cover the whole cloud. `VolumeHull` uses a hashed-lattice `speck()` instead.
5. **A patched `MeshStandardMaterial` must park its uniform boxes on `material.userData.uniforms`**
   (the `IceMaterial` / `MeteorMaterial` convention), so that whatever inspects the material can find them.
6. **`frame.uSceneColor` does not exist yet.** `ShatterField.sync()` polls for it and degrades by
   `#define`, not by branch. Whoever adds a scene-colour copy to `core/FrameUniforms.js` gets
   refraction in every `ShatterField` for free — but must not point it at the composer's write
   target, which is a feedback loop.
7. **The fragment `softFade`s against `frame.uSceneDepth`.** With nothing bound it discards
   everything. `index.js` binds it, so always draw through `vfx.render()`.
8. **`frame.uEnvMap` is a flat panorama**, not a prefiltered one: `createVfx({ environmentMap })` sets it, and a soft
   sky stands in without one. `LiquidSurface`, `Curtain` and `GlacierMaterial` sample it.
9. **`commonGLSL` does not compile in a vertex shader.** It carries `aastep`, which calls `fwidth`,
   and derivative functions do not exist there; the program fails on a line you are not using.
   Inject **`commonVertexGLSL`** instead — the same chunk minus `aastep` and `softFade`, with its
   own include guard, so a material that wants both stages can spread both.
10. **A global borrowed in `onSpawn()` must be given back in `onDestroy()`** — a scene hook, a time
    region, anything with an `acquire()`. Wrap the acquisition in `this.borrow(...)` and the base
    class returns it however the cast ends, including the three ways that are not the ability's
    idea (the player pressing **C**, a fifth cast pushing it off the concurrency cap, teardown).

---
