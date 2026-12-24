---
name: z3d-ui
description: Interface in z3d games with Bevy UI - HUDs, menus, buttons, text and images written in scene files or spawned in code, the game's fonts and fallbacks in z3d.toml's [text], phones' safe area, and checking it with z3d shot and z3d text. Use for a HUD, score or health display, title or pause menu, buttons, labels, fonts, languages and missing characters, or notches covering the interface.
---

# UI

Interface is Bevy UI: entities with `Node` laid out as flexbox (or grid), with `Text`,
`ImageNode`, `BackgroundColor` and the like. Write it in scene files like any other entity
and change it from code. z3d adds the game's fonts (`[text]` in z3d.toml, with fallbacks per
script and the device's fonts), `SafeArea` for phones, and `z3d text` to see which font drew
each text and what no font had.

## Files

- Scene files: the interface tree (a `#Hud` with children), usually in the level's scene or
  its own scene file.
- `src/lib.rs`: marker components, systems that update text, button observers.
- `z3d.toml`: `[text]` (`font`, `fallbacks`, `system_fonts`, `complex_scripts`).
- `assets/fonts/`, `assets/ui/`: font files and images.

## How it works

- A `Node` without a parent node is a root, laid out over the whole window. Children are laid
  out inside it: `flex_direction`, `justify_content`, `align_items`, `padding`, `margin`,
  `width`, `height`, `position_type: PositionType::Absolute` with `left`/`top`.
- Interface written in a scene file sits under the scene's root and still shows: it's drawn
  by the camera that draws to the window. A scene needs a camera (`Camera2d` or `Camera3d`).
- Sizes in scene files: `px(16.0)`, `percent(50.0)`, `vw(10.0)`, `vh(10.0)` (or `Val::Px(16.0)`).
  `UiRect` is written with its fields (`left`, `right`, `top`, `bottom`), as in the HUD
  below. Colors: `Color::srgb(...)`, `Color::srgba(...)`, `Color::WHITE`.
- Text: `Text("Score: 0")` with `TextFont { font_size: FontSize::Px(32.0) }` and
  `TextColor(Color::WHITE)`. In code, `TextFont::from_font_size(32.0)`. `Text2d` is text placed
  in a 2D world instead of the interface.
- Fonts: text that names no font uses `[text] font` (Bevy's built-in Fira Mono without it).
  Characters it lacks come from `fallbacks` for their script, then the device's fonts (unless
  `system_fonts = false`). Font paths are relative to `assets/`.
- Buttons are Bevy's `Button` (from `bevy::ui_widgets`): clicking or tapping one, or Enter or
  Space while it has focus, triggers an `Activate` event on it. `Pressed` is on it while held.
- `SafeArea` is on every window: how far each edge is covered by a notch, rounded corners or
  the home indicator, in the same logical pixels as UI sizes. It's zero on computers.
- `z3d docs text` and `z3d docs safe_area` print z3d's part; `z3d types Node` lists Bevy's
  UI components and their fields.

## Doing common things

1. A HUD in a scene file:
   ```bsn
   #Hud
   Node { width: percent(100.0), height: percent(100.0), padding: UiRect { left: px(16.0), right: px(16.0), top: px(16.0), bottom: px(16.0) } }
   Children [
       #Score
       Text("Score: 0")
       TextFont { font_size: FontSize::Px(32.0) }
       TextColor(Color::WHITE)
   ]
   ```
2. Update text from code: give the text a marker component of your own (a `Reflect`
   component, written in the scene after `Text`) and set the text when the value changes:
   ```rust
   fn show_score(score: Res<Score>, mut texts: Query<&mut Text, With<ScoreText>>) {
       if score.is_changed() {
           for mut text in &mut texts {
               text.0 = format!("Score: {}", score.points);
           }
       }
   }
   ```
3. A button: `Node Button` with a `Text` child, in a scene file or code. Its `Activate` says
   it was pressed. A marker of your own that requires `Button` tells your buttons apart:
   ```rust
   use z3d_engine::bevy::ui_widgets::{Activate, Button};

   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   #[require(Button)]
   struct StartButton;

   fn on_start(activate: On<Activate>, buttons: Query<(), With<StartButton>>, mut commands: Commands) {
       if buttons.contains(activate.entity) {
           commands.load_game("1");
       }
   }
   // app.add_observer(on_start);
   ```
   Show it pressed with `Has<z3d_engine::bevy::ui::Pressed>` in a query.
4. Menus and screens (main menu, playing, paused, game over): keep the phase in a field of a
   component on an entity of the scene (so `z3d query "Game.phase == Phase::Paused"` and
   playtests can see it), mark each panel with the phases it shows in, and show or hide them:
   ```rust
   #[derive(Reflect, Default, Clone, Copy, PartialEq, Eq)]
   enum Phase {
       #[default]
       Menu,
       Playing,
       Paused,
   }

   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct Game {
       phase: Phase,
   }

   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct Panel {
       menu: bool,
       playing: bool,
       paused: bool,
   }

   fn show_panels(game: Single<&Game>, mut panels: Query<(&Panel, &mut Visibility)>) {
       for (panel, mut visibility) in &mut panels {
           let shown = match game.phase {
               Phase::Menu => panel.menu,
               Phase::Playing => panel.playing,
               Phase::Paused => panel.paused,
           };
           visibility.set_if_neq(if shown { Visibility::Inherited } else { Visibility::Hidden });
       }
   }
   ```
   In the scene: `#Game Game` and `#Menu Node Panel { menu: true } Children [ ... ]`.
   Systems that only run while playing check `game.phase == Phase::Playing` first.
5. Keep the HUD clear of notches: pad its root by the window's safe area.
   ```rust
   fn pad_hud(safe: Single<&SafeArea, With<PrimaryWindow>>, mut roots: Query<&mut Node, With<HudRoot>>) {
       for mut node in &mut roots {
           node.padding = UiRect::new(px(safe.left), px(safe.right), px(safe.top), px(safe.bottom));
       }
   }
   ```
   (`PrimaryWindow` is `z3d_engine::bevy::window::PrimaryWindow`.)
6. Fonts and languages:
   ```toml
   # z3d.toml
   [text]
   font = ["fonts/Inter-Regular.ttf", "fonts/Inter-Bold.ttf"]
   fallbacks = { Arabic = "fonts/NotoSansArabic.ttf", Japanese = "fonts/NotoSansJP.otf" }
   system_fonts = true
   complex_scripts = false
   ```
   `complex_scripts = true` breaks Chinese, Japanese, Thai, Khmer, Lao and Burmese lines
   between words (word lists built in, about 3 MB).

## Inspect and check

- `z3d shot` and look at the picture: it includes the interface. `z3d shot --size 390x844`
  shows a phone held upright; `--size 844x390` sideways. Look at small and wide sizes.
- `z3d text` lists `[text]`'s fonts and whether they loaded, then every text with the fonts
  that drew it and the characters no font had; `z3d text <address>` for one.
- `z3d check` finds font files `[text]` names that aren't there, and UI values a scene file
  can't build.
- `z3d describe Hud/Score` shows a text's components;
  `z3d set Hud/Score "TextColor(Color::srgb(1.0, 0.8, 0.2))"` restyles it in its file
  (`--live` to try it first). `z3d query 'Text.0 == "Score: 1"'` finds a text by its words.
- Prove what a button does through what it changes: `z3d query`, `z3d describe`, or a playtest
  that drives the same action a menu key does.

## Pitfalls

- Every node without a parent node is its own root, laid out from the window's top left, so
  two roots (or a `Text` written straight under the scene's root) draw on top of each other.
  Put the interface under one root node and lay it out there; look at a `z3d shot`.
- Scene files can only build what they can write: `UiRect::all(...)` and other helpers
  fail with "expected a `UiRect` here". Use the fields, and `px`, `percent`, `vw`, `vh`.
- `TextFont.font_size` is a `FontSize` here: write `FontSize::Px(32.0)` in scene files.
- Bevy's types outside the prelude are reached through `z3d_engine::bevy::...`
  (`z3d_engine::bevy::ui::Pressed`, `z3d_engine::bevy::window::PrimaryWindow`). A game has
  no `bevy` crate of its own.
- `Interaction` and the prelude's `Button` are Bevy's old, deprecated button; use
  `bevy::ui_widgets::Button` and `Activate`.
- Agents' headless games have no window and no pointer: `z3d press mouse:left` clicks
  nothing. Press buttons with `z3d click <address>` (and `click = "Menu/Start"` in a
  playtest), which gives a `Button` its `Activate`. There's no `SafeArea` either (a system
  taking `Single<&SafeArea, ...>` just doesn't run). Menus players drive with keys or a
  gamepad need actions too (a `menu` context in `[input]`).
- Text with characters no font has draws boxes or nothing; on a device without the right
  fonts it looks different from your machine. Read `z3d text`'s "no font has" and add a
  fallback; `system_fonts = false` makes every device look like the game's own fonts.
- A missing `[text]` font doesn't stop the game: text falls back to the built-in font and the
  log says which file didn't load. `z3d check` catches it first.
- Nothing shows without a camera. With several cameras, the interface is drawn by the one
  with the highest `Camera.order` that draws to the window (a minimap camera on top takes it):
  mark the right one `IsDefaultUiCamera`, or give a root `UiTargetCamera`.
