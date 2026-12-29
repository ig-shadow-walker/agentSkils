---
name: z3d-animate
description: Making animations for characters with z3d animate, in Z3D and three.js games - walks, runs, idles, jumps, punches, sword swings, flips and emotes posed from words or pictures, animations from FBX and GLB files made to fit another skeleton, planted feet, hands holding weapons, faces and fingers, seeing and fixing skin weights, and the editor window where a person watches and edits the same animation. Use when a character needs a new animation, when one looks wrong (sliding feet, stiff arms, a loop that jumps), when its skin or clothes stretch, tear or follow the wrong bone as it moves (skin weights, weight painting), or when someone wants to edit animation or weights by hand.
---

# Making animations

`z3d animate` makes and edits a character's animations without the game running. Agents use the
commands, people use the window (`z3d animate open`), both on the same file, at the same time.

## Files

- `animations/<name>.moves.json`: the animation file, all its clips, with their keys. Keep it in git.
- `assets/animations/<name>.glb` (`public/animations/<name>.glb` in a three.js game): what the game
  plays, written again after every change. Never edit it. It holds motion only.
- The character's model: only the skin weights in it ever change, and only by a `weights-` operation.
- `.z3d/animate/<name>/`: undo history and pictures. Not in git.

## How places and turns are said

- Places are `[left, up, forward]` in metres, the character's own left, up from the floor.
- Turns are `{pitch, yaw, roll}` in degrees from the resting pose: pitch + bends forward, yaw +
  turns to its left, roll + tilts to its left. So a backward lean is a negative pitch.
- Time is in whole frames, 30 a second unless the clip says otherwise.
- Bones by what they are (`hips`, `chest`, `head`, `left hand`) or by their own names.

## The way to work

1. Start, then read the body's size. Everything you place is a share of `height` and
   `hips_rest_at`:
   ```sh
   z3d animate new hero --model models/hero.glb
   z3d animate info hero
   ```
2. Plan the key poses and their frames before writing any: wind-up, action, hold, follow-through,
   settle. A few strong poses of the whole body beat many small keys.
3. Write them as one list. It's all or nothing, and one undo. Long lists go in a file (`@walk.json`)
   or come from a script on stdin (`-`):
   ```sh
   z3d animate do hero '[{"op":"new-clip","name":"Nod","length":30},{"op":"turn","frame":15,"bones":{"head":{"pitch":20}}},{"op":"tidy","action":"close-loop"}]'
   ```
   Fix what it says is `too far by`: that hand or foot didn't get there.
4. Look at it, from the side and the front, every time. Numbers don't show a bad pose:
   ```sh
   z3d animate look hero --clip Nod --count 8 --sides left,front
   z3d animate check hero --clip Nod
   ```
   `check` finds sliding feet, feet through the floor, jumps and loops that don't close, each with its fix.
5. `z3d animate ops` lists every operation with its fields; `z3d animate ops reach` shows one.

In a list, `clip` and `frame` are remembered from one operation to the next. `z3d animate undo hero`
takes a whole list back.

## Posing well

- Hands and feet: `reach`. The rest of the body: `turn`. Up, down and sideways: `move`, which moves the hips.
- `bend` says where the elbow or knee points: knees `[0,0,1]`, a hanging arm's elbow back and
  a little out, `[0.3,-0.4,-1]` for the left.
- `pin` the feet that stand before moving the hips: the knees then bend by themselves.
- Order inside a pose: hips, spine, then reach the hands, then `hand` for the fingers.
- Move the hips and turn the chest in every pose, even a punch: arms moving alone look dead.
- Arms and head arrive 2 to 4 frames after the hips. Strikes speed up into the hit: `between` with
  `"ease":"in"`, then hold the hit 2 to 3 frames (`pause`, or `pose` `copy`).
- A model rests in a T or A pose. A limb with no key stays out like that: hang the arms first.
- A half-cycle flipped makes the other half: `{"op":"pose","action":"copy-flipped","frame":0,"to":[16]}`.

## Starting points

H is `height`, hip is the second number of `hips_rest_at`, foot is `left-foot`'s `rests_at` (the
right one has minus its first number). Adjust them after a look.

| Clip | Poses |
| --- | --- |
| Hanging hands | reach `[±0.14 H, 0.53 H, 0.03 H]`, `hand` `relaxed` |
| Idle, 90 frames, loops | feet pinned. 0: hips `[0.006 H, hip - 0.012 H, 0]`, chest pitch 1. 45: hips `[-0.006 H, hip - 0.018 H, 0]`. 50: chest pitch 4, head yaw 4. `close-loop` |
| Walk, 32 frames, loops | 0, left foot front: hips `hip - 0.03 H`, yaw -8, chest yaw 14; left foot at foot + `[0, 0.01 H, 0.17 H]` pitch -18; right foot at foot + `[0, 0.035 H, -0.17 H]` pitch 28; right hand `[-0.12 H, 0.53 H, 0.10 H]`, left hand `[0.13 H, 0.52 H, -0.09 H]`. 8: hips `[0.012 H, hip - 0.005 H, 0]`; left foot at rest; right foot at foot + `[0, 0.07 H, -0.02 H]` pitch 20. 16 and 24: 0 and 8 flipped. `close-loop` |
| Jump, 40 frames | feet pinned 0 to 13 and from 25. 8: hips `hip - 0.13 H`, chest pitch 28, hands back `[±0.16 H, 0.42 H, -0.17 H]`. 13: hips `hip + 0.02 H`, chest 0, hands up `[±0.16 H, 0.9 H, 0.18 H]`. 19: hips `hip + 0.22 H`, feet at foot + 0.3 H up, pitch 25. 25: hips `hip`, feet at rest. 29: hips `hip - 0.1 H`, chest pitch 20. 40: standing |

A right punch on a character 1.7 m tall, to scale and change:
```json
[{"op":"new-clip","name":"Punch","length":30,"loop":false},
 {"op":"move","frame":0,"by":[0,-0.1,0],"from":"rest"},
 {"op":"reach","limb":"left-foot","to":[0.14,0.1,0.22]},
 {"op":"reach","limb":"right-foot","to":[-0.16,0.1,-0.28],"angle":{"yaw":-35}},
 {"op":"pin","limb":"left-foot","from":0},{"op":"pin","limb":"right-foot","from":0},
 {"op":"turn","bones":{"hips":{"yaw":-25},"chest":{"pitch":10,"yaw":-10},"head":{"yaw":5}}},
 {"op":"reach","limb":"left-hand","to":[0.06,1.3,0.42],"bend":[0.5,-1,0]},
 {"op":"reach","limb":"right-hand","to":[-0.16,1.25,0.2],"bend":[-0.6,-1,-0.3]},
 {"op":"hand","side":"both","shape":"fist"},
 {"op":"pose","action":"copy","to":[6,30]},
 {"op":"turn","frame":10,"bones":{"hips":{"yaw":-40}}},
 {"op":"turn","frame":14,"bones":{"hips":{"yaw":30},"chest":{"pitch":12,"yaw":25},"head":{"yaw":-5}}},
 {"op":"move","frame":14,"by":[0,-0.02,0.12]},
 {"op":"reach","frame":14,"limb":"right-hand","to":[0,1.4,0.75]},
 {"op":"reach","frame":14,"limb":"left-hand","to":[0.14,1.32,0.25],"bend":[0.6,-1,0]},
 {"op":"between","frame":12,"ease":"in"},
 {"op":"pose","frame":14,"action":"copy","to":[17]}]
```

## Animations from other files

- `z3d animate import hero ~/Downloads/Kick.fbx --simplify` brings in FBX, GLB or glTF motion, also
  made for another skeleton. Add `--in-place` when the game moves the character itself. Files of one
  pack go in one command; if they have no resting pose, add the pack's T-pose file.
- `z3d animate new hero --model models/hero.glb --takes` starts with the model's own animations.
- Imported motion has a key on every frame. To change it, spread the change:
  `{"op":"turn","frame":12,"add":true,"bones":{"chest":{"pitch":10}},"over":[10,20],"fade":6}`.
- Build bigger moves from pieces: `join` (one clip after another), `borrow` (the arms of one clip over
  the legs of another), `spin` (flips and turns), `speed`, `cut`, `travel`, `keep-still`.

## Weapons and other props

`{"op":"prop","name":"Sword","model":"models/sword.glb","bone":"right hand","grip":true}` puts a model
in the hand and closes the fingers round it, to pose with; `z3d animate measure hero Sword` finds the
frame where its tip is fastest, where the hit belongs. Props aren't in the game's GLB: in the game,
attach the model to the hand's bone (`z3d animate info` gives the place), or use
`z3d animate export hero --with-model --to assets/models/hero-moves.glb` for one file with everything.

## Skin weights

Skin weights say how much each bone moves each point of the skin. Wrong ones stretch or tear the
surface: a coat follows a hand, a buckle floats off, a sleeve stays behind. Check them on every
character that's new here, before blaming an animation:
```sh
z3d animate weights hero
```
It puts the character through seven test poses and all its clips, and lists the troubles worst first:
`w1`, `w2`, what is wrong, in which pose and frame, which bone. `score` 0 is clean. `bad` ones show;
slight ones usually don't. Look before and after every fix, at the pose it's worst in:
```sh
z3d animate look hero --weights w1
z3d animate look hero --weights all --poses all
```
The first shows how much the bone behind the trouble holds, from blue (a little) to red (all of it).
The second gives every bone a colour of its own, in all the test poses.
Unless the person asked for weights to be fixed, tell them what you found and ask once before the
first fix: it changes the model's file. Then:

1. `z3d animate do hero '{"op":"weights-fix"}'` tries what usually helps on every bad trouble and
   keeps only what moves better in every pose. When its answer has `starting_over_scores`, weighing that
   part again would do far better than small mends: do `weights-again` on it and look at the result.
2. For what's left, work on the worst, the smallest fix first:

| It says | Fix |
| --- | --- |
| follows a bone it shouldn't | `{"op":"weights-take-off","trouble":"w1"}` |
| comes away, or goes round a limb but doesn't go with it | `{"op":"weights-follow","trouble":"w1"}` |
| pulled, or falls in at a joint | `{"op":"weights-smooth","trouble":"w1"}` |
| a hard piece bends: hat, helmet, armour | `{"op":"weights-give","to":"head","part":"Hat"}` |
| one side moves well, the other doesn't | `{"op":"weights-mirror","from":"left"}` |
| a whole part is hopeless, or a dressed body is all one mesh | `{"op":"weights-again","part":"Coat"}` |
| only a small spot | `{"op":"weights-paint","bone":"chest","dabs":[[0.1,1.3,0.12]],"radius":0.05}` |

3. Read the answer: `score_before`, and the new score and troubles under `now`. The numbers `w1`, `w2`
   change with every fix, so take them from there.
4. Look once more at the worst pose. A better score with a sleeve off its arm is no fix.

Stop after six rounds, or two that bring nothing, and say what's left.

- A change that moves worse is refused and taken back. `"keep": true` keeps it all the same.
- `part` names one piece of the model; `z3d animate weights hero --parts` lists them with their bones.
  `near` with `radius`, `side`, `above` and `below` narrow an operation down to a spot.
- `z3d animate undo hero` puts the old weights back. The model has to be a GLB.
- Weights can't mend everything. Parts grown together in one surface (a hand and a skirt) have to be
  split in the model, a joint with few polygons stays sharp, and a long cape or coat that must swing
  wants cloth physics.
- In the window it's the Weights tab: colours, test poses, the list with Show and Fix, and a brush.

## From a picture

Put the picture on a frame, read off the joints under the pixel grid, then compare:
```sh
z3d animate do hero '{"op":"picture","clip":"Punch","file":"refs/punch.png","frame":0,"view":-90}'
z3d animate look hero --clip Punch --reference 0
```
Then `pose-from` with the pixels of the joints you can see (`z3d animate ops pose-from`). Left and
right are the character's own. Depth is a guess in a flat picture: check it from the side.

## With a person

- `z3d animate open hero` opens the window in their browser. They see each change as you make it, and
  can drag joints, move keys, paint skin weights, drop FBX files and pictures on it, and undo your changes or their own.
- Offer it when they want to watch, or when they care about a detail that's quicker shown than said.
- `z3d animate info hero` has `person_sees`: the clip, frame and joint they're on. That's what "this
  pose" and "that arm" mean. `z3d animate history hero` shows who changed what.
- Read the file again before you continue after them: their edits count.

## In the game

A Z3D game: name the GLB in the character's animation file (see the `z3d-animation` skill). While the
game runs, every change shows in it at once, mended weights too. A three.js game shows them when its page
is loaded again.
```toml
# assets/animations/hero.anim.toml
model = "models/hero.glb"
clips = ["animations/hero.glb"]
start = "idle"
transitions = [{ from = "idle", to = "punch", when = "punch" }, { from = "punch", to = "idle" }]
[params]
punch = "trigger"
[states]
idle = "Idle"
punch = { clip = "Punch", loop = false }
```

A three.js game: load both files, and play the clips on the model:
```ts
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Game } from "../z3d";

export async function hero(game: Game): Promise<void> {
  const loader = new GLTFLoader();
  const [model, moves] = await Promise.all([loader.loadAsync("models/hero.glb"), loader.loadAsync("animations/hero.glb")]);
  game.scene.add(model.scene);
  const mixer = new THREE.AnimationMixer(model.scene);
  const play = (name: string) => mixer.clipAction(THREE.AnimationClip.findByName(moves.animations, name));
  const idle = play("Idle").play();
  const punch = play("Punch").setLoop(THREE.LoopOnce, 1);
  mixer.addEventListener("finished", () => idle.reset().crossFadeFrom(punch, 0.2).play());
  game.each((time) => {
    if (game.input.justPressed("jump")) punch.reset().crossFadeFrom(idle, 0.1).play();
    mixer.update(time.delta);
  });
}
```

## Pitfalls

- A walk or run made on the spot slides in `check` on purpose, and it says so. In the game, move the
  character as fast as its feet go.
- `faces` in `info` is the way the model faces in its file. Most face `+z`; one that says `+x` needs a
  quarter turn in the game.
- A prop that changes hands (`prop-move`) floats if the new hand isn't there on that frame.
- A Z3D game can't open a model whose textures are WebP; the animator's error says so. Save it with
  PNG or JPEG textures. (The window and three.js games open them.)
- FBX is read, not written: animations go out as GLB.
