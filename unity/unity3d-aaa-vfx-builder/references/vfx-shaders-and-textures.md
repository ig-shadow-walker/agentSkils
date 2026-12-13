# VFX shaders, the shared textures and the impact post pass

Read this before writing or changing an effect shader, when adding a texture, or when driving the screen pass. The
working versions of everything here are in templates/Shaders/, templates/ProceduralVfxTextures.cs.txt,
templates/VfxKit.cs.txt (VfxMaterials) and templates/ImpactPost.cs.txt.

## Four rules that keep the screen from going black

With HDR and bloom on, one pixel that is not a number spreads through bloom's blur chain and blacks out the whole
screen — for a frame, at random, on one graphics card and not another. Every effect shader keeps these rules:

1. Guard every pow, including a square. pow(x, y) is undefined for a negative x (and for x = 0 with y ≤ 0) even when
   y is 2. Write x * x for squares and pow(max(0.0001, x), y) for everything else:
   pow(max(0.0001, 1.0 - ndotv), 2.2).
2. Guard every normalize. A view, position or tangent vector that can collapse to zero is written
   normalize(v + float3(1e-5, 1e-5, 1e-5)), or tested with length(v) > 1e-4 first. atan2 gets the same nudge:
   atan2(p.y, p.x + 1e-6).
3. Guard every division and every smoothstep. Never divide by a property or a radius without max(denominator, 1e-4);
   keep the first edge of smoothstep(e0, e1, x) below the second.
4. Put a ceiling on HDR output. Peak emissive multipliers stay at or under 4.0–6.0 (min(col, 6.0)), so halos stay
   crisp instead of blowing out into solid white blocks.

The same care in C#: positions, sizes and light values that come from a division or a normalised vector go through
VfxMath.IsFinite before they reach a transform, a mesh or a light. The kit's batches and light pool already refuse
them.

## The four shared textures

Four small seamless textures are built in memory once, when the scene loads, and shared by every effect: no files,
no import settings, under 1.5 MB on the graphics card. VfxTextures makes them on first use; VfxKit warms them in
Awake so the first effect does not hitch. All four are linear (not sRGB) RGBA with mipmaps.

- VfxTextures.Noise — 320 × 320 (256 × 256 on mobile), repeating. R: domain-warped organic noise. G: painterly
  streaks stretched 4:1. B: crisp calligraphic shreds stretched 8:1. A: seamless Voronoi caustic ridges. For ground
  vortices, slash ribbons, domes, plasma dissolves, ice and magma cracks, shield energy.
- VfxTextures.Flowmap — 256 × 256, repeating. RG: a divergence-free velocity (∂ψ/∂y, −∂ψ/∂x) packed to 0–1. B: curl
  strength. A: fine eddies. For two-phase advection: swirling fluid, smoke and fire with no rigid scrolling and no
  pop when the loop restarts.
- VfxTextures.SmokePuff — 256 × 256, clamped. R: shading lit from above. G: coarse billows. B: a fine erosion mask.
  A: the soft outline. For dust bursts, explosions, steam, shockwave clouds.
- VfxTextures.StarGlint — 128 × 128, clamped. A hot core with four concave needles and a round falloff. For sparks,
  embers, frost motes, hit sparkles — it ends the square-sprite look.

Seamless means periodic. Ordinary value noise leaves a visible seam on polar rings, cylinders and domes. At every
octave the lattice coordinates are wrapped by that octave's period — ((x % period) + period) % period, the period
doubling with each octave — so the texture tiles invisibly across U and V. Keep that when adding a channel or a
fifth texture; better, do not add a fifth: pack it into a channel.

## Building blocks, in HLSL

### Depth fade and contact rims

Reading the pipeline's copy of the opaque scene's depth does two jobs: it softens the line where smoke and beams meet
a floor, and it paints a bright seam where a shield or dome cuts through terrain or a character.

    #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
    #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"

    float _VfxHasDepth; // global, set by VfxKit: 1 when the depth texture exists and the tier allows it

    // Metres between this pixel of the effect and the opaque scene behind it; 99 when depth is not sampled.
    float VfxSceneDepthDiff(float4 positionCS, float eyeDepth)
    {
        float raw = SampleSceneDepth(GetNormalizedScreenSpaceUV(positionCS));
        float sceneEye = (unity_OrthoParams.w == 0.0) ? LinearEyeDepth(raw, _ZBufferParams)
                                                      : LinearDepthToEyeDepth(raw);
        return lerp(99.0, max(0.0, sceneEye - eyeDepth), step(0.5, _VfxHasDepth));
    }

    // vertex:   output.eyeDepth = -TransformWorldToView(positionWS).z;
    // soft fade for smoke and sprites near solid surfaces:
    //   alpha *= smoothstep(0.0, 0.85, VfxSceneDepthDiff(input.positionCS, input.eyeDepth));
    // glowing seam on shields, domes and forcefields:
    //   float contactRim = (1.0 - smoothstep(0.0, 0.55, depthDiff)) * step(0.5, _VfxHasDepth);
    //   col += _ColorHot.rgb * contactRim * 2.2;

The sample is taken outside any if, so it is legal everywhere; the result is switched with lerp and step. When the
tier or the pipeline has no depth texture, _VfxHasDepth is 0 and the effect draws unsoftened instead of wrongly.
An effect that reads depth must not write it: Transparent queue, ZWrite Off, no depth or shadow pass.

### Two-phase flowmap advection

Noise coordinates are carried along the flow while two half-cycle phases cross-fade, so the distortion never
stretches without end and never snaps back:

    float2 flowVec = (SAMPLE_TEXTURE2D(_FlowTex, sampler_FlowTex, flowUV).rg * 2.0 - 1.0) * _FlowStrength;
    float flowTime = _VfxTime * 0.65;
    float p0 = frac(flowTime);
    float p1 = frac(flowTime + 0.5);
    float blend = abs(p0 * 2.0 - 1.0); // triangle wave: 0 when p0 is 0.5, 1 when p0 is 0 or 1
    float4 advected = lerp(SAMPLE_TEXTURE2D(_NoiseTex, sampler_NoiseTex, baseUV + flowVec * p0),
                           SAMPLE_TEXTURE2D(_NoiseTex, sampler_NoiseTex, baseUV + flowVec * p1), blend);

### Four-stop colour ramp and hot dissolve

Never a single glowing colour. Energy from 0 to 1 runs through a dark backing, a saturated body, a bright inner
tone and an incandescent HDR core, and a crisp hot edge rides the dissolve threshold as the shape erodes:

    float mask = smoothstep(_Dissolve, _Dissolve + 0.14, energy);
    float erodeEdge = smoothstep(_Dissolve, _Dissolve + 0.04, energy) *
                      (1.0 - smoothstep(_Dissolve + 0.04, _Dissolve + 0.16, energy));

    float3 col = lerp(_ColorOuter.rgb, _ColorMid.rgb, smoothstep(0.15, 0.52, energy));
    col = lerp(col, _ColorInner.rgb, smoothstep(0.52, 0.82, energy));
    col = lerp(col, _ColorHot.rgb * _HdrBoost, smoothstep(0.82, 0.98, energy));
    col += _ColorHot.rgb * erodeEdge * _HdrBoost * 0.9; // the burning edge as the effect dissolves

A palette is therefore three values plus a core: dark rim, mid body, hot HDR core (VfxPalette: dark, mid, inner,
hot). The effect must read as a clear dark-to-bright shape with bloom switched off; bloom is the last 10%.

### Sigils and reticles from distance functions

Razor-sharp circles, hex rings, clockwork dials, runes, waveforms, void coronas and right-angled reticles on one
quad, with no texture, at any size:

    float VfxSdPolygon(float2 p, float r, float sides)
    {
        float a = atan2(p.y, p.x + 1e-6);
        float seg = 6.2831853 / sides;
        return cos(floor(0.5 + a / seg) * seg - a) * length(p) - r;
    }

    // A sharp glowing line from any distance d. x * x, never pow(abs(d), 2.0): faster, and no NaN at 0.
    float VfxGlowLine(float d, float sharpness)
    {
        float x = d * sharpness;
        return exp(-(x * x));
    }

### The shape of every effect shader

- Tags: "RenderPipeline" = "UniversalPipeline", "Queue" = "Transparent", "RenderType" = "Transparent". One pass with
  no LightMode tag. Blend SrcAlpha One for light (additive), SrcAlpha OneMinusSrcAlpha for matter (smoke, dark
  backings). ZWrite Off. Cull Off for ribbons and discs seen from both sides.
- Per-material properties inside CBUFFER_START(UnityPerMaterial) … CBUFFER_END; textures and globals outside it.
- A texture sample that needs screen derivatives may not sit inside an if that depends on a varying or a property:
  sample first, then choose with lerp or step — or use SAMPLE_TEXTURE2D_LOD.
- line, point, sample, linear, triangle, pass, texture and matrix are reserved words in HLSL: not variable names.
- Name helper functions with a Vfx prefix; the pipeline's libraries already define Sq, Remap and many others.
- clip(alpha - 0.01) drops empty pixels; the effect's own time arrives as _VfxTime, set from the effect's timeline
  and never read from _Time, so a paused or scrubbed effect is still.
- Scroll along U (length or angle) and across V (width or radius): the kit's meshes are laid out that way.

### The kit's shaders

- Game/VFX/Ground Vortex (VfxMaterials.GroundVortex) — polar discs: telegraphs, vortices, shockwave rings, scorches.
  Animate _VfxTime, _Opacity, _Dissolve, _HdrBoost.
- Game/VFX/Energy Ribbon (VfxMaterials.EnergyRibbon) — anything with U along its length: slashes, beams, helices,
  trails, lightning. _VfxTime, _Opacity, _Dissolve, _ScrollSpeed.
- Game/VFX/Energy Dome (VfxMaterials.EnergyDome) — shields and domes: Fresnel rim, caustics, depth contact seam.
- Game/VFX/Soft Smoke (VfxMaterials.SoftSmoke) — a VfxQuadBatch of puffs; each quad carries its own dissolve in the
  third UV number and its tint in the vertex colour; fades into the scene by depth.
- Game/VFX/Glint (VfxMaterials.Glint) — additive star glints for a VfxQuadBatch; vertex colour tints each one.
- Game/VFX/SDF Sigil (VfxMaterials.SdfSigil) — _Style 0 hex accelerator, 1 clockwork dial, 2 arcane star,
  3 waveform ring, 4 void corona, 5 right-angled reticle; _Intensity fades it.
- Hidden/Game/VFX/Impact Post — the screen pass below.

Materials are made once per effect, when it is created, and destroyed with it. Never make a material, a mesh or a
texture in an update. Animate with material.SetFloat on ids from VfxMaterials (VfxMaterials.Opacity, .Dissolve …).

## The impact post pass

Every full-screen optical effect is one pass, shared by all effects, drawn after post-processing. While nothing asks
for it the renderer feature is switched off, and if it does run with every value at or below 0.001 it copies the
screen in one fetch and returns.

- Radial shockwave — ImpactPost.Shockwave(progress 0 → 1, strength). Explosions, slams, detonations, sonic booms.
  An expanding Gaussian ring, exp(−((r − waveR) / 0.065)²), pushes the picture along the radius, with a brief
  chromatic fringe on the ring.
- Heat haze — ImpactPost.HeatHaze(amount). Craters, exhausts, flamethrowers, burn zones. A radial mask,
  exp(−r² · 5.2), scales a rising sine shimmer.
- Bubble refraction — ImpactPost.Bubble(amount, radius). Forcefields, stasis domes, water and ice shields. A smooth
  sine-squared lens profile pulls the background inward at the dome's edge.
- Gravitational lensing — ImpactPost.Lensing(mass, radius). Black holes, implosions, gravity grenades. Deflection
  falling off with distance outside the radius, a pitch-black centre and a bright ring around it.
- Impact frame — ImpactPost.ImpactFrame(amount 0 → 1, mode, angle). Critical hits, ultimates, parries, phase changes.
  For one to three frames the picture becomes a high-contrast two-tone inversion with radial speed lines and a motif:
  ClockworkDial (0), SlashCut (1, turned by angle), EclipseCorona (2), CrystalFracture (3), ScanGlitch (4). Dropped
  automatically under reduced motion.
- Also ImpactPost.Flash(amount), ImpactPost.ColorWash(amount, colourA, colourB) and ImpactPost.Chroma(amount).

How to drive it:

- Requests, not state. Every frame an effect wants something it calls ImpactPost.Target(worldPosition) and then the
  calls above, from its own draw. ImpactPost takes the strongest request of each kind, hands the numbers to the
  shader in LateUpdate and forgets them. Stop calling and the screen is clean on the next frame — nothing to reset,
  nothing to leave stuck.
- Target returns false when the point is behind the camera; skip the requests then, or the warp shows up mirrored on
  the wrong side of the screen. The centre follows the world point from any camera angle.
- Time the impact frame from the plan: ask for it only while the effect is in its climax beat (16–50 ms).
- Tiers and reduced motion are applied inside ImpactPost; effects ask for what they want and the component trims it.
- Radii are in screen heights. Keep the shockwave under about 0.6 s and never loop it.
- Set-up: the menu item Tools/Game/VFX/Set Up Impact Post Pass makes the material, adds the Full Screen Pass
  feature to every renderer and links it to the scene's ImpactPost. The feature shows as switched off in the
  Inspector; that is its resting state.
- Adding an optical mode: one more global value, one more block in the fragment shader, one more request method —
  and add the new value to the dormant test at the top of the shader and to ImpactPost's clear, or it will stick.
