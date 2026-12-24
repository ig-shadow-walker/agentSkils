---
name: z3d-export
description: Exporting and shipping z3d games - z3d build for macOS, iOS, Android, Windows, Linux and the web (WebAssembly, WebGPU), running on the iOS Simulator and Android phones or emulator (z3d run --target), z3d doctor, z3d setup and the platform licenses a person accepts, the app's name, identifier, icon and orientation, release size flags, and where builds land. Use for build, export, release, package, ship, APK, app bundle, .app, .exe, phone, simulator, Steam Deck, browser, web, itch.io or "make it run on ...".
---

# Export

`z3d build --target <platform>` turns the game into an optimised release in its `dist/`
folder: macOS, iOS, Android, Windows, Linux or the web. `z3d run --target ios` or `--target android`
builds a test version and runs it on the iOS Simulator or an Android phone or emulator. z3d
installs each platform's tools itself, the first time a build needs them, into `~/.z3d`.

## Files

- `z3d.toml`: `[app]` `display_name` (the name people see) and `bundle_id` (the reverse-domain
  identifier stores use), `[mobile]` `orientation`, `[window]` size on computers. `[export]`:
  `reflection` ("used" or "all") and `keep_types` (below).
- `icon.png` in the project folder (next to z3d.toml): a 1024×1024 PNG, the app icon for iOS,
  Android, Windows and Linux builds.
- Cargo.toml: `[profile.release]`, the size and speed settings every export uses. The app's
  version is the package's `version`.
- `src/lib.rs` holds the game, with `#[z3d_engine::main] pub fn main()`: iOS and Android load it
  from there. `z3d new` sets this up; keep it.
- `dist/` (not in Git): every export. `~/.z3d/`: z3d's Rust and the platforms' tools.

## How it works

- Exports are release builds without the development features: no live reloading, and z3d's
  game commands (`z3d describe`, `z3d shot`, playtests) can't reach them; nor can they reach a
  game started with `z3d run --target ios` or `--target android`. Test on this computer first.
  `z3d run --release` runs a fully optimised build here, still reachable, to judge speed.
- Each export copies the whole `assets/` folder next to the program, where the engine looks.
- Where builds land:
  - macOS: `dist/macos/<apple-silicon|intel>/<display_name>.app`, one app per chip.
  - iOS: `dist/ios/<device|simulator>/<display_name>.app`; one app for iPhone and iPad.
  - Android: `dist/android/<display_name>.apk` (to install) and `.aab` (for Google Play).
  - Windows: `dist/windows/<x64|arm64>/<display_name>/`, the .exe and its assets, and a .zip.
  - Linux: `dist/linux/<x64|arm64>/<display_name>/`, the program, assets and icon, and a
    .tar.gz; built for glibc 2.31, so it runs on practically every Linux PC and the Steam Deck.
  - Web: `dist/web/`, the page (`index.html`), the game as WebAssembly (`game_bg.wasm`, with
    `game.js`) and its assets, for any static web host.
- Windows, Linux and Android build from any computer. macOS and iOS need a Mac; iOS needs the
  full Xcode, opened once.
- Licenses are for a person to accept, never an agent: Google's Android SDK terms
  (`z3d setup android`) and Microsoft's license for its Windows libraries (`z3d setup windows`;
  on a Windows PC, plain `z3d setup`). Until then, builds that need them stop with an error
  saying a person has to accept first: stop, and ask the person to run that command in a
  terminal. Don't pass `--accept-licenses` for them.

## Doing common things

1. See what this machine can export, and the exact fix for anything missing:
   `z3d doctor`, or `z3d doctor --target ios --json` for one platform.
2. Give the game its identity before the first export (then add `icon.png`):
   ```toml
   # z3d.toml
   [app]
   display_name = "Star Hopper"
   bundle_id = "com.yourstudio.star-hopper"

   [window]
   width = 1280
   height = 720

   [mobile]
   orientation = "landscape"
   ```
3. Computers: `z3d build --target macos --chip apple-silicon` (or `intel`, or `both`),
   `z3d build --target windows` and `z3d build --target linux` (x64; add `--arch arm64` or
   `--arch both`).
4. Phones. iOS: `z3d run --target ios` builds for the Simulator and runs it there (pick a
   device by name or UDID with `--device`); `z3d build --target ios` exports for real
   devices, `--simulator` for the Simulator. Android: `z3d run --target android --device phone`
   (USB debugging on) or `--device emulator` (Android Studio's), remembered after the first
   time; `z3d build --target android` exports the .apk and .aab.
5. Prepare a machine ahead of the first build (big downloads): `z3d setup` (this computer),
   `z3d setup linux`, and for games that use them `z3d setup jolt`, `z3d setup physx`,
   `z3d setup sdl` (game controllers) and `z3d setup recast` (navigation). `z3d toolchain list`
   shows what's installed and its size; `z3d toolchain clean --dry-run` what could go.
6. The web: `z3d build --target web` compiles the game to WebAssembly and writes `dist/web/`.
   It needs WebGPU in the browser (recent Chrome, Edge and Safari; Firefox where it's on).
   The export doesn't build Jolt, PhysX or navigation: a game goes to the web without
   `[physics]` (2D games keep Rapier) and without `[navigation]`. A web game that needs 3D
   physics is made with three.js, which has Jolt built in. Saves and players' settings last for the browser session only. Try it
   with `python3 -m http.server -d dist/web 8000`, then open http://localhost:8000, and play
   it once before hosting. Hosting is the person's step: itch.io (zip the folder), Netlify,
   GitHub Pages, their own server serving `.wasm` as `application/wasm`.
   When the person asks to put an existing game on the web, ask first whether they want this
   export (the same game; a small 3D game is about 12 MB to download, compressed) or a rebuild as a three.js game (a
   small download that starts at once, web only): a rebuild is a rewrite into a new project
   (`z3d new <name> --target web --engine threejs`), weeks of work for a big game, and the
   original stays as it is.
7. Size and speed. The template's `[profile.release]` strips symbols, builds each library as
   one unit and aborts on panics. Change it for every build in Cargo.toml, or for one build with
   `z3d build --target linux --lto thin`, `--strip off`, `--codegen-units 16`, `--panic unwind`:
   ```toml
   # Cargo.toml
   [profile.release]
   strip = "symbols"
   lto = false
   codegen-units = 1
   panic = "abort"
   ```
   What each did to a small 2D game (62 MB on a Mac): `lto = "fat"` 4% smaller with a 5-minute
   build, `lto = "thin"` 9% bigger, `opt-level = "z"` 9% smaller and slower code. What makes
   the biggest difference is what's built in: a 2D game's `[render] 3d = false` (in 2D games
   `z3d new` makes) leaves out 3D drawing, 15% less.
8. Exports keep only the Bevy types the game uses registered for reflection (what scene files,
   saves and glTF models find types through), about a fifth smaller: those named in its scene,
   animation and effect files and in the text (strings) of its code, and what glTF models need
   when assets/ has any. The game's own types, z3d's and the physics engine's are always kept.
   Prove the export works with `z3d playtest <file> --exported` (the game built as exports
   are). Code that finds a Bevy type by a name z3d can't see (built from parts, read from a
   file) needs it kept: `[export] keep_types = ["Skybox"]`. `[export] reflection = "all"`
   keeps every type, as development builds do (about 10 MB more). An export builds the engine
   again when the list changes (a scene names a new type), adding about two minutes.

## Inspect and check

- `z3d check` before exporting: it catches what would fail the build (z3d.toml, code, scenes).
- `z3d build --target <platform> --json` prints JSON lines. The last, `"export_finished"`, has
  the output's path (`app`, `apk`, `exe`, `zip`, `program`, `archive`), `size_bytes` and the
  optimisations used. A failed build prints the compiler's errors with files and lines.
- `z3d doctor --json`: each section's `ready` and each check's `status` (`ok`, `missing`,
  `optional`, `not_checked`, `needs_mac`) with its `fix`; `ready_targets` lists the platforms.
- Try the export: open the macOS .app, or run the Linux program on Linux. `z3d run --target ios`
  and `z3d run --target android` print the game's output, its exit code, and the crash report
  if it crashed.

## Pitfalls

- Agents and scripts must pass `--chip` for macOS and `--device` for the first Android run;
  without a terminal z3d won't ask, and stops with a message naming the flag.
- `--chip` is for macOS only, `--arch` for Windows and Linux, `--simulator` for iOS. `z3d run`
  runs on this computer, `--target ios` or `--target android`; to try a Windows or Linux build
  from a Mac, copy its folder to that machine.
- `z3d run --target ios` and `z3d run --target android` stay in the foreground until the game
  ends: start them in the background. Arguments for the game (after `--`) don't reach Android.
- `bundle_id`: letters, digits, `-` and dots (no `_`), like `com.yourstudio.my-game`. Android
  also needs each part to start with a letter and not be a Java word (`new`, `class`, ...).
  The template's `com.example.<name>` is a placeholder, and a bad id or `orientation` only
  shows when exporting, not in `z3d check`.
- iOS device builds aren't signed, so they don't install on an iPhone yet: test on the
  Simulator. Android builds are signed with a local test key: fine on phones, but Google Play
  needs your own upload key. Windows shows "Windows protected your PC" (More info > Run
  anyway), and other Macs warn about the app, as neither is signed for distribution yet.
- First builds for a platform are slow: downloads (Android about 1.6 GB) and a full release
  compile of the engine. Use `--json` and run them in the background.
- Big files in `assets/` go into every export, used or not. Keep work files elsewhere.
- Phones run the render budget's "mobile" level (fewer particles, lights and shadows): check
  the look with `z3d render level mobile` before exporting for them.
