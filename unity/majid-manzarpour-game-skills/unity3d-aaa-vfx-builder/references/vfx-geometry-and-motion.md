# VFX geometry, trails, bursts, character coupling and sound

Read this when building an effect's meshes, lightning or trails, particle bursts, the anticipation on a hand or
muzzle, or when timing sounds to an effect. The builders are in templates/VfxGeometry.cs.txt, VfxStrips.cs.txt and
VfxBurst.cs.txt; templates/SkyLanceEffect.cs.txt uses most of them.

## Meshes laid out along the motion

Every effect mesh has its UVs along the motion — U along the length or around the angle, V across the width or out
along the radius — so any of the kit's shaders scrolls cleanly on it. Y is up and +Z is forward. Build each mesh
once, when the effect is created, and destroy it with the effect.

- VfxGeometry.PolarRing(inner, outer, angleSegments, radialSegments, cupHeight) — a flat or cupped disc facing up.
  U = angle 0–1 (seamless), V = radius 0–1. Ground telegraphs, vortices, shockwave rings, scorches, launch pads. A
  little cupHeight lifts the rim off uneven ground.
- VfxGeometry.ArcRibbon(shape) — a tapered, banking arc. U = along the arc, V = across. Sword slashes, spiral arcs,
  projectile wakes, drift streaks. widthTaper narrows head and tail; bankAngle and bankTwist lean and twist it along
  its length for a calligraphic 3D volume.
- VfxGeometry.MuzzleRing(radius, width, arcAngle, segments) — a crescent ring across +Z with a forward conical
  flare. Muzzle blasts, thruster shock diamonds, speed-boost rings.
- VfxGeometry.EnergyDome(radius, around, up) — an open cupola. U = around, V = base to apex. Forcefields, stasis
  bubbles, barriers. The slight bell flare at the base gives the depth contact seam something to light.
- VfxGeometry.Beam(length, radiusStart, radiusEnd, …) and BeamHelix(length, radius, turns, width, …) — a tapered tube
  and a ribbon wound around it, both along +Z with U along the length. Lasers, railguns, healing tethers, tractor
  beams. A hot core plus one or two additive helices reads as 3D from any angle.
- VfxGeometry.Shard() and DebrisChunk() — flat-shaded pieces, every facet with its own normal so they catch the
  light. Ice prisons, shattered shields, rock eruptions, orbiting chunks. Any mesh that should look cut rather than
  moulded gets unshared vertices and face normals.
- VfxGeometry.Quad() — a unit quad for sigils, reticles and fake floor lights.

Show a mesh with VfxObjects.Create(name, parent, mesh, material, layer): a MeshRenderer with shadows and probes off,
disabled until the effect switches it on. Real renderers, not immediate draw calls — they appear in every camera,
in pictures and in the Scene view, and they are what the budget counts.

## Camera-facing strips

A line is one pixel wide and a static cylinder looks like a pipe. Lightning and trails are strips of two vertices
per point, allocated once, turned every frame to face the camera: each point is pushed left and right along
normalize(cross(tangent, toCamera)) by half the width.

VfxLightningStrip — stepped fractal lightning:

- The seed is the frame key. Pass Mathf.FloorToInt(time * 24f) and the bolt holds its shape for a 24th of a second
  and then snaps: the crunchy hand-animated look, with no shimmer at 120 Hz.
- Interior points are pushed sideways off the start-to-end line under a sine envelope, sin(u · π), so both ends stay
  locked on their sockets.
- The width tapers from widthStart to widthEnd.
- Its vertices are in world space and its bounds are recomputed on every update. Any dynamic mesh must do the same:
  a mesh whose vertices move while its bounds stay where they were at start is culled when the camera looks away
  from the stale box.

VfxRibbonTrail — a weapon, hand or thruster trail:

- A fixed ring of 16–32 world-space points. Push(head, cameraPosition) adds a point only after the head has moved
  more than minStep.
- Call Reset(position) on teleport, respawn, restart and after a scrub, or the trail stretches across the arena.
- The strip narrows from the head (1) to the tail (0); the ribbon shader fades it along U.

Both go on a renderer under VfxObjects.CreateWorldRoot(name): a parent at the world origin, unrotated and unscaled,
which the effect destroys with itself.

## Bursts and suction

One mesh per family of particles, never hundreds of GameObjects. VfxQuadBatch is up to N camera-facing quads in one
mesh and one draw call (sparks, embers, motes, smoke); VfxMeshBatch is up to N copies of a small mesh (shards, rocks,
links, darts). Each frame: Begin, add what is alive, End — once. Slots not written collapse to nothing.

VfxSparkField holds one family's numbers, rolled once from a seed: direction, angle, radius, speed, phase, scale,
spin. Where a particle is at any moment is then a formula:

- Suction, for the anticipation: with p = frac(t · rate + phase), each mote spirals inward from the outer radius to
  the socket as (1 − p)^1.6, growing as it converges and vanishing cleanly at the core.
- Burst, for the impact: position = origin + direction · speed · age + ½ · gravity · age², kept above the ground with
  y = max(ground + 0.05, y), stretched along its velocity.
- Embers and Puffs, for the aftermath: slow rise, sway, twinkle; each smoke puff erodes on its own clock.
- Shards: the same arc for solid debris, squashed and stretched along the velocity with its volume kept, lying
  where it lands, shrinking away at the end.

Nothing is integrated frame to frame, so a burst looks the same paused, slowed, scrubbed or replayed.

### When Unity's own particles are the right tool

Use a ParticleSystem for what no formula should author: hundreds or thousands of small pieces where no single one
matters — ambient dust, rain, snow, a long smoke plume, a shower of welding sparks — and anything that must collide
with the level (its Collision module) or leave trails per particle. Keep the kit's batches for the choreographed
layers of a signature effect, up to about a hundred pieces that must hit their beats and look identical on every
play. A ParticleSystem obeys the same laws when it is set up from code like this:

- Repeatable: stop and clear it, then set useAutoRandomSeed = false and randomSeed = (uint)seed, then Play.
- Scrubbable: ps.Simulate(time, true, true) draws it as it is that many seconds in — for pictures and Evaluate.
- Holds with the game: leave main.useUnscaledTime off.
- No garbage: pool the systems (stopAction = Disable; never Instantiate and Destroy per hit), trigger with Play or
  Emit(count), cap main.maxParticles, and never call GetParticles or SetParticles with a new array in an update.
- Shape, not confetti: no default sphere burst with the default sprite. Give the renderer a kit material —
  VfxMaterials.Glint() for sparks with Render Mode Stretched Billboard, VfxMaterials.SoftSmoke(…) for smoke, with
  the vertex streams Position, Color, UV, AgePercent so each puff dissolves with its age — and put the four-stop
  ramp in Color over Lifetime: hot, inner, mid, dark. Particle colours are not HDR; brightness comes from the
  material's _HdrBoost.
- Budget: every system is at least one draw call, counted with the rest. Lights module off (use the light pool),
  shadows off, Collision only when the game needs it.
- Inward suction: Velocity over Lifetime, Radial below zero.

VFX Graph is for tens of thousands of particles simulated on the graphics card. It needs the Visual Effect Graph
package and a compute-capable device; do not add the package for an effect the kit or a ParticleSystem can make,
and never without the user agreeing. Nothing in this kit needs a package beyond the render pipeline itself.

## Anchored to the character

An effect floating in front of a stiff character looks pasted on. Tie it to the actor.

Sockets are Transforms: animator.GetBoneTransform(HumanBodyBones.RightHand) on a Humanoid rig, or an empty child
placed at the muzzle, blade tip, staff head or thruster. Read a socket's position late in the frame, after the
Animator has posed the skeleton — in LateUpdate, as SkyLanceEffect does — or the effect trails the hand by a frame.

For casting hands, charging cannons and primed blades, combine up to six light layers on the socket:

1. A plasma core: a small sphere with a Fresnel or void look, rippling (Game/VFX/Energy Dome gives the rim).
2. A turning sigil or reticle on a quad, facing the camera or lying in the palm or muzzle plane, in the style that
   matches the ability (Game/VFX/SDF Sigil).
3. Sweeping trails behind the hand, blade or wingtip during the wind-up (VfxRibbonTrail).
4. An arc between two sockets for two-handed or twin-emitter casts: one helix or one 24-per-second lightning strip
   from left to right, while the hands are within charge range.
5. Suction motes: 32–64 star glints spiralling into the socket (VfxSparkField.Suction).
6. A release flare and one pooled light on the socket, snapping bright on the release frame and decaying smoothly
   to 0, so no light leaks into the idle pose (VfxLightPool: Acquire once, Set every frame, Release at the end).

Make the character react:

- Rim glow: drive a Fresnel rim or emission colour on the caster's and the target's renderers from the effect's
  intensity and main colour — renderer.SetPropertyBlock with a MaterialPropertyBlock, never a new material. It
  seats the character in the effect's light without another real light. SkyLanceEffect.Intensity is that curve.
- Wind: expose one vector from the active effect — a gentle inward pull in the anticipation, a sharp radial blast at
  the climax — and feed it to capes, hair, antennas and cloth (Cloth.externalAcceleration, or the spring that sways
  them). SkyLanceEffect.WindAt(position) is that vector.
- Hit reactions: recoil, knock-back and stasis tilt follow the impact direction. Check which way an imported model
  really faces before trusting transform.forward.

## Sound on the timeline

Sounds are cues on the effect's own clock, never delays guessed with Invoke or a coroutine wait:

    public struct VfxCue { public string id; public float at; public float volume; public float pitchJitter; }

- A cue fires when the clock crosses it: previous < cue.at && now >= cue.at. Once.
- After a pause, a restart, a backwards scrub or a jump of more than 0.25 s no cue fires, and one-shots still
  playing should be stopped — scrubbing must never stack sounds.
- VfxTimeline.FireCrossedCues(cues, handler) does this; SkyLanceEffect raises CueFired for "cast", "telegraph",
  "climax", "payload" and "aftermath", and onClimax on the strike:

      lance.CueFired += cue =>
      {
          source.pitch = 1f + UnityEngine.Random.Range(-cue.pitchJitter, cue.pitchJitter);
          source.PlayOneShot(clips[cue.id], cue.volume);
      };

- Shape the sound to the beats: a rising pitch through the anticipation, near silence in the hold, the loudest
  transient on the climax frame, a tail through the aftermath. During a hit-stop or slow motion, duck the mix and
  lower the pitch with the time scale, as the game-feel notes of unity3d-gameplay-systems describe; the sounds
  themselves come from unity3d-audio-generator.
