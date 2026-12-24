---
name: z3d-code
description: Writing a z3d game's Rust code in src/lib.rs: Z3dPlugins and the prelude, systems, components that scene files can use (Reflect and #[reflect(Component, Default)]), spawning from code, Random, Tags, SceneEntity, reading z3d.toml settings, and what reloads without a rebuild. Use when adding gameplay, behaviour, rules, input handling, spawning or any Rust to a z3d game.
---

# z3d game code

A z3d game is a Bevy app. Scene files say what exists; Rust systems in `src/lib.rs` make it
behave. The engine is Bevy 0.20 plus z3d's plugins, so Bevy's API works as documented for
that version; `z3d_engine::prelude::*` brings in Bevy's prelude and z3d's everyday types.

## Files

- `src/lib.rs`: the game. `main` adds `Z3dPlugins` (in place of Bevy's `DefaultPlugins`) with
  `z3d.toml` compiled in, then the game's systems. Split it into modules as it grows.
- `src/main.rs`: calls `lib.rs`'s `main` on computers. Phones start the game through
  `#[z3d_engine::main]`, so keep that attribute and keep `main` in `lib.rs`.
- `Cargo.toml`: add crates under `[dependencies]` as usual; leave `z3d_engine` as z3d set it.

## How it works

```rust
use z3d_engine::prelude::*;

#[z3d_engine::main]
pub fn main() -> AppExit {
    App::new()
        .add_plugins(Z3dPlugins::new(include_str!("../z3d.toml")).version(env!("CARGO_PKG_VERSION")))
        .add_systems(Startup, spawn_coins)
        .add_systems(Update, (move_player, collect_coins))
        .run()
}

/// The player. Scene files write it `Player { speed: 4.0 }`.
#[derive(Component, Reflect, Default)]
#[reflect(Component, Default)]
struct Player {
    /// Metres per second.
    speed: f32,
}

#[derive(Component, Reflect, Default)]
#[reflect(Component, Default)]
struct Coin {
    points: u32,
}

/// The score, on a scene entity (`#Hud Score`), where z3d query and playtests can see it.
#[derive(Component, Reflect, Default)]
#[reflect(Component, Default)]
struct Score {
    points: u32,
}

fn move_player(time: Res<Time>, actions: Res<Actions>, mut players: Query<(&mut Transform, &Player)>) {
    let input = actions.axis("move");
    for (mut transform, player) in &mut players {
        transform.translation += Vec3::new(input.x, 0.0, -input.y) * player.speed * time.delta_secs();
    }
}

fn spawn_coins(mut commands: Commands, mut random: ResMut<Random>, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    let mesh = meshes.add(Sphere::new(0.2));
    let material = materials.add(Color::srgb(1.0, 0.8, 0.1));
    for i in 0..5 {
        commands.spawn((
            Name::new(format!("Coin{i}")),
            Tags::new(["pickup"]),
            Coin { points: 10 },
            Mesh3d(mesh.clone()),
            MeshMaterial3d(material.clone()),
            Transform::from_xyz(random.range(-4.0..4.0), 0.5, random.range(-4.0..4.0)),
        ));
    }
}

fn collect_coins(
    mut commands: Commands,
    mut score: Single<&mut Score>,
    players: Query<&Transform, With<Player>>,
    coins: Query<(Entity, &Transform, &Coin)>,
) {
    for player in &players {
        for (entity, transform, coin) in &coins {
            if player.translation.distance(transform.translation) < 0.6 {
                score.points += coin.points;
                commands.entity(entity).despawn();
            }
        }
    }
}
```

- A component scene files can use derives `Component`, `Reflect` and `Default`, and says
  `#[reflect(Component, Default)]`. It's registered by itself; nothing else is needed. Its
  fields must be reflectable: numbers, `bool`, `String`, `Vec3`, `Color`, `Entity`,
  `Option<...>`, `Vec<...>`, and your own types deriving `Reflect`. Enums work the same way
  (mark the default variant `#[default]`).
- Prelude types to know: `Actions` (the `[input]` actions: `pressed`, `just_pressed`,
  `axis`, `value`), `Random` (seeded random numbers: `range`, `chance`, `pick`, `shuffle`,
  `fork`), `Tags` (`Tags::new(["enemy"])`, `tags.has("enemy")`), `SceneEntity` (on every entity
  a scene file made: `address()`, `scene`, `prefab`), plus physics, audio, animation, saves and
  input types covered by their own skills. `z3d docs <topic>` prints any area's API, and
  `z3d docs engine` the whole list.
- `z3d.toml` isn't a resource. To read it in code, keep the plugins' settings:
  `let plugins = Z3dPlugins::new(include_str!("../z3d.toml"));` then `plugins.settings`
  (`start_scene`, `seed`, `app`, `window`, ...). z3d.toml refuses sections it doesn't know, so
  the game's own tuning values go in components on scene entities (changeable with `z3d set <address> <target> <value>`)
  or in your own resources.

## Doing common things

1. A new behaviour: add a component with the data, write it onto entities in a scene file,
   add a system that queries it. `z3d check`, then `z3d query <Component>` and `z3d shot`.
   A feature more than one place will use (an ability, health, doors) is a system with its own
   module, sandbox scene and playtest: see z3d-systems.
2. Spawn from code: give each entity a unique `Name` (and `Tags`), as above, so `z3d query <query>`,
   `z3d describe name:<Name>` and playtests find it. Entities without a name, tags or a scene
   file are invisible to queries unless `--all` is used.
3. Spawn a scene file from code with `ScenePatchInstance`. To place it, spawn a parent where
   you want it and put the scene under it (see Pitfalls for why):

   ```rust
   fn spawn_goblin(mut commands: Commands, assets: Res<AssetServer>) {
       commands.spawn((
           Name::new("GoblinSpot1"),
           Transform::from_xyz(2.0, 0.0, -3.0),
           Visibility::default(),
           children![ScenePatchInstance(assets.load("prefabs/goblin.bsn"))],
       ));
   }
   ```
4. Game state a test should check (score, health, level state): put it in a component on a
   named scene entity, not a resource. Queries and playtests read components only.
5. Ordering: when two systems touch the same data and the order matters, say so with
   `.chain()` or `.before(other)`. Gameplay that moves physics bodies runs in `FixedUpdate`.
6. A third-person camera that follows the player and moves in when a wall or roof is between
   them. Put the component below on the camera in the scene file, its `target` the player
   (`Some(#Player)`), `offset` behind and above (x 0, y 4, z 7) and `smoothing` about 8; run it
   with `.add_systems(PostUpdate, follow.before(TransformSystems::Propagate))`:
   ```rust
   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct FollowCamera {
       target: Option<Entity>,
       /// From the target to the camera, in world space.
       offset: Vec3,
       /// How quickly it catches up (higher is snappier).
       smoothing: f32,
   }

   fn follow(
       time: Res<Time>,
       physics: Physics,
       targets: Query<&GlobalTransform, Without<FollowCamera>>,
       mut cameras: Query<(&FollowCamera, &mut Transform)>,
   ) {
       for (follow, mut camera) in &mut cameras {
           let Some(target) = follow.target.and_then(|t| targets.get(t).ok()) else { continue };
           let focus = target.translation() + Vec3::Y;
           let Ok(direction) = Dir3::new(follow.offset) else { continue };
           // Something in the way: stop just in front of it.
           let filter = PhysicsFilter { exclude: follow.target.into_iter().collect(), ..default() };
           let reach = physics
               .cast_ray(focus, direction, follow.offset.length(), &filter)
               .map_or(follow.offset.length(), |hit| (hit.distance - 0.3).max(0.5));
           let goal = focus + *direction * reach;
           let t = 1.0 - (-follow.smoothing * time.delta_secs()).exp();
           camera.translation = camera.translation.lerp(goal, t);
           camera.look_at(focus, Vec3::Y);
       }
   }
   ```
   Walls and roofs need colliders for the ray to find them.

## Inspect and check

- `z3d check`: the code builds; compile errors come with file, line and the compiler's help.
- `z3d types <filter>`: the game's components with their fields, such as the crate's name
  (`z3d types my_game`) for your own. A component missing here lacks `#[reflect(Component)]`.
- `z3d query <query>` and `z3d describe <address>`: the values your systems produce.
- `z3d pause`, `z3d step <steps>`, `z3d press <input>`: drive time and input by hand, then
  `z3d shot`.
- `z3d docs <topic> <Item>`: one engine type or function with its doc comment.

## Pitfalls

- Bevy types outside the prelude are reached through `z3d_engine::bevy::`. `z3d types <name>`
  gives a type's full path, such as `bevy_light::NotShadowCaster`: in code that's
  `z3d_engine::bevy::light::NotShadowCaster` (the crate `bevy_light` is `bevy::light`).
- When your type shares its short name with one of Bevy's or z3d's (`MenuButton`), scene files
  and queries mean yours; the other is then written with its full path. Don't reuse the names
  of types your scenes use (`Visibility`, `Transform`, `Sprite`): theirs would need full paths.
- Code doesn't hot-reload. Scene files and assets do. After editing Rust, the next z3d command
  rebuilds and restarts a background game; a game opened with `z3d run` keeps the old code
  until you `z3d stop` and run it again. A restart loses the running game's state.
- A component written in a scene file whose struct you renamed or changed makes that file fail
  to load: `z3d check` names the file and line. Update the scenes when you change a type.
- A scene file's own components replace what code gave the same entity at spawn: a prefab
  that sets `Transform` ignores the `Transform` you spawned it with. Place it through a parent.
- When a scene file reloads, its entities are rebuilt and whatever your systems changed on
  them is lost. Components your code added to the scene's root entity survive.
- Use `Res<Time>` for game time: z3d pauses and steps it for tests. `Time<Real>`,
  `std::time::Instant` and other clocks break pausing and repeatable runs.
- Use `Random`, never `rand` or other generators, and don't let `std::collections::HashMap`
  iteration order decide anything; both differ between runs.
- Random numbers drawn in `Startup` come before a playtest's own seed is set, unless the
  game was started for it (`z3d playtest <file> --twice`). Set `seed` in z3d.toml so they
  always repeat.
- Several entities with the same `Name` (or the same scene file spawned several times) can't
  be reached by `name:` or their address: `z3d describe` lists their `entity:` ids. Name them
  apart when agents or playtests need to reach one.
  Name spawned entities uniquely (Coin0, Coin1, ...).
- A `Single` parameter skips the system unless exactly one entity matches; use `Query` when
  there may be none or several.
- `#[reflect(Component)]` without `Default`: scene files must write every field, and
  `z3d types` says "no default: give every field".
