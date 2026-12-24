# Art (three.js)

## Principles

- Silhouette first: a model should be recognisable as a dark shape before materials or glow.
- Build from shapes, but combine them: a base shape plus bevelled plates, fins, rails, vents,
  handles, cables, bolts and trim, as children of one `Group`; for curves and extrusions,
  `ExtrudeGeometry`, `LatheGeometry` and `TubeGeometry`.
- Asymmetry and working parts: hinges, fins, vents, handles, rails, brackets, sensors, panels.
- Detail where the camera looks.
- State changes come from swapping a material, moving a child part, a glowing strip, or an
  effect at a named child (a socket: `Muzzle`, `LeftEngine`).
- Collisions use simple shapes of their own, not the detailed meshes.
- Name the parts that matter, so code, queries and effects can find them.
- Repeated parts share geometries and materials, or are one `InstancedMesh`.

## What a premium game needs

Derived from the design, not a shopping list:

- The focal subject at the real camera distance, with the state cues the loop needs: a player
  character, a table and cue, a set of puzzle pieces.
- Distinct shapes and warnings for every role the player must tell apart. A wave game may need
  several enemy kinds; pool needs none.
- Authored interactables and feedback for the actions that exist, without inventing pickups.
- A reusable world kit sized to the level plan, varied enough not to repeat visibly at the
  playing camera distance.
- One material language matching the art direction: trim, decals, roughness variety, glowing
  details where they serve the design.
- Collision shapes where needed, and frame times for the whole scene.

Prove one representative playable scene before growing the kit.

## Hero vehicle

Runners, racers, hovercraft, ships, drones.

- Hull: a tapered body (a stretched `BoxGeometry` or `CapsuleGeometry` with plates over
  it, or an `ExtrudeGeometry`).
- Nose: a wedge, intake, sensor strip, bumper or blade.
- Cockpit: a glass dome (a scaled `SphereGeometry`, transparent, low roughness) or a faceted canopy.
- Engines: `CylinderGeometry` and `ConeGeometry` parts with nozzle rings, a glowing inner disc and a trail
  socket for particles.
- Wings and fins: thin plates with trim lines.
- Underside: skids, pads, thruster pods.
- Markings: panel lines, numbers, a faction mark, warning stripes (thin plates or decals).
- State cues: boost flares, a shield shell, damage scorch, overheat glow.
- Collision: one capsule or box matching the gameplay footprint.

A box with two cylinders and a glow is a placeholder, not a hero.

## Hero character

Arena fighters, brawlers, platformers, third-person games.

- Best: a rigged glTF model with clips, played with three.js's `AnimationMixer` (updated with
  `time.delta` in a system).
- Built from shapes: torso, pelvis, head or helmet, limbs from capsules at custom scales;
  separate shoulders, elbows, knees, belt, backpack, armour plates, each a named child so code
  can move them.
- Identity: a visor, mask, hair or crest, a colour-blocked silhouette, a weapon or tool.
- Material zones: skin, cloth, armour, metal, glass, glowing accents.
- State cues: a hit flash, a shield ring, an attack trail socket, a charge glow.
- Collision: a capsule or sphere of its own, independent of the mesh.

Stacked spheres with no costume, joints or silhouette is a placeholder.

## Threats

Each kind reads differently: its own silhouette, a danger material cue, a warning visible from
a distance, a change of state when it acts, a simple collider.

- Low barrier: a ground-hugging slab, spikes, rails, caution panels, a warning light.
- Gate or arch: overhead frame, side posts, a lane that pulses pass or avoid, moving shutters.
- Moving hazard: a rotating arm, a sweeping beam, a drone, a crusher, orbiting mines.
- Trap or zone: a laser grid, an electric puddle, collapsing tiles, a gravity well.
- Enemy: a body, a head or sensor, a weapon, a shield, how it moves, an attack warning.

Recoloured cubes and cones are one kind, not a family.

## Rewards and things to use

Readable and desirable while the player moves.

- Token: an outer ring, an inner core, a value mark, a shimmer, a burst on collect.
- Shard: a faceted crystal, a bracket, orbiting chips, a glowing seam.
- Power-up: a silhouette matching what it does, a different colour and shape from score items.
- Objective: bigger, its own motion, echoed in the HUD, stronger light and effects.

Moving collectibles need states: idle (turn, pulse, bob), attract (when attraction is
a real mechanic) and collect (pop, burst, a trail to the score, the HUD updating). Other
interactables have their own: aim, contact and settle for a ball; hover, place and upgrade for
a tower.

## World kit

Pieces that are reused and recombined, as prefabs (functions in `src/game/kit.ts` that build each piece):

- Track or road: lane plates, seams, arrows, side rails, barriers.
- Arena: boundary rings, floor tiles, spawn pads, cover, goal markers.
- City or sci-fi: window strips, antennas, rooftop units, bridges, pylons, signs.
- Nature: rocks (faceted meshes), cliffs, roots, crystals, grass cards.
- Industrial: pipes, vents, cables, tanks, crates, gantries, lights, warning signs.
- Space: debris panels, satellites, buoys, asteroid chunks, dust.

Build the world in layers: play (where the action is), near (props that show speed and scale),
middle (the playable corridor's edges), far (depth, cheap), and motion (things that move in
the background). Keep every layer clear of threats and the next decision.

## Building shapes in three.js

| Class | For |
| --- | --- |
| `ExtrudeGeometry` | panels, fins, wings, badges, glyphs, signs |
| `LatheGeometry` | capsules, domes, engines, pipes, turret bases |
| `TubeGeometry` | cables, rails, trails, conduits, curved weapons |
| a `BufferGeometry` of your own | tapered hulls, rocks, shards, wedges, low-poly terrain |
| `ShapeGeometry` | decals, flat icons, trim strips, hazard markers |
| `InstancedMesh` | windows, bolts, lane markers, debris, grass, lights |
| `LOD` | near and far versions of heroes and dense props |

When real bevels cost too much, fake them: thin trim meshes, edge strips, slightly offset darker
panels. Separate roles by roughness and metalness, not hue alone; glow for authored signals, not
whole objects; glass and clearcoat sparingly on hero details; a darker contact material under
important things; decals for scale and function; the HUD's icon shapes reused as world decals.

## Organising the art

Keep these apart even in a small game: materials, shapes, repeated props, effects, render
settings, diagnostics. For example:

```text
src/game/art/materials.ts        the shared materials by role
src/game/art/textures.ts         canvas textures: trim sheets, decals, glyphs
src/game/art/factories/hero.ts   functions that build each kind of thing
src/game/art/factories/kit.ts    the world kit's pieces
src/game/art/lighting.ts         the light rig and environment
src/game/art/post.ts             post-processing (or z3d's vfxPost)
```

Factories return the thing and what code needs about it:

```ts
import * as THREE from "three/webgpu";

export interface Built {
  root: THREE.Group;
  // A simple shape for collisions, separate from the detailed meshes.
  collision?: THREE.Object3D;
  bounds: THREE.Box3;
  // What it costs: compare with the budgets.
  meshes: number;
  materials: number;
}

export function measure(root: THREE.Group, collision?: THREE.Object3D): Built {
  let meshes = 0;
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      meshes += 1;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  return { root, collision, bounds: new THREE.Box3().setFromObject(root), meshes, materials: materials.size };
}
```

Imported models get a loader function returning the same, plus their animation clips.

Small repeated marks (panel lines, hatches, trim bands, window strips, hazard stripes, arrows,
glyphs, scratches, scorch) come from canvas textures or shape geometry shared by everything,
not a big unique image each. Set each texture's filtering, mipmaps, repeat and wrap, colour space
(`SRGBColorSpace` for colour) and anisotropy on purpose.

## Renderer and camera

- z3d's `Game` sets ACES filmic tone mapping (cinematic stylized scenes); bright arcade games can
  read better with `renderer.toneMapping = THREE.AgXToneMapping` or `NeutralToneMapping`. Tune
  `renderer.toneMappingExposure` against active play, not a title view.
- The pixel ratio is capped at 2; phones often want 1.5 (set it after `Game.create`).
- The camera keeps the next decision in view: the player, the nearest threat or reward and the
  route, with fast things in the foreground, the play in the middle, scale cues behind. Check
  phone framing separately: narrow screens usually want a different offset.

## Light

A small readable stack: a key light (form), fill (keeps play legible), a rim or back light
(separates the player and threats from the background), practical glows (beacons, engines,
pickups), and contact shadows (grounding). Real shadows go to the hero, big hazards and large
world pieces; smaller shadow maps and fewer casters when frame times say so; soft contact planes
under pickups and hovering things (materials.md). Tune shadow bias against acne and floating.
Prefer glowing materials and light cards over many dynamic lights.

## Fog, background, finishing

Fog reveals depth and mood; it doesn't stand in for an empty world. Layer background silhouettes
at different scales and heights, add parallax for fast games, keep hazards and rewards readable
against the fog. Post-processing is a finishing pass: bloom on authored glow only, a subtle
vignette, light grain, colour fringes only on brief impacts. Compare pictures with it on and off.
When frames get slow, cut post-processing and shadows first, then cull, use LOD and instance,
then thin the detail where it's least seen.

## Reuse, LOD, culling

Instance many copies sharing a geometry and material: windows, bolts, lane markers, lights,
debris, stars, crowds, track panels, background modules. Set `instanceMatrix.needsUpdate` once
after a batch of changes; recompute bounds when instances move far (or turn off
`frustumCulled`). Different materials, or matrices changing every frame for thousands, lose the
saving. Colliders stay separate from instanced detail. `LOD` earns its place for things seen near
and far: leave distance gaps so versions don't flicker, and check them while the camera moves.

## Budgets

Draw calls and triangles: `z3d profile` at the busiest moment (accurate headless too). Frame
times: only from a window (`z3d run`, play to the busiest moment, `z3d profile`); a window
opens on the person's screen, so ask them to run it, or report frame times as not measured. Starting budgets for
the worst moment; deliberate overruns get a written reason:

| | Desktop | Phone |
| --- | --- | --- |
| Frame time, p95 | under 16.7 ms (60 fps) | under 16.7 ms, or 33 ms where 30 fps is the goal |
| Draw calls | about 300 | about 150 |
| Triangles | about 750 000 | about 300 000 |
| Shadow-casting lights | 1 to 2 | 1 |
| Shadow map size | 2048 | 1024 |
| Pixel ratio | 2 at most (the game caps it) | 1.5 to 2 |
| Post-processing passes | 2 to 3 | 0 to 1 |
| Download (`z3d build --target web`) | as small as the game allows: every model, texture and package counts | the same, more so |

Draw calls go to sharing and instancing; triangles to silhouettes near the camera; real shadows
to heroes and the things that ground the scene.

## Material roles

Name shared materials by role and reuse them: primary body · secondary body · trim · hazard ·
reward · shield and boost · glass · signal (glowing strips) · ground contact · decal dark and
decal light. The HUD's signal colours come from the same set. `MeshStandardMaterial` covers
most surfaces; `MeshPhysicalMaterial` for glass and lacquer; node materials
(`MeshStandardNodeMaterial` with TSL) when a surface must move or react.

## Models from files

Check every imported model (glTF, `GLTFLoader`): its scale (metres), pivot, which way is forward, its bounds and its
silhouette in play (`z3d shot`), its triangles and materials, and its look under the game's own
lights. Compress big ones (Draco or meshopt, with the loader's decoder) when the download
matters, and say what it saves. Watch for:
- a model drawn black or oddly tinted: it carries a vertex-colour attribute (`COLOR_0`) that
  isn't colour; set the material's `vertexColors = false`;
- a character turned 90° or spinning on a retargeted clip: the rig's bind pose differs from the
  clip's (models from Blender's Z-up, clips from another rig); fix the hips' rotation once when
  loading, and check walking in a picture sequence.

## The visual scorecard

Score pictures of active play, not title screens or a model on its own. Desktop and phone sizes
when phones are a target. Look at every picture before scoring it.

### The levels, with pictures

Three reference pictures of three.js games at each level ship with this skill: look at them
before scoring World, Hero, Materials or Lighting.

- `references/scorecard-1.jpg`, **1**: plain shapes for the player and pickups, a flat sparse
  arena, a utility HUD.
- `references/scorecard-2.jpg`, **2**: a designed track kit, an imported hero model, a genre HUD,
  deliberate lighting.
- `references/scorecard-3.jpg`, **2.5 to 3**: a dense layered world during play, a readable hero
  silhouette, event effects, a cohesive HUD.

In z3d's measurements they read: 1.9 bits, main colour 63%, edges 4%, contrast 84 for the first;
2.9 bits, 49%, 11%, 135 for the second; 4.1 bits, 39%, 12%, 127 for the third.

### The levels, in words

- **1, basic.** The player and pickups are plain shapes; the arena is flat and sparse; the HUD
  is plain text boxes. Colour and fog carry the theme.
- **2, premium.** The world is built from a designed kit; the hero is an authored model with
  a readable silhouette; the HUD is designed for the genre; the lighting is deliberate (a key
  light with shadows, fill, contact).
- **3, showcase.** A dense, layered world during play; a hero you'd remember; effects tied to
  events; one cohesive HUD; light that's cinematic but still readable.

If a surface looks closer to the first description than the third, it's a 1 or 2 however much
code went into it.

### Categories

Scale: **0** placeholder or no evidence · **1** basic · **2** premium · **3** showcase.

| Category | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Art direction | the theme is mostly colours and fog | the theme drives shapes, materials, UI, world and feedback | a distinct identity in every surface |
| Hero or player | a basic shape with glow or a few attachments | an authored silhouette, trim, state cues, its own collider | a memorable, layered model with expressive feedback |
| Threats | roles are hard to tell apart | readable shapes per role, warnings, material cues | expressive challenge shapes, a varied family that winds up before acting |
| Rewards and interactables | important interactions have generic or no feedback | authored shapes, readable states, HUD feedback | purpose and value stay clear while moving |
| World | themed but sparse repeated blocks | a layered kit, near, middle and far, cues for scale | a dense authored world that helps reading the play |
| Materials | basic roughness and metal, or glow colour | shared roles, decals, trim, panel lines, wear | a rich, consistent material language at a measured cost |
| Lighting | fog and bloom are the style | deliberate tone, exposure, key, fill, rim, contact, depth | cinematic but readable, with restrained effects |
| Effects and motion | generic particles, spinning rings, glow blobs | event-driven effects with clear shapes, in step with the game | layered effects with wind-up, impact and aftermath, distinct shapes, grounded contact, restrained bloom |
| UI and HUD | plain text boxes | genre states, meters and icons, text that fits | one cohesive interface, strong hierarchy, polished transitions |
| Performance evidence | "seems fine" | frame times, pictures at the target sizes, budget notes | before and after numbers, the bottleneck named, trade-offs written down |

Keep all ten, but say what each means for the genre before scoring. In pool, the hero can be
the table, cue and balls; threats the rails, pockets and the shot's limits; interactables the
balls, aim and contact. In a puzzle game they may be the board, its constraints and the pieces.
Don't invent enemies, loot or props to raise a score. Repeated identical shapes can be right
for the rules: score their making and readability, not how many kinds there are. Deliberately
minimal art can score well when its composition, materials and feedback are finished.

### Thresholds

- **Premium:** every category at least 2, average at least 2.3, frame times reported after
  graphics work.
- **Showcase:** no category below 2, at least six at 3, average at least 2.7, frame times
  before and after.

### Automatic fails

Any one of these means it isn't premium yet, whatever the scores say:

- A picture of active play is mostly plain shapes or empty space the design doesn't call for.
- The hero is a plain shape plus glow. Roles can't be told apart without a design reason.
- The HUD is mostly rectangles of text.
- Fog, darkness, bloom or particles stand in for missing shapes.
- The UI covers the play, clips text, or ignores the safe area at a target size.
- The game can't be played with real input, or there's no picture of active play.
- No draw calls and triangles after major graphics work, and frame times neither measured nor
  said to be unmeasured.

### Measured evidence

Every `z3d shot` (and every playtest `shot` step) measures its picture. Cite the numbers next to
the scores. They're signals, not scores: a low one needs an explanation, not a higher number.
Don't add noise, clutter or particles to raise them; a deliberately clean composition can
measure low.

As a guide, reference pictures of a 3D game measured: basic 1.9 bits, main colour 63%, edges
4%, contrast 84; premium 2.9 bits, 49%, 11%, 135; showcase 4.1 bits, 39%, 12%, 127. Pictures
are measured at 640 pixels wide, so the size you take them at doesn't change the numbers.

- Colour variety under about 2.5 bits, or a main colour over about 55%: a sparse, flat
  scene. Evidence against World and Materials above 2.
- Edges under about 6%: mostly plain shapes, or an empty frame. Evidence against World and
  Hero above 2.
- Contrast under about 70: fog or darkness flattening the picture. Evidence against Lighting
  above 2.
- Blank: nothing was drawn (the game hadn't loaded, or the camera points at nothing).

Score the whole set of pictures the change needs, at every target size, including the states
that matter mid-game (late waves, failure, the busiest moment). Animation and effects also
need a sequence of pictures through the motion (z3d-threejs-qa): a still can't show timing.

### Reporting

Each category: before and after, with one line of evidence. Then the average and any automatic
fail still standing. For a new game with no "before", write "not captured"; never invent one.
For a category below the bar, name the next pass that fixes it. A narrow fix doesn't need the
whole game scored again.
