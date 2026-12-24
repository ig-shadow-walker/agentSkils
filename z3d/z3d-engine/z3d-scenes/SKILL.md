---
name: z3d-scenes
description: Writing and changing z3d scene files (.bsn): entities, components, children, prefabs and includes, names and addresses, tags, entity references; finding entities with queries and changing them with z3d describe, query, set, spawn, remove, undo and reload. Use when building a level, placing or editing objects, making a prefab, or looking up what is in the running game.
---

# z3d scenes

What's in a z3d game's world is written in scene files: `.bsn` files under `assets/`, in the
syntax of Bevy's `bsn!` macro, limited to data. The game spawns `start_scene` from z3d.toml,
and reloads a scene file whenever it changes. Behaviour lives in Rust (see z3d-code); scenes
say which entities exist and what components they have.

## Files

- `assets/scenes/*.bsn`: levels and menus. `assets/scenes/main.bsn` is the usual start scene.
- `assets/prefabs/*.bsn` (any folder works): pieces included by scenes.
- `.z3d/history.json`: the changes made with `z3d set <address> <target> <value>`, `z3d spawn <parent> <entity>` and `z3d remove <address>`, for
  `z3d undo` and `z3d redo`.

## How it works

One file describes one entity: a list of components, then `Children [ ... ]` with more
entities separated by `--`. `#Name` names an entity (Bevy's `Name`). `//` and `/* */` are
comments.

```bsn
// assets/prefabs/goblin.bsn: one goblin, included by levels.
#Goblin
Tags(["enemy"])
Mesh3d(Capsule3d { radius: 0.3, half_length: 0.5 })
MeshMaterial3d(StandardMaterial { base_color: Color::srgb(0.3, 0.6, 0.2), perceptual_roughness: 0.8 })
Transform::from_xyz(0.0, 0.8, 0.0)
Children [
    #Hat
    Mesh3d(Cone { radius: 0.3, height: 0.4 })
    MeshMaterial3d(Color::srgb(0.6, 0.1, 0.1))
    Transform::from_xyz(0.0, 0.9, 0.0)
]
```

```bsn
// assets/scenes/level.bsn
#Level
Children [
    #Ground
    Mesh3d(Plane3d { half_size: Vec2 { x: 10.0, y: 10.0 } })
    MeshMaterial3d(Color::srgb(0.3, 0.3, 0.35))
    --
    #Enemies
    Transform
    Visibility
    Children [
        #Boss
        :"prefabs/goblin.bsn"
        Transform { translation: Vec3 { x: 2.0, z: -3.0 }, scale: Vec3::splat(1.5) }
        Tags(["boss"])
        --
        :"prefabs/goblin.bsn"
        Transform::from_xyz(-2.0, 0.8, -3.0)
    ]
    --
    #Lamp
    PointLight { intensity: 2000000.0, shadow_maps_enabled: true }
    Transform::from_xyz(4.0, 8.0, 4.0)
    --
    #Camera
    Camera3d
    Transform::from_xyz(0.0, 6.0, 10.0).looking_at(Vec3::ZERO, Vec3::Y)
]
```

The rules:

- `PointLight { intensity: 1000.0 }` and `Restitution(0.6)` change only the fields listed, on top of the default or of
  what an include or an earlier line set. Nested `Vec3 { y: 5.0 }` keeps x and z.
- A constructor, constant or enum variant (`Transform::from_xyz(...)`, `Vec3::ZERO`,
  `Visibility::Hidden`) replaces the whole value. A bare `Transform` adds the default.
- Scene files can't run code: no arithmetic, `{ }` blocks, closures or field reads. Only these
  calls work: `Vec2`/`Vec3`/`Vec4::new`, `splat` and constants like `Vec3::ZERO`, `Vec3::Y`;
  `Quat::from_rotation_x/y/z` and `from_axis_angle` (radians), `Quat::IDENTITY`;
  `Transform::from_xyz`, `from_translation`, `from_rotation`, `from_scale`, `IDENTITY`, then
  `.looking_at`, `.looking_to`, `.with_translation`, `.with_rotation`, `.with_scale`;
  `Color::srgb`, `srgba`, `srgb_u8`, `linear_rgb`, `hsl`, `WHITE`, `BLACK`, `NONE`; and `px`,
  `percent`, `vw`, `vh` for UI sizes.
- Meshes and materials can be made in place: `Mesh3d(Sphere { radius: 0.5 })` with Bevy's
  shapes (Cuboid, Sphere, Plane3d, Cylinder, Capsule3d, Cone, Torus, Circle, Rectangle, ...),
  `MeshMaterial3d(Color::srgb(...))` or `MeshMaterial3d(StandardMaterial { ... })`, and
  `Mesh2d` with `MeshMaterial2d` in 2D. A field holding an asset takes a path in quotes,
  relative to `assets/`: `WorldAssetRoot("models/ship.glb#Scene0")` places a glTF model,
  `Sprite { image: "sprites/hero.png" }` an image.
- Material textures: `base_color_texture` and `emissive_texture` read as colour;
  `normal_map_texture` (OpenGL, +Y up), `metallic_roughness_texture` (roughness green, metallic
  blue), `occlusion_texture` (red) and `depth_map` read as numbers, and a mesh drawn with a normal
  map gets tangents. A picture packing several maps takes a channel list after `#`:
  `metallic_roughness_texture: Some("textures/rock_nrm_rgh.png#roughness=a")` reads roughness
  from the alpha (Terrain3D's `_nrm_rgh`; the same picture also works as the normal map), and
  `#occlusion=r,roughness=g,metallic=b` reads an ORM picture. Left-out maps are white, so the
  material's own `perceptual_roughness` and `metallic` multiply as usual. Game code does the same
  with `z3d_engine::render::textures::Textures::load`.
- `:"prefabs/goblin.bsn"` includes another file as the base for this entity, wherever it's
  written; this entity's own lines change it. Its children come along. Tags add up.
- `#Boss` used as a value refers to that entity of the same scene: `to: Some(#Boss)` for an
  `Option<Entity>` field. When a name repeats, write its path: `#Level/Left/Door`.
- Addresses name entities in commands: the scene file and the path of names below its root,
  `scenes/level.bsn#Enemies/Boss` (the root's own name isn't part of it). An unnamed entity,
  or one sharing its name with a sibling, is its position from 0: `scenes/level.bsn#Enemies/1`.
  Short forms: `Enemies/Boss` when only one scene has it, or the end of one entity's path
  (`Menu/Start` for `Ui/Menu/Start`, an entity in a prefab the scene includes as `#Ui`),
  `name:Boss`, `entity:12v1`.

## Doing common things

1. Add an object: write it into the file under the right parent, or
   `z3d spawn <parent> "#Coin Transform::from_xyz(1.0, 0.5, 0.0) Tags([\"pickup\"])"`.
   Then `z3d check` and `z3d shot`.
2. Change a value: `z3d set Boss Transform.translation.y 2.0` or a whole component,
   `z3d set Boss "Transform::from_xyz(2.0, 0.0, -3.0)"`. Missing fields and components are
   added. `--dry-run` shows the diff only.
3. Try values without touching the file: `z3d set --live <address> <target> <value>`, look
   with `z3d shot`, then run the same command without `--live` to keep it, or `z3d reload`
   to drop it.
4. Remove: `z3d remove <address> <Component>` for one component, `z3d remove <address>` for
   the entity and its children. `z3d undo` puts back the last change; `z3d redo` again.
5. Make a prefab: move an entity's lines into `assets/prefabs/<name>.bsn` and put
   `:"prefabs/<name>.bsn"` where it was, then add per-copy lines (place, tags) after it.
6. Find things: `z3d query "tag:enemy && Transform.translation.y < 0.0" --show Transform.translation`.

## Inspect and check

- `z3d describe <address>`: the entity's components written as BSN (copy them into a file),
  where it's written (file and line), prefab, tags, parent and children. `--all` adds what
  Bevy computes (`GlobalTransform`, visibility) and the physics engine's own components.
- `z3d query <query>`: addresses of matching entities. `PointLight` (has it),
  `PointLight.intensity > 1000.0` (`== != < <= > >=` on numbers, text, `true`/`false`, enum
  variants), `Health.current < Health.max` (two fields of the same entity), `Visibility::Hidden`,
  `tag:enemy`, `prefab:goblin`, `name:Gob*`, `in:Enemies` (under it), joined with `&&`, `||`,
  `!` and parentheses. `--show <COMPONENT.FIELD>` prints values; `--all` includes Bevy's own
  entities.
- `z3d types <filter>`: every component the game knows, with its fields; "no default: give
  every field" marks ones a file must write in full.
- `z3d check`: every scene file loads, with line and column for each problem, and every
  asset file named exists. `z3d docs scene` prints the scene API.
- `z3d shot`: look at the result.

## Pitfalls

- A whole file is one entity: `--` at the top level is refused. Put several in `Children`.
- `z3d set <address> <target> <value>`, `z3d spawn <parent> <entity>` and `z3d remove <address>` find the entity in its file by its `#Name`, or
  by its position among its siblings when it has none there (`Level/2`, as `z3d query`
  prints it). Siblings sharing a `#Name` can't be told apart: rename one first.
- `z3d set <address> Transform.translation.y 2.0` needs the component written with named
  fields (`Transform { ... }`). When the file has `Transform::from_xyz(...)`, set the whole
  component: `z3d set <address> "Transform::from_xyz(0.0, 2.0, 0.0)"`.
- An entity with children but no mesh needs `Transform` and `Visibility` (bare names add the
  defaults), or its children aren't placed and shown.
- `z3d set <address> <target> <value>` on a prefab's own part (its children, or what the prefab file sets) edits the
  prefab file, so every copy changes; z3d says how many use it. To change one copy, write the
  value after the include in the scene, on the entity that includes it.
- When a file reloads, the entities it made are spawned again (new `entity:` ids), and
  changes the game's code made to them are lost; components code added to the scene's root
  stay. `z3d set --live <address> <target> <value>` changes are dropped by any reload of that scene, including a playtest
  starting.
- "wasn't made by a scene file": the entity was spawned by code; change the code.
- A component a file can use derives `Reflect` and has `#[reflect(Component)]`; without
  `#[reflect(Default)]` every field must be written. "there's no component or type called"
  comes with "did you mean"; `z3d types <filter>` shows the real names and fields.
- When two types share a short name, z3d's own wins (`RigidBody`); for others, write the full
  path the error lists.
- Whole numbers work for float fields (`2` for `2.0`), not the reverse. Rotations are in
  radians. A queried `Vec3` or `Transform` can't be compared whole: compare a field,
  `Transform.translation.y > 1.0`.
- A scene file spawned several times by code gives every copy the same address (the file's),
  and `z3d describe <address>` refuses it as ambiguous. Have the code spawn each copy under a uniquely
  named parent and reach it with `in:` (`z3d query "in:name:GoblinSpot1"`), or use the
  `entity` ids from `z3d query <query> --json`.
- Only `Children [ ... ]` can list entities; `@scene()`, `~templates`, `on(...)` and `..` are
  Rust-only and refused with an explanation.
