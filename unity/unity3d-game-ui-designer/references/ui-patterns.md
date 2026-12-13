# Game UI patterns

Build the game's interface, not a dashboard.

Contents: hierarchy and states · HUD composition · menus and overlays · touch controls · sizes that hold on
every screen · style and cohesion · generated 2D art · state wiring · controller and keyboard focus · contrast
over a 3D scene · uGUI traps · the numbers · what your pictures show · the templates · recurring failures.

## Hierarchy and states

Order: survival and status → objective and progress → immediate feedback → flavour. Reach for meters, icons,
reticles, badges, alert strips, cooldown rings, inventory slots, minimaps, labels in the world and compact clusters
before generic stat cards. The UI stays outside the play path and clear of threats, pickups, the player and the next
decision, and it carries the world's art direction through material cues, colour roles, icon shapes and motion.

List the states before designing any of them: the gameplay HUD, pause and resume, settings (audio, accessibility)
when useful, fail and retry, win or milestone, loading / empty / error when assets load in the background, touch
controls when phones are in scope, and debug UI gated separately. A finished game has more than one HUD state.

Where an icon, an affordance or direct interaction can carry the meaning, use it instead of text explaining an
obvious control.

## HUD composition

Zones:

- top left: objective, wave, distance, timer, route
- top right: score, currency, combo, inventory, pause
- bottom corners: touch movement and action controls
- top centre, or near the player: short event banners, combos, warnings
- in or near the world: prompts on objects, target markers, off-screen indicators

Rules:

- A fixed-width box for score, timer, ammo, speed, health, best: a value that changes width shifts the layout in the
  middle of play. Right-align numbers in the box; use a font whose digits are all one width.
- An icon plus a short label for an unfamiliar resource; a meter fill for a quantity read at a glance.
- The same alert colour everywhere for each of danger, reward, shield, boost, objective and disabled. `UiTheme`
  holds them as roles; nothing in the HUD picks a colour of its own.
- Brief state animation: count-up, meter fill, pulse, slide, snap, ring cooldown. `HudView` does the count-up, the
  delayed "damage lag" bar, the pulse and the ring; all of it runs on unscaled time.
- Never stack several large banners over the play path. One banner at a time, short, then gone.

## Menus and overlays

The primary action first (resume, retry, continue, next), then the secondary ones (settings, quit, restart, level
select). Restrained panels with meaningful geometry, borders, ticks, glow accents and material cues, not cards inside
cards and not a marketing page's hero layout inside a game. Icon buttons for pause, sound, restart, fullscreen,
settings. Highlighted, pressed, selected and disabled states on everything interactive (a Selectable's Transition:
Color Tint, Sprite Swap or Animation; the selected state is what a controller player sees). Debug panels sit behind a
development flag (`Debug.isDebugBuild`, a scripting define, or a key that only works in development builds).

## Touch controls

- Use the EventSystem's pointer interfaces (`IPointerDownHandler`, `IDragHandler`, `IPointerUpHandler`), which work
  the same for touch, mouse and pen on either input backend, and send the same game intents the keyboard and mouse
  send. Each control follows the one pointer that pressed it (its `pointerId`), so two thumbs do not fight.
- Every press needs a release on every way out: pointer up, the control disabled or hidden while held, the app
  losing focus (`OnApplicationFocus(false)`) and the app paused (`OnApplicationPause(true)`). A missed one leaves a
  control stuck down. `TouchStick` and `TouchButton` release on all four.
- Keep controls inside the safe area. Touch targets are about 44 points on a phone, which is 120 canvas units with
  the scaling below; leave about 8 points (24 units) between neighbours so a thumb does not hit both.
- Only the controls take the pointer. Give the stick a generous invisible zone (a floating stick appears where the
  thumb lands), and leave every other graphic's Raycast Target off, so a drag on the open screen still reaches the
  game's camera look or aim. When the game reads the pointer itself, have it skip pointers that began on UI
  (`EventSystem.current.IsPointerOverGameObject(pointerId)`), or one touch moves the stick and the camera together.
- Keep controls clear of HUD warnings and the play path.
- Show them on touch devices only (`TouchControls.show`), and keep keyboard, mouse and gamepad working beside them.

## Sizes that hold on every screen

Stable dimensions come from the Canvas Scaler and anchors, not from the screen's pixels:

- Canvas Scaler: Scale With Screen Size, reference 1920×1080, Match 0.5. Never Constant Pixel Size for a game HUD.
- Anchor each cluster to the corner or edge it belongs to, at a fixed size in canvas units. Use Layout Groups with a
  Layout Element's minimum and preferred sizes inside a cluster, fixed slots for icons, fixed-width boxes for numbers.
- Do not let text scale purely with the screen (Best Fit on everything, or a label stretched between anchors): give
  it a size, a box, and `TextFit` with a smallest size when its text can be long. Avoid negative character spacing.
- Check wide desktop (16x9), laptop (16x10), narrow tablet (4x3 and 3x4) and phone (9x16, and 9x19.5 for a tall
  one), with the longest likely values: the high score, long labels, a timer with two-digit minutes, translated
  text. Nothing clipped, overlapping, unreadably small or moving as values change, and the menus reachable at every
  shape.
- With these scaler settings an upright phone gives a canvas about 980 units on its short side, so anything centred
  (a menu panel, a banner) must fit in roughly 900×900 units to be on screen at every shape.
- What sits in the lower middle on a wide screen (a prompt, a subtitle) has no room between the thumbs on an
  upright phone. `TouchControls.liftAbove` lists such pieces: while the controls show and the screen is too narrow,
  they are moved up clear of the stick and the buttons, and put back when there is room. The builder puts the HUD's
  prompt in that list; add your own.
- The layout test checks cluster overlap on the Game view's own shape, then lays the canvas out for each of its
  `otherShapes` (16x9 and 9x16) and checks overlap again. That second check is about overlap only: pixels, the
  safe area and the pictures still come from the real Game view.

## Style and cohesion

Match the genre: an arcade racer needs speed and status readable at a glance, a fighter needs the health / round /
impact hierarchy, exploration needs a clear inventory and objective. A limited status palette over neutral surfaces.
Connect UI motifs to the world's decals, faction marks, vehicle panels, pickups and hazards. A one-note purple-to-blue
gradient UI needs a reason from the game's world.

Unless the art direction calls for them, also avoid these page-design defaults, which read as generic in a game:
cream or off-white panels, italic accent words in titles, numbered "01 / 02 / 03" section labels, monospace text
labels (digits of one width for changing values are still right), and pill-shaped buttons. After the first pass,
check which default styles crept in (the builder's plain flat panels are one) and replace them with motifs from the
world.

## Generated 2D art

Generated pictures (generate_image, then save_image_asset) cover what flat panels and built-in sprites cannot: faction
logos, team crests, title marks; pickup, ability, weapon, inventory, achievement and objective icons; hazard signs,
decals, lane glyphs, cockpit labels, item badges; menu, loading and background plates; GUI material references such as
glass panels, metal frames, holographic strips, parchment, tactical screens. Import them as Sprite (2D and UI), set
borders for 9-slice panels in the Sprite Editor, and keep icons on one atlas where the project uses atlases.

A generated 3D model (generate_3d_model) is for UI that needs a real 3D object: a turning character preview, a vehicle
garage, a weapon inspect view, a trophy, a diorama, a menu prop that lives in the world. Draw it with its own camera
into a Render Texture shown in a RawImage, or as a world object behind a transparent menu.

## State wiring

The UI reads from a single source of truth and sends intents; it never changes the simulation's internals itself. It
updates on pause, restart, a change of size or orientation, mute, fail and win, score, health, boost, combo,
inventory and accessibility changes, and shows no stale value after a restart (`HudView.ResetAll`).

In practice: the game raises events, a small binder passes them to `HudView`'s setters and `ScreenFlow.Show`, and the
buttons raise requests the game acts on. `references/wiring.md` has the binder. Subscribe in `OnEnable`, unsubscribe
in `OnDisable`. Do not poll the game from `Update` to rebuild strings every frame: that allocates, and a label
rewritten every frame rebuilds its canvas every frame.

## Controller and keyboard focus

- When a menu opens, its primary button is selected (`EventSystem.SetSelectedGameObject`), or a controller has
  nowhere to start. A mouse click on empty space clears the selection; put it back on the next navigation input.
- While playing, nothing is selected. A button left selected behind the HUD is pressed by Submit (Space, Enter, the
  gamepad's south button) while the player thinks they are jumping.
- Only the open screen is interactable. A screen that is fading out, or hidden at alpha 0, must not take a click or
  keep the selection: Canvas Group with Interactable and Blocks Raycasts off, then inactive.
- Set explicit navigation on menu buttons (up and down, wrapping) when the automatic one jumps to the wrong control;
  check it by walking every screen with the arrow keys alone.
- Escape, the gamepad's Start and Android's Back all mean pause, resume or back. `ScreenFlow` handles these.

## Contrast over a 3D scene

The scene behind the HUD changes from black to white as the camera moves, so text can never rely on it.

- Put text on a surface: a dark panel at about 0.8 alpha, or a soft gradient scrim at the screen edge behind a
  cluster. Text straight on the world needs an outline or a shadow (a Shadow or Outline component; with TextMeshPro,
  the material's outline and underlay).
- Full-screen states (pause, lost, won) dim the world with a scrim of about 0.6 alpha so the panel reads and the
  game is plainly stopped.
- Do not carry meaning by colour alone: pair the alert colour with a shape, an icon or a word.
- Flashes (damage, low health) stay short and soft, and a Reduce Flashing setting turns them down
  (`HudView.SetReduceFlashing`).
- Look at the HUD over the brightest and the darkest place in the level before calling it readable.

## uGUI traps

- **The HUD swallows the pointer.** Every Image and Text is a Raycast Target by default, and a full-screen container
  or a wide transparent label then eats clicks, drags and camera look meant for the game. Turn Raycast Target off on
  everything that is not a control, and opt in only on the buttons, sliders and touch zones.
- **Hidden is not gone.** Alpha 0 alone still blocks and still takes clicks; a disabled Image under an active
  Button still leaves the Button selectable. Hide with `SetActive(false)`, or a Canvas Group with alpha 0,
  Interactable off and Blocks Raycasts off. And keep one owner for whether a thing shows: an Animator that writes
  the alpha or the active flag every frame beats a script's hide, and the element comes back.
- **Blur behind a panel is not free, and a big animated panel rebuilds.** There is no cheap background blur: it is a
  full-screen pass, heavy on phones, and it flickers when the panel over it animates. Animate the inner content's
  Canvas Group alpha and transform and leave the scrim still. Prefer a crisp dark-glass surface: colour
  (10, 14, 22) at 0.82 alpha with a 1-unit hairline edge, and no redundant coloured accent bar down the left side of
  compact cards. `UiTheme.panel` and `panelEdge` start at exactly that.
- **One changing element rebuilds its whole Canvas.** Put what changes every frame (a timer, a damage number, a
  moving marker) on its own nested Canvas, and keep Layout Groups out of anything animated.
- **Animation under pause.** With `Time.timeScale` at 0, an Animator stands still unless its Update Mode is Unscaled
  Time, and a tween on `Time.deltaTime` never ends. Menus and the HUD run on unscaled time.
- **Two EventSystems, or the wrong input module.** Exactly one EventSystem per loaded set of scenes, with the module
  for the active input handling: Input System UI Input Module for the Input System, Standalone Input Module for the
  old Input Manager. The wrong one logs an exception every frame and no button works.
- **Screen Space - Camera and World Space canvases** need their camera assigned (Render Camera / Event Camera), or
  nothing can be clicked. A world-space prompt also needs a sensible size: scale the canvas down, not the font up.
- **Sizes read from the screen.** Layout code that uses `Screen.width` or a pixel count breaks at another
  resolution. Read the canvas's own rect (`RectTransform.rect` of the root canvas) instead.
- **A Mask per panel.** `Mask` costs extra draw calls and breaks batching; `RectMask2D` is cheaper for rectangles.

## The numbers

| What | Value |
| --- | --- |
| Canvas Scaler | Scale With Screen Size, 1920×1080, Match 0.5 |
| Smallest touch target | about 44 points; 120 canvas units; the layout test fails under 5.2% of the screen's long side |
| Gap between touch targets | about 8 points; 24 canvas units; the layout test fails under 0.9% of the long side |
| Centred content | fits 900×900 canvas units |
| Screen margin | 40 canvas units inside the safe area |
| Play area kept clear | the middle of the screen: x 25–75%, y 20–75% (set per game on the layout test) |
| Panel surface | (10, 14, 22) at 0.82 alpha, 1-unit edge at 0.16 white |
| Full-screen scrim | black at about 0.6 alpha |
| Text sizes the builder starts from | captions 18 (also the floor `TextFit` shrinks to), labels 22–28, key values 34–52, headings 52 |
| Pictures per play test | 4 |

## What your pictures show

- capture_view and play_test pictures of the Game view include uGUI canvases, Screen Space - Overlay ones too.
- They do not include UI Toolkit panels (UIDocument). You cannot judge a UI Toolkit interface from a picture; ask
  the user for a screenshot.
- A picture taken at another shape (`Capture("hud phone", "9x16")` in a test) reshapes the camera and the canvases
  for that frame. `Screen.width`, `Screen.height` and `Screen.safeArea` keep the Game view's values, so a picture
  never shows a real notch. `UiLayoutTest` checks the safe area by pretending to have insets
  (`SafeAreaFitter.Simulate`) instead; a real device check is still the user's.

## The templates

| File | What it is for |
| --- | --- |
| `UiTheme` | A ScriptableObject of colour roles: panel, edge, scrim, track, text, danger, reward, shield, boost, objective, disabled |
| `SafeAreaFitter` | Keeps one stretched child of the Canvas inside `Screen.safeArea`; the HUD and touch controls go inside it, full-bleed art outside. (Unity 6's uGUI has a Safe Area component of its own; this one also runs on 2022.3 and can simulate insets for the test.) |
| `TextFit` | Shrinks a label to a smallest size, then ends it with "…"; the box never changes size |
| `HudView` | The HUD's setters: health, score, best, objective, timer, combo, cooldown, named meters, prompt, banner, reset |
| `ScreenFlow` | Which screen is up; button requests; pause and `Time.timeScale`; selection for controllers; Escape / Start / Back |
| `SettingsPanel` | Volume sliders and accessibility toggles, saved in PlayerPrefs, raised as events |
| `TouchStick`, `TouchButton`, `TouchControls` | On-screen stick and buttons: a `Move` vector, `Held(id)`, `ConsumePress(id)`; `liftAbove` keeps a prompt clear of them on narrow screens |
| `UiUtil` | Screen rectangles, overlap and scene search used by the others |
| `Editor/GameUiBuilder` | Tools ▸ Game ▸ UI ▸ Build HUD and Menus / Add Touch Controls / Add Layout Test / Remove Layout Test / Preview ▸ one screen in Edit mode |
| `Testing/UiLayoutTest` | The play test: on screen, safe area, overlap, text fit, touch, pause, focus, reset, and four pictures |

## Recurring failures

A generic stat-card HUD · cards inside cards and oversized decorative panels · UI covering threats, pickups, the
player or the next decision · full-screen containers eating the pointer meant for the game · text explaining
controls that should have been designed as affordances · ignored safe areas · touch controls that look right and
send nothing · a layout that shifts as values change · a hidden button still selected and pressed by Submit · a
pause that leaves time stopped · debug UI shipped as player UI.
