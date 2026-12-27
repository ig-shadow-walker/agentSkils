---
name: threejs-image-generator
description: "Generate and edit 2D image assets for Three.js games with the Zetta 3D API, or with a Gemini key: concept sheets, image-to-3D inputs, texture and material references and their PBR maps, sky and background plates, decals, logos, icons, GUI art, title and menu art, and marketing stills. Use for 2D asset creation or image editing; not for runtime procedural VFX noise/flowmaps (threejs-aaa-vfx-builder) or 3D mesh generation (threejs-3d-generator)."
---

# Three.js Image Generator

The 2D layer for Three.js games: concepts, textures, decals, UI art, and the source images that feed `threejs-3d-generator` for image-to-3D.

From Majid Manzarpour's [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills), modified by Zetta 3D to use its own API; the original's Gemini script is kept as the other choice. See `LICENSE.txt`.

Resolve `<this-skill-dir>` from the actual loaded skill file. Resolve sibling skills beside it first, then use the runner's discovered paths. Do not mix installed versions or assume a particular home directory.

## When to use

- Image-to-3D references: characters, creatures, buildings, ships, cars, weapons, props, pickups, terrain modules.
- Texture and material references: terrain, road, rock, sand, metal, sci-fi panels, trim sheets, decals, hazard labels, signs.
- Environment plates: skies, backdrops, city horizons, nebulas, menu backgrounds, parallax layers.
- UI art: logos, faction marks, icons, item cards, ability badges, cockpit decals, GUI panels, title art.
- Editing an existing image: style variants, cleanup, palette alignment, concept refinement.

For premium graphics work with generation in scope, generate the high-value 2D surfaces rather than defaulting to hand-coded CSS and flat colors. Respect explicitly procedural art and external-service restrictions. Choose assets from the game's design, not a fixed quota of logos, skies, or icons.

## Which one to use

| | Key | Use it |
| --- | --- | --- |
| `scripts/zetta_image.py` | `ZETTA_API_KEY` | first. The same key `threejs-3d-generator` uses, needs only Python 3.10 or later, and has cut-outs, PBR maps, layers and upscaling built in |
| `scripts/generate_image.py` | `GEMINI_API_KEY` | when the person has a Gemini key and no Zetta 3D one, or asks for Gemini, or for 4:1 and 8:1 strips. Read `references/gemini.md` |

```bash
python3 <this-skill-dir>/scripts/zetta_image.py probe             # ZETTA_API_KEY=SET|MISSING
python3 <this-skill-dir>/scripts/zetta_image.py probe --validate  # also asks which picture models the plan has
```

The person makes a Zetta 3D key at https://zetta3d.ai/api-keys; keys come with a paid plan. Pictures cost no credits, but a plan has its own number of Pro pictures. A 4K picture counts as two and an 8K one as ten, a vector as five, an upscale as one, three or ten (2K, 4K, 8K), and layers as one each. So work at 1K or 2K, and go larger only for what the player sees large.

Keys never go in skill files, game code, or reports. Keys defined only in a shell profile can be absent from the process env. If the plain probe unexpectedly prints MISSING, use `threejs-game-director/scripts/probe_asset_credentials.sh`, which sources the profile and probes all the keys.

## Commands

Run from the game project so output lands in it. The file is written in the format that came back, so read the path the command prints.

```bash
# A picture:
python3 <this-skill-dir>/scripts/zetta_image.py make \
  --prompt "your image description" --aspect-ratio 16:9 --resolution 2K --out assets/concepts/output.png

# An object to turn into a 3D model: whole, centred, on a plain background, square:
python3 <this-skill-dir>/scripts/zetta_image.py make --for-3d \
  --prompt "a low-poly wooden treasure chest with iron bands" --out assets/concepts/chest.png

# Keep a faction's look: up to three pictures whose style to follow:
python3 <this-skill-dir>/scripts/zetta_image.py make --for-3d --style assets/concepts/faction.png \
  --prompt "the same faction's watchtower" --out assets/concepts/tower.png

# Change a picture, or put several into one:
python3 <this-skill-dir>/scripts/zetta_image.py edit --image assets/concepts/chest.png \
  --prompt "make the wood darker and add moss at the base" --out assets/concepts/chest-mossy.png
python3 <this-skill-dir>/scripts/zetta_image.py combine --image knight.png --image armour.png \
  --prompt "the knight from the first picture wearing the armour from the second" --out assets/concepts/knight-armoured.png

# PBR maps that line up with a texture (normal, roughness, ao, height, metalness, emissive):
python3 <this-skill-dir>/scripts/zetta_image.py map --kind normal --image assets/textures/stone_albedo.png --out assets/textures/stone_normal.png
python3 <this-skill-dir>/scripts/zetta_image.py map --kind roughness --image assets/textures/stone_albedo.png \
  --note "the puddles are wet" --out assets/textures/stone_roughness.png

# Transparent pictures: take a background off (free), cut one thing out, or make something transparent from the start:
python3 <this-skill-dir>/scripts/zetta_image.py background --image leaf.png --out assets/textures/leaf.png
python3 <this-skill-dir>/scripts/zetta_image.py tool cutout --image scene.png --target "the red lantern" --centered --out assets/ui/lantern.png
python3 <this-skill-dir>/scripts/zetta_image.py tool sticker --prompt "a gold laurel badge, crisp at small sizes" --out assets/ui/badge.png

# More tools:
python3 <this-skill-dir>/scripts/zetta_image.py tool remove  --image menu.png --target "the lamp post on the left" --out assets/ui/menu.png
python3 <this-skill-dir>/scripts/zetta_image.py tool replace --image menu.png --target "the sword" --prompt "a bow" --out assets/ui/menu-bow.png
python3 <this-skill-dir>/scripts/zetta_image.py tool scene   --image hero.png --prompt "a rain-soaked rooftop at night" --out assets/ui/hero-rooftop.png
python3 <this-skill-dir>/scripts/zetta_image.py tool layers  --image menu.png --names "mountains,castle,knight" --out assets/ui/menu.png
python3 <this-skill-dir>/scripts/zetta_image.py tool vector  --image logo.png --out assets/ui/logo.svg
python3 <this-skill-dir>/scripts/zetta_image.py tool reframe --image menu.png --aspect-ratio 9:16 --out assets/ui/menu-phone.png
python3 <this-skill-dir>/scripts/zetta_image.py tool upscale --image hero.png --size 4K --out assets/ui/hero-4k.png
```

`--image` also takes the id of a picture already in the library (`zetta_image.py list`, or the `pictureId` a command printed).

By asset: `1:1` for textures, maps, decals, icons, and single-prop 3D inputs · `3:4` for full-body T-pose character sheets · `16:9` or `21:9` for skies, horizon plates, and menu backgrounds. 1K for quick concepts and icons, 2K for production references, seamless textures and panels, 4K and 8K for splash art and sky plates.

A map is a picture of a map, not a measurement. Look at it on the model under a moving light, and turn a normal map's green channel over (`material.normalScale.y = -1`) if the bumps look like dents.

## Prompt patterns

Image-to-3D reference:
> Create a clean 3D-generation reference image of [asset]. Centered single object, full object visible, plain light background, readable silhouette, clear material zones, game-ready [genre/style], no motion blur, no cropped parts, no text.

Riggable character or creature:
> Create a full-body [T-pose / A-pose / side-view creature] reference for 3D rigging: [details]. Symmetric stance, visible hands/feet/limbs, plain background, readable costume and anatomy layers, no weapon fused to hands.

Texture or material (make the colour texture first, then `map` for each matching PBR map):
> Create a seamless tileable game PBR albedo texture for [surface]. Orthographic flat top-down view, even diffuse overcast lighting, clear material variation, no perspective, no baked strong directional shadows, [style details].

Transparent botanical / cutout sprite (`tool sticker`, which comes back with a transparent background):
> Create a photorealistic isolated studio cutout of [foliage cluster / prop / decal]. Generous clear margin around all edges, crisp fine silhouettes, even diffuse lighting, no drop shadow, no cropping, no text.

Logo, icon, or UI art:
> Create a crisp game UI [logo/icon/badge/panel] for [faction/item/ability]. Transparent-friendly silhouette, high contrast at small size, [genre styling], no tiny unreadable text.

Sky or background:
> Create a wide game background plate of [environment]. Layered depth, readable horizon, [time/weather/style], suitable behind a real-time Three.js scene, no foreground subject.

## Integration

Save concepts and image-to-3D sources under `assets/concepts/`; textures, decals, icons, and GUI sources under `assets/textures/`, `assets/decals/`, or `assets/ui/`. Hand image-to-3D sources to `threejs-3d-generator` by path.

Convert PNGs to runtime formats deliberately: PNG where alpha matters (UI, icons, decals), JPG/WebP/KTX2 for larger opaque textures where the pipeline supports it. The API is a tooling step — never called from game code.

Inspect the image before spending on image-to-3D or dependent variants. Check how runtime images look in the game, not just that the file was written. Preserve useful existing images when the user changes requirements, and update the project note instead of regenerating everything.

## Recovery

For coordinated games use `threejs-game-director/references/asset-recovery.md`. Missing credentials or a plan that doesn't include something permit an honest local alternative; a transient error does not. Distinguish invalid input and authentication from service failures. A picture is made in one request with no resume: after a dropped connection run `zetta_image.py list` before asking again, because the picture may be there. Continue independent game work while only the dependent image work is blocked.

## Report

Prompt and purpose, output path, resolution, whether it was used directly, edited further, or handed to `threejs-3d-generator`, and any remaining work such as compression, UV assignment, alpha cleanup, or atlas packing.
