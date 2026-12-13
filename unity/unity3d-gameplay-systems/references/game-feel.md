# Game feel

Use this when the game works but does not feel good: the primary verb lands without weight, hits read as bookkeeping,
pickups vanish silently. Game feel is the layer of response, contact feedback and audio-visual sync that turns correct
mechanics into satisfying ones.

Game feel is state communication, not decoration. Apply it in this order; each layer rests on the one before:

1. Input latency. The primary verb gives a visible response within about 100 ms. Fix this first; no amount of juice
   hides a laggy control. Read input in Update (InputReader runs early in the frame), never only in FixedUpdate, and
   never gate the verb behind an animation finishing.
2. Response curves. Acceleration, easing and overshoot on the player's own motion.
3. Contact feedback. What happens at the moment of impact, pickup or score: flash, squash, hit-stop, shake.
4. Camera. Shake, kick and FOV punch that amplify contact without hiding the field of play.
5. Audio-visual sync. The sound fires on the same frame as the visual, with pitch and volume variance so repeats stay
   alive.

Readability rule: feedback must clarify the game's state, never obscure the next decision. If shake, flash or
hit-stop hides the thing the player must react to next, it is a bug, not polish. Scale every effect so the strongest
events (death, explosion) are unmistakable and the weakest (a pickup) stay subtle.

Everything below is in the templates: Feel/Feel.cs.txt (the one-line calls), Feel/FeelRunner.cs.txt (tweens, screen
flash, rumble), Feel/FeelCamera.cs.txt (shake, FOV punch), Feel/FeelDirector.cs.txt (the table), Core/TimeControl.cs.txt
(hit-stop). Two clocks run through all of it:

- Game time, Time.deltaTime and Time.time: gameplay. It crawls in a hit-stop and stops in a pause.
- Real time, Time.unscaledDeltaTime: camera, shake, tweens, HUD, audio. Feedback must stay live while the world is held.

## Tweens and easing

No tween library is needed. FeelRunner.Instance.Run(seconds, step, ease, done, owner) calls step with 0 → 1 through an
easing, on real time. Three curves cover 90% of feel work:

- Ease.InQuad: t². Starts slow. Wind-ups.
- Ease.OutCubic: 1 − (1 − t)³. Starts fast, settles. The default for almost everything.
- Ease.OutBack: overshoots past 1 near the end and returns (c1 = 1.70158). That overshoot is the bounce — use
  Mathf.LerpUnclamped with it, or the bounce is clipped off.

Pass the object being animated as the owner: its tweens are dropped if it is destroyed, and Feel.Stop(owner) drops
them before the object is reset.

## Trauma-based screen shake

Feel.Shake(amount) adds trauma (0–1, capped at 1); the shake is trauma², so small events barely move the camera and
big ones snap it hard. Trauma falls by 1.4 a second, always. At full shake the camera moves up to 0.55 m sideways and
up-down and rolls up to 5.7° (0.1 rad), with the noise driven from the shake's own accumulated time at 32 steps a
second — deterministic, no random numbers used up.

- Trauma per event: pickup 0.15, hit 0.4, explosion 0.7.
- The cap matters: stacked events must not fling the camera.
- The offset never piles up: FeelCamera puts it on late in LateUpdate, after the follow script, Cinemachine or an
  animation has placed the camera, and takes it off as soon as the camera has rendered
  (RenderPipelineManager.endCameraRendering on URP and HDRP, OnPostRender on the Built-in pipeline), so whatever
  places the camera still owns it.
- Never move a camera inside a render callback (beginCameraRendering, OnPreCull): Unity has laid out the frame's
  canvases by then, so a Screen Space - Camera HUD slides across the screen by the amount of the shake.
- 0.55 m suits a camera 10–15 m from the action. Scale maxOffset with the camera distance: about 0.15 for a close
  third-person camera, 0.05–0.1 for first person (where roll does most of the work).

## Hit-stop

A brief hold on heavy contact sells weight. Feel.Hitstop(seconds, scale) sets Time.timeScale to 0.05 for that long,
counted in real time, then puts it back; rendering never stops, so the frozen moment is visible.

- 60–90 ms at 0.05 on heavy hits only.
- Only TimeControl writes Time.timeScale. A second writer (a pause menu setting it to 0 and back to 1) will cut a
  hit-stop short or un-pause the game; route pause through TimeControl.Paused (GameFlow.Pause does).
- Physics follows game time: FixedUpdate simply runs less often during the hold. Do not change Time.fixedDeltaTime
  for a hit-stop.
- Anything that must keep moving through the hold (the hit flash, the camera, UI, an effect's impact frame) reads
  real time. Animators that must keep playing use Update Mode: Unscaled Time; particle systems that must, set
  main.useUnscaledTime.

## Squash and stretch

Feel.Squash(visual, squashY, seconds) deforms on Y and returns with Ease.OutBack. Volume is kept: when Y scales by s,
X and Z scale by 1/√s.

- About 1.15 (stretch) on a jump's take-off and 0.9 (squash) on landing, both returning over about 180 ms.
- Squash the mesh child, never the object that carries the collider or the CharacterController.

## Camera kick and FOV punch

Feel.FovPunch(degrees) adds to the field of view and decays toward 0 with a 200 ms time constant; the total is clamped
at 10°. +4 to +8° on a boost, a dash or a hit reads as acceleration or shock. With Cinemachine, drive the virtual
camera's lens FOV the same way instead, or use an impulse source for shake; FeelCamera works on a plain Camera.

## Impact flash

Feel.Flash(renderer or root object, colour, seconds) lights the thing that was hit and fades back over about 220 ms.
It works through a MaterialPropertyBlock on the base colour (_BaseColor on URP and HDRP Lit, _Color on Standard), so
the material asset and everything sharing it are untouched; if the material has emission enabled, the emission is
pulsed too (to 2.4× the colour).

For the biggest events (explosion, death), Feel.ScreenFlash(colour, seconds, peak) is a full-screen flash: alpha
0.8 → 0 over 90–120 ms. It is drawn with OnGUI, so it shows on screen but not in the agent's pictures of the Game view.

## Pickup pop

Collected things pop, rise and are gone rather than blinking out: Feel.PickupPop(visual, done) scales 1.6 → 1.0,
rises 1.2 m and shrinks away over 280 ms, then calls done to hide it. Punch the HUD counter on the same event: scale
1.2 → 1 over 120 ms, ease-out (the UI skill's HUD does this from GameFlow.ScoreChanged).

## Gamepad rumble

Feel.Rumble(seconds, strong, weak) drives the gamepad's motors through the Input System package and stops them when the
time is up (and when play stops). It does nothing on the old Input Manager, which has no rumble. Match rumble to the
hit: light (180 ms at 0.3) on pickups, heavy (250 ms at 0.9) on a death or an explosion.

## Audio coupling

Identical repeated samples feel cheap — the ear hears the exact repeat as artificial (the "machine-gun" effect). Vary
the pitch of each playback by ±6% and duck ambience and music while a hit-stop holds so the impact reads (0.6 while
TimeControl.InHitstop, 1 otherwise). FeelDirector does both for the sounds in its table, with pitch variance drawn
from a fork of the run's seeded generator so it repeats under test. A full audio system belongs to
unity3d-audio-generator; it listens to the same GameEvents.

## Effects coupling

This file owns kinesthetic timing and the weight of camera and input: hit-stop, trauma shake, FOV punch, squash and
stretch, rumble, audio ducking. Rich, layered 3D effects — anticipation anchored to a hand or muzzle, telegraph
geometry, 1–3 frame impact frames, shockwave refraction, soft particles, cooling aftermath — belong to
unity3d-aaa-vfx-builder, which listens to the events gameplay raises (Cast, Impact and what follows).

- Pair hit-stop (60–90 ms) with the effect's pre-impact hold, its 1–3 frame impact frame and its radial shockwave, so
  the freeze frames an unmistakable visual peak.
- Effects run on real time (or their own clock) during impact frames and shockwaves while the simulation crawls on
  game time.
- Strobing impact frames and heavy camera shake are gated behind Feel.ReducedMotion.

## Tuning table

Each event gets a whole feedback stack. Stronger events get more layers and bigger numbers. These are the
FeelDirector's defaults; change them in its Inspector while playing.

| Event | Feedback stack |
| --- | --- |
| Pickup | pickup pop + HUD counter punch + pitch-varied chime + 0.15 trauma |
| Player hit | hit-stop 70 ms + 0.4 trauma + impact flash + rumble (180 ms) + HUD pulse |
| Enemy killed | hit-stop 40 ms + 0.3 trauma + impact flash + pitch-varied boom |
| Boost / dash | FOV punch +6° + stretch (1.15) + whoosh + light rumble |
| Jump / land | stretch on take-off, squash (0.9) on landing + step sound + 0.2 trauma on landing |
| Explosion | hit-stop 90 ms + 0.7 trauma + white screen flash + FOV punch +8° + heavy rumble |

## Anti-patterns

- Constant camera shake, or shake with no decay: nauseating, and it hides the play field.
- Trauma added without the trauma² curve or the cap: small events feel violent, stacked events fling the camera.
- Hit-stop on every minor event: the game feels laggy instead of weighty. Keep it for heavy contact.
- Feedback that blocks or delays input: never gate the primary verb behind an animation finishing.
- Feedback tweens and the camera driven by game time: they freeze in the very hit-stop they are meant to sell.
  Time-based gameplay effects driven by the wall clock (DateTime, realtimeSinceStartup): they drift from the
  simulation and break on frame drops.
- A flash on a material whose shader has no base colour property, or an emission pulse on a material with emission
  off: nothing shows.
- UnityEngine.Random or System.Random in any gameplay or effect path: it breaks seeded runs, repeatable tests and
  comparable pictures.
- A second script writing Time.timeScale.

## Determinism

All randomness — pitch variance, spawn jitter, loot — goes through Rng.Game or a Fork of it, never UnityEngine.Random.
GameFlow.StartRun makes a fresh generator from GameFlow.seed, so a seed replays a run. Time-based effects (shake
noise, ambient motion) run from accumulated time, not the wall clock. Feel.ReducedMotion turns off shake, FOV punch
and the screen flash, for players who ask for it and for pictures that must match from run to run.
