# Authoring recipes — models, world, render

What to model, how to lay the graphics code out, and how to set up rendering behind it. The mesh functions named
here are in templates/ProcMesh.cs.txt; templates/ExampleHoverCraft.cs.txt is one whole model built with them.

## Modelling principles

- Silhouette first. A model should be recognisable as a dark shape before materials or glow.
- Combine primitive bases with authored geometry: extrusions, bevels, curves, tubes, lathes, custom meshes, decals,
  trim, instanced micro-detail.
- Asymmetry and functional parts: hinges, fins, vents, handles, rails, brackets, sensors, cables, panels, bolts.
- Detail goes where the camera looks — the surfaces facing the player, not hidden undersides.
- State variants come from material swaps, animated child parts, emissive strips and effect sockets.
- The collision proxy stays separate from the detailed visual group.
- Shared meshes and materials, and instancing, for repeated bolts, panels, lights, windows, spikes, rocks, rail
  segments.
- Name the important child objects: cockpitGlass, leftEngine, hazardTeeth, pickupCore, collisionProxy.

## Minimum premium asset pass

A game asking for premium, AAA or showcase quality needs an asset pass derived from its design:

- Its focal subject at the real camera scale, with the state cues the core loop needs. This may be a player model, a
  table and cue, or a set of puzzle pieces.
- Distinct forms and telegraphs for the gameplay roles players must tell apart. A wave game may need several
  enemies; pool needs none at all.
- Authored interactables and feedback for the actions that exist, without inventing pickups or reward systems to
  fill a quota.
- A reusable world kit sized to the level plan, with enough variation to avoid accidental repetition at the playable
  camera distance.
- A coherent material kit that fits the art direction: trim, decals, smoothness variation or emissive masks where
  they serve the design.
- Collision proxies where needed, and render diagnostics for the integrated scene.

Prove one representative playable scene before expanding the kit. The recipes below are options for their genres,
not a shopping list for every game.

## Hero vehicle

Runners, racers, hovercraft, spaceships, drones, arcade vehicles.

- Core hull: ProcMesh.Hull (cross-sections lofted nose to tail) or Extrude of a side or top outline.
- Nose: wedge, intake, sensor strip, bumper or blade.
- Cockpit: glass dome from a Lathe arc or a short Hull, a bevelled capsule, or a faceted canopy.
- Engines: Lathe bodies with nozzle rings (Ring), inner emissive discs (Disc), heat fins, trail sockets.
- Wings and fins: Extrude of triangular or curved plates with a bevel and trim lines.
- Undercarriage: skids, landing pads, rail clamps, suspension arms, thruster pods (Tube along a SmoothPath).
- Decals: panel lines, numbers, faction glyph, hazard ticks, bolts.
- State cues: boost flares, shield shell, damage scorch, pickup glow, overheat red.
- Collision proxy: one capsule, box or sphere that matches the gameplay footprint.

A box with two cylinders and a glow is a placeholder, not a hero.

## Hero character

Arena fighters, brawlers, platformers, stylised third-person.

- Body mass: torso, pelvis, head or helmet, limbs from tapered capsules and cylinders (Lathe, Hull) at custom scales.
- Rig illusion: separate shoulders, elbows, knees, wrists, ankles, belt, backpack, armour plates.
- Identity: visor, mask, hair or helmet crest, colour-blocked silhouette, weapon or tool.
- Animation-ready pivots: group limbs under named joints (ModelKit.Joint) even when the animation is procedural.
- Material zones: skin, fabric, armour, metal, glass, emissive accents.
- State cues: hit-flash material, shield ring, attack trail socket, stamina or charge glow.
- Collision proxy: a capsule or cylinder independent of mesh detail.

Stacked spheres with no costume, joints or silhouette is a placeholder. A character that must walk, run and fight
with real animation is a generated, rigged model (generate_3d_model, then process_model), not a procedural one.

## Obstacle and enemy families

Distinct gameplay reads, each with a unique silhouette, a danger material cue, a telegraph visible from a distance,
an animation or state change, a collision proxy, and low-cost repeated detail:

- Low barrier: ground-hugging slab, spikes, rails, caution panels, animated warning light.
- Gate or arch: overhead frame, side posts, pulsing pass-or-avoid lane, moving shutters.
- Moving hazard: rotating arm, sweeper beam, drone, crusher, sliding block, orbiting mines.
- Trap or zone: laser grid, electric puddle, collapsing tile, gravity well, proximity mine.
- Enemy: body core, sensor or head, weapon, shield, locomotion or hover base, attack telegraph.

Recoloured cubes and cones are one variant, not a family.

## Rewards and interactables

Readable and desirable while the player is moving.

- Token: outer ring, inner core, value icon, shimmer cards, collect-burst socket.
- Shard: faceted crystal (Crystal), metal bracket, orbiting chips, emissive seam.
- Capsule: glass shell, suspended item, end caps, rotating label strip.
- Power-up: an icon silhouette matched to its effect; colour and shape differ from score pickups.
- Objective item: larger scale, unique motion, UI echo, stronger lighting and effects.

For moving collectibles the useful states are idle (rotation, pulse, bob), attract (when attraction is a real
mechanic) and collect (vanish, burst, score trail, HUD update). Other interactables have their own transitions, such
as aim, contact and settle for a ball, or hover, place and upgrade for a tower.

## World prop kit

Modular, instanceable, recombinable:

- Track or road: lane plates, seams, arrows, side rails, guard segments, repair panels.
- Arena: boundary rings, floor tiles, spawn pads, cover blocks, goal markers.
- City or sci-fi: window strips, antennas, rooftop units, bridge trusses, pylons, billboards.
- Nature: rocks (Rock), cliffs and ground (TerrainPatch), roots, crystals, grass cards (Card, wind shader).
- Industrial: pipes, vents, cables, tanks, crates, gantries, lights, warning signs.
- Space or air: debris panels, satellites, buoys, asteroid chunks, parallax dust.

Layer it: near props create speed and scale, mid props define the playable corridor, far props create depth without
stealing draw calls. Build the world as play, near, mid, far and motion layers, and keep every layer clear of
threats and of the next decision.

## Procedural geometry techniques

| ProcMesh | Use for |
| --- | --- |
| Extrude, RoundedPanel | panels, fins, wings, badges, glyphs, signs |
| Lathe | capsules, domes, engines, pipes, turret bases |
| Tube, Ring, SmoothPath | cables, rails, trails, conduits, curved weapons |
| Hull, Rock, Crystal, TerrainPatch, MeshBuilder | tapered hulls, rocks, shards, wedges, low-poly terrain |
| Disc, Card, RoundedRect | decals, flat icons, trim strips, hazard markers |
| BevelBox | crates, plates, housings — every box that should catch a highlight on its edges |
| InstancedProps | windows, bolts, lane markers, debris, grass, lights |
| LODGroup (ModelKit.Lod) | hero and background variants, dense prop reductions |

When real bevels cost too much, fake them: thin duplicate trim meshes, edge strips, or slightly offset darker panels.

Use smoothness and metallic contrast rather than hue contrast alone; emissive for authored signals rather than whole
objects; glass and clear coat sparingly on hero details; a darker contact material under important objects; decals
to imply scale and function; UI icon shapes reused as world decals for cohesion.

## Graphics architecture

Keep these apart even when a small project puts several in one file: materials, authored geometry, repeated props,
effects, render settings, diagnostics.

    Assets/Scripts/Rendering/   ProcMesh, MaterialKit, ModelKit, InstancedProps, ContactShadowBlob,
                                HeroFactory, ObstacleFactory, RewardFactory, WorldPropKit   (namespace Game.Rendering)
    Assets/Editor/Rendering/    LookSetup, UrpLookSetup, MaterialKitBuilder, ModelBaker
    Assets/Shaders/             the Game/* shaders
    Assets/Art/Materials/Kit    the material kit      Assets/Art/Look        post profile, sky, reflection
    Assets/Art/Generated/       baked models          Assets/Scripts/Testing  TestRun, RenderBudgetProbe, ScorecardShots

A factory is a static method that returns a ModelBuild: Root (the GameObject), Collision (the proxy collider), Lod
(a LODGroup or null), Bounds, and Diagnostics (renderers, meshes, materials, triangles, vertices). End it with
ModelKit.Finish(root, collision, lod). Imported and generated models get a wrapper that returns the same shape plus
their animation clips. A model built in code lives in memory: Tools/Game/Graphics/Models/Bake Selection To Prefab
saves its meshes and materials and makes a prefab. Generation never runs from runtime code.

Textures and decals for panel lines and hatches, trim sheets and edge bands, window strips and light grids, hazard
stripes, arrows and lane glyphs, scratches, wear and scorch: set filter mode, mipmaps, wrap mode, sRGB (off for
normal and mask maps) and anisotropy on purpose in the import settings, and avoid unique full-size textures for tiny
repeated marks.

## Rendering and camera

- Colour space Linear (Project Settings > Player). PBR and HDR bloom are wrong in Gamma.
- HDR on, and tone mapping chosen on purpose: ACES suits cinematic stylised scenes; Neutral can read better for
  bright arcade games.
- Tune exposure (Color Adjustments > Post Exposure, light intensities) against active play, not a still title view.
- Cap the resolution: render scale 1 on desktop, 0.7–0.85 on dense phone screens to start, then profile.
- The camera keeps the next decision in view — player, immediate threat or reward, and route — with foreground
  speed elements, a playable midground and background scale cues. Check phone framing separately: narrow screens
  usually need other offsets or a wider field of view.

## Lighting and shadows

A small readable stack: key (defines form), fill (keeps gameplay objects legible), rim or back (separates the
player and hazards from the background), practical and emissive (beacons, engines, pickups, arena markers), and
contact shadows or blobs (grounding). Tools/Game/Graphics/Look/Three-Point Lighting sets key, fill and rim from the
main camera's view; only the key casts shadows.

Real shadows go to the hero, major hazards and large world anchors. Use smaller shadow maps and fewer casters when
profiling shows the cost; pull the shadow distance in to the play space (a shorter distance is sharper shadows for
free); tune Depth Bias and Normal Bias against acne and peter-panning; use a ContactShadowBlob under pickups and
hovering objects. Prefer baked-looking emissive cues, light cards and small unlit decals to many unmeasured dynamic
lights. Metals and glossy surfaces need something to reflect: Tools/Game/Graphics/Look/Bake Reflection Probe. When
lighting is baked, moving objects need Light Probes (or Adaptive Probe Volumes on Unity 6) or they go flat.

## Fog, background, post

Fog shows depth and mood; it does not stand in for an empty world. Layer background silhouettes at varied scales
and heights, add parallax for motion-heavy games, and keep hazards and rewards readable against the fog's value.

Post is a finishing pass: bloom on authored emissive elements only, a subtle vignette, low-opacity film grain,
chromatic aberration only for brief event-driven impacts, and geometry trails in preference to motion blur. Compare
pictures with the Post Volume on and off, and measure the cost — the stack's values are in
references/shader-cookbook.md.

When performance drops, cut post and shadow cost first, then cull, LOD and instance, then reduce asset density where
it is least visible.
