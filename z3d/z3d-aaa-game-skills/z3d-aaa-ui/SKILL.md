---
name: z3d-aaa-ui
description: Designing a z3d game's interface at a premium bar - the HUD's hierarchy and zones, every state (playing, paused, settings, fail and retry, win, loading), menus, touch controls, safe areas, text that fits at every size, numbers that don't jump, and an interface that matches the world. Use for HUD and menu design and polish; building UI in Bevy UI is z3d-ui, touch controls' wiring is z3d-input.
---

# Interface (AAA)

Make the game's interface deliberate, readable, responsive and specific to the genre. How to
build nodes, text, buttons and fonts is z3d-ui; this skill is what to build and how to know
it's good.

## References

`references/ui-patterns.md`: hierarchy, HUD zones, menus, touch controls, sizes, style, wiring
to the game, and the usual failures. Read it before designing a HUD, menus or touch controls.

Keep the user's scope and style. A narrow HUD fix keeps the existing design and checks the
state and sizes it changed. A full interface pass follows the workflow below. Touch controls
are needed when phones are a target, not because a desktop game has a HUD.

## Workflow

1. Take pictures of what exists at the target sizes: `z3d shot --size 1920x1080`,
   `z3d shot --size 390x844` (a phone upright) and `z3d shot --size 844x390` (sideways) when
   phones are targets. Look at every one.
2. List the interface's states: playing, paused, settings, fail and retry, win or milestone,
   loading, touch controls. A premium game has more than one HUD state.
3. Set the hierarchy: survival and status first, then the objective, then feedback, then
   flavour.
4. Replace plain text boxes with designed clusters: meters, badges, icons, alerts, rings for
   cooldowns, and modal screens for the states.
5. Give everything stable sizes, safe-area padding (`SafeArea`, z3d-ui), room for the longest
   text, and states for focus, press and disabled on every button.
6. Wire the interface to the game's state; don't copy the game's rules into UI code.
7. Check the fit with the longest likely values (a high score, a long label, a two-digit
   timer), the safe area, touch target sizes and real state changes, at every target size.

## Checking it

- Pictures of every state at every target size, looked at: drive the game into each state
  with a playtest (`press`, `click`, `set`) and take a `shot` there.
- `z3d click <address>` presses a button in the running game; `click = "Menu/Start"` in a
  playtest. Check what it changed with `expect`.
- `z3d text` shows which font drew each text and what no font had.
- Text that changes (scores, timers) stays put: pictures before and after a big value.

## What goes wrong

A dashboard of text boxes · UI covering the player, threats or the next decision · text that
shifts or clips on a phone · decorative panels that hurt readability · touch controls that
look right but trigger no actions · a debug overlay shipped as the player's HUD.

## Report

The interface's intent and the states covered, the files changed, pictures of each state at
each target size, findings on fit and overlap, the safe area and touch target sizes where they
apply, and what's still weak.
