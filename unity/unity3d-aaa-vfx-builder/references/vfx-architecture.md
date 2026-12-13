# VFX architecture: timing, shapes, the render pipeline and budgets

Read this when designing an effect's choreography, choosing its shape, setting the project up for HDR, depth and
bloom, or deciding what a phone gets. The kit named here is in templates/ (VfxTimeline, VfxKit, ImpactPost,
SkyLanceEffect, Editor/VfxSetup).

## The five beats

Game effects are music in space. A constant-intensity effect looks amateur however expensive its shader; contrast
between stillness, compression and release makes simple geometry feel explosive.

1. Anticipation — 15–25% of the effect. Says who is acting and gathers energy before the release. A plasma core on
   the bone or socket, sparks drawn inward, a sigil on the hand or muzzle, a rising pitch.
2. Telegraph — 10–20%. Says where the effect lands and in what shape, so players can react. A ground outline, lane
   or corridor, a converging reticle; a crisp edge with very little fill inside it.
3. Hold and climax — 5–12% together. The part most effects leave out: a 50–110 ms dip — everything implodes or
   falls silent — followed at once by a peak that lasts one to three frames. The intensity curve drops toward 0, then
   spikes to 2.5–3.0 times the payload's brightness, with an impact frame, a radial shockwave and a hit-stop.
4. Payload — 30–45%. The signature shape doing its job: the damage zone, the shield, the beam, the swarm. Layered
   authored geometry, flowmap erosion, contact rims where it meets the scene, trails, lightning.
5. Aftermath — 15–25%. Sets the event back into the world without a pop. A dissolve that erodes behind a hot edge
   toward dark soot, a scorch on the ground, drifting embers and ash, the light decaying smoothly to 0.

In the kit: VfxBeatPlan holds the six lengths in seconds (hold and climax are separate). VfxBeatPlan.Standard(1.6f)
lays a plan out in the middle of every range; plan.Problems() returns what is outside the ranges above, or null;
plan.BeatAt(t), plan.Progress(beat, t), plan.StartOf / MiddleOf / EndOf(beat) place layers on the timeline.

### One intensity curve

Light, bloom, camera kick and sound follow one curve so they stay locked together: plan.Intensity(t) gathers to 0.6
through the anticipation, holds through the telegraph, falls toward 0 in the hold, jumps to 2.75 in the climax,
settles to 1 early in the payload and decays to exactly 0 through the aftermath.

- Fast attack, expressive settle: VfxMath.EaseOutExpo or EaseOutBack for bursts, EaseInCubic for an implosion's pull.
- No symmetric sine fades on impacts. An impact opens in 30–70 ms and decays, unevenly, over 400–1200 ms:
  VfxMath.Impact(age, attack, decay).
- Draw from the effect's age, do not add up frames. Everything on screen is a function of t and a seed — even a burst
  of particles, as position(t) = p0 + v0·t + ½·g·t² — so pause, hit-stop, slow motion, scrubbing and repeated pictures
  all show exactly the same effect. Evaluate(t) on an effect draws any moment without playing it.

## Twelve shape families

Left alone, generated effects come out as horizontal glowing rings and round particle clouds. Give every ability,
weapon and hazard in a kit a different family from this list, and never ship two that differ only in colour.

- Linear rail or corridor — a long ground lane, a collimated lance, chevron gates. Railguns, sniper beams, dash lanes,
  piercers. Tapered beam + helical wrap + muzzle crescent rings + a scorched lane on the ground.
- Angular cone or wedge, 45°–75° — a sweeping fan anchored at the emitter. Flamethrowers, breath attacks, shotgun
  blasts, shock cones. Layered crescent ribbons + depth-softened smoke + drifting embers.
- 90° cage or grid — hard-edged pillars, scan planes, wireframe prisms. Traps, hacks, stasis cells, shield walls.
  Batched boxes and frames + a scrolling scanline shader + the scan-glitch impact frame.
- Spline-grown tendrils — tapered tubes that rise or snake, with thorns or leaves. Roots, corruption, lightning
  vines, snares. A tube mesh revealed along its length (raise the sub-mesh index count over time) + a batched
  thorn or petal burst + a crack on the ground.
- Catenary chains and tethers — sagging links from caster to target. Grapples, soul shackles, energy tethers, tow
  beams. Batched links placed along a sagging curve + a flash of tension when it locks.
- Cresting wave and crown — an asymmetric curling crest and an upward splash. Water, lava and acid surges, slams,
  slime. A bent-wave mesh + flowmap foam + a radial splash crown + foam rings.
- Flock or swarm — 40–180 bodies orbiting or diving in streams. Homing missiles, insects, birds, blade storms,
  nanites. One batched mesh of darts or blades on curled paths + ribbon wisps.
- Sculpted drop — one monolithic form descending onto the target. Meteors, anvils, guillotines, orbital strikes.
  A high-contrast hero mesh + a vertical trail + a ring of dust and debris + fracture cracks. (SkyLanceEffect.)
- Curved wall or dome — an asymmetric shield or cupped hemisphere with a glowing base seam. Forcefields, time
  bubbles, wards, cloaks. An open cupola + the depth contact seam + a Fresnel rim + the bubble lens warp.
- Gravitational singularity — a dark absorbing centre, a warped disc, debris falling in. Black holes, void rifts,
  implosions, vortex pulls. A pitch-black core + a bright ring + orbiting batched debris + screen lensing.
- Zigzag fault line — a jagged fissure with slabs erupting from it. Earthquakes, tectonic slams, mine chains, ice
  spikes. A multi-segment jagged path + raised bevelled slabs + local heat haze.
- Stepped arcs — crisp camera-facing bolts jumping between nodes, re-drawn 24 times a second. Chain lightning,
  tesla coils, overloads, short circuits. Dynamic strips + node sparks + a stepped chromatic pulse.

A signature effect is three to five complementary layers, not one mesh: a dark backing for contrast, a carved shader
ribbon or shell, batched debris or glints, the anticipation on the socket, one brief pooled light, and the optical
shockwave — sharing meshes and materials, inside the budget below.

## The render pipeline

Two things ruin effects in a default project: colour is clamped at white before bloom ever sees it, and transparent
meshes cannot see the scene's depth, so smoke, domes and beams cut the floor and characters in a hard straight line.
In the Universal Render Pipeline both are settings, not code. The menu item Tools/Game/VFX/Set Up Everything applies
all of it; the items named below are under Tools/Game/VFX/ too.

1. HDR on in every pipeline asset (Enable HDR And Depth Texture). Without it nothing is brighter than white and a
   bloom threshold above 1 blooms nothing.
2. The camera depth texture on (same menu item). The pipeline keeps a copy of the opaque scene's depth, and the
   kit's dome, smoke and glint shaders read it. This replaces a hand-made depth pre-pass, on one condition: effects
   stay in the Transparent queue with ZWrite Off and without a depth or shadow pass. An effect that writes depth
   appears in the texture it samples and fades against itself.
3. Selective bloom (Set Up Selective Bloom): a global Volume with a Bloom override — Threshold at or above 1.05 (the
   kit sets 1.06) so lit surfaces stay crisp and only hot cores, impact edges and flares bloom; Intensity restrained,
   0.25–0.45 (the kit sets 0.32; a climax may reach about 0.55 through a second Volume whose weight the game
   animates — never by editing the shared profile at runtime); Scatter tight, 0.4–0.6 (the kit sets 0.5) — a halo,
   never fog. A threshold under 0.9 washes the whole scene out. The camera needs Post Processing on.
4. 4× MSAA in the pipeline asset on the High tier, off on phones.
5. The impact post pass (Set Up Impact Post Pass): a Full Screen Pass renderer feature with the
   Hidden/Game/VFX/Impact Post material, injected After Rendering Post Processing — after tone mapping, so its
   overlays are in display colours. Screen Space - Overlay canvases draw later still and are never warped.

The frame, for reference: opaque scene → depth copy → transparent effects → bloom and tone mapping → impact post →
overlay UI. Nothing needs resizing by hand; the pipeline owns its buffers and the shaders read the screen size.

Every effect renderer has shadow casting, shadow receiving and probes off (VfxObjects.Create does this).

On the Built-in or High Definition pipeline the C# kit works unchanged, the shaders do not: say so to the user and
either rewrite the shaders for that pipeline or build the effect with Unity's own particles and unlit materials.

## Tiers

Set on the VfxKit component (VfxKit.tier); the rest of the kit reads it.

- High (desktop, console): full resolution, depth fade on, 4× MSAA, bloom on at threshold 1.06, the whole impact
  pass. 3 pooled lights, 45 extra draw calls, noise atlas 320 px.
- Mobile: render scale about 0.75, depth fade off (the shaders fall back by themselves), no MSAA, bloom on at a
  lower resolution, impact pass reduced to shockwave and colour wash (the fracture and lensing loops are skipped).
  1 pooled light, 20 extra draw calls, textures at 256 px or less.
- Low: render scale about 0.6, no depth fade, no MSAA, bloom off, impact pass bypassed. For a heavy impact use a
  brief full-screen UI flash instead. No lights.

## Budget at the busiest moment

- Extra draw calls from effects: 45 or fewer on desktop, 20 or fewer on mobile.
- Shared procedural textures: 4, built once — 384 px or less on desktop, 256 px or less on mobile.
- Dynamic lights for effects: 3 or fewer on desktop, pooled, at 0 when idle; 0–1 on mobile, where a fake floor
  light (an additive quad) is better.
- Transparent layers stacked over the whole screen: 3 or fewer on desktop, 1–2 on mobile.
- Depth texture: on for desktop, optional on mobile.
- Impact post pass: on for desktop and switched off while idle; shockwave and wash only, or bypassed, on low-end.

## Determinism and reduced motion

Every effect keeps this contract (IVfxEffect in VfxTimeline):

- Trigger(position, seed) plays it; the seed drives every trajectory, bolt and shard through VfxRng. Never
  UnityEngine.Random or System.Random inside an effect: a picture taken twice must be the same picture.
- Evaluate(time) draws one moment without playing — for pictures, cutscenes and scrubbing. An effect drawn from its
  own time freezes when the game does (Time.deltaTime), while the camera keeps rendering: a paused frame is a crisp
  mid-climax frame.
- SetReducedMotion(true), or the VfxKit switch for the whole game: no impact frames, no chromatic fringe, no
  strobing, half-strength shockwave, a much smaller flash, no heavy camera shake. Shapes, telegraphs and colour
  washes stay — they are information.
- Stop() hides everything and gives the light back. OnDestroy destroys every mesh and material the effect made.
  Nothing is left behind: a light or a screen warp stuck on after an effect ends is the classic bug, which is why
  ImpactPost forgets every request each frame and the pooled light follows the intensity curve to 0.
- Named moments for tests come from the plan: plan.MiddleOf(VfxBeat.Climax), plan.StartOf(VfxBeat.Payload) + …
  VfxEvidenceTest pictures four of them.

## Coupling to the game

Effects answer the game and the game answers effects; neither reaches into the other.

- Start: gameplay raises an event or calls Trigger. With the gameplay scaffold in the project
  (Game.Core.GameEvents), a small listener maps events to effects:

      void OnEnable()  { GameEvents.Raised += OnGameEvent; }
      void OnDisable() { GameEvents.Raised -= OnGameEvent; }
      void OnGameEvent(GameEvent e)
      {
          if (e.Type == GameEventType.Explosion) lance.Trigger(e.Position, Rng.Game.Range(0, 100000));
      }

- Impact: the effect's onClimax event is the frame the hit lands. Answer it with the game's feel calls, not from
  inside the effect:

      lance.onClimax.AddListener(() => { Feel.Hitstop(0.07f); Feel.Shake(0.7f); Feel.FovPunch(5f); });

  Trauma 0.4 for a hit and 0.7 for an explosion, hit-stop 0.06–0.09 s on heavy contact only, FOV punch 4–8 degrees.
  Without the scaffold, wire onClimax to whatever shakes the camera in this project.
- Reduced motion: set VfxKit.reducedMotion from the same setting that sets Feel.ReducedMotion.
- Hit-stop and slow motion: leave unscaledTime off on effects so they hold with the world. Camera shake and UI run
  on real time; effects do not.
- Sound: cues on the effect's timeline (CueFired), covered in references/vfx-geometry-and-motion.md.
