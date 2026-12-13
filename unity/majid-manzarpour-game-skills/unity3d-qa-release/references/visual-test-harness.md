# Visual test harness

A visual baseline is worth adding when the visual state is valuable enough to protect and deterministic enough to
compare. It is not for every prototype.

**Add or extend one** when the user asked for premium, AAA, showcase or release-ready quality; when HUD or responsive
text fit has regressed before; when imported or generated assets must be proven visible in the game; when a signature
scene is worth protecting; or when every release needs active-play evidence on desktop and phone shapes. For a narrow
fix, protect the affected state. Do not re-run unrelated release coverage just because the existing game is premium.

**Defer it** for exploratory prototypes, for intentionally random scenes that cannot be seeded quickly, and for
pictures dominated by particles or noise, where ignoring the noisy part would hide the very thing being asserted. If
the only question is "is the screen blank", the smoke test already answers it. Say which way you went and why.

## States worth capturing

Two to five high-value states:

- `active-play` on desktop: player, objective, threat, reward and HUD all visible.
- `active-play` on mobile: the same under a phone shape with the touch controls.
- `paused` or settings: layout, safe areas, text fit.
- `lost` or retry.
- `hero-asset`: an imported or generated asset in real lighting at its real camera distance.

A title-only picture is useful only when the title or menu is what changed.

## The determinism contract

The game implements `IQaHooks` (see `evidence-manifest.md`) and routes all gameplay randomness through one seeded
generator. Keep the hooks real as the game changes: a missing hook object fails the run loudly on purpose, because
silent do-nothing hooks picture a live, animating scene and then every rerun differs.

Before a baseline picture the run follows this order: time running, seed, apply and await the state, hold it, then
steady the frame — particles and noise from a fixed seed, camera shake, hit-stop and time-driven post effects off
(`SetReducedMotion(true)`), debug overlays hidden (`HideDebugUi(true)`), a few rendered frames. These hooks have to
work while time is stopped, without a gameplay tick. In Unity that means:

- particle systems that matter to the picture have Auto Random Seed off and a fixed seed;
- anything animated on unscaled time (UI tweens, a pulsing prompt) is snapped to its rest pose by reduced motion;
- a shader animated on `_Time` holds still with the capture, because `_Time` follows scaled time; one fed from
  unscaled time keeps moving and has to be stopped by reduced motion;
- text has finished laying out (a frame after the HUD is updated).

Use the same screen shapes every time. Leave a moving HUD element (a clock, a score ticker) out of what you compare
only where it is not part of the acceptance criteria.

## What a baseline is here

Unity gives this workflow no pixel-by-pixel comparison of two pictures, and the agent cannot keep image files as
baselines. Be plain about that with the user. Three things stand in for it, and together they catch what a baseline is
for: a layout that broke, an asset that vanished, lighting that changed.

1. **A fingerprint per capture.** The evidence run logs a `signature` for every capture: a 4 x 4 grid of mean colours
   of the camera's render, 16 hex colours. Once a state looks right, copy its signature into that capture's
   `baseline` in the manifest. From then on the run counts the cells that differ by more than `baselineTolerance`
   (24 of 255) in any channel and fails the capture when more than `baselineCellsAllowed` (3 of 16) changed. Keep the
   allowance low — 0 or 1 — for stable menu and paused states, 2 or 3 where antialiasing, post-processing and
   lighting vary a little between runs, and never so high that a real layout or asset failure slips through. It is
   coarse on purpose, and it is the world only: an overlay HUD is not in the camera's render, so a HUD regression
   does not move it.
2. **A written baseline.** `Assets/QA/visual-baseline.md` holds, for each state and shape, what the accepted picture
   showed: what is where, the HUD items and their text, the dominant colours, the frame numbers. Each later run's
   named picture is compared with that description by eye. This is the part that covers the HUD and the part that
   depends on actually looking.
3. **Declared viewpoints.** A state such as `hero-asset` places the game camera at a fixed, named Transform and waits
   for the asset, so the same view is pictured every time.

Change a baseline only when the change in the picture is intended. Record the new signature, rewrite that state's
description, and say in the report that the baseline moved and why.

## Asset visibility

For a generated or imported asset: assert it is in the scene (`find_gameobjects`, `inspect_gameobject`) and declare its
file under `artifacts` in the manifest; picture it in active gameplay rather than a showroom; and check its scale,
orientation, bounds, how readable its materials are, and its collision proxy. Keys and temporary service addresses
stay out of the project.

## Motion evidence

For substantial animated gameplay, rig or clip changes, record a short stretch of the game running, not paused, at the
real gameplay camera. `templates/Testing/MotionRun.cs.txt` does it: up to four named pictures spread over the run,
and a measurement of every frame in between. Cover at least one whole cycle of the motion, a locomotion start and
stop, clip crossfades, and attack, impact and recovery when there is combat. Do not use the held, reduced-motion
capture of the evidence run for this pass.

Drive the motion through real input (`holdMove`, `releaseAt`, `tapAtStart`), or through the `begin` event wired to the
game's own method — test active movement and interruption, not only a forced pose. Look in the pictures and the
numbers for:

- a frozen rig (`rigDegrees` near 0, `FAIL: the rig is not frozen`; the biggest single frame is left out of that
  number, so one jump into a held pose does not count as motion);
- limbs that collapse or stretch (`worstScaleFactor`);
- feet sliding against the ground travelled (`footSlide` and its ratio, humanoid rigs only, a rough number);
- root motion applied twice (`applyRootMotion` on while a script also moves the character: `travelled` is about
  double what the clip should cover);
- transitions that snap (`worstStep`, `FAIL: the root does not snap`; a frame longer than 0.05 s is allowed more
  in proportion, so a slow Editor does not read as a teleport) and attacks that loop;
- hit and contact events that disagree with the visible motion.

Note the clip names, state changes, transitions and times from the INFO line beside the defects you saw. A game made
of rigid bodies with no skeleton gets a check of its actual physics motion (the root's travel and snapping), not an
invented skeleton audit.

For a signature multi-phase effect made with `unity3d-aaa-vfx-builder`, record an unpaused cast the same way, with
`pictureTimes` on its beats, and check: anticipation, impact and aftermath each read; bloom is restrained (no
full-screen blowout, no black frames from broken HDR values); contacts with floor and walls are soft and clean; and
with reduced motion on, the impact frame is suppressed.

List motion files, when there are any, under `artifacts` in the manifest. A file that exists does not establish good
motion. Keep the visual decision, the states covered, the baselines, the thresholds, what was left out of comparison,
the motion findings and the risks of flakiness in `Assets/QA/final-evidence.md`.
