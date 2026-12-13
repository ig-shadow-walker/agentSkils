# Physics: choosing the approach

Rendering and physics are separate. Physics runs at a fixed step (FixedUpdate, Time.fixedDeltaTime); transforms are
written from bodies afterwards, and interpolation smooths what the camera sees between steps. Pick the lowest rung of
this ladder that gives the game what it needs.

## The ladder

1. Authored contact — no physics engine. Arcade triggers, pickups, lanes, bullets, simple overlap tests,
   deterministic rails, endless runners, lane dodgers, transform-driven racers, sphere-and-box dogfights: anywhere
   authored feel matters more than simulation. Distance checks (Core/Pickup), Bounds.Intersects, or the query calls
   Physics.OverlapSphereNonAlloc, Physics.SphereCast and Physics.Raycast against colliders, from Update. Deterministic
   and easy to tune.
2. A kinematic character. CharacterController (Core/PlayerMotor) or a kinematic Rigidbody moved with MovePosition:
   capsule, no tumbling, motion you author, collisions resolved for you. The default for anything on legs — unless a
   ragdoll is actually wanted.
3. Unity's 3D physics (Rigidbody + colliders). The default for real simulation: mini golf, pool and snooker, pinball,
   marble racers, physics puzzles, moving platforms, ramps and slopes, rigid-body stacks, destructible props, fast
   bodies that need continuous collision detection, sensor-heavy games.
4. Specialised joints and vehicles. WheelCollider vehicles, ConfigurableJoint rigs, cloth: only when the game is
   about that behaviour. Arcade vehicles are usually better as kinematic control logic with collision response than
   as raw rigid-body simulation.
5. Another engine (the DOTS physics package and the like): only when the project already depends on it.
6. 2D physics (Rigidbody2D, Collider2D): 2D games only. It is a separate world; 2D and 3D colliders never touch.

Never collide against detailed visual meshes. Use primitive colliders, compounds of primitives on child objects,
convex MeshColliders (at most 255 triangles) for dynamic bodies, simplified non-convex MeshColliders for static level
geometry only, and explicit trigger volumes. Imported and generated models get their own collision proxies — a
generated model's mesh is far too dense to collide with.

## Setting it up

The fixed step. Time.fixedDeltaTime is 0.02 (50 Hz) by default; 1/60 (0.01667) gives smoother ball and vehicle games at
a little more cost. Time.maximumDeltaTime (default 0.333) caps how much time one frame may feed the simulation — it
is what keeps a frame spike or an Editor pause from spiralling into many catch-up steps; 0.1 is a sound value for
action games. Set both once (Project Settings › Time, or in a boot script) and say what they are.

Bodies and colliders. A dynamic body is a Rigidbody with mass, drag (linear damping) and angular drag set explicitly,
and a collider with a PhysicsMaterial for friction and bounciness. In Unity 6 the properties are linearVelocity,
linearDamping and angularDamping; before it they are velocity, drag and angularDrag — guard with
#if UNITY_6000_0_OR_NEWER when a script must work on both.

    var body = ball.AddComponent<Rigidbody>();
    body.mass = 0.17f;
    body.interpolation = RigidbodyInterpolation.Interpolate;       // smooth between fixed steps
    body.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic; // only where tunnelling is real
    var sphere = ball.AddComponent<SphereCollider>();
    sphere.material = ballMaterial;                                // friction 0.4, bounciness 0.6, set explicitly

One writer. A body's transform is written by physics. Move a dynamic body with forces, AddForce impulses and its
velocity, in FixedUpdate; move a kinematic one with MovePosition and MoveRotation in FixedUpdate. Never set
transform.position on a Rigidbody each frame — the mesh and the body then disagree, and contacts are missed.

Fast bodies need continuous collision detection explicitly: ContinuousDynamic on the fast body, Continuous on what it
must not pass through. It costs more, so use it only where tunnelling is real. Very fast projectiles are better as
rung 1: a SphereCast from the last position to the new one each frame.

Triggers are silent unless one side has a Rigidbody — this is the single most common trigger bug. A pickup, goal,
hole, portal, checkpoint or damage zone is a collider with Is Trigger on; OnTriggerEnter fires only if the trigger or
the thing entering it has a Rigidbody (a kinematic one is enough), both objects' layers collide in the Layer Collision
Matrix, and the receiving script is on the object with the Rigidbody or the trigger. A CharacterController counts as a
body for triggers.

Read input in Update, apply it in FixedUpdate. A jump read with a "pressed this frame" test inside FixedUpdate is
missed on frames that have no fixed step; store the intent in Update and use it in the next FixedUpdate.

## Architecture

- Physics ownership lives in one place per body: the script that owns the Rigidbody. Never in rendering or UI code.
- Entities hold their bodies and put them back on restart: position, rotation, velocities zeroed, Sleep() if they
  should rest. On a pooled object, do this in OnSpawned.
- Update order: input intents → fixed physics → game state and collisions → effects, camera and UI → render.
- Kinematic bodies for moving platforms and scripted obstacles, moved with MovePosition in FixedUpdate so they carry
  and push what stands on them. Triggers for pickups, goals, holes, portals, checkpoints, damage zones.
- Layers and the Layer Collision Matrix decide who can touch whom; set them on purpose (Player, Enemy, Projectile,
  Pickup, Level) instead of leaving everything on Default.
- A debug view for colliders, body counts and velocities: Gizmos in OnDrawGizmos, and the Physics Debugger window for
  the user (Window › Analysis › Physics Debugger).
- Let resting bodies sleep, and remove bodies that have left play, so stale simulation does not linger.

## Tuning

Tune in units that match the scene's scale (1 unit = 1 metre, gravity −9.81; arcade games often feel better at −20 to
−30 for characters), with named, serialized fields. Set friction, bounciness, damping, mass, and collision layers
explicitly.

- Balls, mini golf, pool, pinball: rolling friction and damping, bounciness, cushion bounce, hole capture (a trigger
  plus a speed limit), a maximum velocity.
- Arcade vehicles: kinematic control logic with collision response rather than raw rigid-body simulation.
- Character controllers: a capsule, no rotation from physics (CharacterController, or a Rigidbody with rotation
  frozen), authored movement — unless a ragdoll is actually wanted.

## Failure modes

Physics stepped with a variable delta (in Update) feels random. Mesh and body drift apart because the transform is
written in two places. Bodies survive a restart with their old velocity. Detailed imported meshes make collision slow
or wrong. Fast projectiles tunnel without continuous detection. Triggers fire nothing because neither side has a
Rigidbody, or the layers do not collide. Kinematic platforms move visually (transform.position) but not physically
(MovePosition). Colliders under a non-uniformly scaled parent come out skewed. A scale of 100 or 0.01 on an imported
model makes masses, speeds and gravity all feel wrong — fix the model's scale at import.

Report, when physics is in scope: the approach (which rung), body and collider counts, the fixed step, which bodies
use continuous detection, which colliders are triggers, and the collision layers.
