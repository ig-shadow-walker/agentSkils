# Effect recipes

The building blocks are particle effects (`.fx.toml`, z3d-particles; `z3d docs particles` lists
every key), meshes with tweens (z3d-scenes, z3d-animation), short lights, and the look's image
effects (z3d-render). Each signature effect layers several.

## Sockets: where effects start

Effects start at named children of the model: `#Muzzle`, `#LeftHand`, `#BladeTip`,
`#Thruster`. A glTF model's bones are entities named after them, so code finds a socket by its
`Name` among the model's descendants and spawns the effect as its child (with
`space = "world"` the particles stay behind as it moves). For models built in scene files,
add an empty child with a `Transform` and a name where the effect should start.

## Wind-up: energy pulled in

Particles born on a sphere around the socket and pulled to its centre by an attractor, short
lived, growing brighter:

```toml
# assets/fx/charge.fx.toml
duration = 0.35
looping = false
[emit]
rate = 120
shape = "sphere"
radius = 0.6
surface = true
[start]
speed = 0
lifetime = 0.3
size = [0.03, 0.06]
color = ["#9ad8ff", "#ffffff"]
[forces]
attractors = [{ at = [0, 0, 0], strength = 25, radius = 1 }]
[over_life]
size = [0.5, 1.5]
color = ["#ffffff00", "#ffffff"]
[look]
texture = "spark"
facing = "velocity"
stretch = 0.08
glow = 2.5
```

Pair it with a glowing core at the socket (a small `Sphere` mesh with emissive above 1, scaled
up by a tween) and a rising sound.

## Warning: where it will land

A flat shape on the ground showing the area: a ring, a cone, a lane. A thin mesh just above the
floor (a `Circle` or `Rectangle` mesh, unlit, transparent), with a crisp bright edge and a faint
inside, growing to full size (a scale tween) over the warning time. Make it readable from the
playing camera and in the colour the game uses for danger.

## Impact

Short, layered, all on one frame:

- a flash core (`[emit]` one burst of a few large, very short-lived particles with high
  `glow`);
- sparks or shards flung out (`facing = "velocity"`, gravity, `[collide]` `plane` or `physics`
  so they bounce on the floor);
- a ground ring growing fast (a mesh ring scaled by a tween while fading);
- smoke that lingers (`blend = "alpha"`, `soft = 0.4`, slow, growing);
- a short `PointLight` whose intensity tweens from bright to 0 over 0.2 to 0.4 s;
- hitstop, `Shake` and sound from the gameplay code (z3d-aaa-design);
- for big impacts, the shockwave and flash screen effects below.

The starter `explosion` and `hit` presets are a base: `z3d fx copy explosion`, then reshape it.

## Aftermath

Embers drifting up (`gravity` slightly positive, `turbulence`), smoke thinning, a scorch mark
on the ground (a dark decal plate fading out over seconds with a tween on its material's
colour). Nothing disappears in one frame.

## Per kind of effect

- **Slash or swing:** a curved ribbon along the blade's path. Particles from the blade tip with
  a `[trail]`, or a curved mesh arc that scales and fades in 0.1 to 0.2 s. Sparks where it hits.
- **Projectile:** a bright core (mesh or particle), a `[trail]` behind it, a muzzle flash at
  the socket when fired, an impact at the end (a `[[sub]]` with `on = "collide"` for particle
  projectiles).
- **Beam:** a stretched `Cylinder` from socket to target with a bright core and a darker,
  wider outer shell; sparks at both ends; a flicker on its width (a tween with
  `TweenRepeat::PingPong`).
- **Explosion:** the impact layers at full size, with debris (mesh particles: `facing = "mesh"`)
  and a strong shockwave.
- **Shield or dome:** a curved shell mesh (a scaled `Sphere`, or half of one), transparent with
  a brighter rim; a ripple where it's hit (a ring mesh at the point, growing and fading); a
  glowing seam where it meets the ground.
- **Portal:** a ring of particles turning (`shape = "circle"`, `surface = true`, tangential
  speed from `[start]` and an attractor), a dark centre, things pulled in.
- **Boost or dash:** streaks (`facing = "velocity"`, long `stretch`) from the thrusters,
  speed lines, a field-of-view punch (z3d-aaa-design), a short stretch on the model.
- **Pickup:** a small burst in the pickup's colour, a pop on the model, a trail to the HUD
  counter.
- **Weather and ambience:** the `rain`, `snow`, `dust` presets with `gpu = true` for large areas;
  keep them out of the player's way.

## Screen effects driven by the game

Shockwaves and full-screen flashes are image effects in the look, whose values the game's code
changes every frame through `EffectValues`. They're not render settings: nothing saves them.

A shockwave (distorts the picture in a ring):

```wgsl
// assets/looks/fx/shockwave.wgsl
struct Params {
    center: vec2<f32>,  // = [0.5, 0.5]  Where it starts, 0 to 1 across and down the screen.
    radius: f32,        // = 0.0  How far it has spread, as a share of the screen's height.
    width: f32,         // = 0.06  How thick the ring is.
    strength: f32,      // = 0.0  How much it bends the picture (0: off).
}

fn effect(pixel: Pixel) -> vec4<f32> {
    if params.strength <= 0.0 {
        return color_at(pixel.uv);
    }
    let aspect = vec2<f32>(frame.size.x / frame.size.y, 1.0);
    let away = (pixel.uv - params.center) * aspect;
    let distance = length(away);
    let ring = 1.0 - smoothstep(0.0, params.width, abs(distance - params.radius));
    let direction = away / max(distance, 0.0001);
    let offset = direction / aspect * ring * params.strength * 0.03;
    return color_at(pixel.uv - offset);
}
```

A flash (the whole screen toward a colour):

```wgsl
// assets/looks/fx/flash.wgsl
struct Params {
    strength: f32,      // = 0.0  0: no flash, 1: all colour.
    color: vec3<f32>,   // = [1.0, 1.0, 1.0]  The flash's colour (sRGB).
}

fn effect(pixel: Pixel) -> vec4<f32> {
    let here = color_at(pixel.uv);
    return vec4<f32>(mix(here.rgb, to_linear(params.color), clamp(params.strength, 0.0, 1.0)), here.a);
}
```

In the look, after its other effects, and off on phones:

```toml
# assets/looks/arena.look.toml
base = "realistic"
effects = ["shockwave", "flash"]

[effect.shockwave]
shader = "looks/fx/shockwave.wgsl"

[effect.flash]
shader = "looks/fx/flash.wgsl"

[mobile]
effect.shockwave.enabled = false
```

Driven from code: start it where something exploded, then grow and fade it.

```rust
#[derive(Resource, Default)]
struct Shockwave {
    age: Option<f32>,
    at: Vec2,
}

fn start_shockwave(
    mut explosions: MessageReader<Exploded>,
    cameras: Query<(&Camera, &GlobalTransform), With<Camera3d>>,
    mut wave: ResMut<Shockwave>,
) {
    let Ok((camera, view)) = cameras.single() else { return };
    for explosion in explosions.read() {
        let (Ok(point), Some(size)) = (camera.world_to_viewport(view, explosion.at), camera.logical_viewport_size()) else { continue };
        *wave = Shockwave { age: Some(0.0), at: point / size };
    }
}

fn run_shockwave(clock: Res<FeelClock>, mut wave: ResMut<Shockwave>, mut values: ResMut<EffectValues>) {
    let Some(age) = wave.age else { return };
    let age = age + clock.delta_secs(); // keeps going through a hitstop
    let t = (age / 0.6).min(1.0);
    values.set("shockwave", "center", wave.at);
    values.set("shockwave", "radius", t * 0.7);
    values.set("shockwave", "strength", (1.0 - t).powi(2)); // 0 at the end
    values.set("flash", "strength", (0.8 - age * 8.0).max(0.0));
    wave.age = (t < 1.0).then_some(age);
}
```

- Screen effects run on `FeelClock` (the game's clock without its speed), so they keep moving
  through a hitstop; on `Res<Time>` a flash would freeze, full strength, for the whole stop.
- `EffectValues` takes numbers, `Vec2`, `Vec3`, `Vec4` and `Color`, by the effect's name in the
  look's `effects` and the value's name in its `Params`. A wrong name or size is left out with
  a warning in the log (checked once the look's file is read, so values set as the game
  starts don't warn).
- An effect with strength 0 still costs a full-screen pass: keep the list short and turn them
  off at `[mobile]` when the budget is tight.
- Values set from code last until set again (`values.clear("shockwave")` goes back to the
  look's). Reset them when the game restarts a level.
- Try values by hand first: `z3d render set effect.shockwave.strength 1.0`, then `z3d shot`,
  then `z3d render reset effect.shockwave.strength`.

## Colour

Three values per effect: a dark edge (it separates the effect from the background), a mid body,
a hot core (the only part that blooms). Threats and rewards differ by shape and motion, not
only colour; anything shown by colour alone needs a shape or motion too.
