# Technical art

## Budgets

Measure frame times, not guesses. Open the game with `z3d run --release`, play to the busiest
moment, then `z3d render set target_fps max`, `z3d render set vsync false` and
`z3d profile --seconds 10`. It says what limits the frame rate: the GPU, the render thread (the
number of things drawn) or the game's own update.

Starting budgets for the worst moment of play; deliberate overruns get a written reason:

| | Desktop and high | Handheld | Mobile |
| --- | --- | --- | --- |
| Frame time, p95 | under 16.7 ms (60 fps) | under 16.7 ms | under 16.7 ms at the mobile level, or 33 ms where 30 fps is the goal |
| Shadowed point and spot lights | 2 to 4 | 1 to 2 | 0 to 1 |
| Shadow map size | 2048 to 4096 | 2048 | 1024 |
| Image effects in the look | 3 to 5 | 2 to 3 | 1 to 2 |
| Separate materials on screen | under about 60 | under 40 | under 30 |

Check the mobile level on a computer with `z3d render level mobile`; real phones are checked
by exporting (z3d-export).

Where to spend it: the number of separate things drawn costs the render thread, so share
meshes and materials for repeats; triangles near the camera go to silhouettes, with simpler
versions behind; separate materials grow cost faster than meshes; real shadows go to heroes
and the things that ground the scene.

Count what's in the scene with queries: `z3d query Mesh3d --json` (every mesh), and
`z3d query "PointLight"` for lights.

## Material roles

Name shared roles and reuse them for every mesh that plays the same part:

primary body · secondary body (panel contrast) · trim (rails, bevels, edges) · hazard (danger,
damage, warning stripes) · reward (collectibles) · shield and boost (status) · glass (cockpits,
lenses, visors) · signal (glowing strips, status lights) · ground contact (dark, matte) · decal
dark and decal light (panel lines, scratches, numbers).

The HUD's signal colours come from the same set.

Every `MeshMaterial3d(StandardMaterial { ... })` written in a scene file makes its own
material, so a prefab used 200 times makes 200. For repeated props, share one: give them a
component of your own naming the role, and have a system swap in the kit's shared handle.

```rust
#[derive(Component, Reflect, Default)]
#[reflect(Component, Default)]
pub struct KitMaterial(pub String);

#[derive(Resource)]
struct Kit(HashMap<String, Handle<StandardMaterial>>);

fn use_kit_materials(mut commands: Commands, kit: Res<Kit>, added: Query<(Entity, &KitMaterial), Added<KitMaterial>>) {
    for (entity, role) in &added {
        if let Some(material) = kit.0.get(&role.0) {
            commands.entity(entity).insert(MeshMaterial3d(material.clone()));
        }
    }
}
```

In the scene, the role in place of a material:

```bsn
#Rail
Mesh3d(Cuboid { half_size: Vec3 { x: 2.0, y: 0.05, z: 0.05 } })
KitMaterial("trim")
```

glTF models share the materials inside their file already.

`StandardMaterial` covers nearly everything: `base_color`, `perceptual_roughness`, `metallic`,
`emissive` (glow, above 1 for bloom), `clearcoat` for lacquered panels, `specular_transmission`
for glass. The look's surface lighting (`shading`) applies to all of them (z3d-render).

## Reuse

Many copies of the same mesh with the same material are cheap: windows, bolts, lane markers,
lights, debris, crowds. Different materials, or meshes that change every frame, lose the
saving. Colliders stay separate from repeated visual detail.

Simpler versions earn their place when something spans a large range of distances, when its
silhouette matters only up close, or when an imported model is heavier than its role needs.
Bevy's `VisibilityRange` switches between versions by distance; leave a gap so they don't pop,
and check it while the camera moves, not from a fixed view.

## Imported models

For every imported model (glTF, `.glb`): run `z3d model assets/models/<file>.glb` for its
size, meshes, materials, clips and skeleton. Then check scale (metres), pivot, which way is
forward and up, its bounds and its silhouette in play (`z3d shot`); give it a simple collider
of its own; cut excess materials and textures; check it under the game's lighting, not a
model viewer's.

## Surface detail

Systems beat one-off geometry: a shared trim texture for panel lines, markings, arrows and
numbers; thin plates slightly off the surface as decals (warning marks, faction symbols, lane
glyphs, scuffs); small shared noise and wear textures instead of unique large images. Detail
should say something about scale, purpose, faction, route or state.
