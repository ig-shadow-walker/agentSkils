---
name: z3d-saves
description: Save games in z3d - marking entities with Saved, saving the game's own data with save_resource, save_game and load_game from code, slots, autosave, labels, playtime and old saves, and checking them with z3d save, z3d load, z3d saves and playtest save/load steps. Use for saving and loading progress, checkpoints, continue and load menus, or a save that doesn't bring something back.
---

# Saves

A save is a readable TOML file per slot ("1", "autosave", "chapter-2"). It holds the
components of every entity marked `Saved` (written as scene files write them), the game's own
resources registered with `save_resource`, and which saved scene entities were removed while
playing (a coin picked up). Loading puts all of that back on top of the running game.

## Files

- `src/lib.rs`: `.save_resource::<Progress>()`, systems calling `commands.save_game(slot)` and
  `commands.load_game(slot)`, and reading `MessageReader<SaveEvent>`.
- Scene files: `Saved` on the entities whose state should be kept.
- `z3d.toml`: `[saves]` with `autosave_minutes`.
- `.z3d/data/saves/<slot>.save` (and `<slot>.save.bak`, the one before) while the game runs
  under z3d. An exported game keeps saves in the player's data folder.

## How it works

- Saving writes, for each entity with `Saved`: all its own components, or only the ones
  `Saved.only` names, minus `Saved.skip`. What Bevy works out itself (`GlobalTransform`,
  `Children`, visibility), physics engines' internals and values with no written form (a mesh
  made in code) are left out.
- Scene entities are matched by their address (`scenes/main.bsn#Level/Player`) when loading.
  Saved entities spawned while playing (no scene address) are despawned on load and spawned again
  from the save, as entities without a parent.
- Loading sets each saved component on top of what's there: a field the save leaves out
  keeps its value, and a component or entity the game no longer has is skipped with a warning.
  Entities without `Saved` aren't touched.
- `save_game` and `load_game` happen when the system's commands are applied, later in the
  frame; a `SaveEvent` (`Saved`,
  `Loaded` with `warnings`, `Failed` with `error`) says how it went.
- `Res<Saves>` serves load menus: `slots()` (label, `saved_at`, `playtime`, `game_version`,
  newest first), `exists`, `delete`, `set_label`, `playtime`. `set_migration` changes saves
  from older game versions before they load.
- The game's version comes from `Z3dPlugins::new(...).version(env!("CARGO_PKG_VERSION"))`,
  which new games already have.
- `z3d docs saves` prints every type and function with its documentation.

## Doing common things

1. Keep an entity's state: add `Saved` in its scene file, or
   `Saved { only: ["Health", "Transform"] }` to keep just those.
   ```bsn
   #Player
   Transform::from_xyz(0.0, 1.0, 0.0)
   Health { current: 10.0, max: 10.0 }
   Saved
   ```
2. Keep the game's own data:
   ```rust
   #[derive(Resource, Reflect, Default)]
   #[reflect(Resource, Default)]
   struct Progress {
       level: u32,
       gold: u32,
   }

   // after .add_plugins(Z3dPlugins::new(...)):
   app.save_resource::<Progress>();
   ```
3. Save and load from a menu or checkpoint:
   ```rust
   fn checkpoint(mut commands: Commands, mut saves: ResMut<Saves>) {
       saves.set_label("The Caves");
       commands.save_game("1");
   }

   fn saved(mut events: MessageReader<SaveEvent>) {
       for event in events.read() {
           if let SaveEvent::Failed { slot, error } = event {
               warn!("slot {slot}: {error}");
           }
       }
   }
   ```
   `commands.load_game("1")` loads it; check `saves.exists("1")` first to grey out "Continue".
4. Pickups that stay picked up: give each coin `Saved` (or `Saved { only: ["Transform"] }`)
   and despawn it when collected. Without `Saved`, a removed coin comes back on load.
5. Something kept across every game, not one playthrough (a high score, unlocked levels):
   a saved resource in a slot of its own, loaded when the game starts.
   ```rust
   #[derive(Resource, Reflect, Default)]
   #[reflect(Resource, Default)]
   struct HighScore {
       best: u32,
   }

   fn load_best(saves: Res<Saves>, mut commands: Commands) {
       if saves.exists("best") {
           commands.load_game("best");
       }
   }

   fn beat_it(score: u32, best: &mut HighScore, commands: &mut Commands) {
       if score > best.best {
           best.best = score;
           commands.save_game("best");
       }
   }
   // app.save_resource::<HighScore>().add_systems(Startup, load_best);
   ```
   A slot holds everything saved (every `Saved` entity too), so keep such data to games
   without `Saved` entities, or load it before the level's entities exist.
6. Autosave every 5 minutes into the "autosave" slot:
   ```toml
   # z3d.toml
   [saves]
   autosave_minutes = 5.0
   ```

## Inspect and check

- `z3d save 1` saves the running game in slot 1 (default slot `quick`); `z3d load 1` loads it
  and lists what it skipped.
- `z3d saves` lists the slots and the playtime so far; `z3d saves show 1` prints the file,
  which shows exactly what was kept; `z3d saves delete 1`.
- Round-trip in a playtest: change something, save, change it again, load, expect the saved
  value (play the game with `press` steps instead of `set` to test real play):
  ```toml
  # playtests/save-load.toml
  description = "Loading puts the coin back where it was saved"

  [[steps]]
  set = { address = "Coin", target = "Transform.translation.x", value = "3.0" }

  [[steps]]
  save = "test"

  [[steps]]
  set = { address = "Coin", target = "Transform.translation.x", value = "9.0" }

  [[steps]]
  load = "test"

  [[steps]]
  wait = 1

  [[steps]]
  expect = "name:Coin && Transform.translation.x == 3.0"
  ```
  A `load` step passes with what it skipped listed as its detail; read it. A saved resource
  can't be queried: show it in a text and expect `Text.0 == "Score: 1"`, or check it in code.
- `z3d describe <address>` or `z3d query "<query>" --show Health.current` after `z3d load`.

## Pitfalls

- Only entities with `Saved` and resources given to `save_resource` are kept. Everything
  else stays as it is when loading, so a level's untouched parts keep their current state.
- Components need `#[derive(Reflect)]` and `#[reflect(Component)]` to be saved; resources need
  `#[reflect(Resource, Default)]`. Call `save_resource` after adding `Z3dPlugins`, or it warns
  and saves nothing.
- Renaming or moving an entity in its scene file changes its address: older saves can't
  find it and say so ("isn't in the game any more").
- Entities spawned in code lose what has no written form, such as meshes and materials made
  with `meshes.add(...)`, and come back without a parent. Save a marker component and its
  data (`Saved { only: ["Enemy", "Transform"] }`) and let a system add the mesh to entities
  that have the marker but no `Mesh3d`.
- Slot names are letters, digits, `-` and `_`.
- Saves under z3d live in `.z3d/data/saves` and outlast the game: a playtest that loads a slot
  it didn't save reads whatever an earlier run left there. Save in the same playtest.
- `save_game`/`load_game` are commands: the system that calls them still sees the old
  values. React to `SaveEvent::Loaded` instead.
- Autosave counts real time, not game time, and needs `autosave_minutes` above 0.
