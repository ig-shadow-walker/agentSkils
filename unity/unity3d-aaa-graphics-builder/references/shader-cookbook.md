# Shader and material cookbook

Material, shader and post-processing recipes with proven values. Use it with references/technical-art.md (budgets,
when shader work is justified) and references/authoring-recipes.md (lighting, fog, post). Every entry gives When,
Cost and Read — the rule is that effects clarify gameplay and never hide missing geometry. Multi-phase combat and
ability effects, soft particles, flow maps and optical impact passes are the unity3d-aaa-vfx-builder skill's.

The shaders are in templates/Shaders/ and are written for the Universal Render Pipeline (URP 14 to 17, Unity 2022.3
to Unity 6). To use one, read Name.shader.txt and write it as Assets/Shaders/Name.shader, wait for the import, and
check console_logs: a shader error shows there and the material turns magenta. Make material assets for them (a
shader that no material in the build uses is stripped from the build).

HDR NaN-safety rule: with an HDR colour buffer and Bloom, a single NaN pixel spreads through the blur and blacks out
the whole screen. pow(x, y) is undefined whenever x < 0 (or x is 0 and y <= 0), even for pow(x, 2.0). Use x * x
for squares, pow(max(0.0001, x), p) for other powers, and normalize(v + 1e-5) on vectors that can collapse to zero.

HDR colour properties (emission, rim, band, edge, sun) take linear values: set them as color.linear * intensity.
LitMaterial.SetEmission does this. None of these shaders uses keywords: every effect is a plain number, and 0 is
off, so they can be driven from any material or script.

## Prerequisite: something to reflect

Metals and glossy surfaces read as flat grey with nothing to reflect. Run Tools/Game/Graphics/Look/Bake Reflection
Probe once the sky and the large shapes exist (and again when they change): it bakes one probe around the scene and
makes it the scene's default reflection. RenderSettings.reflectionIntensity (1.0) is the global multiplier. Cost: one
bake in the Editor, close to nothing per frame. It lights the supporting surfaces, so hero emissive and trim still
win the attention.

## PBR material recipes

Tools/Game/Graphics/Materials/Create PBR Recipe Set writes these to Assets/Art/Materials/Recipes. Copy one and tune
its colour to the palette. Smoothness is 1 − roughness. URP Lit unless clear coat shows during play (Complex Lit).

| Recipe | Base colour | Metallic | Smoothness | Also |
| --- | --- | --- | --- | --- |
| Painted metal (car body, hull panel) | 0x1f6feb | 0.0 | 0.5 | clear coat 0.9, coat smoothness 0.85 (roughness 0.15) |
| Bare brushed metal (raw steel, gun frame) | 0xaeb4bd | 1.0 | 0.6 | needs the reflection to look metallic |
| Rubber, tyre | 0x0a0a0b | 0.0 | 0.08 | near-black, no reflection |
| Matte plastic (housings, crates) | 0xd23b3b | 0.0 | 0.38 | muted reflection |
| Glossy ceramic, clean hull | 0xf5f5f5 | 0.0 | 0.88 | clear coat 1.0, coat smoothness 0.95 (roughness 0.05) |
| Emissive signal (beacon, pickup core) | 0x101010 | 0.0 | 0.6 | emission 0x18e0ff × 2.5: dark base, only the glow reads |
| Cloth, fabric | 0x3a4a6b | 0.0 | 0.1 | soft edge highlight: Signal Lit rim 0x8899bb, power 2, strength 0.35 |

URP Lit has no per-material reflection strength and no sheen: rough surfaces (rubber, plastic, cloth) reflect little
because their smoothness is low, and the rim stands in for sheen. To remove reflections from a material entirely,
turn off its Environment Reflections.

Read: separate roles by smoothness and metallic contrast (matte against glossy, metal against plastic), not by hue
alone.

### Glass: real and fake

Real — Game/Refractive Glass (tint, refraction 0.03, smoothness 0.95, reflectance 0.04, optional rim).
- When: one or two hero surfaces at close range (a cockpit canopy, a potion vial).
- Cost: high. It needs Opaque Texture on in the URP asset (Tools/Game/Graphics/URP/Enable Opaque Texture), a copy
  of the screen every frame that grows with resolution. Never on repeated or instanced props. Other transparent
  surfaces and particles behind it do not show.
- Read: the refraction must not smear a hazard behind it into something unreadable.

Fake — LitMaterial.MakeTransparent: colour 0x88ccff, alpha 0.25, smoothness 0.9, no depth write (recipe GlassCheap,
kit role glass).
- When: repeated windows, visors, shields.
- Cost: one transparent draw call and nothing else. Give it a readable edge with a thin trim mesh around the pane.

## Surface patterns

All four keep full PBR lighting, shadows and fog. A shared material animates every object that uses it; nothing has
to be updated per frame, because the shaders read the engine's clock. For one object's own value (a dissolve in
progress, a shield flash) set it with a MaterialPropertyBlock while the state lasts, then clear the block so the
object returns to the SRP Batcher.

### (a) Fresnel rim glow — Game/Signal Lit

_RimColor 0x33ccff, _RimPower 3.0, _RimStrength 1.5 (0 is off). The glow is pow(max(0.0001, 1 − N·V), power).
- When: shields, cloak and invulnerable states, separating a silhouette from a busy background.
- Cost: a few instructions, no extra pass.
- Read: the rim marks a state change; the base colour must still read when the rim is off.

### (b) Scrolling emissive bands — Game/Signal Lit

_PanelColor 0x18e0ff, _PanelBands 6, _PanelSpeed 0.5, _PanelStrength 2.0 (0 is off). Along the mesh's UV v:
scroll = frac(v × 6 − time × 0.5); band = smoothstep(0.46, 0.5, scroll) × (1 − smoothstep(0.5, 0.54, scroll)). It
needs UVs but no texture.
- When: energy conduits, reactor walls, loading and charge bars, boost lanes.
- Cost: one frac and two smoothsteps, no textures.
- Read: direction and speed should encode state (charging up, draining down); a negative speed reverses it.

### (c) Wind sway — Game/Wind Sway Lit

In object space, with the model's origin at its base and +Y up: h = max(y, 0); x += sin(time × 1.5 + phase) × 0.08 ×
h; z += cos(time × 1.1 + phase) × 0.05 × h, where phase is the object's (or instance's) world x + z. Alpha-clipped
and two-sided; shadows and depth sway with it.
- When: grass cards, banners, antennae, kelp — background life, not gameplay geometry.
- Cost: two trigonometric operations per vertex; free with InstancedProps.
- Read: sway is ambient motion; never move collidable or interactable geometry with it. Not for Batching Static.

### (d) Dissolve and spawn — Game/Dissolve Lit

Each cell of object space (12 per metre) gets a hash value; cells below _Progress are discarded, and the survivors
within _EdgeWidth 0.08 of it glow in _EdgeColor 0xff6a00 × _EdgeStrength 3. Drive _Progress from 0 to 1 to despawn
and from 1 to 0 to spawn. Shadows dissolve with the surface.
- When: enemy death, teleport-in, pickup spawn, objects streaming in.
- Cost: one hash and a discard. Discarding gives up early depth rejection: keep this material on things that are
  appearing or going, not on the whole scene; swap to the normal material when the transition ends.
- Read: edge colour and direction announce the event — spawn and destroy must look different.

## Gradient sky — Game/Gradient Sky

Cheaper than a cubemap for stylised scenes: top 0x3a6fb0, horizon 0xcfe4f5, sun 0xfff2cc, sun direction
(0.4, 0.28, 0.6) or the scene's own sun. h = clamp(direction.y × 0.5 + 0.5); colour = lerp(horizon, top, pow(h,
0.6)); sun = pow(d, 800) for the disc plus pow(d, 8) × 0.25 for the halo, d being how directly the view faces the
sun. Tools/Game/Graphics/Look/Environment creates the material, assigns it, and matches ambient light and fog.
- When: any stylised outdoor scene without a photographic backdrop.
- Cost: one draw call, no textures.
- Read: the sky goes through tone mapping with everything else; under ACES nudge its colours brighter. Keep the
  horizon's value distinct from the hazards seen against it.

## Post-processing stack

A finishing pass only — Tools/Game/Graphics/URP/Create Post Volume builds it. HDR must be on in the URP asset: in a
non-HDR buffer an emission above 1.0 is clamped to 1.0 before Bloom sees it, and selective bloom stops working. URP
fixes the order: bloom in HDR, then tone mapping, then vignette — one conversion to the display.

- Tonemapping: ACES (Neutral for bright arcade looks).
- Bloom: threshold 1.05 (above 1.0, so only true HDR emissives bloom, never white walls or skies); intensity 0.38,
  within 0.25–0.5; scatter 0.55, within 0.5–0.65 (URP's stand-in for a blur radius of 0.28, within 0.2–0.35: a tight
  halo keeps graphic edges crisp).
- Vignette: intensity 0.3 within 0.25–0.35 and smoothness 0.45 (a strength of 0.35 at size 0.78 in screen terms).
- Anti-aliasing: MSAA 4× on desktop.
- Bloom rule: selective HDR bloom (threshold at least 1.05) sells authored emissive (intensity 1.5–3.5) without
  washing out bright lit surfaces. Bloom never replaces authored geometry.
- Vignette: keep it subtle so the play path stays clear. Shockwaves, heat haze, lensing and 1–3 frame impact
  flashes are the VFX skill's. A screen effect of your own goes in URP's Full Screen Pass Renderer Feature with a
  material — never a custom render pass script.
- Mobile: HDR and MSAA cost grows with the pixel count. Drop MSAA to 2× or off and the render scale to 0.7–0.85
  before adding passes; on low-end devices turn Post Processing off on the camera and compare pictures and frame
  rate with post on and off.

## Cheap tricks

- Vertex-colour occlusion — MeshBuilder.BakeVertexAO darkens the underside and the parts near the floor; Game/Signal
  Lit shows it (_VertexAO), URP Lit ignores vertex colours. When: static props and terrain. Cost: one vertex
  attribute, no draw calls. Read: grounds shapes with contact darkness; do not tint gameplay-critical surfaces.
- Offset decals — Game/Offset Decal on a mesh in the same plane as the surface (depth offset −1, −1, alpha-blended)
  ends z-fighting. When: panel lines, numbers, faction glyphs. Cost: one more draw call per decal material — merge
  the repeats. Read: decals imply function and scale, not random surface noise.
- Fake contact shadow — ContactShadowBlob with Game/Contact Shadow: a soft disc under the object that grows and
  fades with height. When: hovering or moving props that do not earn a shadow map. Cost: one draw call, no shadow
  pass. Read: anchors floating objects so their position reads.
- Emissive distance signals — EmissiveDistanceSignal raises a glow with distance (1.5 at 8 m to 4 at 60 m) so far
  pickups and beacons still read; add geometry detail only up close. When: dense repeated signals. Cost: one
  property per object. Read: keep the signal's colour constant so identity survives the change.
- Matcap props — Game/Matcap takes all its lighting from one picture of a lit ball (make it with generate_image).
  When: background and stylised props. Cost: the cheapest lit-looking material, one texture. Read: it ignores scene
  lights, so never use it where a dynamic light or a state glow must show on the surface.

## Limits, and other pipelines

- The lit shaders read ambient light and light probes, the main light with shadows, additional lights, reflection
  probes, fog and ambient occlusion. They do not read lightmaps, Adaptive Probe Volumes or normal maps: for
  lightmapped static scenery and normal-mapped surfaces use URP Lit.
- Forward+ on Unity 2022.3 and 6.0: in each ForwardLit pass change the keyword _CLUSTER_LIGHT_LOOP to _FORWARD_PLUS,
  or additional lights will not reach these shaders (Unity 6.1 and later use the name as written).
- Built-in pipeline: these files do not compile there. The kit uses Standard; rim, bands, sway and dissolve become a
  surface shader (#pragma surface surf Standard addshadow, the same maths added to o.Emission, a vertex: function
  for sway, clip() for dissolve); the sky reads _WorldSpaceLightPos0; the decal's Offset −1, −1 is the same.
- HDRP: use HDRP Lit and Shader Graph; its Lit already has clear coat and refraction, and its Fabric shader has sheen.
