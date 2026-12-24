# Game feel

For when a game works but doesn't feel good: the main verb lands without weight, hits read as
bookkeeping, pickups vanish silently. Feel is the response layer (contact, camera, sound) that
turns correct mechanics into satisfying ones. It tells the player what happened; it isn't
decoration.

Work in this order; each layer needs the one before:

1. Response: the main verb shows a visible reaction within about 100 ms of the press. Fix this
   first; nothing hides a laggy control.
2. Motion curves: acceleration, easing and overshoot on the player's own movement.
3. Contact: what happens at the moment of a hit, pickup or score (flash, squash, hitstop,
   shake).
4. Camera: shake, kick and field-of-view punch that amplify contact without hiding the play.
5. Sound: on the same frame as the picture, with a little pitch and volume variety so repeats
   stay alive.

Feedback must make the game's state clearer, never hide the next decision. If shake, a flash
or hitstop hides what the player must react to next, it's a bug. Scale everything so the
biggest events (death, explosions) are unmistakable and the smallest (pickups) stay subtle.

## Trauma camera shake: `Shake`

Put `Shake` on the camera (in its scene file, or from code) and add trauma when something
happens. The camera shakes by trauma², so small hits barely move it and big ones jolt it;
trauma falls by `recovery` a second.

```bsn
#Camera
Camera3d
Transform::from_xyz(0.0, 6.0, 10.0).looking_at(Vec3::ZERO, Vec3::Y)
Shake { distance: 0.3, roll: 0.05 }
```

```rust
fn shake_on_hit(mut hits: MessageReader<PlayerHit>, mut cameras: Query<&mut Shake>) {
    for hit in hits.read() {
        for mut shake in &mut cameras {
            shake.add(if hit.heavy { 0.6 } else { 0.3 });
        }
    }
}
```

- `Shake.distance` is in world units: 0.2 to 0.5 for a 3D camera, 8 to 20 for a 2D camera
  (pixels). `Shake.roll` is radians. `Shake.speed` is wobbles a second.
- The shake is taken off before the game's systems run, so camera-follow code sees and moves
  the real camera.
- `Shake.strength` is the players' "less motion" setting: 0 turns shaking off. Offer it.
- Shake runs on the game's clock without its speed: it keeps going through a hitstop, stops
  while the game is paused, and repeats exactly under `z3d pause` and playtests.
- `z3d docs feel Shake` lists every field.

## Hitstop: `Hitstop`

A brief stop of the game's clock on heavy contact sells weight.

```rust
fn hitstop_on_hit(mut hits: MessageReader<PlayerHit>, mut hitstop: ResMut<Hitstop>) {
    for hit in hits.read() {
        hitstop.start(if hit.heavy { 0.09 } else { 0.05 });
    }
}
```

- Everything on the game's clock stops: movement, physics, animation, particles. The picture,
  input, shake and sound go on.
- `hitstop.start_slow(0.3, 0.2)` slows to a fifth instead of stopping (a near miss, a final
  blow). Overlapping hitstops last until the longest ends; a speed the game set itself (slow
  motion) comes back afterwards.
- Reserve it for heavy contact. On every small event the game feels laggy, not weighty.
- In a playtest, a hitstop holds the game's time: a `wait` that spans one advances less.
- Feedback that should keep moving through a hitstop (a flash fading, a field-of-view punch,
  a HUD pulse) runs on `FeelClock` (`clock.delta_secs()`), the game's clock without its speed.
  On `Res<Time>` it would freeze with everything else.
- So in a playtest, steps during a hitstop move `FeelClock` but not the game: shake and
  flashes settle further than the game's time suggests. Check them with loose bounds.

## Squash and stretch

Deform on landing or take-off, then come back with an overshoot. Keep the volume: when one
axis scales by s, scale the other two by 1/√s. A tween there and back does it:

```rust
fn squash_on_land(mut commands: Commands, mut landed: MessageReader<Landed>) {
    for landed in landed.read() {
        let s: f32 = 0.85;
        let side = 1.0 / s.sqrt();
        commands.entity(landed.entity).insert(Tween {
            ease: EaseFunction::QuadraticOut,
            repeat: TweenRepeat::PingPong,
            times: 2, // there (one way) and back (the other)
            ..Tween::new("Transform.scale", TweenValue::Vec3(Vec3::new(side, s, side)), 0.09)
        });
    }
}
```

About 1.15 stretch on take-off and 0.85 to 0.9 squash on landing, back within about 0.2 s.
Squash the visual child, not the entity with the collider, so physics isn't affected.

## Field-of-view punch

An extra few degrees of field of view reads as speed or shock. Add to it, decay it toward 0
with a time constant of about 0.2 s, and set the camera's `Projection` every frame:

```rust
#[derive(Resource, Default)]
struct FovPunch(f32); // extra degrees

fn apply_fov_punch(clock: Res<FeelClock>, mut punch: ResMut<FovPunch>, mut cameras: Query<&mut Projection, With<Camera3d>>) {
    punch.0 *= (-clock.delta_secs() / 0.2).exp();
    for mut projection in &mut cameras {
        if let Projection::Perspective(perspective) = projection.as_mut() {
            perspective.fov = (50.0 + punch.0).to_radians();
        }
    }
}
```

+4 to +8 degrees on a boost, dash or hit; cap the total at about 10.

## Hit flash

Make the hit thing flash: raise its material's emissive colour and bring it back. With one
material per thing that can be hit (clone it when spawning), a tween on a `Color` field does
it, or set it from code over a few frames. A material with black emissive and a hit flash
that only scales emissive shows nothing: set the colour itself.

For big events, flash the whole screen: an image effect in the look (see z3d-aaa-vfx, "Screen
effects driven by the game") whose strength code sets through `EffectValues`, from 0.8 down to
0 over about 0.1 s.

## Pickups

Collected things pop, rise and fade rather than blink out: scale up to about 1.6 and back,
rise a little, fade over about 0.3 s (tweens, then `TweenEnd::Despawn`), with a small burst
(`BurstParticles`) and a punch on the HUD counter (a scale tween on its node).

## Rumble

Gamepads rumble with Bevy's `GamepadRumbleRequest` (z3d plays it on every controller it
reads); trigger rumble on Xbox controllers with `TriggerRumble` (z3d-input). Light and short
(0.18 s, weak) on pickups, heavy (0.25 s, strong) on death or explosions. Offer a setting to
turn it off.

## Sound

The same sample every time sounds cheap. Vary pitch by about ±6% and volume a little on every
play, with numbers from `Random` so playtests repeat. Duck music and ambience during a hitstop
or a big hit so the impact reads (z3d-audio's mixer buses and ducking).

No sound files to use? Keep the hooks anyway: the events that should play sounds, with a
note in `design/progress.md` of every sound the game needs (z3d-audio plays them once they
exist), and say in the report that the sound layer is missing.

## What each event gets

Bigger events get more layers and bigger values:

| Event | Feedback |
| --- | --- |
| Pickup | pop, HUD counter punch, pitch-varied chime; at most 0.2 trauma (barely visible: pickups stay subtle) |
| Player hit | 0.07 s hitstop, 0.4 trauma, hit flash, rumble 0.18 s, HUD pulse |
| Enemy killed | 0.04 s hitstop, 0.3 trauma, hit flash, pitch-varied boom |
| Boost or dash | FOV punch +6°, stretch 1.15, whoosh, light rumble |
| Jump and land | stretch on take-off, squash 0.9 on landing, step sound, 0.2 trauma on a hard landing |
| Explosion | 0.09 s hitstop, 0.7 trauma, screen flash, FOV punch +8°, heavy rumble |

## Mistakes

- Constant shake, or shake that never settles: sickening, and it hides the play.
- Trauma added without the square, or without the cap: small events feel violent and stacked
  ones fling the camera (`Shake` does both for you).
- Hitstop on every small event.
- Feedback that blocks or delays input: never make the main verb wait for an animation.
- Effects timed by the wall clock: they drift from the game and don't repeat in playtests. Use
  `Res<Time>` (the game's clock) for gameplay, and `FeelClock` for feedback that must keep
  moving through a hitstop.
- Random numbers from anything but `Random`: playtests and pictures stop repeating.

## Checking it

Feel is checked by playing and by motion, not by one picture:

- A playtest that presses the verb and checks the reaction within a few steps (`press`, then
  `wait = 6`, then `expect`).
- A short sequence of pictures through the event: `z3d pause`, `z3d press Space`, then
  `z3d step 2` and `z3d shot -o design/shots/hit-01.png`, repeated (z3d-aaa-qa). Look at
  them in order: anticipation, contact, recovery.
- Then `z3d run` and play it.
