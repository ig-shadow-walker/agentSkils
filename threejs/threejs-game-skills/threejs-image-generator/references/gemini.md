# Pictures with a Gemini Key

The original skill's way: Google's Gemini image API, with the person's own key. Google bills them for it. The script runs with [uv](https://docs.astral.sh/uv/), which fetches the two packages it needs.

## API key

The script reads `--api-key` or `GEMINI_API_KEY`. Keys never go in skill files, game code, or reports.

```bash
uv run <this-skill-dir>/scripts/generate_image.py probe             # GEMINI_API_KEY=SET|MISSING
uv run <this-skill-dir>/scripts/generate_image.py probe --validate  # verifies key + model access (no image credits)
```

Keys defined only in a shell profile can be absent from the process env. If the plain probe unexpectedly prints MISSING, use `threejs-game-director/scripts/probe_asset_credentials.sh`, which sources the profile and probes all the keys.

## Models and Aspect Ratios

> **Preview retirement:** `gemini-3-pro-image-preview` and `gemini-3.1-flash-image-preview` were shut down on June 25, 2026. Use the stable GA models below.

| Model (`--model`) | Best for | Resolutions (`--resolution`) |
| --- | --- | --- |
| `gemini-nano-banana-3` *(default — Nano Banana 3)* | Seamless photorealistic PBR textures, pixel-aligned normal/roughness/AO/height maps (`--thinking-level high`), native RGBA alpha cutouts (`--transparent`), hero concepts, skies, 8K upscale (`--task upscale`), crisp typography | `512px`, `1K`, `2K` *(default)*, `4K`, `8K`, or custom `WxH` |
| `gemini-nano-banana-2.1` | Fast previous-gen Nano Banana alternative | `512px`, `1K`, `2K`, `4K` |
| `gemini-3-pro-image` | Legacy Pro image generation/editing | `1K`, `2K`, `4K` |
| `gemini-3.1-flash-image` | Fast low-cost batch variations and wide banners/trim sheets (`1:4`, `4:1`, `1:8`, `8:1`) | `512px`, `1K`, `2K`, `4K` |
| `gemini-3.1-flash-lite-image` | Rapid draft icons and concept exploration | `512px`, `1K`, `2K` |

Recommended `--aspect-ratio` by asset role: `1:1` for textures, PBR maps, decals, icons, and single-prop 3D inputs · `3:4` for full-body T-pose character sheets · `16:9` or `21:9` for skies, horizon plates, and menu backgrounds · `4:1` for trim sheets and HUD banners (custom `WxH` pixel `--resolution` cannot be combined with `--aspect-ratio`).

## Commands

Run from the game project so output lands in it:

```bash
# Default uses gemini-nano-banana-3 (2K):
uv run <this-skill-dir>/scripts/generate_image.py \
  --prompt "your image description" --filename assets/concepts/output.png \
  --aspect-ratio 1:1 --resolution 2K

# Native transparent RGBA PNG cutout (foliage clusters, icons, decals, HUD badges):
uv run <this-skill-dir>/scripts/generate_image.py \
  --transparent --aspect-ratio 1:1 --resolution 2K \
  --prompt "lush Japanese autumn maple branch cluster with serrated crimson leaves on dark twigs, macro photography" \
  --filename assets/textures/maple_cluster.png

# Pixel-aligned PBR tangent-space normal map from an existing albedo texture:
uv run <this-skill-dir>/scripts/generate_image.py \
  --input-image assets/textures/stone_albedo.png \
  --thinking-level high --resolution 2K \
  --prompt "Convert this exact texture into a pixel-aligned OpenGL tangent-space RGB normal map (+X red right, +Y green up, +Z blue out, flat neutral #8080FF). Match every stone edge, crack, bevel, and grain pore strictly 1:1 with zero layout shift." \
  --filename assets/textures/stone_normal.png

# Pixel-aligned grayscale PBR roughness / ambient occlusion map:
uv run <this-skill-dir>/scripts/generate_image.py \
  --input-image assets/textures/stone_albedo.png \
  --thinking-level high --resolution 2K \
  --prompt "Convert this exact texture into a pixel-aligned linear grayscale PBR roughness map (dark = wet/glossy puddles, bright = rough dry stone and moss). Match every stone, puddle, and mortar seam strictly 1:1 with zero layout shift." \
  --filename assets/textures/stone_roughness.png

# Wide panoramic sky/horizon plate:
uv run <this-skill-dir>/scripts/generate_image.py \
  --aspect-ratio 21:9 --resolution 4K \
  --prompt "wide moonlit mountain shrine valley backdrop plate, readable horizon, no foreground subject" \
  --filename assets/textures/sky-backdrop.png

# Upscale an approved texture or splash plate (up to 4K/8K):
uv run <this-skill-dir>/scripts/generate_image.py \
  --input-image assets/textures/hero.png --task upscale --resolution 4K \
  --prompt "Preserve exact details while crispening fine micro-texture and grain." \
  --filename assets/textures/hero_4k.png
```

*Note: Native `image_config.background` / `image_config.task` fields are enabled on Vertex AI; on Gemini Developer API (`v1beta`), `generate_image.py` automatically retries with prompt-guided transparency if `v1beta` rejects those fields. For strict alpha cutouts on `v1beta`, pairing Nano Banana 3 with a uniform solid `#FFFFFF` or `#00FF00` studio key prompt yields razor-clean downstream alpha mattes.*

Resolution: `512px` / `1K` for quick concepts, icons, and drafts · `2K` *(default)* for production references, image-to-3D, seamless PBR textures, PBR normal/roughness/AO maps, foliage cutouts, UI panels · `4K` / `8K` for hero splash art, master panoramas, and upscaled sky plates.
