# Authoring recipes: models, world, light

## Principles

- Silhouette first: a model should be recognisable as a dark shape before materials or glow.
- Build from shapes, but combine them: a base shape plus bevelled plates, fins, rails, vents,
  handles, cables, bolts and trim. In scene files that's a parent with children, each a
  `Mesh3d` of one of Bevy's shapes with its own `Transform`; for curves and extrusions, build a
  `Mesh` in code.
- Asymmetry and working parts: hinges, fins, vents, handles, rails, brackets, sensors, panels.
- Detail where the camera looks: the sides the player sees, not undersides.
- State changes come from swapping a material, moving a child part, a glowing strip, or an
  effect at a named child (a socket: `#Muzzle`, `#LeftEngine`).
- The collider stays separate from the detailed visuals: a simple collider on the parent, the
  detail in children without colliders (z3d-physics).
- Name the parts that matter (`#Cockpit`, `#LeftEngine`, `#Teeth`, `#Core`), so code, queries
  and effects can find them.
- Repeated parts share meshes and materials (`references/technical-art.md`).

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
- Colliders where needed, and frame times for the whole scene.

Prove one representative playable scene before growing the kit.

## Hero vehicle

Runners, racers, hovercraft, ships, drones.

- Hull: a tapered body (a stretched `Cuboid` or `Capsule3d` with plates over it, or an
  extruded mesh from code).
- Nose: a wedge, intake, sensor strip, bumper or blade.
- Cockpit: a glass dome (a scaled `Sphere`, transparent, low roughness) or a faceted canopy.
- Engines: `Cylinder` and `Cone` parts with nozzle rings, a glowing inner disc and a trail
  socket for particles.
- Wings and fins: thin plates with trim lines.
- Underside: skids, pads, thruster pods.
- Markings: panel lines, numbers, a faction mark, warning stripes (thin plates or decals).
- State cues: boost flares, a shield shell, damage scorch, overheat glow.
- Collider: one capsule or box matching the gameplay footprint.

A box with two cylinders and a glow is a placeholder, not a hero.

## Hero character

Arena fighters, brawlers, platformers, third-person games.

- Best: a rigged glTF model with clips (z3d-animation: an `.anim.toml` state machine).
  `z3d model assets/models/<file>.glb` lists its clips, size and skeleton.
- Built from shapes: torso, pelvis, head or helmet, limbs from capsules at custom scales;
  separate shoulders, elbows, knees, belt, backpack, armour plates, each a named child so code
  can move them.
- Identity: a visor, mask, hair or crest, a colour-blocked silhouette, a weapon or tool.
- Material zones: skin, cloth, armour, metal, glass, glowing accents.
- State cues: a hit flash, a shield ring, an attack trail socket, a charge glow.
- Collider: a capsule, independent of the mesh (the character controller, z3d-physics).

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

Moving collectibles need states: idle (turn, pulse, bob: tweens), attract (when attraction is
a real mechanic) and collect (pop, burst, a trail to the score, the HUD updating). Other
interactables have their own: aim, contact and settle for a ball; hover, place and upgrade for
a tower.

## World kit

Pieces that are reused and recombined, as prefabs (`assets/prefabs/kit/*.bsn`; z3d-scenes):

- Track or road: lane plates, seams, arrows, side rails, barriers.
- Arena: boundary rings, floor tiles, spawn pads, cover, goal markers.
- City or sci-fi: window strips, antennas, rooftop units, bridges, pylons, signs.
- Nature: rocks (faceted meshes), cliffs, roots, crystals, grass cards.
- Industrial: pipes, vents, cables, tanks, crates, gantries, lights, warning signs.
- Space: debris panels, satellites, buoys, asteroid chunks, dust.

Build the world in layers: play (where the action is), near (props that show speed and scale),
middle (the playable corridor's edges), far (depth, cheap), and motion (things that move in
the background). Keep every layer clear of threats and the next decision.

## Lighting, sky, fog

- One `DirectionalLight` as the sun or key light, with `shadow_maps_enabled: true` (Bevy's
  lights have shadows off by default) and its angle chosen for readable shapes: low enough to
  model the forms, not so low that the play area is in shadow.
- Fill: `GlobalAmbientLight` (a resource) or an `EnvironmentMapLight` on the camera for
  image-based light; keep the shadows from going black.
- Rim or accent: a few `PointLight` or `SpotLight` entities where the eye should go. Point
  lights with shadows are expensive (z3d-render's `shadows.max_lights`).
- Sky: `ClearColor` for a plain sky, a `Skybox` on the camera for an image one.
- Fog: `DistanceFog` on the camera adds depth and hides the far edge. It also fades lights:
  keep it far enough that the play area is clear.
- Tone and glow: the look's `tonemapping`, `bloom` (needs `hdr = true`) and its effects
  (`color_grade`, `vignette`): z3d-render. Glowing materials (`emissive` above 1) bloom.
- Contact: ambient occlusion (the look's `ambient_occlusion`) and shadows ground things. Small
  repeated props without shadows can sit on a dark, soft-edged plate under them.

Check every lighting change with `z3d shot` at the target sizes and at the mobile level.
