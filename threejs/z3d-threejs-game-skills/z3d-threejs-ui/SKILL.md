---
name: z3d-threejs-ui
description: A three.js game's interface with z3d - HTML and CSS over the canvas (the #hud layer), marking elements data-z3d so z3d's tools read and click them, the HUD's hierarchy and zones, every state (playing, paused, settings, fail and retry, win, loading), menus driven by keys and gamepads, touch controls that press the game's actions, safe areas, fonts, text that fits at every size. Use for HUDs, menus, overlays, touch controls, or interface polish.
---

# Interface (three.js)

The interface is HTML and CSS in the `#hud` layer over the canvas (`index.html`,
`src/style.css`). The layer lets the pointer through to the game; its controls take it back
(`pointer-events: auto` on buttons).

## References

`references/ui-patterns.md`: hierarchy, HUD zones, menus, touch controls, sizes, style and the
usual failures. Read it before designing a HUD, menus or touch controls.

## How it works with z3d

- Mark what tools and playtests should see: `data-z3d="Score"` makes an entity `Score` with
  `Text.0` (its text) and `Element.visible`, `Element.disabled`. `z3d click Score` clicks it
  (`click = "Retry"` in a playtest).
- The game's state lives in the game (`state()`, components); the interface shows it and sends
  actions, never holding rules of its own.

## Doing common things

1. A HUD and a game-over panel, shown from the run's state:
   ```ts
   import { state, type Game } from "../z3d";

   export function hud(game: Game, restart: () => void): void {
     const run = state("Run", { score: 0, lives: 3, phase: "playing" });
     const layer = document.querySelector<HTMLDivElement>("#hud")!;
     layer.insertAdjacentHTML(
       "beforeend",
       `<div class="cluster"><span class="score" data-z3d="Score">0</span><span data-z3d="Lives">♦♦♦</span></div>
        <div class="panel" data-z3d="Over" hidden><p>Run over</p><button data-z3d="Retry">Retry</button></div>`,
     );
     const score = layer.querySelector<HTMLElement>("[data-z3d=Score]")!;
     const lives = layer.querySelector<HTMLElement>("[data-z3d=Lives]")!;
     const over = layer.querySelector<HTMLElement>("[data-z3d=Over]")!;
     layer.querySelector<HTMLButtonElement>("[data-z3d=Retry]")!.onclick = restart;
     game.each(() => {
       score.textContent = String(run.score);
       lives.textContent = "♦".repeat(run.lives);
       over.hidden = run.phase !== "over";
       if (run.phase === "over" && game.input.justPressed("jump")) restart();
     });
   }
   ```
   Players with a gamepad or keyboard retry with an action too, not only the button.
2. Touch controls press the game's actions, so everything downstream stays the same:
   ```ts
   import type { Game } from "../z3d";

   export function touchButton(game: Game, element: HTMLElement, action: string): void {
     element.style.pointerEvents = "auto";
     element.addEventListener("pointerdown", (event) => {
       element.setPointerCapture(event.pointerId);
       game.input.press(action);
     });
     for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
       element.addEventListener(end, () => game.input.release(action));
     }
   }
   ```
   A joystick does the same with `game.input.press("move", Infinity, { x, y })` as the finger
   moves, and `release("move")` when it lifts.
3. Safe areas: the `#hud` layer is padded by `env(safe-area-inset-*)` already; keep controls
   inside it.
4. Fonts: put the files in `public/fonts/`, declare them with `@font-face` in `src/style.css`,
   and use even-width digits (`font-variant-numeric: tabular-nums`) for changing numbers.

## Checking it

- Pictures of every state at every target size: `z3d shot --size 1920x1080`, and
  `--size 390x844` and `--size 844x390` when phones are targets. Drive the game into each
  state with a playtest (`press`, `click`, `set`) and take a `shot` there.
- `z3d query 'Text.0 == "0"'`, `z3d query "name:Over && Element.visible == true"`.

## Pitfalls

- CSS transitions and animations run on the page's clock, not the game's: pictures taken while
  z3d holds the clock catch them anywhere. For animation that pictures and playtests must see
  the same way every time (a counter punch, a banner sliding in), drive it from a system with
  `time.feelDelta` and set the style there.
- Menus and retry need actions too (keys, gamepad), not only the mouse: playtests drive them
  with `press`, and players with pads can't click.

## What goes wrong

A dashboard of text boxes · UI covering the player, threats or the next decision · text that
shifts or clips on a phone · a full-screen layer that swallows the game's pointer input ·
touch controls that look right but press nothing, or stay pressed after a cancelled touch ·
menus only a mouse can use · a debug overlay shipped to players.
