# Three.js Image Generator Pairing

Use `threejs-image-generator` when a strong 2D input improves `threejs-3d-generator` output or when the final asset is 2D rather than 3D. It makes pictures with the Zetta 3D API, or with a Gemini key.

## 2D To 3D Reference Images

Generate clean reference images before image-to-3D for:

- Characters: full-body T-pose or A-pose, neutral expression, visible hands/feet, no cropped limbs.
- Creatures: side/front silhouettes, clear limb count, readable anatomy.
- Vehicles: front/side/three-quarter concepts, clear wheels/thrusters/wings, material zones.
- Buildings: front elevation, roof silhouette, doors/windows, scale cues.
- Weapons/tools: side view, readable handle/blade/barrel proportions, material callouts.
- Props/pickups: centered object, plain background, strong silhouette, no text baked in unless wanted.
- Terrain/world modules: tileable rocks, cliffs, rails, gates, arena pieces, modular set dressing.

For the actual prompt wording (image-to-3D reference, riggable character/creature, texture/material, logo/icon/UI, sky/background), use the templates in `threejs-image-generator`'s SKILL.md under "Prompt Patterns" — that skill is the canonical source. The notes here cover only how those references pair into the 3D pipeline.

## 2D-Only Assets

Textures, trim sheets, decals, logos, icons, menu art, and backdrop cards go straight to `threejs-image-generator` (its `SKILL.md` lists the cases). Use 3D generation only for objects that need real geometry.

## 3D Generator Handoff

Make the reference with `zetta_image.py make --for-3d`, which gives one whole object on a plain background, square. For a character that needs a tall picture use `--aspect-ratio 3:4` without it. Repeat `--style PICTURE` to keep a faction's palette and materials consistent. Then:

1. Save the image in the working project, usually `assets/concepts/`.
2. Look at it. Fix a cropped limb or a fused prop now, with `zetta_image.py edit`; it is far cheaper than a model.
3. Use the `threejs-3d-generator` `image` command with `--image <path>`; the file is uploaded for you.
4. Use `--texture-alignment original_image` when the visual match matters, `geometry` when structural accuracy matters.
5. Use `--delight` when the picture has strong light and shadow painted into it.
6. For something seen from all sides, make left, back and right pictures of the same object with `edit` and use the `views` command.

## Avoid

- Crowded scene images for single-object 3D generation.
- Cropped limbs, hidden backs, extreme perspective, motion blur, or heavy depth of field.
- Tiny UI/logo text in 3D model textures unless text fidelity is noncritical.
