# Game interface patterns

Build a game's interface, not a web page.

## Hierarchy and states

Order: survival and status, then objective and progress, then immediate feedback, then
flavour. Reach for meters, icons, crosshairs, badges, alert strips, cooldown rings, inventory
slots, minimaps, labels in the world and compact clusters before text boxes. The interface
stays out of the play: clear of threats, pickups, the player and the next decision. It carries
the world's art direction through its colours, shapes and motion.

List the states before designing: the HUD while playing, pause and resume, settings (sound,
controls, accessibility: less shake and flashing) when useful, fail and retry, win or
milestone, loading when things load slowly, touch controls when phones are targets. A debug
overlay is separate and off in exports.

Where an icon, a shape or the control itself can carry the meaning, use it instead of text
explaining an obvious control.

## The HUD's zones

- Top left: objective, wave, distance, timer, route.
- Top right: score, currency, combo, inventory, pause.
- Bottom corners: touch movement and action controls.
- Centre top, or near the player: short event banners, combos, warnings.
- In the world: prompts, target markers, markers for things off screen (elements positioned
  each frame from `object.position.clone().project(camera)`, or meshes in the world).

Rules:

- Numbers that change (score, timer, ammo, speed, health) sit in fixed-width containers so the
  layout doesn't jump; use a font with even-width digits for them.
- Icons with short labels for unfamiliar resources; meter fills for amounts read at a glance.
- The same alert colours everywhere for danger, reward, shield, boost, objective, disabled.
- Brief motion on change: count-ups, meter fills, a pulse, a slide, a ring filling (CSS
  transitions and animations, or `element.animate()`).
- Never stack several big banners over the play.

## Menus and screens

The main action first (resume, retry, continue, next), then the rest (settings, quit, restart,
level select). Restrained panels with purposeful shapes, borders, ticks and glow, not nested
boxes or a website's hero layout. Icon buttons for pause, sound, restart and settings. Focus,
hover, pressed and disabled states on everything that can be pressed, and every menu usable
with keys and a gamepad (actions, read by the menu's own system).

Keep the game's phase (playing, paused, game over) in one place (`state()`), and show and
hide screens from it.

## Touch controls

- Touch controls press the game's actions (`game.input.press`), the same as keys and gamepads:
  never a separate code path. Release on `pointerup`, `pointercancel` and
  `lostpointercapture`, or a control stays stuck down.
- Pad them by the safe area; make touch targets at least about 44 logical pixels, with room
  between neighbours so they're not pressed by mistake.
- Keep them clear of HUD warnings and the play.
- Check them in a picture at a phone's size; `z3d press <action>` proves the action, and the
  control's own wiring is checked on a phone.

## Sizes

Stable sizes: fixed sizes for icon slots, CSS grid and flex for layout, `clamp()` for type,
fixed-width digits. Don't scale text purely with the window's width. Check at least a wide desktop, a
laptop, a phone upright and a phone sideways, with the longest likely values. Nothing clipped,
overlapping, unreadably small or moving as values change; menus reachable at every size.

## Style

Match the genre: racers need speed and status read at a glance, fighters health, rounds and
impacts, exploration games inventory and objectives. A few status colours over neutral
surfaces. Connect the interface's motifs to the world's markings, faction marks, panels,
pickups and hazards. A purple-to-blue gradient interface needs a reason from the game's world.
Unless the art direction asks for them, avoid web-page habits that look generic in a game:
cream or off-white panels, italic accent words in titles, numbered "01 / 02 / 03" labels,
monospaced labels (even-width digits for changing numbers are still right), and pill-shaped
buttons. After the first pass, look for which of these crept in and replace them with the
world's motifs.

Fonts: without font files the page uses the system's sans-serif, which is a placeholder, not
a choice. Pick a font that fits the world (with even-width digits for numbers), put its files
in `public/fonts/` and declare them with `@font-face`. When there's no
font file to use, say so in the report and in `design/progress.md` under what's left.

## Wiring

The interface reads one source of truth (resources and components the game owns) and sends
actions or events; it never changes the game's internals itself. It updates on pause,
restart, resize, orientation, mute, fail and win, score, health, boost, combo, inventory and
accessibility changes, with no stale values after a restart.

## Traps over a canvas

- **Pointer pass-through:** the HUD's full-screen layers get `pointer-events: none`, and only
  their buttons and controls `pointer-events: auto` (the template's `#hud` does this), so empty
  HUD space never swallows the game's drag, aim or camera input.
- **Hiding icons:** a weak `.hidden { display: none }` loses to a component rule such as
  `.icon svg { display: block }`; use the `hidden` attribute with `[hidden] { display: none
  !important; }`, or explicit state classes.
- **Dialogs with blur:** animating the opacity or transform of a `<dialog>` that also has a heavy
  `backdrop-filter: blur(...)` can make text flicker over the canvas in Chromium; animate the
  inner content and keep the blurred layer still, or use a solid dark glass instead of blur.

## Usual failures

A HUD of text boxes · nested boxes and big decorative panels · UI covering threats, pickups,
the player or the next decision · text explaining controls that should have been designed in
· the safe area ignored · touch controls that look right but trigger nothing · layout moving
as values change · a full-screen layer swallowing the game's pointer input · a debug overlay
shipped as the player's HUD.
