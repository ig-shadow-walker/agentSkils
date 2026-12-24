---
name: z3d-lighting-2d
description: 2D lighting in z3d games - Lighting2d on a 2D camera, Light2d point lights and cones, soft shadows from 2D colliders and Occluder2d, Glow2d sprites, NormalMap2d sprites, ambient darkness, flicker, the light_2d budget, light_at for stealth, and z3d light to measure and look at it. Use for dark levels, torches, lamps, spotlights, shadows in 2D, glowing pickups, day and night, or "is the player in the light".
---

# 2D lighting

A 2D camera with `Lighting2d` draws its picture lit: everything starts at the `ambient` light,
each `Light2d` adds its colour around it, and 2D colliders cast shadows from it. It works with
the 2D looks (`pixel`, `hd2d`) and any 2D scene; 3D cameras use Bevy's own 3D lights instead.

## Files

- Scene files: `Lighting2d` on the `Camera2d`; `Light2d`, `Occluder2d`, `NoShadow2d`, `Glow2d`,
  `NormalMap2d` on entities. All are in `z3d_engine::prelude`.
- `z3d.toml`: `[render]` sets the budget (`light_2d.resolution`, `light_2d.max_lights`).
- `src/lib.rs`: game code changing lights, or measuring light with `light_at`.
- `playtests/*.toml`: `expect_light` steps.

## How it works

- `Lighting2d.ambient` is the light everywhere: near black for a night level, white for none of
  the lighting's effect. A camera without `Lighting2d` isn't lit at all.
- `Light2d`: `color`, `intensity` (1 lights to the colour itself), `radius` (its reach, in
  length units: pixels in most 2D games), `falloff` (2 is soft), `cone` (degrees; 360 all round)
  pointing at `angle` degrees from the entity's X axis and turning with the entity, `shadows`,
  `softness` (0 sharp, 1 soft) and `height` (for normal maps; 0 means a fifth of the radius).
- Shadows come from every 2D collider: `Collider::Rectangle`, `Collider::Circle`,
  `Collider::Capsule2d`, `Collider::Polyline` (each segment) and `Collider::ConvexPolygon` (its
  bounding box). 3D colliders cast none. They work without a physics engine too.
  `Occluder2d` gives a shape to an entity without a collider; `NoShadow2d` leaves a collider out.
- `Glow2d` on a sprite: it shines at its own colours times `intensity`, however dark it is.
- `NormalMap2d { image: "sprites/stone_n.png", strength: 1.0 }` next to a `Sprite`: light
  catches its bumps. The image is laid out like the sprite's (frame for frame on a sheet).
- The light map is drawn at `light_2d.resolution` of the picture with at most
  `light_2d.max_lights` lights (up to 64): the brightest near the camera. Phones get 0.25 and
  16 lights, computers 0.5 and 48. At most 256 shapes cast shadows.
- `z3d docs light2d` lists the types and fields; `z3d render` shows the budget in effect.

## Doing common things

1. Light a dark room with a wall and a flickering torch:
   ```bsn
   #Camera
   Camera2d
   Lighting2d { ambient: Color::srgb(0.05, 0.05, 0.09) }
   --
   #Wall
   Sprite { color: Color::srgb(0.4, 0.4, 0.45), custom_size: Some(Vec2 { x: 80.0, y: 10.0 }) }
   Collider::Rectangle { half_size: Vec2 { x: 40.0, y: 5.0 } }
   Transform::from_xyz(-40.0, 20.0, 0.0)
   --
   #Torch
   Light2d { color: Color::srgb(1.0, 0.6, 0.25), intensity: 1.6, radius: 140.0 }
   Tween { field: "Light2d.intensity", to: TweenValue::Float(1.1), duration: 0.12, repeat: TweenRepeat::PingPong }
   Transform::from_xyz(-60.0, 50.0, 0.0)
   ```
   Then `z3d check`, `z3d light` and `z3d shot`, and look at the picture.
2. A spotlight and a glowing pickup:
   ```bsn
   #Spot
   Light2d { color: Color::srgb(1.0, 1.0, 0.85), intensity: 1.5, radius: 160.0, cone: 40.0, angle: -120.0 }
   Transform::from_xyz(130.0, 80.0, 0.0)
   --
   #Gem
   Sprite { color: Color::srgb(0.3, 1.0, 0.6), custom_size: Some(Vec2 { x: 6.0, y: 6.0 }) }
   Glow2d { intensity: 2.0 }
   Transform::from_xyz(-130.0, 70.0, 0.5)
   ```
3. Day and night from code: change `Lighting2d.ambient` on the camera, or tween it with
   `Tween { field: "Lighting2d.ambient", to: TweenValue::Color(...) }`. Turn a light off with its
   `intensity` at 0 or `Visibility::Hidden`.
4. Stealth: how lit is the player? `light_at` sums the light at a point (ambient, every light,
   sharp shadows) on the CPU, the same sum the light map does. It needs the whole world:
   ```rust
   use z3d_engine::light2d::light_at;

   /// How lit this entity is: 0 is dark, 1 fully lit (more under bright lights).
   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct LightLevel {
       level: f32,
   }

   fn measure_light(world: &mut World) {
       let mut query = world.query::<(Entity, &GlobalTransform, &LightLevel)>();
       let places: Vec<(Entity, Vec2)> = query.iter(world).map(|(e, t, _)| (e, t.translation().truncate())).collect();
       for (entity, at) in places {
           let light = light_at(world, at);
           if let Some(mut lit) = world.get_mut::<LightLevel>(entity) {
               lit.level = 0.2126 * light.red + 0.7152 * light.green + 0.0722 * light.blue;
           }
       }
   }
   ```
   Add it with `.add_systems(Update, measure_light)`. `z3d light at <place>` gives the same level.
5. Fit a budget: `z3d render set light_2d.max_lights 16` and `z3d render set light_2d.resolution 0.25`
   try a phone's budget while the game runs; write them under `[render.mobile]` to keep them.

## Inspect and check

- `z3d light`: the lit cameras and their ambient, every light (place, colour, reach, cone,
  shadows), how many shapes cast shadows, and the budget.
- `z3d light at <address>` or `z3d light at -60,0`: the light level at a point (0 dark, 1 lit).
- `z3d light map`, then `z3d shot`: a picture of the light map alone, to see the light and the
  shadows without the sprites. `z3d light lit` goes back.
- `z3d light ambient 1,1,1` lights everything while you look; `z3d reload` drops it.
- `z3d query Light2d --show Light2d.intensity --show Transform.translation` lists the lights.
- Playtests: `expect_light` with `min` and/or `max`, at an entity or `[x, y]`:
  ```toml
  # playtests/stealth.toml
  description = "Behind the wall it's dark; by the torch it's bright"
  [[steps]]
  wait = 5
  [[steps]]
  expect_light = { at = [-60.0, 0.0], max = 0.05 }
  [[steps]]
  expect_light = { at = "Torch", min = 0.5 }
  ```

## Pitfalls

- Nothing is lit until the `Camera2d` has `Lighting2d`: `z3d new --look pixel` (or `hd2d`)
  writes a plain `Camera2d`.
- The shape a point is inside of doesn't shade it (a character's own collider, a wall's top);
  every other shape does, in the picture and in `z3d light at`, `light_at` and `expect_light`.
- Sprites and 2D shapes (`Mesh2d`) in front of a glowing sprite hide its glow where they cover
  it; text and particles don't. The glow is drawn at the light map's resolution
  (`light_2d.resolution`), so the edges of what hides it are a little soft at low budgets.
- Debug drawings (`z3d nav draw`, `z3d shot --colliders`) are darkened by the lighting like
  everything else. Raise the ambient with `z3d light ambient 1,1,1` to see them.
- Light levels are linear: an ambient written `Color::srgb(0.05, 0.05, 0.09)` reads about 0.004.
  Use `z3d light at` on the spots that matter to pick `min` and `max` for playtests.
- Too many lights: past `light_2d.max_lights` the dimmest go dark without a word; phones keep 16.
  `z3d light` lists them all, `z3d render` shows the limit.
- A `ConvexPolygon` collider's shadow is its bounding box; use `Occluder2d` shapes or several
  colliders for an exact outline. A 3D collider in a 2D scene casts nothing.
- Normal maps need a `Light2d.height` that suits the scene: low lights rake across bumps, high
  ones flatten them.
