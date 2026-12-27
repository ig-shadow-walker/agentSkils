#!/usr/bin/env python3
"""Make, rework, rig, animate and download 3D models for three.js games with the Zetta 3D API.

Standard library only. The key comes from ZETTA_API_KEY (or --api-key); it is sent to the API and nowhere else.

Written by Zetta 3D for its version of Majid Manzarpour's threejs-game-skills. The GLB, rig and animation checks and
the checkpoint file handling come from the original's helper (MIT, see LICENSE.txt).
"""

from __future__ import annotations

import argparse
import base64
from contextlib import contextmanager
from email.utils import parsedate_to_datetime
import hashlib
from http.client import HTTPException
import json
import math
import mimetypes
import os
from pathlib import Path
import re
import ssl
import struct
import sys
import tempfile
import time
from typing import Any, Callable, Iterator
from urllib import error, parse, request
import uuid

BASE_URL = "https://api.zetta3d.ai/api"
USER_AGENT = "zetta-threejs-skills/1.0"
KEYS_PAGE = "https://zetta3d.ai/api-keys"

FINAL = {"success", "failed", "cancelled"}
ATTEMPTS = 4
RETRY_DELAY_CAP = 60
UPLOAD_PIECE = 8 * 1024 * 1024
MAX_PICTURE = 32 * 1024 * 1024
MAX_MODEL = 512 * 1024 * 1024

ENGINES = {"n3": "n3", "n2.5": "n25", "np1": "np1", "np1.5": "np15"}
PICTURE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
MODEL_EXTENSIONS = {".glb", ".fbx", ".obj", ".zip"}
BODIES = ("biped", "quadruped", "hexapod", "octopod", "avian", "serpentine", "aquatic", "others")
BONE_NAMES = ("standard", "mixamo", "unity", "unreal", "vrm", "actorcore")
BIPED_ANIMATIONS = ("idle", "walk", "run", "jump", "climb", "dive", "slash", "shoot", "hurt", "fall", "turn")
ANIMATIONS = {
    "biped": BIPED_ANIMATIONS,
    "quadruped": ("walk",),
    "hexapod": ("walk",),
    "octopod": ("walk",),
    "serpentine": ("march",),
    "aquatic": ("march",),
    "avian": (),
    "others": (),
}
MAX_ANIMATIONS = 5

EXIT = {
    "missing_credentials": 3,
    "credentials": 3,
    "plan": 4,
    "exhausted_credits": 5,
    "spend_not_confirmed": 5,
    "busy": 7,
    "job_failed": 9,
    "pending": 10,
    "transient": 11,
}


class AssetError(RuntimeError):
    def __init__(self, message: str, category: str = "invalid_input", *, code: str | None = None, hint: str | None = None, retry_after: float | None = None):
        super().__init__(message)
        self.category = category
        self.code = code
        self.hint = hint
        self.retry_after = retry_after


def say(*parts: object) -> None:
    """Progress goes to stderr; stdout carries the result as JSON."""
    print(*parts, file=sys.stderr, flush=True)


def show(value: Any) -> None:
    print(json.dumps(value, indent=2, ensure_ascii=False))


# ---------------------------------------------------------------------------------------------- the API


def base_url() -> str:
    return (os.environ.get("ZETTA_API_URL") or BASE_URL).rstrip("/")


def key_from(args: argparse.Namespace) -> str:
    key = (getattr(args, "api_key", None) or os.environ.get("ZETTA_API_KEY") or "").strip()
    if not key:
        raise AssetError(
            "No Zetta 3D API key.",
            "missing_credentials",
            hint=f"The person makes one at {KEYS_PAGE} (API keys come with a paid plan) and sets ZETTA_API_KEY.",
        )
    return key


def category_of(status: int, code: str | None) -> str:
    if code == "INSUFFICIENT_CREDITS" or status == 402:
        return "exhausted_credits"
    if code and ("PLAN" in code or code == "API_KEY_NOT_ALLOWED"):
        return "plan"
    if status in {401, 403}:
        return "credentials"
    if code == "JOB_LIMIT_REACHED":
        return "busy"
    if status in {408, 425, 429} or status >= 500:
        return "transient"
    return "invalid_input"


HINTS = {
    "exhausted_credits": "Tell the person; don't buy credits for them. Finished work is kept.",
    "plan": "The person's plan doesn't include this. Say so once and carry on with what it does include.",
    "credentials": f"The key was refused. The person can check it at {KEYS_PAGE}.",
    "busy": "The plan's number of jobs is already running. Wait for one to finish, then run this again.",
}


def trust() -> ssl.SSLContext:
    """The usual certificates. Python from python.org has none on a Mac until its installer script is run: use the system's."""
    context = ssl.create_default_context()
    if not ssl.get_default_verify_paths().cafile and not context.cert_store_stats()["x509_ca"]:
        for bundle in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt"):
            if Path(bundle).is_file():
                context.load_verify_locations(bundle)
                break
    return context


def retry_after(headers: Any) -> float | None:
    value = headers.get("Retry-After") if headers else None
    if value is None:
        return None
    try:
        delay = float(value)
    except ValueError:
        try:
            delay = parsedate_to_datetime(value).timestamp() - time.time()
        except (TypeError, ValueError, OverflowError):
            return None
    return min(RETRY_DELAY_CAP, max(0.0, delay))


def once(req: request.Request, timeout: int) -> tuple[bytes, Any]:
    try:
        with request.urlopen(req, timeout=timeout, context=trust()) as answer:
            return answer.read(), answer.headers
    except error.HTTPError as exc:
        code = message = None
        try:
            body = json.loads(exc.read())
            if isinstance(body, dict):
                code = body.get("code") if isinstance(body.get("code"), str) else None
                said = body.get("message")
                message = "; ".join(map(str, said)) if isinstance(said, list) else said
        except (ValueError, OSError, HTTPException):
            pass
        finally:
            exc.close()
        category = category_of(exc.code, code)
        raise AssetError(
            f"HTTP {exc.code}{f' {code}' if code else ''}{f': {message}' if message else ''}",
            category,
            code=code,
            hint=HINTS.get(category),
            retry_after=retry_after(exc.headers),
        ) from exc
    except (error.URLError, OSError, HTTPException) as exc:
        raise AssetError(f"{req.get_method()} was interrupted: {exc}", "transient") from exc


def patiently(operation: Callable[[], Any]) -> Any:
    """Try again after a passing failure. Only for reads, uploads and calls that carry an Idempotency-Key."""
    for attempt in range(ATTEMPTS):
        try:
            return operation()
        except AssetError as exc:
            if exc.category != "transient" or attempt + 1 == ATTEMPTS:
                raise
            delay = min(RETRY_DELAY_CAP, max(2**attempt, exc.retry_after or 0))
            say(f"{exc} Trying again in {delay:g} s ({attempt + 1}/{ATTEMPTS - 1}).")
            time.sleep(delay)


def call(key: str, method: str, path: str, body: Any = None, *, idempotency_key: str | None = None, timeout: int = 90) -> Any:
    data = json.dumps(body).encode("utf-8") if body is not None else None

    def go() -> Any:
        req = request.Request(base_url() + path, data=data, method=method)
        req.add_header("User-Agent", USER_AGENT)
        req.add_header("Accept", "application/json")
        # Unredirected: a redirect never carries the key to another host.
        req.add_unredirected_header("Authorization", f"Bearer {key}")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        if idempotency_key:
            req.add_header("Idempotency-Key", idempotency_key)
        raw, _ = once(req, timeout)
        if not raw:
            return None
        try:
            return json.loads(raw)
        except ValueError as exc:
            raise AssetError("The API answered with something that isn't JSON.", "transient") from exc

    return patiently(go)


def account(key: str) -> dict[str, Any]:
    user = (call(key, "GET", "/auth/me") or {}).get("user") or {}
    credits = sum(v for v in ((user.get("credits") or {}).get("threeD") or {}).values() if isinstance(v, (int, float)))
    return {"plan": user.get("paymentPlan"), "credits": credits}


# ---------------------------------------------------------------------------------------------- uploads


def is_url(value: str) -> bool:
    return value.startswith(("http://", "https://"))


def put(url: str, content_type: str, data: bytes) -> None:
    def go() -> None:
        req = request.Request(url, data=data, method="PUT")
        req.add_header("User-Agent", USER_AGENT)
        req.add_header("Content-Type", content_type)
        once(req, 100)

    patiently(go)


def upload(key: str, path: Path) -> dict[str, Any]:
    """Send a picture or a model from this machine. Answers its `fileUrl` (valid for a day), `key` and `bytes`."""
    if not path.is_file():
        raise AssetError(f"No such file: {path}")
    extension = path.suffix.lower()
    size = path.stat().st_size
    if extension in PICTURE_TYPES:
        reserve, limit = {"contentType": PICTURE_TYPES[extension]}, MAX_PICTURE
    elif extension == ".glb":
        reserve, limit = {"contentType": "model/gltf-binary"}, MAX_MODEL
    elif extension in MODEL_EXTENSIONS:
        reserve, limit = {"contentType": "application/octet-stream", "extension": extension[1:]}, MAX_MODEL
    else:
        raise AssetError(f"{path.name}: send a .png, .jpg or .webp picture, or a .glb, .fbx, .obj or .zip model.")
    if not size or size > limit:
        raise AssetError(f"{path.name} is {size} bytes; it must be between 1 byte and {limit // 1024 // 1024} MB.")
    place = call(key, "POST", "/3d/uploads", reserve)
    url = place["uploadUrl"]
    content_type = (place.get("headers") or {}).get("Content-Type") or reserve["contentType"]
    say(f"Uploading {path.name} ({size / 1024 / 1024:.1f} MB)")
    if size <= UPLOAD_PIECE:
        put(url, content_type, path.read_bytes())
    else:
        upload_in_pieces(url, content_type, path, size)
    return {"fileUrl": place["fileUrl"], "key": place["key"], "bytes": size}


def upload_in_pieces(url: str, content_type: str, path: Path, size: int) -> None:
    parts = parse.urlsplit(url)
    ticket = parse.parse_qs(parts.query)["ticket"][0]

    def at(suffix: str, **query: Any) -> str:
        return parse.urlunsplit((parts.scheme, parts.netloc, f"{parts.path}/multipart{suffix}", parse.urlencode({"ticket": ticket, **query}), ""))

    def post(address: str) -> bytes:
        def go() -> bytes:
            req = request.Request(address, data=b"", method="POST")
            req.add_header("User-Agent", USER_AGENT)
            return once(req, 100)[0]

        return patiently(go)

    upload_id = json.loads(post(at("")))["uploadId"]
    count = 0
    with path.open("rb") as handle:
        while piece := handle.read(UPLOAD_PIECE):
            count += 1
            put(at("/part", uploadId=upload_id, part=count), content_type, piece)
    post(at("/complete", uploadId=upload_id, parts=count, bytes=size))


def picture_address(key: str, picture: str) -> str:
    return picture if is_url(picture) else upload(key, Path(picture).expanduser())["fileUrl"]


def source_model(key: str, value: str, title: str | None = None) -> dict[str, Any]:
    """What a tool works on: a model id, the address of a file, or a file on this machine (added to the library, free)."""
    if value.isdigit():
        return {"sourcePostId": int(value)}
    if is_url(value):
        return {"sourceFileUrl": value}
    path = Path(value).expanduser()
    sent = upload(key, path)
    if path.suffix.lower() in PICTURE_TYPES:
        raise AssetError(f"{path.name} is a picture; this needs a model.")
    added = call(key, "POST", "/3d/uploads/post", {"key": sent["key"], "bytes": sent["bytes"], "title": (title or path.stem)[:120]})
    return {"sourcePostId": added["generation"]["id"]}


# ---------------------------------------------------------------------------------------------- what to ask for


def face_range(engine: str, kind: str, ultra: bool, quads: bool) -> tuple[int, int]:
    if engine == "np1":
        return 48, 20_000
    if engine == "np1.5":
        return (48, 25_000) if quads else (48, 50_000)
    if engine == "n3":
        return 20_000, 5_000_000 if ultra else 2_000_000
    if kind == "lowpoly":
        return (500, 10_000) if quads else (1_000, 20_000)
    if quads:
        return 1_000, 150_000
    return 1_000, 2_000_000 if ultra else 1_000_000


def check_generation(args: argparse.Namespace) -> None:
    """Say what won't work before anything is uploaded or priced. The API checks it all again."""
    engine, kind = args.engine, args.kind
    problems = []
    if kind == "lowpoly" and engine != "n2.5":
        problems.append("--kind lowpoly is Zetta N2.5 only (--engine n2.5); np1 and np1.5 build clean low-poly to any --faces.")
    if args.quads and engine not in {"n2.5", "np1.5"}:
        problems.append("--quads works on n2.5 and np1.5.")
    if args.ultra and engine not in {"n3", "n2.5"}:
        problems.append("--ultra works on n3 and n2.5.")
    if args.texture == "8k" and (engine == "n2.5" or args.quads):
        problems.append("--texture 8k works on n3, np1 and np1.5, and not with --quads; use hd.")
    if args.texture != "standard" and kind == "untextured":
        problems.append("--texture needs a textured model.")
    if args.parts and (engine not in {"n3", "n2.5"} or kind != "untextured" or args.quads):
        problems.append("--parts needs --engine n3 or n2.5, --kind untextured and triangles.")
    if args.negative_prompt and (engine != "n3" or args.command == "image" or args.command == "views" or getattr(args, "image", None)):
        problems.append("--negative-prompt works on n3 with a prompt alone.")
    if args.negative_prompt and len(args.negative_prompt) > 255:
        problems.append("--negative-prompt is at most 255 characters.")
    if getattr(args, "prompt", None) and len(args.prompt) > 1024:
        problems.append("--prompt is at most 1,024 characters.")
    if args.faces is not None:
        low, high = face_range(engine, kind, args.ultra, args.quads)
        if not low <= args.faces <= high:
            problems.append(f"--faces must be {low:,}–{high:,} here.")
    if problems:
        raise AssetError(" ".join(problems))


def generation_request(args: argparse.Namespace, source: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """The body to price, and the job to send."""
    base = {"textured": "textured", "untextured": "geometry_only", "lowpoly": "lowpoly"}[args.kind]
    modifiers = []
    if base != "geometry_only" and not args.no_pbr:
        modifiers.append("pbr")
    if "multiViewImages" in source:
        modifiers.append("multi_view")
    if args.faces is not None:
        modifiers.append("custom_face_count")
    if args.ultra:
        modifiers.append("detailed_geometry")
    if args.texture == "hd":
        modifiers.append("detailed_texture")
    if args.texture == "8k":
        modifiers.append("extreme_texture")
    if args.parts:
        modifiers.append("generate_parts")
    generation = {"base": base, "modifiers": modifiers}
    model = ENGINES[args.engine]
    job: dict[str, Any] = {"spec": {"generation": generation}, "model": model, **source}
    if args.faces is not None:
        job["faceCount"] = args.faces
    if args.quads:
        job["polygonType"] = "quadrilateral"
    if args.texture_alignment and base != "geometry_only":
        job["textureAlignment"] = args.texture_alignment
    if args.delight and base != "geometry_only":
        job["delight"] = True
    if args.negative_prompt:
        job["negativePrompt"] = args.negative_prompt
    title = args.title or getattr(args, "prompt", None)
    if title:
        job["title"] = title[:255]
    return {"generation": generation, "model": model}, job


def tool_request(args: argparse.Namespace, source: dict[str, Any], picture: str | None) -> tuple[dict[str, Any], dict[str, Any], int]:
    """As generation_request, for a tool on a finished model, with how many times its price is charged."""
    fields: dict[str, Any] = {}
    times = 1
    if args.tool == "retopo":
        code = "smart_topology"
        if args.faces is not None:
            high = 10_000 if args.quads else 20_000
            if not 500 <= args.faces <= high:
                raise AssetError(f"--faces must be 500–{high:,} here.")
        fields = {
            "polygonType": "quadrilateral" if args.quads else None,
            "faceCount": args.faces,
            "faceLevel": None if args.faces is not None else args.level,
            "bake": False if args.no_bake else None,
            "unwrapUvs": args.unwrap or None,
        }
    elif args.tool == "parts":
        code = "smart_segmentation" if args.rebuild else "ai_segmentation"
        if args.hint and not args.rebuild:
            raise AssetError("--hint needs --rebuild.")
        fields = {"segmentGranularity": args.detail, "prompt": args.hint}
    elif args.tool == "uv":
        code = "smart_uv"
        fields = {"bake": False if args.no_bake else None}
    elif args.tool == "texture":
        code = {"standard": "retexture", "hd": "retexture_hd", "8k": "retexture_8k"}[args.texture]
        if not picture:
            raise AssetError("--image is needed: a picture of the look you want. Make one with threejs-image-generator.")
        fields = {
            "imageUrl": picture,
            "enablePBR": False if args.no_pbr else None,
            "delight": args.delight or None,
            "textureAlignment": args.texture_alignment,
        }
    elif args.tool == "rig":
        code = "auto_rigging"
        fields = {"rigType": args.rig_type, "rigSpec": args.bones, "rigOutFormat": args.out_format}
    elif args.tool == "animate":
        code = "animation_retarget"
        clips = animation_list(args.animations)
        times = len(clips)
        fields = {"animations": clips, "animationOutFormat": args.out_format, "animateInPlace": args.in_place or None}
    else:
        code = "convert_format"
        fields = {
            "outputFormat": "GLTF" if args.format == "GLB" else args.format,
            "faceCount": args.faces,
            "textureSize": args.texture_size,
            "textureFormat": args.texture_format,
            "scaleFactor": args.scale,
            "pivotToCenterBottom": args.pivot_to_center_bottom or None,
            "flattenBottom": args.flatten_bottom or None,
            "exportOrientation": args.orientation,
        }
    spec = {"postProcess": [code]}
    job = {"spec": spec, **source, **{name: value for name, value in fields.items() if value is not None}}
    if args.title:
        job["title"] = args.title[:255]
    return spec, job, times


def animation_list(value: str, body: str | None = None) -> list[str]:
    clips = list(dict.fromkeys(name.strip().lower() for name in value.split(",") if name.strip()))
    if not 1 <= len(clips) <= MAX_ANIMATIONS:
        raise AssetError(f"--animations takes 1 to {MAX_ANIMATIONS} at once; run it again on the same rig for more.")
    known = ANIMATIONS[body] if body else sorted(set(BIPED_ANIMATIONS) | {"march"})
    wrong = [name for name in clips if name not in known]
    if wrong:
        where = f"A {body} body" if body else "The API"
        raise AssetError(f"{where} has no animation called {', '.join(wrong)}. It has: {', '.join(known) or 'none yet'}. For an attack use slash or shoot.")
    return clips


# ---------------------------------------------------------------------------------------------- the checkpoint


def atomic_write(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


@contextmanager
def locked(path: Path) -> Iterator[None]:
    """One process per checkpoint. The lock goes when the process does; the .lock file stays."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with Path(f"{path}.lock").open("a+b") as handle:
        if os.name == "nt":
            import msvcrt

            if handle.tell() == 0:
                handle.write(b"\0")
                handle.flush()
            handle.seek(0)
            acquire = lambda: msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            release = lambda: msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl

            acquire = lambda: fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            release = lambda: fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        try:
            acquire()
        except OSError as exc:
            raise AssetError(f"Another process is using the checkpoint {path}.", "busy") from exc
        try:
            yield
        finally:
            handle.seek(0)
            release()


class Job:
    """What was asked for and how far it got. No key and no file links go in the file.

    Every stage gets its Idempotency-Key before it is sent, and the key is saved first. If the connection drops, or
    the process dies in between, sending the stage again with that key returns the job that was already made, so
    nothing is ever paid for twice.
    """

    def __init__(self, path: Path | None, data: dict[str, Any]):
        self.path = path
        self.data = data

    def save(self) -> None:
        if self.path is not None:
            atomic_write(self.path, json.dumps(self.data, indent=2).encode("utf-8"))

    def stage(self, name: str) -> dict[str, Any]:
        return self.data["stages"].setdefault(name, {"key": f"threejs-{uuid.uuid4()}", "files": {}})

    @property
    def spent(self) -> int:
        return sum(stage.get("credits") or 0 for stage in self.data["stages"].values() if stage.get("status") not in {"failed", "cancelled"})


NOT_SAVED = {"api_key", "checkpoint", "handler", "dry_run", "max_credits", "yes", "stop_after"}


@contextmanager
def job_for(args: argparse.Namespace) -> Iterator[Job]:
    args.out_dir = str(Path(args.out_dir).expanduser().resolve())
    for name in ("image", "front", "left", "back", "right", "input"):
        value = getattr(args, name, None)
        if value and not is_url(value) and not value.isdigit():
            setattr(args, name, str(Path(value).expanduser().resolve()))
    saved = {name: value for name, value in vars(args).items() if name not in NOT_SAVED}
    # A link with a query can be a signed one, so it isn't written down. A resume that still needs it asks for it.
    for name in ("image", "front", "left", "back", "right", "input"):
        if isinstance(saved.get(name), str) and is_url(saved[name]) and "?" in saved[name]:
            saved[name] = None
    data = {"version": 2, "command": args.command, "args": saved, "stages": {}}
    if args.dry_run or not args.checkpoint:
        yield Job(None, data)
        return
    path = Path(args.checkpoint).expanduser().resolve()
    with locked(path):
        if path.exists():
            raise AssetError(f"{path} exists already.", hint=f"Carry it on with: resume {path}")
        job = Job(path, data)
        job.save()
        yield job


def fingerprint(path: Path) -> dict[str, Any]:
    return {"path": str(path.resolve()), "size": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}


def unchanged(record: Any) -> bool:
    try:
        path = Path(record["path"])
        return path.is_file() and path.stat().st_size == record["size"] and hashlib.sha256(path.read_bytes()).hexdigest() == record["sha256"]
    except (OSError, KeyError, TypeError):
        return False


# ---------------------------------------------------------------------------------------------- pricing, sending, following


def price(key: str, body: dict[str, Any], times: int = 1) -> int:
    quote = call(key, "POST", "/3d/quote", body)
    return int(quote["credits"]) * times


def allow(args: argparse.Namespace, cost: int, spent: int = 0) -> None:
    if args.yes:
        return
    if args.max_credits is None:
        raise AssetError(
            f"This costs {cost} credits. Nothing was spent.",
            "spend_not_confirmed",
            hint=f"Tell the person the price, and with their yes run it again with --max-credits {spent + cost}.",
        )
    if spent + cost > args.max_credits:
        already = f" on top of the {spent} already spent" if spent else ""
        raise AssetError(
            f"This costs {cost} credits{already}, more than --max-credits {args.max_credits}. Nothing more was spent.",
            "spend_not_confirmed",
            hint="Ask the person before going past the agreed price.",
        )


def submit(key: str, args: argparse.Namespace, job: Job, name: str, build: Callable[[], tuple[dict[str, Any], dict[str, Any], int]]) -> dict[str, Any]:
    """Send a stage once. A stage that already has its id is left alone."""
    stage = job.stage(name)
    if stage.get("id"):
        return stage
    quote_body, body, times = build()
    cost = price(key, quote_body, times)
    if args.dry_run:
        show({"credits": cost, "request": body})
        raise SystemExit(0)
    if not stage.get("sent"):
        allow(args, cost, job.spent)
        stage["sent"] = True
        job.save()
    try:
        answer = call(key, "POST", "/3d/generations", body, idempotency_key=stage["key"])
    except AssetError as exc:
        if exc.category != "transient":
            # Refused outright: nothing was made, so the next try is a new one.
            stage.pop("sent", None)
            job.save()
        else:
            exc.hint = "It isn't known whether the job was made. Resume the checkpoint: the same Idempotency-Key is sent, so it is never charged twice." if job.path else "Check `list` before sending it again: the job may have been made."
        raise
    made = answer["generation"]
    stage["id"] = made["id"]
    stage["status"] = made.get("status", "pending")
    stage["credits"] = int(((answer.get("quote") or {}).get("credits")) or cost)
    job.save()
    say(f"{name}: job {made['id']} started, {stage['credits']} credits")
    if not args.yes and args.max_credits is not None and job.spent > args.max_credits:
        # The final price can be above the quote (a conversion's extra options). Take it back.
        try:
            call(key, "POST", f"/3d/generations/{made['id']}/cancel")
            stage["status"] = "cancelled"
            job.save()
            note = "It was cancelled and refunded."
        except AssetError as exc:
            note = f"It could not be cancelled ({exc})."
        raise AssetError(f"With these options the job costs {stage['credits']} credits, more than --max-credits {args.max_credits}. {note}", "spend_not_confirmed")
    return stage


def fetch(key: str, model: int | str) -> dict[str, Any]:
    answer = call(key, "GET", f"/3d/generations/{model}")
    generation = answer["generation"]
    if answer.get("queuePosition"):
        generation["queuePosition"] = answer["queuePosition"]
    return generation


def follow(key: str, model: int | str, interval: int, timeout: int, job: Job | None = None, stage: dict[str, Any] | None = None) -> dict[str, Any]:
    deadline = time.monotonic() + timeout
    last = None
    while True:
        generation = fetch(key, model)
        status = generation["status"]
        if stage is not None and job is not None and stage.get("status") != status:
            stage["status"] = status
            job.save()
        if status != last:
            place = f" (number {generation['queuePosition']} in line)" if generation.get("queuePosition") else ""
            say(f"job {model}: {status}{place}")
            last = status
        if status in FINAL:
            if status != "success":
                raise AssetError(f"Job {model} {status}: {generation.get('errorMessage') or 'no reason given'}. Its credits were refunded.", "job_failed")
            return generation
        if time.monotonic() + interval > deadline:
            how = f"resume {job.path}" if job and job.path else f"download {model} --wait"
            raise AssetError(f"Job {model} is still {status}.", "pending", hint=f"It keeps running. Come back to it with: {how}")
        time.sleep(interval)


def safe_name(value: str) -> str:
    return re.sub(r"-{2,}", "-", re.sub(r"[^a-z0-9]+", "-", value.lower())).strip("-") or "asset"


def extension_of(url: str, content_type: str | None, fallback: str) -> str:
    query = parse.parse_qs(parse.urlsplit(url).query)
    for candidate in [*query.get("key", []), parse.urlsplit(url).path]:
        suffix = Path(parse.unquote(candidate)).suffix.lower()
        if re.fullmatch(r"\.[a-z0-9]{2,5}", suffix):
            return suffix
    return mimetypes.guess_extension((content_type or "").split(";")[0].strip()) or fallback


def grab(url: str) -> tuple[bytes, str | None]:
    def go() -> tuple[bytes, str | None]:
        req = request.Request(url, method="GET")
        req.add_header("User-Agent", USER_AGENT)
        content, headers = once(req, 300)
        if not content:
            raise AssetError("An empty file came back.", "transient")
        return content, headers.get("Content-Type")

    return patiently(go)


def download(key: str, generation: dict[str, Any], out_dir: Path, job: Job | None = None, stage: dict[str, Any] | None = None) -> list[str]:
    """Every file of a finished model, and its preview picture. Files already there and unchanged are kept."""
    model = generation["id"]
    result = generation.get("result") or {}
    records = stage["files"] if stage is not None else {}
    wanted = []
    for index, item in enumerate(result.get("files") or []):
        label = item.get("label") or item.get("type") or "file"
        wanted.append((f"{index}:{safe_name(label)}", safe_name(label), item.get("url"), f".{(item.get('type') or 'glb').lower()}"))
    if (result.get("thumbnail") or {}).get("url"):
        wanted.append(("preview", "preview", result["thumbnail"]["url"], ".png"))
    paths = []
    for record, label, url, fallback in wanted:
        if not url:
            continue
        if unchanged(records.get(record)):
            paths.append(records[record]["path"])
            continue
        content, content_type = grab(url)
        extension = extension_of(url, content_type, fallback)
        twin = "" if label == "preview" or sum(other[1] == label for other in wanted) == 1 else f"-{record.split(':')[0]}"
        path = out_dir / f"{model}-{label}{twin}{extension}"
        atomic_write(path, content)
        records[record] = fingerprint(path)
        if job is not None:
            job.save()
        paths.append(str(path))
        say(f"saved {path}")
    if not paths:
        raise AssetError(f"Model {model} has no files to download.", "job_failed")
    return paths


def finish(key: str, args: argparse.Namespace, job: Job, name: str, out_dir: Path) -> tuple[dict[str, Any], list[str]]:
    stage = job.stage(name)
    generation = follow(key, stage["id"], args.interval, args.timeout, job, stage)
    return generation, download(key, generation, out_dir, job, stage)


def report(generation: dict[str, Any], files: list[str], credits: int | None = None, **more: Any) -> dict[str, Any]:
    out = {"id": generation["id"], "status": generation["status"], "engine": generation.get("selectedModel"), "credits": credits, "files": files, **more}
    return {name: value for name, value in out.items() if value is not None}


# ---------------------------------------------------------------------------------------------- checking what came back


def load_glb(path: Path) -> tuple[dict[str, Any], bytes]:
    try:
        data = path.read_bytes()
    except OSError as exc:
        raise AssetError(f"Cannot read GLB: {path}", "job_failed") from exc
    if len(data) < 20 or data[:4] != b"glTF":
        raise AssetError(f"Not a complete GLB file: {path}", "job_failed")
    version, total = struct.unpack_from("<II", data, 4)
    if version != 2 or total != len(data):
        raise AssetError(f"Invalid GLB version or length: {path}", "job_failed")
    offset = 12
    gltf: dict[str, Any] | None = None
    bin_chunk = b""
    while offset < len(data):
        if offset + 8 > len(data):
            raise AssetError(f"Truncated GLB chunk: {path}", "job_failed")
        clen, ctype = struct.unpack_from("<II", data, offset)
        if clen % 4 or offset + 8 + clen > len(data):
            raise AssetError(f"Invalid GLB chunk length: {path}", "job_failed")
        chunk = data[offset + 8:offset + 8 + clen]
        if ctype == 0x4E4F534A:
            try:
                gltf = json.loads(chunk)
            except (ValueError, UnicodeError) as exc:
                raise AssetError(f"Malformed GLB JSON: {path}", "job_failed") from exc
        elif ctype == 0x004E4942:
            bin_chunk = chunk
        offset += 8 + clen
    if not isinstance(gltf, dict):
        raise AssetError(f"No valid JSON object in GLB: {path}", "job_failed")
    return gltf, bin_chunk


def inspect_glb_structure(path: Path) -> tuple[list[str], list[str]]:
    """Validate GLB nodes/skins and return (all_node_names, skin_joint_names)."""
    gltf, _bin_chunk = load_glb(path)
    nodes = gltf.get("nodes", [])
    if not isinstance(nodes, list) or any(not isinstance(node, dict) or not isinstance(node.get("name", ""), str) for node in nodes):
        raise AssetError(f"Malformed GLB nodes: {path}", "job_failed")
    skins = gltf.get("skins", [])
    if not isinstance(skins, list):
        raise AssetError(f"Malformed GLB skins: {path}", "job_failed")

    def valid_index(value: Any, count: int) -> bool:
        return type(value) is int and 0 <= value < count

    for node in nodes:
        children = node.get("children", [])
        if not isinstance(children, list) or any(not valid_index(child, len(nodes)) for child in children):
            raise AssetError(f"Malformed GLB child node indices: {path}", "job_failed")
        if "skin" in node and not valid_index(node["skin"], len(skins)):
            raise AssetError(f"Malformed GLB skin index: {path}", "job_failed")
    joint_names: list[str] = []
    for skin in skins:
        if not isinstance(skin, dict) or not isinstance(skin.get("joints"), list) or not skin["joints"]:
            raise AssetError(f"Malformed GLB skin joints: {path}", "job_failed")
        if any(not valid_index(joint, len(nodes)) for joint in skin["joints"]):
            raise AssetError(f"Invalid GLB joint index: {path}", "job_failed")
        if "skeleton" in skin and not valid_index(skin["skeleton"], len(nodes)):
            raise AssetError(f"Invalid GLB skeleton index: {path}", "job_failed")
        if "inverseBindMatrices" in skin:
            accessors = gltf.get("accessors", [])
            if not isinstance(accessors, list) or not valid_index(skin["inverseBindMatrices"], len(accessors)):
                raise AssetError(f"Invalid GLB inverse bind accessor: {path}", "job_failed")
        for joint_idx in skin["joints"]:
            jname = nodes[joint_idx].get("name")
            if jname:
                joint_names.append(jname)
    all_names = [node["name"] for node in nodes if node.get("name")]
    return all_names, joint_names


def _extract_lr_side(name: str) -> tuple[str, str] | None:
    """Detect left/right bone naming across Mixamo, Unity, Unreal, VRM, and ActorCore."""
    patterns = (
        (r"^(.*?)Left([A-Z_].*|$)", "L"),
        (r"^(.*?)Right([A-Z_].*|$)", "R"),
        (r"^([A-Za-z0-9:_-]+)[._-]L$", "L"),
        (r"^([A-Za-z0-9:_-]+)[._-]R$", "R"),
        (r"^([A-Za-z0-9:_-]+)_l$", "L"),
        (r"^([A-Za-z0-9:_-]+)_r$", "R"),
        (r"^L_(.+)$", "L"),
        (r"^R_(.+)$", "R"),
    )
    for pattern, side in patterns:
        m = re.match(pattern, name)
        if m:
            stem = "".join(m.groups())
            return side, stem
    return None


def limb_problems(bones: list[str], body: str) -> list[str]:
    """Problems with a skeleton whose limbs are chains of <row>_<Left|Right>_Limb_<n>."""
    problems: list[str] = []
    rows: dict[str, dict[str, int]] = {}
    for bone in bones:
        match = re.search(r"([^_:]+)_(Left|Right)_Limb_", bone)
        if match:
            sides = rows.setdefault(match.group(1), {})
            sides[match.group(2)] = sides.get(match.group(2), 0) + 1
    for row, sides in sorted(rows.items()):
        if set(sides) != {"Left", "Right"}:
            problems.append(f"limb row {row} is only on the {'/'.join(sorted(sides)).lower()} side")
            continue
        left, right = sides["Left"], sides["Right"]
        if abs(left - right) > 1:
            problems.append(f"limb row {row} has {left} bones on the left and {right} on the right")
        if body in {"biped", "quadruped"} and min(left, right) < 3:
            problems.append(f"limb row {row} has {min(left, right)} bones; it needs 3 or more to bend")
    if body in {"biped", "quadruped"} and len(rows) < 2:
        problems.append(f"{len(rows)} pair of limbs; a {body} needs two")
    return problems


def check_rig(path: Path, body: str) -> tuple[str, list[str]]:
    """What the skeleton is, and what is wrong with it."""
    _names, joints = inspect_glb_structure(path)
    if not joints:
        return "no skeleton", ["no skinned joints in the GLB"]
    if any("_Limb_" in joint for joint in joints):
        return f"{len(joints)} joints, limb chains", limb_problems(joints, body)
    problems: list[str] = []
    enough = 12 if body == "biped" else 4
    if len(joints) < enough:
        problems.append(f"{len(joints)} joints; expected {enough} or more")
    sides: dict[str, set[str]] = {"L": set(), "R": set()}
    for joint in joints:
        found = _extract_lr_side(joint)
        if found:
            sides[found[0]].add(found[1])
    if body == "biped":
        odd = sorted(sides["L"] ^ sides["R"])
        if not sides["L"] and not sides["R"]:
            problems.append("no left and right limbs in the bone names")
        elif len(odd) > 2:
            problems.append(f"these bones are on one side only: {', '.join(odd[:6])}")
    return f"{len(joints)} joints, {len(sides['L'])} left and {len(sides['R'])} right", problems


def _read_accessor(gltf: dict[str, Any], bin_chunk: bytes, idx: int) -> list[tuple[float, ...]]:
    comp = {5126: ("f", 4), 5123: ("H", 2), 5125: ("I", 4)}
    ncomp = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    n = ncomp[acc["type"]]
    fmt, _ = comp[acc["componentType"]]
    count = acc["count"]
    vals = struct.unpack_from(f"<{count * n}{fmt}", bin_chunk, start)
    return [vals[i * n:(i + 1) * n] for i in range(count)]


def check_animation(path: Path) -> tuple[list[str], list[str]]:
    """Keyframe-level QA for retargeted clips. Returns (report_lines, problems)."""
    gltf, bin_chunk = load_glb(path)
    nodes = gltf.get("nodes", [])
    roots = {"Armature", "Root", "Hip", "Hips", "Pelvis", "mixamorig:Hips"}
    report: list[str] = []
    problems: list[str] = []
    animations = gltf.get("animations", [])
    if not animations:
        return ["no animations in file"], ["no animation clips found"]
    for anim in animations:
        dur = 0.0
        rot_bones: set[str] = set()
        big_rot: dict[str, int] = {}
        for ch in anim["channels"]:
            sampler = anim["samplers"][ch["sampler"]]
            times = _read_accessor(gltf, bin_chunk, sampler["input"])
            out = _read_accessor(gltf, bin_chunk, sampler["output"])
            node = nodes[ch["target"]["node"]] if ch["target"].get("node") is not None else {}
            name = node.get("name", "?")
            dur = max(dur, times[-1][0])
            path_kind = ch["target"]["path"]
            if path_kind == "rotation":
                rot_bones.add(name)
                base = out[0]
                amp = 0.0
                for q in out:
                    dot = abs(sum(a * b for a, b in zip(base, q)))
                    amp = max(amp, 2 * math.acos(min(1.0, dot)))
                if math.degrees(amp) > 170:
                    big_rot[name] = round(math.degrees(amp))
            elif path_kind == "scale":
                problems.append(f"{anim.get('name')}: scale track on {name} (warp risk)")
            elif path_kind == "translation" and name not in roots and name.split("::")[-1] not in roots:
                rest = node.get("translation", [0, 0, 0])
                restlen = math.sqrt(sum(c * c for c in rest)) or 1e-9
                dev = max(math.sqrt(sum((v[i] - rest[i]) ** 2 for i in range(3))) for v in out)
                if dev / restlen > 0.5:
                    problems.append(
                        f"{anim.get('name')}: translation track on non-root bone {name} deviates "
                        f"{dev / restlen:.1f}x its rest offset (limb stretch warp)"
                    )
        report.append(f"{anim.get('name')}: {dur:.2f}s, {len(anim['channels'])} channels, {len(rot_bones)} bones rotating")
        if big_rot:
            report.append(f"  rotation amplitude >170deg (check visually): {big_rot}")
    return report, problems


# ---------------------------------------------------------------------------------------------- commands


def run_single(args: argparse.Namespace, key: str, job: Job, build: Callable[[], tuple[dict[str, Any], dict[str, Any], int]]) -> None:
    stage = submit(key, args, job, "model", build)
    if not (args.wait or args.download):
        show({"id": stage["id"], "status": stage["status"], "credits": stage["credits"], **({"checkpoint": str(job.path)} if job.path else {})})
        return
    if args.download:
        generation, files = finish(key, args, job, "model", Path(args.out_dir))
        show(report(generation, files, stage["credits"]))
    else:
        show(report(follow(key, stage["id"], args.interval, args.timeout, job, stage), [], stage["credits"]))


def generation_source(args: argparse.Namespace, key: str) -> dict[str, Any]:
    if args.command == "text":
        return {"prompt": args.prompt}
    if args.command == "views":
        given = {side: getattr(args, side) for side in ("front", "left", "back", "right") if getattr(args, side)}
        if "front" not in given or len(given) < 3:
            raise AssetError("views needs --front and at least two of --left, --back, --right.")
        return {"multiViewImages": [{"viewType": side, "imageUrl": "https://…" if args.dry_run else picture_address(key, picture)} for side, picture in given.items()]}
    if not args.image:
        raise AssetError("The picture's link wasn't saved. Give it again with --image.")
    # A dry run uploads nothing: the price doesn't depend on the picture.
    return {"imageUrl": "https://…" if args.dry_run and not is_url(args.image) else picture_address(key, args.image)}


def do_generation(args: argparse.Namespace, key: str, job: Job) -> None:
    check_generation(args)
    run_single(args, key, job, lambda: (*generation_request(args, generation_source(args, key)), 1))


def do_tool(args: argparse.Namespace, key: str, job: Job) -> None:
    def build() -> tuple[dict[str, Any], dict[str, Any], int]:
        if not args.input:
            raise AssetError("The model's link wasn't saved. Give it again with --input.")
        local = not args.input.isdigit() and not is_url(args.input)
        source = {"sourcePostId": 0} if args.dry_run and local else source_model(key, args.input, args.title)
        picture = getattr(args, "image", None)
        if picture and args.tool == "texture":
            picture = "https://…" if args.dry_run and not is_url(picture) else picture_address(key, picture)
        return tool_request(args, source, picture)

    run_single(args, key, job, build)


def cmd_generate(args: argparse.Namespace) -> None:
    key = key_from(args)
    with job_for(args) as job:
        do_generation(args, key, job)


def cmd_tool(args: argparse.Namespace) -> None:
    key = key_from(args)
    with job_for(args) as job:
        do_tool(args, key, job)


def picture_type(content: bytes) -> str:
    if content.startswith(b"\x89PNG"):
        return "image/png"
    if content.startswith(b"\xff\xd8"):
        return "image/jpeg"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    raise AssetError("rig-check needs PNG, JPEG or WebP pictures.")


def rig_check(key: str, pictures: list[bytes]) -> dict[str, Any]:
    frames = [{"data": base64.b64encode(content).decode("ascii"), "mediaType": picture_type(content)} for content in pictures]
    return call(key, "POST", "/ai/rigging-precheck", {"frames": frames})


def preview_of(generation: dict[str, Any]) -> bytes:
    url = ((generation.get("result") or {}).get("thumbnail") or {}).get("url")
    if not url:
        raise AssetError(f"Model {generation['id']} has no preview picture. Render it from the front, back and sides and pass each with --frame.")
    return grab(url)[0]


def cmd_rig_check(args: argparse.Namespace) -> None:
    key = key_from(args)
    if args.frame:
        pictures = [Path(frame).expanduser().read_bytes() for frame in args.frame[:4]]
    elif args.model:
        pictures = [preview_of(fetch(key, args.model))]
    else:
        raise AssetError("Give a model id, or pictures of it with --frame.")
    show(rig_check(key, pictures))


def character_body(args: argparse.Namespace, key: str, generation: dict[str, Any], job: Job) -> str:
    """The body to rig it as, agreed with the free check. A figure that can't be read is not rigged."""
    if job.data.get("body"):
        return job.data["body"]
    checked: dict[str, Any] = {}
    try:
        checked = rig_check(key, [preview_of(generation)])
    except AssetError as exc:
        if exc.category in {"missing_credentials", "credentials"}:
            raise
        say(f"The rig check couldn't be made: {exc}")
    seen, sure = checked.get("bodyType"), checked.get("confidence")
    if seen:
        say(f"rig check: {seen}, {sure} confidence. {checked.get('reason') or ''}")
    if args.rig_type == "auto":
        if (seen in {None, "unknown", "others"} or sure == "low") and not args.force_rig:
            raise AssetError(
                "The rig check can't tell what kind of body this is, so it wasn't rigged.",
                "invalid_input",
                hint="Look at the preview. If the pose is unclear, make the model again (full body, arms and legs apart). If it's fine, resume with --rig-type <body>.",
            )
        body = seen if seen in BODIES else "biped"
    else:
        body = args.rig_type
        if seen in BODIES and seen != body and sure == "high" and not args.force_rig:
            raise AssetError(f"You asked for a {body} rig but the model looks like a {seen}.", hint=f"Resume with --rig-type {seen}, or with --force-rig to rig it as a {body} anyway.")
    job.data["body"] = body
    job.save()
    return body


def do_character(args: argparse.Namespace, key: str, job: Job) -> None:
    check_generation(args)
    wanted = animation_list(args.animations, None if args.rig_type == "auto" else args.rig_type)
    if args.quads or args.parts or args.kind == "untextured":
        raise AssetError("A character to rig is one textured triangle mesh: leave --quads, --parts and --kind untextured out.")
    out = Path(args.out_dir)

    def model_request() -> tuple[dict[str, Any], dict[str, Any], int]:
        if args.image or not args.prompt:
            source = generation_source(argparse.Namespace(**{**vars(args), "command": "image"}), key)
        else:
            source = {"prompt": args.prompt}
        return (*generation_request(args, source), 1)

    if args.dry_run:
        quote_body, body, _ = model_request()
        lines = {
            "model": price(key, quote_body),
            "rig": price(key, {"postProcess": ["auto_rigging"]}),
            "animations": price(key, {"postProcess": ["animation_retarget"]}, len(wanted)),
        }
        show({"credits": sum(lines.values()), "stages": lines, "request": body})
        return

    done: dict[str, Any] = {}

    def result(next_step: str | None = None) -> None:
        show({**done, "credits": job.spent, **({"checkpoint": str(job.path)} if job.path else {}), **({"next": next_step} if next_step else {})})

    submit(key, args, job, "model", model_request)
    model, files = finish(key, args, job, "model", out)
    done["model"] = {"id": model["id"], "files": files}
    if args.stop_after == "model":
        return result("Look at the model and its preview, then resume to rig it.")

    body = character_body(args, key, model, job)
    clips = animation_list(args.animations, body) if ANIMATIONS[body] else []
    rig: dict[str, Any] = {}
    for attempt in range(args.rig_retries + 1):
        name = "rig" if attempt == 0 else f"rig-{attempt + 1}"
        spec = {"postProcess": ["auto_rigging"]}
        request_body = {"spec": spec, "sourcePostId": model["id"], "rigType": body, "rigOutFormat": "glb", **({"rigSpec": args.bones} if body == "biped" and args.bones else {})}
        submit(key, args, job, name, lambda: (spec, request_body, 1))
        rig, files = finish(key, args, job, name, out)
        glb = next((path for path in files if path.lower().endswith(".glb")), None)
        problems = check_rig(Path(glb), body)[1] if glb else ["no GLB came back"]
        done["rig"] = {"id": rig["id"], "body": body, "files": files, "problems": problems}
        if not problems:
            break
        say(f"{name}: {'; '.join(problems)}")
    if done["rig"]["problems"]:
        result()
        raise AssetError("The skeleton isn't usable, so nothing was animated.", "job_failed", hint="Make the model again in a clearer pose, or allow another try with --rig-retries.")
    if args.stop_after == "rig":
        return result("Look at the rigged model, then resume to animate it.")

    if clips:
        spec = {"postProcess": ["animation_retarget"]}
        submit(key, args, job, "animations", lambda: (spec, {"spec": spec, "sourcePostId": rig["id"], "animations": clips, "animationOutFormat": "glb"}, len(clips)))
        animated, files = finish(key, args, job, "animations", out)
        glb = next((path for path in files if path.lower().endswith(".glb")), None)
        lines, problems = check_animation(Path(glb)) if glb else ([], ["no GLB came back"])
        # The clips come back unnamed: they are in the order asked for.
        done["animations"] = {"id": animated["id"], "clips": clips, "files": files, "report": lines, "problems": problems}
    else:
        done["animations"] = {"clips": [], "note": f"There are no ready animations for a {body} body yet. Animate its bones in code."}
    result()


def cmd_character(args: argparse.Namespace) -> None:
    key = key_from(args)
    with job_for(args) as job:
        do_character(args, key, job)


def cmd_resume(args: argparse.Namespace) -> None:
    key = key_from(args)
    path = Path(args.path).expanduser().resolve()
    with locked(path):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise AssetError(f"Can't read the checkpoint {path}: {exc}") from exc
        if not isinstance(data, dict) or data.get("version") != 2 or not isinstance(data.get("args"), dict) or not isinstance(data.get("stages"), dict):
            raise AssetError(f"{path} isn't a checkpoint of this script.")
        saved = argparse.Namespace(**data["args"])
        saved.command = data["command"]
        saved.max_credits, saved.yes, saved.stop_after = args.max_credits, args.yes, args.stop_after
        saved.dry_run, saved.force_rig = False, args.force_rig or getattr(saved, "force_rig", False)
        saved.interval, saved.timeout = args.interval or saved.interval, args.timeout or saved.timeout
        for name in ("image", "input", "rig_type", "rig_retries"):
            if getattr(args, name) is not None:
                setattr(saved, name, getattr(args, name))
                data["args"][name] = getattr(args, name)
        if args.rig_type:
            data.pop("body", None)
        # A stage that failed was refunded; it is made again, as a new job.
        for name, stage in list(data["stages"].items()):
            if stage.get("status") in {"failed", "cancelled"}:
                data.setdefault("past", []).append({"stage": name, **stage})
                del data["stages"][name]
        job = Job(path, data)
        job.save()
        # Coming back to a job means finishing it.
        saved.wait = saved.download = True
        {"tool": do_tool, "character": do_character}.get(saved.command, do_generation)(saved, key, job)


def cmd_status(args: argparse.Namespace) -> None:
    generation = fetch(key_from(args), args.model)
    files = [{"type": item.get("type"), "label": item.get("label"), "bytes": item.get("bytes")} for item in (generation.get("result") or {}).get("files") or []]
    show({name: value for name, value in {
        "id": generation["id"], "status": generation["status"], "title": generation.get("title"), "engine": generation.get("selectedModel"),
        "feature": generation.get("selectedFeature"), "queuePosition": generation.get("queuePosition"), "rig": generation.get("rig"),
        "error": generation.get("errorMessage"), "files": files,
    }.items() if value})


def cmd_download(args: argparse.Namespace) -> None:
    key = key_from(args)
    generation = follow(key, args.model, args.interval, args.timeout if args.wait else 0)
    show(report(generation, download(key, generation, Path(args.out_dir).expanduser().resolve())))


def cmd_cancel(args: argparse.Namespace) -> None:
    call(key_from(args), "POST", f"/3d/generations/{args.model}/cancel")
    show({"id": int(args.model), "status": "cancelled"})


def cmd_list(args: argparse.Namespace) -> None:
    query = {"pageSize": args.limit, **({"search": args.search} if args.search else {}), **({"status": args.status} if args.status else {})}
    answer = call(key_from(args), "GET", f"/3d/generations?{parse.urlencode(query)}")
    keep = ("id", "status", "title", "selectedFeature", "selectedModel", "createdAt")
    show({"total": answer.get("total"), "items": [{name: item.get(name) for name in keep if item.get(name) is not None} for item in answer.get("items") or []]})


def cmd_probe(args: argparse.Namespace) -> None:
    """KEY=SET or KEY=MISSING, word for word: the other skills quote it."""
    found = bool((args.api_key or os.environ.get("ZETTA_API_KEY") or "").strip())
    print(f"ZETTA_API_KEY={'SET' if found else 'MISSING'}")
    if args.validate and found:
        who = account(key_from(args))
        print(f"PLAN={who['plan']}")
        print(f"CREDITS={who['credits']}")


def cmd_check_rig(args: argparse.Namespace) -> None:
    summary, problems = check_rig(Path(args.path), args.rig_type)
    show({"skeleton": summary, "problems": problems})
    if problems:
        raise AssetError("The skeleton has problems.", "job_failed")


def cmd_check_animation(args: argparse.Namespace) -> None:
    lines, problems = check_animation(Path(args.path))
    show({"clips": lines, "problems": problems})
    if problems:
        raise AssetError("The animation has problems.", "job_failed")


# ---------------------------------------------------------------------------------------------- the command line


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Make, rework, rig, animate and download 3D models for three.js games with the Zetta 3D API.")
    commands = parser.add_subparsers(dest="command", required=True, metavar="command")

    def add(name: str, handler: Callable[[argparse.Namespace], None], text: str, *, online: bool = True) -> argparse.ArgumentParser:
        sub = commands.add_parser(name, help=text, description=text)
        sub.set_defaults(handler=handler)
        if online:
            sub.add_argument("--api-key", help="Instead of ZETTA_API_KEY.")
        return sub

    def spending(sub: argparse.ArgumentParser, resume: bool = False) -> None:
        sub.add_argument("--max-credits", type=int, help="The most this may cost in all, as agreed with the person. Without it nothing is spent.")
        sub.add_argument("--yes", action="store_true", help="Spend without a limit. Only when the person said so.")
        if not resume:
            sub.add_argument("--dry-run", action="store_true", help="Print the price and the request. Uploads and spends nothing.")
            sub.add_argument("--checkpoint", help="A file that remembers the job, so it can be resumed.")

    def following(sub: argparse.ArgumentParser, out: bool = True, default: bool = True) -> None:
        sub.add_argument("--interval", type=int, default=5 if default else None, help="Seconds between looks (default 5).")
        sub.add_argument("--timeout", type=int, default=900 if default else None, help="Seconds to wait before leaving it running (default 900).")
        if out:
            sub.add_argument("--out-dir", default="assets/models", help="Where files go (default assets/models).")

    def generating(sub: argparse.ArgumentParser) -> None:
        sub.add_argument("--engine", choices=sorted(ENGINES), default="n3", help="n3 (default): the most detail. np1, np1.5: clean models to an exact --faces. n2.5: adds low-poly and quads.")
        sub.add_argument("--kind", choices=["textured", "untextured", "lowpoly"], default="textured")
        sub.add_argument("--faces", type=int, help="The polygon count to build to.")
        sub.add_argument("--quads", action="store_true", help="Quads (n2.5, np1.5). Comes back as FBX.")
        sub.add_argument("--ultra", action="store_true", help="Ultra geometry detail (n3, n2.5).")
        sub.add_argument("--texture", choices=["standard", "hd", "8k"], default="standard")
        sub.add_argument("--no-pbr", action="store_true", help="One colour map instead of a PBR set.")
        sub.add_argument("--delight", action="store_true", help="Take the picture's lighting out of the texture.")
        sub.add_argument("--texture-alignment", choices=["original_image", "geometry"])
        sub.add_argument("--parts", action="store_true", help="Come back split into parts (n3, n2.5; untextured).")
        sub.add_argument("--negative-prompt", help="What to leave out (n3, from a prompt).")
        sub.add_argument("--title")

    def single(sub: argparse.ArgumentParser) -> None:
        spending(sub)
        following(sub)
        sub.add_argument("--wait", action="store_true", help="Wait until it's finished.")
        sub.add_argument("--download", action="store_true", help="Wait, then save its files.")

    sub = add("probe", cmd_probe, "Is there a key? --validate also asks the API for the plan and credits.")
    sub.add_argument("--validate", action="store_true")

    sub = add("text", cmd_generate, "A model from words.")
    sub.add_argument("--prompt", required=True)
    generating(sub)
    single(sub)

    sub = add("image", cmd_generate, "A model from one picture.")
    sub.add_argument("--image", required=True, help="A file or a link.")
    generating(sub)
    single(sub)

    sub = add("views", cmd_generate, "A model from pictures of the same object from several sides.")
    for side in ("front", "left", "back", "right"):
        sub.add_argument(f"--{side}", help="A file or a link.")
    generating(sub)
    single(sub)

    tool = commands.add_parser("tool", help="Rework a finished model: retopo, parts, uv, texture, rig, animate, convert.")
    tools = tool.add_subparsers(dest="tool", required=True, metavar="tool")

    def add_tool(name: str, text: str) -> argparse.ArgumentParser:
        sub = tools.add_parser(name, help=text, description=text)
        sub.set_defaults(handler=cmd_tool)
        sub.add_argument("--api-key", help="Instead of ZETTA_API_KEY.")
        sub.add_argument("--input", required=True, help="A model's id, the link of a .glb, .obj or .fbx, or a file.")
        sub.add_argument("--title")
        single(sub)
        return sub

    sub = add_tool("retopo", "Clean, even topology at a polygon count, keeping the look.")
    sub.add_argument("--faces", type=int, help="500–20,000 triangles, or 500–10,000 quads.")
    sub.add_argument("--level", choices=["low", "medium", "high"], help="Instead of --faces.")
    sub.add_argument("--quads", action="store_true")
    sub.add_argument("--no-bake", action="store_true", help="Leave the old textures behind.")
    sub.add_argument("--unwrap", action="store_true", help="Also unwrap its UVs, at no extra cost.")

    sub = add_tool("parts", "Split a model into named parts, one file each.")
    sub.add_argument("--detail", choices=["simple", "balanced", "detailed"])
    sub.add_argument("--rebuild", action="store_true", help="Also rebuild each part, for cleaner ones (GLB only).")
    sub.add_argument("--hint", help="With --rebuild: the parts you want.")

    sub = add_tool("uv", "A clean UV layout. Under 80,000 triangles.")
    sub.add_argument("--no-bake", action="store_true")

    sub = add_tool("texture", "New materials on the same shape, guided by a picture.")
    sub.add_argument("--image", required=True, help="The look you want: a file or a link.")
    sub.add_argument("--texture", choices=["standard", "hd", "8k"], default="standard")
    sub.add_argument("--no-pbr", action="store_true")
    sub.add_argument("--delight", action="store_true")
    sub.add_argument("--texture-alignment", choices=["original_image", "geometry"])

    sub = add_tool("rig", "Fit a skeleton.")
    sub.add_argument("--rig-type", choices=BODIES, default="biped")
    sub.add_argument("--bones", choices=BONE_NAMES, help="How a biped's bones are named.")
    sub.add_argument("--out-format", choices=["glb", "fbx"], default="glb")

    sub = add_tool("animate", "Put up to five animations on a rigged model. Each one is charged.")
    sub.add_argument("--animations", required=True, help="For example idle,walk,run.")
    sub.add_argument("--in-place", action="store_true", help="Take the root motion out. Prefer doing that in the game.")
    sub.add_argument("--out-format", choices=["glb", "fbx"], default="glb")

    sub = add_tool("convert", "Write another format, or a smaller version.")
    sub.add_argument("--format", choices=["GLB", "GLTF", "FBX", "OBJ", "STL", "USDZ", "3MF"], default="GLB")
    sub.add_argument("--faces", type=int)
    sub.add_argument("--texture-size", type=int, help="128–4096.")
    sub.add_argument("--texture-format", choices=["JPEG", "PNG", "WEBP"])
    sub.add_argument("--scale", type=float)
    sub.add_argument("--pivot-to-center-bottom", action="store_true")
    sub.add_argument("--flatten-bottom", action="store_true")
    sub.add_argument("--orientation", choices=["+x", "-x", "+y", "-y"])

    sub = add("character", cmd_character, "A rigged, animated character: model, free rig check, rig, skeleton check, animations.")
    source = sub.add_mutually_exclusive_group(required=True)
    source.add_argument("--prompt")
    source.add_argument("--image", help="A file or a link.")
    sub.add_argument("--animations", default="idle,walk,run")
    sub.add_argument("--rig-type", choices=["auto", *BODIES], default="auto")
    sub.add_argument("--bones", choices=BONE_NAMES)
    sub.add_argument("--rig-retries", type=int, choices=range(0, 4), default=1, help="More tries when a skeleton comes back unusable. Each is charged, within --max-credits.")
    sub.add_argument("--force-rig", action="store_true")
    sub.add_argument("--stop-after", choices=["model", "rig", "animations"], default="animations")
    generating(sub)
    spending(sub)
    following(sub)

    sub = add("resume", cmd_resume, "Carry on a job from its checkpoint. Never pays twice for the same stage.")
    sub.add_argument("path")
    sub.add_argument("--stop-after", choices=["model", "rig", "animations"], default="animations")
    sub.add_argument("--image", help="Again, when it was a link that wasn't saved.")
    sub.add_argument("--input", help="Again, when it was a link that wasn't saved.")
    sub.add_argument("--rig-type", choices=["auto", *BODIES])
    sub.add_argument("--rig-retries", type=int, choices=range(0, 4))
    sub.add_argument("--force-rig", action="store_true")
    spending(sub, resume=True)
    following(sub, out=False, default=False)

    sub = add("rig-check", cmd_rig_check, "What kind of body does a model have? Free.")
    sub.add_argument("model", nargs="?")
    sub.add_argument("--frame", action="append", help="A picture of it; up to 4. Without any, its preview is used.")

    for name, handler, text in (("status", cmd_status, "A job's status and files."), ("cancel", cmd_cancel, "Cancel a job that hasn't started, with its credits back.")):
        add(name, handler, text).add_argument("model")

    sub = add("download", cmd_download, "Save a finished model's files. Free, any time.")
    sub.add_argument("model")
    sub.add_argument("--wait", action="store_true")
    following(sub)

    sub = add("list", cmd_list, "The models in the library, newest first.")
    sub.add_argument("--search")
    sub.add_argument("--status", choices=["pending", "queued", "processing", "saving", "success", "failed", "cancelled"])
    sub.add_argument("--limit", type=int, choices=range(1, 101), default=20, metavar="1-100")

    sub = add("validate-rig", cmd_check_rig, "Is a rigged GLB's skeleton usable?", online=False)
    sub.add_argument("path")
    sub.add_argument("--rig-type", choices=BODIES, default="biped")
    add("validate-animation", cmd_check_animation, "Are a GLB's animations sound?", online=False).add_argument("path")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        args.handler(args)
        return 0
    except AssetError as exc:
        problem = {"category": exc.category, "code": exc.code, "message": str(exc), "hint": exc.hint}
        say(json.dumps({"error": {name: value for name, value in problem.items() if value}}, ensure_ascii=False))
        return EXIT.get(exc.category, 2)
    except KeyboardInterrupt:
        say('{"error":{"category":"interrupted","message":"Stopped. A job that was sent keeps running; resume it from its checkpoint."}}')
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
