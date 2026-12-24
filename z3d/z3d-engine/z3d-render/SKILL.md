---
name: z3d-render
description: How z3d games look and how fast they run - z3d.toml's [render] (the look: built-in pixel, hd2d, toon, realistic, or the game's own look files in assets/looks/ with image effects like outlines, colour grading, vignette, film grain, palette, CRT, and their own WGSL effect and surface shaders), switching looks while running, raytracing, quality levels and platform budgets, every render setting (anti-aliasing, shadows, bloom, ambient occlusion, render scale), target_fps and vsync, the runtime quality adjustment, RenderPresets for graphics menus, and z3d look, z3d render and z3d profile. Use for graphics quality, art style, a custom look or shader, post-processing, shadows, jaggies, frame rate, slow frames or performance on phones.
---

# Render

Every game has a look, set in z3d.toml's `[render]`, and every platform a budget: the
highest quality level its games use. The look is a built-in one or the game's own file in
`assets/looks/`: render settings, image effects over the picture, and how surfaces are lit,
with values per level. Its values for the level in effect turn into Bevy's camera and light
settings on every camera. While the game runs with a window, the runtime adjustment keeps it
at its frame rate by lowering the render scale, then the level. The game can switch looks
while it runs.

## Files

- `z3d.toml`: `[render]` (`look`, `budgets`, `level`, `target_fps`, `vsync`, `3d`, any setting) and
  `[render.mobile]`, `[render.handheld]`, `[render.desktop]`, `[render.high]` for one level only.
- `assets/looks/<name>.look.toml`: the game's own looks (`z3d look new` makes one).
- `assets/looks/<name>/*.wgsl` (anywhere in assets/): its image effect and surface shaders
  (`z3d look shader` makes one).
- Scene files: cameras and lights. Lights keep their own `shadow_maps_enabled`.
- `src/lib.rs`: a graphics menu changing `RenderPresets` (`z3d_engine::render`).

## How it works

- Built-in looks: `pixel` (pixel art: drawn at `pixel.width` by `pixel.height`, scaled up by
  whole pixels, nearest-pixel textures), `hd2d` (smooth 2D, MSAA), `toon` (cel-shaded 3D: every
  `StandardMaterial` drawn in `toon.bands` bands, with the outline effect) and `realistic` (the
  default: shadows, ambient occlusion, ACES colour, sharp SMAA edges, a touch of bloom). `z3d look` lists them and the game's own;
  `z3d look show <look>` shows every value of one.
- Outdoor light: a `SkyLight` entity in the scene, beside the sun, lights everything from all
  round (sky overhead, the horizon, the ground's bounce) and draws the sky as the background:
  `SkyLight { sky: Color::srgb(0.5, 0.64, 0.86), horizon: Color::srgb(0.66, 0.76, 0.88), ground:
  Color::srgb(0.29, 0.27, 0.21), brightness: 1200.0 }` (`show: false` keeps the clear colour as
  the background). Without it, shaded sides get only the faint ambient light and look murky.
  Brighter fills shadows more and tints them with the sky; about 1200-2000 suits a 5000-10000
  lux sun. GPUs without compute shaders (WebGL2) get an even ambient light of its colours.
- Textures get mipmaps and 16x anisotropic filtering on load, so they stay clean far away and at
  glancing angles (the pixel look keeps single sharp levels).
- Raytracing: `raytracing = true` (in `[render]` or a look file) adds raytraced lighting on GPUs
  that can, at the desktop and high levels; `z3d new --raytracing` writes it. Off by default.
  It's a setting apart from the look: any look may set it, and 3D looks with standard lighting
  (`shading = "standard"`, such as realistic) draw it. Where the look (pixel, hd2d, toon, your
  own surface lighting) or the GPU can't, the game warns once and draws without it.
- A look file has any render setting, `[effect.<name>]` tables, and `[mobile]`, `[handheld]`,
  `[desktop]`, `[high]` tables for one level. `base = "toon"` builds on another look (built in
  or the game's own): its values, then its level values, then this look's, then this look's
  level values. `dimensions = 2` marks a 2D game's look. Its name is the file's name.
- Image effects: `effects = [...]` lists them in the order they run, each one's values in
  `[effect.<name>]`. Built in: `outline`, `color_grade`, `vignette`, `film_grain`,
  `chromatic_aberration`, `posterize`, `palette`, `pixelate`, `crt`, `sharpen`
  (`z3d look effects` lists every value). A table name that isn't a built-in one says
  `kind = "vignette"` (the same effect twice), or `shader = "looks/mine/ink.wgsl"` (your own).
  Every effect also takes `enabled = false` (to drop it at a level) and `stage`: `"scene"`
  (before tonemapping and anti-aliasing; outlines) or `"screen"` (after them; the default).
  They work on 2D and 3D cameras; effects reading depth (outlines) only on 3D cameras without MSAA.
- Surface lighting: `shading = "standard"` (physically based), `"toon"`, `"unlit"`, or your own
  `.wgsl` file whose values go in `[surface]`. It applies to every mesh with a `StandardMaterial`.
- `canvas = "pixel"` draws into the small pixel-art picture; `textures = "sharp"` samples
  textures without blending. Any look can use them (a low-resolution 3D look, say).
- Switching looks while running: `RenderPresets::switch_look("noir")` in code, or
  `z3d look use noir`. The game's own settings and live changes stay. It takes effect once the
  file is read (a frame or two); a missing look or a mistake keeps the old one and logs why.
- Look files and shaders reload while the game runs: edit, then `z3d shot`.
- `3d = false` (2D games `z3d new` makes have it): 3D drawing (`StandardMaterial`, 3D lights,
  glTF models, the toon look) isn't built into the game, which makes it about 15% smaller. Only
  the pixel and hd2d looks go with it; a scene using a 3D type then fails `z3d check` saying so.
  Set `3d = true` (or remove the line) to draw 3D things in a 2D game.
- Levels, from cheapest: mobile, handheld, desktop, high. Budgets default to mobile on phones
  and desktop on computers; `budgets = { macos = "high" }` raises one. The level in effect is
  never above the budget.
- Each setting's value comes from layers, each over the one before: the look (over its base),
  the look's values for the level, `[render]`, `[render.<level>]`, then changes made while running.
- Point and spot lights: at most `shadows.max_lights` cast shadows at once (1 on mobile, 2 on
  handheld, 4 on desktop, 8 on high); the ones whose range comes nearest the camera keep
  theirs, the rest still light the scene. A shadowed point light draws the scene six times
  (a spot light once), so each costs frame time: raise the number only as far as frames allow.
  `z3d render` shows every setting with its source; settings the game fixed (the last three)
  are marked `*` and the adjustment never touches them.
- The adjustment: every second it compares frame times with `target_fps`. Two slow seconds
  lower `render_scale` by 0.1 (within its `{ min, max }`), then the level; long good stretches
  raise them. It's off without a window, with `target_fps = "max"`, and while z3d controls the
  clock (`z3d pause`, playtests), so pictures repeat. `level = "high"` pins the level; only
  the scale moves then.
- `target_fps`: `"display"` (the screen's rate; phones keep to 60 at the mobile level), `"max"`
  (as fast as it can, quality as set) or a number (a cap; above the screen's only with `vsync = false`).
- `z3d render` lists all 29 settings with what each does, and the look's effects with their
  values; `z3d docs render` and `z3d docs presets` list the types.

## Doing common things

1. Pick and tune the look:
   ```toml
   # z3d.toml
   [render]
   look = "realistic"
   budgets = { macos = "high", windows = "high", linux = "high" }
   bloom = 0.3
   shadows = { map_size = 4096, filtering = "soft" }

   [render.mobile]
   shadows = { map_size = 1024, cascades = 1 }
   ambient_occlusion = "off"
   ```
   Then `z3d check`, `z3d render` (sources), `z3d shot` and look at the picture.
2. Try a setting live before writing it down: `z3d render set shadows.map_size 4096`,
   `z3d shot`, compare; `z3d render reset shadows.map_size` drops it. Keep what works by writing
   it in `[render]`.
3. See what a phone gets: `z3d render level mobile`, `z3d shot`; `z3d render level auto` gives the
   level back to the adjustment.
4. Fixed quality and frame rate (a fast PC game, or a benchmark):
   ```toml
   # z3d.toml
   [render]
   look = "toon"
   level = "desktop"
   target_fps = 144
   vsync = false
   toon = { bands = 4 }

   [render.effect.outline]
   width = 3.0
   color = [0.0, 0.0, 0.0]
   ```
5. A look of your own: `z3d look new noir --from toon --start` makes
   `assets/looks/noir.look.toml` (and starts the game with it), then fill it in:
   ```toml
   # assets/looks/noir.look.toml
   name = "Noir"
   about = "Black and white, inked, grainy."
   base = "toon"
   bloom = 0.0
   effects = ["outline", "grade", "vignette", "film_grain"]

   [effect.outline]
   width = 3.0

   [effect.grade]
   kind = "color_grade"
   saturation = 0.0
   contrast = 1.3

   [effect.vignette]
   strength = 0.6

   [effect.film_grain]
   amount = 0.08

   [mobile]
   effect.film_grain.enabled = false
   ```
   Then `z3d check` (it reads every look and shader), `z3d look use noir` on the running game,
   `z3d shot`, and look at the picture. Tune live (`z3d render set effect.grade.contrast 1.5`),
   then `z3d look save` writes the live changes into the look file.
6. Your own image effect: `z3d look shader looks/noir/ink.wgsl` makes a starter (or
   `--from vignette` copies a built-in one). The file has a `Params` struct (each value's
   default after `// =`) and `fn effect(pixel: Pixel) -> vec4<f32>`:
   ```wgsl
   // assets/looks/noir/ink.wgsl
   struct Params {
       strength: f32,       // = 0.5  How much ink, 0 to 1.
       tint: vec3<f32>,     // = [0.1, 0.08, 0.06]  The ink's colour (sRGB).
   }

   fn effect(pixel: Pixel) -> vec4<f32> {
       let here = color_at(pixel.uv);
       let dark = 1.0 - smoothstep(0.05, 0.35, luminance(here.rgb));
       return vec4<f32>(mix(here.rgb, to_linear(params.tint), dark * params.strength), here.a);
   }
   ```
   Use it with `effects = ["ink"]` and `[effect.ink]` holding `shader = "looks/noir/ink.wgsl"` and
   `strength = 0.8`. It gets `color_at(uv)`, `color_at_pixel(p)`, `depth_at(uv)`, `normal_at(uv)`,
   `frame.size`, `frame.time`, `luminance`, `to_srgb`, `to_linear`, `random` (`z3d look effects`
   lists all). Colours are linear light: convert with `to_srgb` / `to_linear` for steps and palettes.
   The game's code can change an effect's values every frame (a shockwave's centre, a hit
   flash fading) with `EffectValues`: `values.set("ink", "strength", 0.3)`. They aren't render
   settings: nothing saves them (z3d-aaa-vfx has a shockwave and a flash).
7. Your own surface lighting: `z3d look shader looks/noir/hatch.wgsl --surface`, then
   `shading = "looks/noir/hatch.wgsl"` with values in `[surface]`:
   ```wgsl
   // assets/looks/noir/hatch.wgsl
   struct Params {
       lines: f32,          // = 90.0  Hatching lines across the screen's height.
   }

   fn shade(surface: Surface) -> vec4<f32> {
       let lit = luminance(surface.light);
       let line = fract((surface.screen.x + surface.screen.y) / frame.size.y * params.lines);
       let ink = select(1.0, 0.3, line < 0.5 && lit < 0.4);
       return vec4<f32>(surface.color.rgb * ink * (0.4 + 0.6 * lit) + surface.glow, surface.color.a);
   }
   ```
   `surface.light` is the scene's light reaching it (with shadows) as on a white surface;
   `surface.color`, `surface.glow`, `surface.normal`, `surface.view`, `surface.position`,
   `surface.uv` and `surface.screen` are there too.
8. Switching looks in the game (a flashback, a retro mode in the settings):
   ```rust
   use z3d_engine::render::RenderPresets;

   fn flashback(mut presets: ResMut<RenderPresets>) {
       presets.switch_look("memory"); // assets/looks/memory.look.toml
   }
   ```
   `presets.look_name()` says the look in use; `presets.pending_look()` one still being read.
9. A graphics menu. Changes made in code are runtime changes, like `z3d render set`:
   ```rust
   use z3d_engine::presets::Level;
   use z3d_engine::render::{Adjustment, RenderPresets};

   fn graphics_low(mut presets: ResMut<RenderPresets>, mut adjustment: ResMut<Adjustment>) {
       presets.set_level(Level::Mobile);
       // Keep the adjustment from raising it again.
       adjustment.level_forced = true;
       if let Err(problem) = presets.set("shadows.enabled", "false") {
           warn!("{problem}");
       }
   }
   ```
   `presets.reset("shadows.enabled")` goes back to z3d.toml's value; `presets.settings()` reads them.
10. Find what's slow: start the game with a window (`z3d run --release` for real numbers), play
   to the slow part, set `z3d render set target_fps max` and `z3d render set vsync false` (frames
   that wait for the screen hide how much room there is), then `z3d profile --seconds 10`. It
   says what limits the frame rate: the GPU (render_scale, anti_aliasing, ambient_occlusion,
   shadows.map_size and bloom cost it), the render thread (preparing the drawing: fewer objects,
   fewer shadow-casting lights, `shadows.max_lights`) or the update (the game's own systems and
   physics: render settings won't help). Change one setting at a time and profile again.

## Inspect and check

- `z3d look` (every look, and the one the game starts with), `z3d look show noir --level mobile`
  (every value of a look at a level with its source, and each effect's values), `z3d look effects` (built-in effects,
  surface styles and what shaders can use).
- `z3d check` reads every look file and compiles every shader they name, pointing at the line of a
  mistake; values a shader has but the look leaves without a value are noted (they're 0).
- `z3d look use noir` switches the running game (`--start` also makes it the start look);
  `z3d look save` writes live changes into the look in use's file.

- `z3d render`: look, level, budget, render scale, whether the adjustment is on (and why not),
  frame time, and every setting with its value and source.
- `z3d render set <setting> <value>` (values as in z3d.toml: `4096`, `taa`, `"{ min = 0.5, max = 1.0 }"`),
  `z3d render reset <setting>`, `z3d render level <level>`.
- `z3d shot` (and `z3d shot --size 1920x1080`) for how it looks; always look at the picture.
- `z3d profile`: frame statistics (average, p50, p95, p99, worst) for the update, physics,
  the render thread and whole frames, and what limits the frame rate. Render pass GPU times
  come on Vulkan and DirectX 12; Macs and iPhones don't report them.
- `z3d shot --from 0,40,-30 --at 0,0,0` takes the picture from anywhere (from that point, looking
  at the other), for an overview.

## Pitfalls

- MSAA (`msaa2`, `msaa4`, `msaa8`; hd2d and toon's high level use `msaa4`) turns off effects that
  read depth (outlines), ambient occlusion and raytraced lighting; the log warns once. Use `fxaa`, `smaa` or `taa` to have them. TAA is 3D
  only: 2D cameras get FXAA instead. TAA is the smoothest in motion (thin lines, foliage) but
  softens the picture; SMAA (realistic's) stays sharp; MSAA is as sharp without ambient occlusion.
- Tone mapping: realistic uses `aces` (contrast and saturation); `agx` keeps hues truer in very
  bright light but looks flatter; `khronos_neutral` keeps colours closest to their textures.
- `bloom` needs `hdr = true`; the pixel, hd2d and toon looks have it off.
- The background colour (the sky where nothing is drawn) is Bevy's `ClearColor` resource:
  `app.insert_resource(ClearColor(Color::srgb(0.02, 0.03, 0.08)))`. `DistanceFog` on the camera
  fades distant things to its colour, lights included: an overview from far away looks unlit.
- The runtime adjustment lowers the render scale only when the GPU is what's slow; when the
  render thread is, it lowers the level; when the game's own update is, it changes nothing
  (`z3d render` says why it last moved).
- No shadows although `shadows.enabled` is true: Bevy's lights default to
  `shadow_maps_enabled: false`. The presets can only turn a light's shadows off, never on.
  A point or spot light also loses its shadows while more than `shadows.max_lights` nearer
  ones have theirs.
- `z3d render level high` fails on a computer whose budget is desktop (the default): add
  `budgets = { macos = "high" }` (or the platform's) first.
- Headless games (the background game z3d's commands start) don't adjust and draw nothing
  between shots, so `z3d profile` there measures only the CPU side. Profile under `z3d run`.
  The game's own code is less optimised without `--release`; profile a release build for
  numbers that match an export.
- Changes made with `z3d render set` live until the game stops. A playtest doesn't reset them.
- A setting written in z3d.toml is fixed: `render_scale = 0.75` stops the adjustment moving the
  scale. Write a range (`render_scale = { min = 0.6, max = 1.0 }`) to keep it adaptive.
- `raytracing = true`: z3d builds raytracing into the game (the `raytraced` feature: a longer
  first build), which it leaves out while the setting is off. Point lights don't take part
  (light it with a `DirectionalLight`, emissive materials and environment maps); skinned meshes
  and meshes with vertex colours cast no raytraced light or shadow. Phones and handhelds draw
  without it unless `[render.handheld]` (or `[render.mobile]`) says `raytracing = true` too.
- `raytracing = true` with the pixel, hd2d or toon look: those looks draw their own way, so
  `z3d render` shows `raytracing false` from "the look", the game warns once, and raytracing
  isn't built in. Switch the look to realistic to have it.
- A game built without raytracing can't turn it on while running (`z3d render set raytracing
  true` changes the setting, not what's built in): write it in z3d.toml, which rebuilds.
- `z3d new --look pixel` or `hd2d` makes a 2D game (a `Camera2d`, 2D physics); changing the
  look of an existing game doesn't change its scenes or physics.
- A look file can't be named after a built-in look; build on it with `base` instead. Look names
  are lowercase letters, digits, `-` and `_`.
- `effects = [...]` in a look or z3d.toml replaces the base's list (write the base's effects in
  it too to keep them); `[effect.<name>]` values merge with the base's.
- A shader that doesn't compile leaves its effect out (or the meshes' look as it was) and logs the
  file and line; `z3d check` shows it before running. Shader names starting with `z3d`, and
  `frame` and `params`, are the engine's.
- Effects run on every game camera's own picture: on the pixel canvas they work on the small
  picture (palette dithering in big pixels), not the screen.
- `render_scale` only applies to 3D looks; the pixel look's size is `pixel.width` and `pixel.height`.
