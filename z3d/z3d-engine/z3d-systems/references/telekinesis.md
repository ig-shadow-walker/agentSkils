# Telekinesis: a complete system

A working system to copy the shape of: the caster lifts a Telekinetic body it looks at, holds it
in front of itself and throws it. It's built and proven in a z3d game exactly as written here
(its playtest passes twice). Each file below is the whole file.

## src/systems/mod.rs

```rust
//! The game's systems: self-contained features (telekinesis, health, doors, ...) built once
//! and used anywhere by adding their components. `systems.md` lists them.

pub mod telekinesis;

use z3d_engine::prelude::*;

/// Every system of the game, added once in `main`.
pub struct Systems;

impl Plugin for Systems {
    fn build(&self, app: &mut App) {
        app.add_plugins(telekinesis::TelekinesisPlugin);
    }
}
```

In `src/lib.rs`, beside the packs:

```rust
mod systems;
// in main, after Z3dPlugins:
//     .add_plugins(systems::Systems)
```

## src/systems/telekinesis.rs

```rust
//! Telekinesis: the caster lifts a `Telekinetic` body it looks at, holds it in front of
//! itself and throws it.
//!
//! - Use it: `TelekinesisCaster` on whoever casts (the player's camera: it aims where the
//!   camera looks), `Telekinetic` on any dynamic body (`RigidBody::Dynamic` with a collider).
//! - Input: the `grab` action lifts what's aimed at (or drops what's held), `throw` throws it.
//! - Tuning: the caster's fields (`z3d set <caster> TelekinesisCaster.throw_speed 25`).
//! - Announces: `TelekinesisEvent` (Grabbed, Dropped, Thrown) for other systems to react to.
//! - Its look: `prefabs/systems/telekinesis_glow.bsn`, put on what's held.
//! - Sandbox: `scenes/systems/telekinesis.bsn`; proof: `playtests/systems/telekinesis.toml`.

use z3d_engine::prelude::*;

pub struct TelekinesisPlugin;

impl Plugin for TelekinesisPlugin {
    fn build(&self, app: &mut App) {
        app.add_message::<TelekinesisEvent>()
            .add_systems(Update, (grab_or_drop, throw).chain())
            .add_systems(FixedUpdate, hold);
    }
}

/// Something telekinesis can lift. Scene files write it `Telekinetic` (or `Telekinetic { heft: 2.0 }`).
#[derive(Component, Reflect)]
#[reflect(Component, Default)]
pub struct Telekinetic {
    /// How hard it is to move: 1 follows and flies normally, 2 lags and flies half as fast,
    /// 0 can't be lifted.
    pub heft: f32,
}

impl Default for Telekinetic {
    fn default() -> Self {
        Telekinetic { heft: 1.0 }
    }
}

/// Whoever casts telekinesis: it aims along its forward direction (-Z).
#[derive(Component, Reflect)]
#[reflect(Component, Default)]
pub struct TelekinesisCaster {
    /// How far it reaches, in metres.
    pub reach: f32,
    /// How far in front of it the held thing floats.
    pub hold_distance: f32,
    /// How quickly the held thing catches up with where it should float.
    pub pull: f32,
    /// How fast a throw sends it, in metres a second (divided by its heft).
    pub throw_speed: f32,
    /// What it holds now.
    pub held: Option<Entity>,
}

impl Default for TelekinesisCaster {
    fn default() -> Self {
        TelekinesisCaster { reach: 12.0, hold_distance: 3.0, pull: 10.0, throw_speed: 18.0, held: None }
    }
}

/// On what's being held, naming who holds it (`z3d query Held` lists it).
#[derive(Component, Reflect)]
#[reflect(Component)]
pub struct Held {
    pub by: Entity,
}

/// The glow's entity, under what's held.
#[derive(Component)]
struct TelekinesisGlow;

/// What telekinesis did, for other systems (sound, damage, quests) to react to.
#[derive(Message, Clone, Debug, PartialEq)]
pub enum TelekinesisEvent {
    Grabbed { caster: Entity, object: Entity },
    Dropped { caster: Entity, object: Entity },
    Thrown { caster: Entity, object: Entity, velocity: Vec3 },
}

/// Lets go of `object`: no longer held, its glow gone.
fn release(commands: &mut Commands, object: Entity, glows: &Query<(Entity, &ChildOf), With<TelekinesisGlow>>) {
    if let Ok(mut entity) = commands.get_entity(object) {
        entity.remove::<Held>();
    }
    for (glow, parent) in glows {
        if parent.parent() == object {
            commands.entity(glow).despawn();
        }
    }
}

fn grab_or_drop(
    mut commands: Commands,
    actions: Res<Actions>,
    physics: Physics,
    assets: Res<AssetServer>,
    mut casters: Query<(Entity, &GlobalTransform, &mut TelekinesisCaster)>,
    liftable: Query<&Telekinetic>,
    glows: Query<(Entity, &ChildOf), With<TelekinesisGlow>>,
    mut events: MessageWriter<TelekinesisEvent>,
) {
    if !actions.just_pressed("grab") {
        return;
    }
    for (caster, at, mut telekinesis) in &mut casters {
        if let Some(object) = telekinesis.held.take() {
            release(&mut commands, object, &glows);
            events.write(TelekinesisEvent::Dropped { caster, object });
            continue;
        }
        let Some(hit) = physics.cast_ray(at.translation(), at.forward(), telekinesis.reach, &PhysicsFilter::excluding([caster])) else { continue };
        if liftable.get(hit.body).is_ok_and(|t| t.heft > 0.0) {
            telekinesis.held = Some(hit.body);
            commands
                .entity(hit.body)
                .insert(Held { by: caster })
                .with_child((TelekinesisGlow, ScenePatchInstance(assets.load("prefabs/systems/telekinesis_glow.bsn"))));
            events.write(TelekinesisEvent::Grabbed { caster, object: hit.body });
        }
    }
}

fn throw(
    mut commands: Commands,
    actions: Res<Actions>,
    mut casters: Query<(Entity, &GlobalTransform, &mut TelekinesisCaster)>,
    mut bodies: Query<(&mut LinearVelocity, &Telekinetic)>,
    glows: Query<(Entity, &ChildOf), With<TelekinesisGlow>>,
    mut events: MessageWriter<TelekinesisEvent>,
) {
    if !actions.just_pressed("throw") {
        return;
    }
    for (caster, at, mut telekinesis) in &mut casters {
        let Some(object) = telekinesis.held.take() else { continue };
        if let Ok((mut velocity, t)) = bodies.get_mut(object) {
            velocity.0 = at.forward() * telekinesis.throw_speed / t.heft.max(0.1);
            events.write(TelekinesisEvent::Thrown { caster, object, velocity: velocity.0 });
        }
        release(&mut commands, object, &glows);
    }
}

/// Floats what's held towards its place in front of the caster, every physics step.
fn hold(casters: Query<(&GlobalTransform, &TelekinesisCaster)>, mut bodies: Query<(&GlobalTransform, &mut LinearVelocity, &Telekinetic)>) {
    for (at, telekinesis) in &casters {
        let Some(object) = telekinesis.held else { continue };
        let Ok((body, mut velocity, t)) = bodies.get_mut(object) else { continue };
        let target = at.translation() + at.forward() * telekinesis.hold_distance;
        velocity.0 = (target - body.translation()) * telekinesis.pull / t.heft.max(0.1);
    }
}
```

## z3d.toml: its actions

```toml
# z3d.toml
[input.actions]
move = ["WASD", "Arrows", "gamepad:LeftStick"]
# Telekinesis (src/systems/telekinesis.rs).
grab = ["E", "mouse:Left", "gamepad:West"]
throw = ["Q", "mouse:Right", "gamepad:East"]
```

## assets/prefabs/systems/telekinesis_glow.bsn

```bsn
// Telekinesis's look on what's held: a cold glow underneath it, lighting the ground below
// (src/systems/telekinesis.rs puts it there).
PointLight { color: Color::srgb(0.45, 0.7, 1.0), intensity: 400000.0, range: 4.0, shadow_maps_enabled: false }
Transform::from_xyz(0.0, -0.6, 0.0)
```

## assets/scenes/systems/telekinesis.bsn

```bsn
// Telekinesis's sandbox: the system alone, to build and prove it (`z3d open
// scenes/systems/telekinesis.bsn`; playtests/systems/telekinesis.toml). A floor, a light, the
// caster (the camera, aiming at the crate) and things to lift: a crate, a heavy block and a
// boulder that can't be lifted.
#TelekinesisSandbox
Children [
    #Sun
    DirectionalLight { illuminance: 8000.0, shadow_maps_enabled: true }
    Transform::from_xyz(0.0, 10.0, 0.0).looking_at(Vec3::new(0.3, -1.0, -0.4), Vec3::Y)
    --
    #Sky
    SkyLight
    --
    #Floor
    Mesh3d(Plane3d { half_size: Vec2 { x: 20.0, y: 20.0 } })
    MeshMaterial3d(Color::srgb(0.25, 0.26, 0.29))
    Children [
        Collider::Cuboid { half_size: Vec3 { x: 20.0, y: 0.1, z: 20.0 } }
        Transform::from_xyz(0.0, -0.1, 0.0)
    ]
    --
    #Caster
    Camera3d
    TelekinesisCaster
    Transform::from_xyz(0.0, 1.6, 4.0).looking_at(Vec3::new(0.0, 0.4, 0.0), Vec3::Y)
    --
    #Crate
    Mesh3d(Cuboid { half_size: Vec3 { x: 0.4, y: 0.4, z: 0.4 } })
    MeshMaterial3d(Color::srgb(0.6, 0.45, 0.3))
    RigidBody::Dynamic
    Collider::Cuboid { half_size: Vec3 { x: 0.4, y: 0.4, z: 0.4 } }
    Telekinetic
    Transform::from_xyz(0.0, 0.4, 0.0)
    --
    #HeavyBlock
    Mesh3d(Cuboid { half_size: Vec3 { x: 0.5, y: 0.5, z: 0.5 } })
    MeshMaterial3d(Color::srgb(0.4, 0.4, 0.45))
    RigidBody::Dynamic
    Collider::Cuboid { half_size: Vec3 { x: 0.5, y: 0.5, z: 0.5 } }
    Telekinetic { heft: 3.0 }
    Transform::from_xyz(-2.5, 0.5, -1.0)
    --
    #Boulder
    Mesh3d(Sphere { radius: 0.6 })
    MeshMaterial3d(Color::srgb(0.35, 0.33, 0.3))
    RigidBody::Dynamic
    Collider::Sphere { radius: 0.6 }
    Transform::from_xyz(2.5, 0.6, -1.0)
]
```

## playtests/systems/telekinesis.toml

```toml
# playtests/systems/telekinesis.toml
description = "Telekinesis lifts the crate the caster looks at, holds it in front, and throws it far"
scene = "scenes/systems/telekinesis.bsn"

[[steps]]
seconds = 0.5

[[steps]]
expect = "name:Crate && Transform.translation.y < 0.5"
message = "the crate starts on the floor"

[[steps]]
press = "grab"

[[steps]]
seconds = 1.0

[[steps]]
expect = "name:Crate && Held && Transform.translation.y > 0.6 && Transform.translation.z > 0.8"
message = "the crate floats up towards the caster, held"

[[steps]]
shot = "telekinesis-held.png"

[[steps]]
expect_none = "name:HeavyBlock && Held"
message = "only what's aimed at is lifted"

[[steps]]
press = "throw"

[[steps]]
seconds = 0.6

[[steps]]
expect_none = "name:Crate && Held"
message = "the throw lets go"

[[steps]]
expect = "name:Crate && Transform.translation.z < -5.0"
message = "the crate flies away from the caster"
```

## Notes on the design

- The caster aims along its own forward direction, so on a camera it aims where the player
  looks, and on an enemy it aims where the enemy faces: the same system serves both.
- Holding writes the body's `LinearVelocity` every physics step (in `FixedUpdate`), so the held
  thing still collides with walls instead of passing through them.
- Held is a component, not a field in a hidden resource: playtests, `z3d query Held` and other
  systems can all see what's held.
- The glow is a prefab the system spawns as a child of what's held and removes on release:
  restyling telekinesis is editing one file.
- Every rule has a sandbox object: the crate (lifts), the heavy block (heft 3: slower), the
  boulder (no Telekinetic: never lifts).
