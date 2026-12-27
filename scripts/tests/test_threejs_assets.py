"""The three.js skills' asset scripts, against a pretend Zetta 3D API on this machine. Nothing leaves it, nothing is spent."""

from __future__ import annotations

import base64
from contextlib import redirect_stderr, redirect_stdout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import io
import json
import os
from pathlib import Path
import struct
import tempfile
import threading
import unittest
from unittest import mock
from urllib.parse import parse_qs, urlsplit

SKILLS = Path(__file__).resolve().parents[2] / "threejs/threejs-game-skills"
KEY = "zk_live_test_only"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
PRICES = {"n3": 40, "np1": 30, "auto_rigging": 20, "animation_retarget": 17, "smart_topology": 25, "convert_format": 5, "retexture": 15}


def load(name: str, path: str):
    spec = importlib.util.spec_from_file_location(name, SKILLS / path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


models = load("threejs_3d_asset", "threejs-3d-generator/scripts/threejs_3d_asset.py")
pictures = load("zetta_image", "threejs-image-generator/scripts/zetta_image.py")

LIMBS = ["Root", "Spine", "Head"] + [f"{row}_{side}_Limb_{n}" for row in (0, 1) for side in ("Left", "Right") for n in range(4)]


def glb(joints: list[str], clips: int = 0) -> bytes:
    """A GLB with a skeleton, and clips that turn its first two bones."""
    data = struct.pack("<2f", 0, 1) + struct.pack("<8f", 0, 0, 0, 1, 0, 0.1, 0, 0.995)
    doc = {
        "asset": {"version": "2.0"},
        "nodes": [{"name": name} for name in joints],
        "skins": [{"joints": list(range(len(joints)))}] if joints else [],
        "buffers": [{"byteLength": len(data)}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 8}, {"buffer": 0, "byteOffset": 8, "byteLength": 32}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 2, "type": "SCALAR"}, {"bufferView": 1, "componentType": 5126, "count": 2, "type": "VEC4"}],
        "animations": [
            {"name": f"NlaTrack.{n:03}", "samplers": [{"input": 0, "output": 1}], "channels": [{"sampler": 0, "target": {"node": bone, "path": "rotation"}} for bone in (0, 1)]}
            for n in range(clips)
        ],
    }
    text = json.dumps(doc).encode()
    text += b" " * (-len(text) % 4)
    return struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data


class Api:
    """What the pretend server remembers, and how it should misbehave."""

    def __init__(self) -> None:
        self.jobs: dict[int, dict] = {}
        self.keys: dict[str, int] = {}
        self.sent: list[tuple[str, str, dict | None, dict]] = []
        self.drop_next_create = False
        self.fail_next = 0
        self.extra = 0
        self.body = {"bodyType": "biped", "confidence": "high", "reason": "Two arms, two legs."}
        self.rigs = [LIMBS]
        self.never_finish = False
        self.uploads: list[bytes] = []

    def calls(self, method: str, path: str) -> list[dict | None]:
        return [body for m, p, body, _ in self.sent if m == method and p == path]


class Handler(BaseHTTPRequestHandler):
    api: Api

    def log_message(self, *args: object) -> None:
        pass

    def answer(self, value: object, status: int = 200, kind: str = "application/json") -> None:
        content = value if isinstance(value, bytes) else json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def handle_any(self) -> None:
        api, url = self.api, urlsplit(self.path)
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        host = f"http://127.0.0.1:{self.server.server_port}"
        if url.path.startswith("/files/"):
            api.sent.append((self.command, url.path, None, dict(self.headers)))
            job = int(url.path.split("/")[2].split(".")[0])
            return self.answer(PNG, kind="image/png") if url.path.endswith(".png") else self.answer(api.jobs[job]["glb"], kind="model/gltf-binary")
        path = url.path.removeprefix("/api")
        if path.startswith("/3d/uploads/relay"):
            api.sent.append((self.command, path, None, dict(self.headers)))
            if path.endswith("/multipart"):
                return self.answer({"uploadId": "u1"})
            if self.command == "PUT":
                api.uploads.append(raw)
            return self.answer({"ok": True})
        body = json.loads(raw) if raw else None
        api.sent.append((self.command, path, body, dict(self.headers)))
        if self.headers.get("Authorization") != f"Bearer {KEY}":
            return self.answer({"code": "INVALID_API_KEY", "message": "Invalid API key."}, 401)
        if path == "/auth/me":
            return self.answer({"user": {"email": "someone@example.com", "paymentPlan": "Creator", "credits": {"threeD": {"monthly": 100, "purchased": 20, "bonusMonthly": 0, "bonus": 3}}}})
        if path == "/3d/quote":
            tool = (body.get("postProcess") or [body.get("model")])[0]
            return self.answer({"credits": PRICES[tool], "lines": []})
        if path == "/3d/uploads":
            return self.answer({"uploadUrl": f"{host}/api/3d/uploads/relay?ticket=t1", "method": "PUT", "headers": {"Content-Type": body["contentType"]}, "key": "k", "fileUrl": f"{host}/files/given"})
        if path == "/3d/uploads/post":
            return self.answer({"generation": {"id": self.create({"spec": {}}, 0)["id"], "status": "success"}})
        if path == "/ai/rigging-precheck":
            return self.answer(api.body)
        if path == "/3d/generations" and self.command == "POST":
            key = self.headers.get("Idempotency-Key")
            if key in api.keys:
                job = api.jobs[api.keys[key]]
                return self.answer({"generation": {"id": job["id"], "status": job["status"]}, "quote": {"credits": job["credits"]}, "charged": False})
            tool = ((body["spec"].get("postProcess")) or [body.get("model")])[0]
            job = self.create(body, PRICES[tool] * len(body.get("animations") or [1]) + api.extra)
            api.keys[key] = job["id"]
            if api.drop_next_create:
                api.drop_next_create = False
                self.close_connection = True
                self.connection.close()
                return None
            return self.answer({"generation": {"id": job["id"], "status": "pending"}, "quote": {"credits": job["credits"]}, "charged": True})
        if path == "/3d/generations":
            return self.answer({"total": len(api.jobs), "items": [{"id": job["id"], "status": job["status"], "title": "t", "userId": 9} for job in api.jobs.values()]})
        if path.startswith("/3d/generations/"):
            job = api.jobs[int(path.split("/")[3])]
            if path.endswith("/cancel"):
                job["status"] = "cancelled"
                return self.answer({"generation": {"id": job["id"], "status": "cancelled"}})
            if job["status"] == "pending" and not api.never_finish:
                job["status"] = "failed" if api.fail_next else "success"
                api.fail_next = max(0, api.fail_next - 1)
            done = {"files": [{"type": "GLB", "label": "Model", "url": f"{host}/files/{job['id']}.glb", "bytes": 10}], "thumbnail": {"url": f"{host}/files/{job['id']}.png"}}
            return self.answer({"generation": {"id": job["id"], "status": job["status"], "errorMessage": None, "selectedModel": "n3", "result": done if job["status"] == "success" else {}}, "queuePosition": None})
        if path in {"/2d/generate", "/2d/img-edit", "/2d/img-compose", "/2d/tools"}:
            many = 3 if body.get("tool") == "layers" else 1
            kind = "image/svg+xml" if body.get("tool") == "vector" else "image/png"
            return self.answer({"postId": 7, "model": "pro", "images": [{"base64": base64.b64encode(PNG).decode(), "contentType": kind}] * many})
        if path == "/tools/rembg":
            return self.answer({"image": base64.b64encode(PNG).decode(), "contentType": "image/png", "bytes": 72})
        return self.answer({"code": "NOT_FOUND", "message": "No."}, 404)

    def create(self, body: dict, credits: int) -> dict:
        api, number = self.api, 100 + len(self.api.jobs)
        tool = (body["spec"].get("postProcess") or [""])[0]
        content = glb([])
        if tool == "auto_rigging":
            content = glb(api.rigs.pop(0) if len(api.rigs) > 1 else api.rigs[0])
        if tool == "animation_retarget":
            content = glb(LIMBS, clips=len(body["animations"]))
        api.jobs[number] = {"id": number, "status": "pending", "credits": credits, "body": body, "glb": content}
        return api.jobs[number]

    do_GET = do_POST = do_PUT = handle_any


class Case(unittest.TestCase):
    def setUp(self) -> None:
        self.api = Api()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), type("H", (Handler,), {"api": self.api}))
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        folder = tempfile.TemporaryDirectory(prefix="threejs-assets-")
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name)
        env = mock.patch.dict(os.environ, {"ZETTA_API_KEY": KEY, "ZETTA_API_URL": f"http://127.0.0.1:{self.server.server_port}/api"})
        env.start()
        self.addCleanup(env.stop)
        waits = mock.patch("time.sleep")
        waits.start()
        self.addCleanup(waits.stop)
        (self.dir / "ref.png").write_bytes(PNG)

    def run_it(self, module, *argv: object) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            try:
                code = module.main([str(part) for part in argv])
            except SystemExit as stop:
                code = stop.code
        return code, out.getvalue(), err.getvalue()

    def problem(self, err: str) -> dict:
        return json.loads(err.strip().splitlines()[-1])["error"]

    @property
    def made(self) -> list[dict]:
        return [body for body in self.api.calls("POST", "/3d/generations") if body is not None]


class SpendingTests(Case):
    def test_a_dry_run_prices_and_sends_nothing(self):
        code, out, _ = self.run_it(models, "image", "--image", self.dir / "ref.png", "--dry-run", "--checkpoint", self.dir / "job.json")
        self.assertEqual((code, json.loads(out)["credits"]), (0, 40))
        self.assertEqual([path for _, path, _, _ in self.api.sent], ["/3d/quote"])
        self.assertFalse((self.dir / "job.json").exists())

    def test_nothing_is_spent_without_an_agreed_price(self):
        code, _, err = self.run_it(models, "text", "--prompt", "a chest")
        self.assertEqual((code, self.problem(err)["category"]), (5, "spend_not_confirmed"))
        self.assertIn("--max-credits 40", self.problem(err)["hint"])
        code, _, err = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 39)
        self.assertEqual(code, 5)
        self.assertEqual(self.made, [])

    def test_a_job_that_costs_more_than_quoted_is_taken_back(self):
        self.api.extra = 10
        code, _, err = self.run_it(models, "tool", "convert", "--input", 5, "--max-credits", 5)
        self.assertEqual(code, 5)
        self.assertIn("cancelled and refunded", self.problem(err)["message"])
        self.assertEqual([job["status"] for job in self.api.jobs.values()], ["cancelled"])

    def test_five_animations_are_priced_as_five(self):
        _, out, _ = self.run_it(models, "tool", "animate", "--input", 5, "--animations", "idle,walk,run,jump,slash", "--dry-run")
        self.assertEqual(json.loads(out)["credits"], 85)


class JobTests(Case):
    def test_a_model_is_made_and_saved(self):
        code, out, _ = self.run_it(models, "text", "--prompt", "a chest", "--engine", "np1", "--faces", 3000, "--texture", "hd", "--max-credits", 30, "--download", "--out-dir", self.dir / "out")
        self.assertEqual(code, 0)
        self.assertEqual(self.made[0]["spec"]["generation"], {"base": "textured", "modifiers": ["pbr", "custom_face_count", "detailed_texture"]})
        self.assertEqual((self.made[0]["model"], self.made[0]["faceCount"], self.made[0]["prompt"]), ("np1", 3000, "a chest"))
        self.assertEqual([Path(path).name for path in json.loads(out)["files"]], ["100-model.glb", "100-preview.png"])

    def test_the_key_goes_to_the_api_only(self):
        self.run_it(models, "image", "--image", self.dir / "ref.png", "--max-credits", 40, "--download", "--out-dir", self.dir / "out", "--checkpoint", self.dir / "job.json")
        elsewhere = [headers for _, path, _, headers in self.api.sent if path.startswith(("/files/", "/3d/uploads/relay"))]
        self.assertEqual(len(elsewhere), 3)
        self.assertTrue(all("Authorization" not in headers for headers in elsewhere))
        saved = (self.dir / "job.json").read_text()
        self.assertNotIn(KEY, saved)
        self.assertNotIn("http", saved)

    def test_a_dropped_answer_is_never_paid_for_twice(self):
        checkpoint = self.dir / "job.json"
        self.api.drop_next_create = True
        with mock.patch.object(models, "ATTEMPTS", 1):
            code, _, err = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40, "--out-dir", self.dir / "out", "--checkpoint", checkpoint)
        self.assertEqual((code, self.problem(err)["category"]), (11, "transient"))
        self.assertIn("never charged twice", self.problem(err)["hint"])
        code, out, _ = self.run_it(models, "resume", checkpoint, "--max-credits", 40)
        self.assertEqual((code, json.loads(out)["id"]), (0, 100))
        self.assertEqual(len(self.api.jobs), 1)

    def test_a_retry_after_a_drop_uses_the_same_key(self):
        self.api.drop_next_create = True
        code, _, _ = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40)
        self.assertEqual((code, len(self.api.jobs)), (0, 1))

    def test_a_failed_job_is_made_again_on_resume(self):
        checkpoint = self.dir / "job.json"
        self.api.fail_next = 1
        code, _, err = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40, "--download", "--out-dir", self.dir / "out", "--checkpoint", checkpoint)
        self.assertEqual((code, self.problem(err)["category"]), (9, "job_failed"))
        code, out, _ = self.run_it(models, "resume", checkpoint, "--max-credits", 40)
        self.assertEqual((code, json.loads(out)["id"], len(self.api.keys)), (0, 101, 2))

    def test_a_long_job_is_left_running(self):
        self.api.never_finish = True
        code, _, err = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40, "--wait", "--timeout", 0)
        self.assertEqual((code, self.problem(err)["category"]), (10, "pending"))
        self.assertIn("download 100 --wait", self.problem(err)["hint"])

    def test_a_checkpoint_is_resumed_rather_than_overwritten(self):
        checkpoint = self.dir / "job.json"
        self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40, "--checkpoint", checkpoint)
        code, _, err = self.run_it(models, "text", "--prompt", "a chest", "--max-credits", 40, "--checkpoint", checkpoint)
        self.assertEqual((code, len(self.api.jobs)), (2, 1))
        self.assertIn("resume", self.problem(err)["hint"])

    def test_a_large_file_goes_up_in_pieces(self):
        big = self.dir / "big.glb"
        big.write_bytes(b"glTF" + b"1" * 40)
        with mock.patch.object(models, "UPLOAD_PIECE", 16):
            code, _, err = self.run_it(models, "tool", "retopo", "--input", big, "--faces", 4000, "--max-credits", 25)
        self.assertEqual(code, 0, err)
        self.assertEqual(b"".join(self.api.uploads), big.read_bytes())
        self.assertEqual(len(self.api.uploads), 3)
        self.assertEqual((self.made[0]["sourcePostId"], self.made[0]["faceCount"]), (100, 4000))

    def test_options_an_engine_lacks_are_caught_before_anything_is_sent(self):
        for argv in (["--engine", "n3", "--kind", "lowpoly"], ["--engine", "np1", "--faces", "90000"], ["--engine", "np1.5", "--quads", "--texture", "8k"], ["--parts"]):
            with self.subTest(argv=argv):
                self.assertEqual(self.run_it(models, "text", "--prompt", "a chest", *argv, "--max-credits", 99)[0], 2)
        self.assertEqual(self.api.sent, [])

    def test_probe_never_prints_the_key_or_who_it_belongs_to(self):
        code, out, err = self.run_it(models, "probe", "--validate")
        self.assertEqual((code, out), (0, "ZETTA_API_KEY=SET\nPLAN=Creator\nCREDITS=123\n"))
        self.assertNotIn("example.com", out + err)
        with mock.patch.dict(os.environ, {"ZETTA_API_KEY": ""}):
            self.assertEqual(self.run_it(models, "probe")[1], "ZETTA_API_KEY=MISSING\n")
            self.assertEqual(self.run_it(models, "list")[0], 3)


class CharacterTests(Case):
    def character(self, *more: object) -> tuple[int, str, str]:
        return self.run_it(models, "character", "--prompt", "a knight in a T-pose", "--animations", "idle,walk", "--out-dir", self.dir / "out", "--checkpoint", self.dir / "job.json", *more)

    def test_stage_by_stage(self):
        code, out, _ = self.character("--max-credits", 94, "--stop-after", "model")
        self.assertEqual((code, json.loads(out)["credits"], len(self.api.jobs)), (0, 40, 1))
        code, out, _ = self.run_it(models, "resume", self.dir / "job.json", "--max-credits", 94, "--stop-after", "rig")
        self.assertEqual((code, json.loads(out)["rig"]["problems"], len(self.api.jobs)), (0, [], 2))
        code, out, _ = self.run_it(models, "resume", self.dir / "job.json", "--max-credits", 94)
        done = json.loads(out)
        self.assertEqual((code, done["credits"], done["animations"]["clips"], done["animations"]["problems"]), (0, 94, ["idle", "walk"], []))
        self.assertEqual([body.get("sourcePostId") for body in self.made], [None, 100, 101])

    def test_the_limit_covers_every_stage(self):
        code, _, err = self.character("--max-credits", 60)
        self.assertEqual((code, len(self.api.jobs)), (5, 2))
        self.assertIn("on top of the 60 already spent", self.problem(err)["message"])

    def test_a_poor_skeleton_is_tried_once_more_and_never_animated(self):
        self.api.rigs = [["Root", "0_Left_Limb_0"], LIMBS]
        code, out, _ = self.character("--max-credits", 200)
        self.assertEqual((code, len(self.api.jobs), json.loads(out)["animations"]["clips"]), (0, 4, ["idle", "walk"]))
        self.api.rigs = [["Root", "0_Left_Limb_0"]]
        (self.dir / "job.json").unlink()
        code, _, err = self.character("--max-credits", 200)
        self.assertEqual((code, self.problem(err)["category"]), (9, "job_failed"))
        self.assertFalse(any(job["body"]["spec"].get("postProcess") == ["animation_retarget"] for job in list(self.api.jobs.values())[4:]))

    def test_a_body_that_does_not_match_is_not_rigged(self):
        self.api.body = {"bodyType": "quadruped", "confidence": "high", "reason": "Four legs."}
        code, _, err = self.character("--max-credits", 200, "--rig-type", "biped")
        self.assertEqual((code, len(self.api.jobs)), (2, 1))
        self.assertIn("--rig-type quadruped", self.problem(err)["hint"])
        code, out, _ = self.run_it(models, "resume", self.dir / "job.json", "--max-credits", 200, "--rig-type", "biped", "--force-rig")
        self.assertEqual((code, json.loads(out)["rig"]["body"]), (0, "biped"))

    def test_the_whole_price_is_known_beforehand(self):
        _, out, _ = self.character("--dry-run")
        self.assertEqual(json.loads(out)["stages"], {"model": 40, "rig": 20, "animations": 34})
        self.assertEqual(self.api.jobs, {})


class CheckTests(Case):
    def check(self, joints: list[str], body: str = "biped") -> list[str]:
        path = self.dir / "rig.glb"
        path.write_bytes(glb(joints))
        return models.check_rig(path, body)[1]

    def test_skeletons(self):
        mixamo = ["mixamorig:Hips", "mixamorig:Spine", "mixamorig:Head"] + [f"mixamorig:{side}{bone}" for side in ("Left", "Right") for bone in ("Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot")]
        self.assertEqual(self.check(LIMBS), [])
        self.assertEqual(self.check(mixamo), [])
        self.assertTrue(self.check([]))
        self.assertTrue(self.check(mixamo[:9]))
        self.assertTrue(self.check([joint for joint in LIMBS if "0_Right" not in joint]))

    def test_an_animation_a_body_lacks_is_refused(self):
        for value, body in (("attack", "biped"), ("run", "quadruped"), ("idle,walk,run,jump,slash,hurt", None)):
            with self.subTest(value=value), self.assertRaises(models.AssetError):
                models.animation_list(value, body)
        self.assertEqual(models.animation_list("Idle, walk,idle"), ["idle", "walk"])


class PictureTests(Case):
    def picture(self, *argv: object) -> tuple[int, dict]:
        code, out, _ = self.run_it(pictures, *argv)
        return code, json.loads(out) if out else {}

    def last(self) -> dict:
        return self.api.sent[-1][2]

    def test_requests(self):
        ref, out = self.dir / "ref.png", self.dir / "art/a.png"
        self.assertEqual(self.picture("make", "--prompt", "a chest", "--for-3d", "--style", ref, "--out", out)[0], 0)
        self.assertEqual((self.last()["for3D"], self.last()["styleReferences"][0]["contentType"]), (True, "image/png"))
        self.picture("edit", "--image", 12, "--prompt", "darker", "--out", out)
        self.assertEqual(self.last(), {"prompt": "darker", "sourcePostId": 12})
        self.picture("map", "--kind", "normal", "--image", ref, "--out", out)
        self.assertTrue(self.last()["textureMap"] and self.last()["fast"])
        self.picture("combine", "--image", ref, "--image", 12, "--prompt", "both", "--out", out)
        self.assertEqual((self.last()["sourcePostIds"], len(self.last()["images"])), ([12], 1))
        self.picture("tool", "remove", "--image", 12, "--target", "the lamp", "--out", out)
        self.assertEqual(self.last(), {"tool": "select", "sourcePostId": 12, "target": "the lamp", "action": "remove"})
        self.picture("tool", "sticker", "--prompt", "a badge", "--out", out)
        self.assertEqual(self.last(), {"tool": "sticker", "description": "a badge"})
        self.picture("tool", "scene", "--image", 12, "--prompt", "a beach", "--out", out)
        self.assertEqual(self.last()["scene"], "a beach")
        self.assertEqual(self.picture("background", "--image", ref, "--out", out)[1]["files"], [str(out.resolve())])

    def test_files_are_named_for_what_they_are(self):
        self.assertEqual([Path(path).name for path in self.picture("tool", "layers", "--image", 12, "--names", "a,b", "--out", self.dir / "m.png")[1]["files"]], ["m.png", "m-2.png", "m-3.png"])
        self.assertEqual(Path(self.picture("tool", "vector", "--image", 12, "--out", self.dir / "logo.png")[1]["files"][0]).name, "logo.svg")
        self.assertEqual(Path(self.picture("make", "--prompt", "x", "--out", self.dir / "x.jpg")[1]["files"][0]).name, "x.png")

    def test_what_a_tool_needs_is_said(self):
        code, _, err = self.run_it(pictures, "tool", "replace", "--image", 12, "--out", self.dir / "x.png")
        self.assertEqual(code, 2)
        self.assertIn("--target and --prompt", err)


class PackageTests(unittest.TestCase):
    def test_every_skill_says_where_it_comes_from(self):
        folders = [path.parent for path in SKILLS.glob("*/SKILL.md")]
        self.assertEqual(len(folders), 10)
        for folder in folders:
            with self.subTest(skill=folder.name):
                self.assertIn("modified by Zetta 3D", (folder / "SKILL.md").read_text())
                licence = (folder / "LICENSE.txt").read_text()
                self.assertIn("Copyright (c) 2026 Majid Manzarpour", licence)
                self.assertIn("modified by Zetta 3D", licence)

    def test_the_starter_gets_its_gitignore(self):
        starter = load("create_threejs_game", "threejs-gameplay-systems/scripts/create_threejs_game.py")
        with tempfile.TemporaryDirectory(prefix="threejs-starter-") as folder, redirect_stdout(io.StringIO()):
            starter.create_game(Path(folder) / "My Game", False)
            self.assertIn("node_modules/", (Path(folder) / "My Game/.gitignore").read_text())
            self.assertEqual(json.loads((Path(folder) / "My Game/package.json").read_text())["name"], "my-game")

    def test_the_canvas_inspector_is_the_same_in_both_places(self):
        name = "scripts/inspect-threejs-canvas.mjs"
        self.assertEqual((SKILLS / "threejs-qa-release" / name).read_bytes(), (SKILLS / "threejs-gameplay-systems/assets/threejs-vite-game" / name).read_bytes())


if __name__ == "__main__":
    unittest.main()
