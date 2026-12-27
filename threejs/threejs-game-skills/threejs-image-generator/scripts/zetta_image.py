#!/usr/bin/env python3
"""Make, edit and cut out pictures for three.js games with the Zetta 3D API.

Standard library only. The key comes from ZETTA_API_KEY (or --api-key); it is sent to the API and nowhere else.

Written by Zetta 3D for its version of Majid Manzarpour's threejs-game-skills. The original's own script, for a
Gemini key, is generate_image.py beside this one.
"""

from __future__ import annotations

import argparse
import base64
from http.client import HTTPException
import json
import os
from pathlib import Path
import ssl
import sys
import time
from typing import Any
from urllib import error, request

BASE_URL = "https://api.zetta3d.ai/api"
USER_AGENT = "zetta-threejs-skills/1.0"
KEYS_PAGE = "https://zetta3d.ai/api-keys"
RATIOS = ("1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9")
EXTENSIONS = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/svg+xml": ".svg"}
MAX_PICTURE = 7_500_000  # 10,000,000 characters of base64
MAX_REQUEST = 16_000_000
MAPS = {
    "normal": "Convert this exact texture into a pixel-aligned OpenGL tangent-space RGB normal map (+X red right, +Y green up, +Z blue out, flat neutral #8080FF).",
    "roughness": "Convert this exact texture into a pixel-aligned linear grayscale PBR roughness map (dark = wet or glossy, bright = rough and matte).",
    "ao": "Convert this exact texture into a pixel-aligned linear grayscale ambient occlusion map (dark = deep crevices, white = exposed surfaces).",
    "height": "Convert this exact texture into a pixel-aligned linear grayscale height map (black = lowest, white = highest).",
    "metalness": "Convert this exact texture into a pixel-aligned linear grayscale PBR metalness map (white = bare metal, black = everything else, no in-between greys on clean surfaces).",
    "emissive": "Convert this exact texture into a pixel-aligned emissive map: keep only the parts that glow, in their own colour, on pure black.",
}
ALIGNED = " Match every edge, seam and grain strictly 1:1 with zero layout shift, cropping or warping. Output only the map."


class PictureError(RuntimeError):
    def __init__(self, message: str, code: int = 2, hint: str | None = None):
        super().__init__(message)
        self.code = code
        self.hint = hint


def key_from(args: argparse.Namespace) -> str:
    key = (args.api_key or os.environ.get("ZETTA_API_KEY") or "").strip()
    if not key:
        raise PictureError("No Zetta 3D API key.", 3, f"The person makes one at {KEYS_PAGE} (API keys come with a paid plan) and sets ZETTA_API_KEY.")
    return key


def trust() -> ssl.SSLContext:
    """The usual certificates. Python from python.org has none on a Mac until its installer script is run: use the system's."""
    context = ssl.create_default_context()
    if not ssl.get_default_verify_paths().cafile and not context.cert_store_stats()["x509_ca"]:
        for bundle in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt"):
            if Path(bundle).is_file():
                context.load_verify_locations(bundle)
                break
    return context


def call(key: str, method: str, path: str, body: dict[str, Any] | None = None, timeout: int = 60) -> dict[str, Any]:
    base = (os.environ.get("ZETTA_API_URL") or BASE_URL).rstrip("/")
    data = json.dumps(body).encode("utf-8") if body is not None else None
    if data is not None and len(data) > MAX_REQUEST:
        raise PictureError("The pictures are too large together. Send fewer or smaller ones (16 MB in all).")
    waited = 0
    while True:
        req = request.Request(base + path, data=data, method=method)
        req.add_header("User-Agent", USER_AGENT)
        req.add_header("Accept", "application/json")
        # Unredirected: a redirect never carries the key to another host.
        req.add_unredirected_header("Authorization", f"Bearer {key}")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with request.urlopen(req, timeout=timeout, context=trust()) as answer:
                return json.loads(answer.read())
        except error.HTTPError as exc:
            try:
                said = json.loads(exc.read())
            except (ValueError, OSError, HTTPException):
                said = {}
            finally:
                exc.close()
            said = said if isinstance(said, dict) else {}
            code, message = said.get("code"), said.get("message")
            if isinstance(message, list):
                message = "; ".join(map(str, message))
            # Too many a minute: nothing was made, so waiting and asking again is safe.
            if exc.code == 429 and waited < 120:
                try:
                    delay = min(60.0, max(1.0, float((exc.headers or {}).get("Retry-After") or 10)))
                except ValueError:
                    delay = 10.0
                print(f"Too many requests; waiting {delay:g} s.", file=sys.stderr, flush=True)
                time.sleep(delay)
                waited += delay
                continue
            hint = None
            if exc.code == 401:
                hint = f"The key was refused. The person can check it at {KEYS_PAGE}."
            elif code and "PLAN" in str(code):
                hint = "The person's plan doesn't include this. Say so once and carry on with what it does include."
            raise PictureError(f"HTTP {exc.code}{f' {code}' if code else ''}{f': {message}' if message else ''}", 3 if exc.code == 401 else 2, hint) from exc
        except (error.URLError, OSError, HTTPException, ValueError) as exc:
            hint = "The picture may have been made: look with `list` before asking again." if method == "POST" else None
            raise PictureError(f"The connection failed: {exc}", 11, hint) from exc


def type_of(content: bytes, name: str) -> str:
    if content.startswith(b"\x89PNG"):
        return "image/png"
    if content.startswith(b"\xff\xd8"):
        return "image/jpeg"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    raise PictureError(f"{name}: send a PNG, JPEG or WebP picture.")


def picture(path: str) -> dict[str, str]:
    file = Path(path).expanduser()
    if not file.is_file():
        raise PictureError(f"No such file: {file}")
    content = file.read_bytes()
    if len(content) > MAX_PICTURE:
        raise PictureError(f"{file.name} is {len(content) / 1e6:.1f} MB; the most is 7.5 MB. Make it smaller first.")
    return {"data": base64.b64encode(content).decode("ascii"), "contentType": type_of(content, file.name)}


def source(value: str) -> dict[str, Any]:
    """A picture already in the library by its id, or a file."""
    return {"sourcePostId": int(value)} if value.isdigit() else {"image": picture(value)}


def sources(values: list[str]) -> dict[str, Any]:
    ids = [int(value) for value in values if value.isdigit()]
    files = [picture(value) for value in values if not value.isdigit()]
    return {**({"sourcePostIds": ids} if ids else {}), **({"images": files} if files else {})}


def save(images: list[dict[str, Any]], out: str) -> list[str]:
    """Write each picture. The name keeps to the format that came back, so a PNG is never called .jpg."""
    if not images:
        raise PictureError("No picture came back.")
    target = Path(out).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    paths = []
    for index, image in enumerate(images):
        extension = EXTENSIONS.get(image.get("contentType") or "", target.suffix or ".png")
        same = extension == target.suffix.lower() or (extension == ".jpg" and target.suffix.lower() == ".jpeg")
        path = target.with_name(f"{target.stem}{f'-{index + 1}' if index else ''}{target.suffix if same else extension}")
        path.write_bytes(base64.b64decode(image["base64"]))
        paths.append(str(path))
    return paths


def finish(answer: dict[str, Any], out: str) -> None:
    files = save(answer.get("images") or [], out)
    print(json.dumps({name: value for name, value in {"pictureId": answer.get("postId"), "model": answer.get("model"), "files": files, "text": answer.get("text")}.items() if value}, indent=2, ensure_ascii=False))


def shape(args: argparse.Namespace) -> dict[str, Any]:
    return {name: value for name, value in {"model": args.model, "aspectRatio": args.aspect_ratio, "resolution": args.resolution}.items() if value}


def cmd_make(args: argparse.Namespace) -> None:
    body = {"prompt": args.prompt, **shape(args)}
    if args.for_3d or args.scene_for_3d:
        body["for3D"] = True
    if args.scene_for_3d:
        body["subject"] = "environment"
    if args.style:
        body["styleReferences"] = [picture(path) for path in args.style[:3]]
    finish(call(key_from(args), "POST", "/2d/generate", body, 180), args.out)


def cmd_edit(args: argparse.Namespace) -> None:
    body = {"prompt": args.prompt, **source(args.image), **shape(args)}
    if args.for_3d:
        body["for3D"] = True
    finish(call(key_from(args), "POST", "/2d/img-edit", body, 180), args.out)


def cmd_map(args: argparse.Namespace) -> None:
    prompt = MAPS[args.kind] + ALIGNED + (f" {args.note}" if args.note else "")
    finish(call(key_from(args), "POST", "/2d/img-edit", {"prompt": prompt, "textureMap": True, "fast": True, **source(args.image)}, 180), args.out)


def cmd_combine(args: argparse.Namespace) -> None:
    if not 2 <= len(args.image) <= 14:
        raise PictureError("combine takes 2 to 14 pictures.")
    finish(call(key_from(args), "POST", "/2d/img-compose", {"prompt": args.prompt, **sources(args.image), **shape(args)}, 180), args.out)


def cmd_background(args: argparse.Namespace) -> None:
    content = picture(args.image)
    answer = call(key_from(args), "POST", "/tools/rembg", {"image": content["data"]}, 180)
    finish({"images": [{"base64": answer["image"], "contentType": answer.get("contentType") or "image/png"}]}, args.out)


def cmd_tool(args: argparse.Namespace) -> None:
    needs = {"cutout": ("image",), "remove": ("image", "target"), "replace": ("image", "target", "prompt"), "sticker": ("prompt",), "scene": ("image", "prompt"), "layers": ("image",), "vector": ("image",), "upscale": ("image",), "reframe": ("image", "aspect_ratio")}[args.tool]
    missing = [f"--{name.replace('_', '-')}" for name in needs if not getattr(args, name)]
    if missing:
        raise PictureError(f"{args.tool} needs {' and '.join(missing)}.")
    body: dict[str, Any] = {"tool": "select" if args.tool in {"remove", "replace"} else args.tool, **shape(args)}
    if args.tool != "sticker":
        body.update(source(args.image))
    if args.target:
        body["target"] = args.target
    if args.tool in {"remove", "replace"}:
        body["action"] = args.tool
    if args.prompt:
        body[{"sticker": "description", "scene": "scene"}.get(args.tool, "instruction")] = args.prompt
    if args.tool == "cutout" and args.centered:
        body["placement"] = "centered"
    if args.tool == "layers" and args.names:
        body["names"] = [name.strip() for name in args.names.split(",") if name.strip()]
    if args.tool == "upscale":
        body["size"] = args.size
    finish(call(key_from(args), "POST", "/2d/tools", body, 300), args.out)


def cmd_probe(args: argparse.Namespace) -> None:
    """KEY=SET or KEY=MISSING, word for word: the other skills quote it."""
    found = bool((args.api_key or os.environ.get("ZETTA_API_KEY") or "").strip())
    print(f"ZETTA_API_KEY={'SET' if found else 'MISSING'}")
    if args.validate and found:
        print(json.dumps({"models": call(key_from(args), "GET", "/2d/models"), "left": call(key_from(args), "GET", "/2d/entitlements")}, indent=2))


def cmd_list(args: argparse.Namespace) -> None:
    print(json.dumps(call(key_from(args), "GET", f"/2d?pageSize={args.limit}"), indent=2, ensure_ascii=False))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Make, edit and cut out pictures for three.js games with the Zetta 3D API.")
    commands = parser.add_subparsers(dest="command", required=True, metavar="command")

    def add(name: str, handler: Any, text: str) -> argparse.ArgumentParser:
        sub = commands.add_parser(name, help=text, description=text)
        sub.set_defaults(handler=handler)
        sub.add_argument("--api-key", help="Instead of ZETTA_API_KEY.")
        return sub

    def writing(sub: argparse.ArgumentParser, shaped: bool = True) -> None:
        sub.add_argument("--out", required=True, help="Where to write the picture.")
        if shaped:
            sub.add_argument("--model", choices=["flash", "pro"], help="flash is quick, pro is best. Left out: the best the plan has.")
            sub.add_argument("--aspect-ratio", choices=RATIOS)
            sub.add_argument("--resolution", choices=["1K", "2K", "4K", "8K"])

    sub = add("probe", cmd_probe, "Is there a key? --validate also asks which picture models the plan has.")
    sub.add_argument("--validate", action="store_true")

    sub = add("make", cmd_make, "A picture from words.")
    sub.add_argument("--prompt", required=True)
    sub.add_argument("--for-3d", action="store_true", help="One whole object on a plain background, ready to turn into a model.")
    sub.add_argument("--scene-for-3d", action="store_true", help="A whole place with clear depth.")
    sub.add_argument("--style", action="append", metavar="PICTURE", help="A picture whose style to follow; up to 3.")
    writing(sub)

    sub = add("edit", cmd_edit, "Change a picture with words.")
    sub.add_argument("--image", required=True, help="A file, or a picture's id.")
    sub.add_argument("--prompt", required=True)
    sub.add_argument("--for-3d", action="store_true")
    writing(sub)

    sub = add("map", cmd_map, "A PBR map that lines up with a texture.")
    sub.add_argument("--image", required=True, help="The colour texture: a file, or a picture's id.")
    sub.add_argument("--kind", required=True, choices=sorted(MAPS))
    sub.add_argument("--note", help="Anything about the surface worth knowing, for example 'the puddles are wet'.")
    writing(sub, shaped=False)

    sub = add("combine", cmd_combine, "One picture out of 2 to 14.")
    sub.add_argument("--image", required=True, action="append", help="A file, or a picture's id. Repeat it.")
    sub.add_argument("--prompt", required=True)
    writing(sub)

    sub = add("background", cmd_background, "Take the background off. Free.")
    sub.add_argument("--image", required=True)
    writing(sub, shaped=False)

    sub = add("tool", cmd_tool, "cutout, remove, replace, sticker, scene, layers, vector, upscale or reframe.")
    sub.add_argument("tool", choices=["cutout", "remove", "replace", "sticker", "scene", "layers", "vector", "upscale", "reframe"])
    sub.add_argument("--image", help="A file, or a picture's id. Not for sticker.")
    sub.add_argument("--target", help="What to cut out, remove or replace.")
    sub.add_argument("--prompt", help="What to put there: the replacement, the new scene, or the sticker.")
    sub.add_argument("--names", help="For layers: 2 to 5 things to lift, back to front, with commas.")
    sub.add_argument("--size", choices=["2K", "4K", "8K"], default="2K", help="For upscale.")
    sub.add_argument("--centered", action="store_true", help="For cutout: centre it instead of leaving it in place.")
    writing(sub)

    sub = add("list", cmd_list, "The pictures in the library, newest first.")
    sub.add_argument("--limit", type=int, choices=range(1, 51), default=10, metavar="1-50")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        args.handler(args)
        return 0
    except PictureError as exc:
        print(json.dumps({"error": {"message": str(exc), **({"hint": exc.hint} if exc.hint else {})}}, ensure_ascii=False), file=sys.stderr)
        return exc.code


if __name__ == "__main__":
    raise SystemExit(main())
