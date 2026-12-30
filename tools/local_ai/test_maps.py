import contextlib
import copy
import io
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest.mock import patch

import local_model
import maps
from scene_ops import check, edit

BASE = maps.source("trial-yard")
SAMPLE = maps.load(Path(__file__).with_name("example.json"))


class Contract(unittest.TestCase):
    def test_unity_maps(self):
        self.assertTrue(maps.inventory())
        self.assertEqual(len(BASE["sites"]), 30)

    def test_example(self):
        original = copy.deepcopy(BASE)
        doc, changes = edit(BASE, "east", SAMPLE)
        self.assertEqual(BASE, original)
        self.assertEqual(doc["version"], 2)
        self.assertEqual(doc["goalRadius"], 4)
        self.assertEqual(doc["spawnYaw"], 0)
        self.assertEqual(doc["sites"][-2]["kind"], "crate")
        self.assertGreater(changes[-1]["vertices"], 0)
        self.assertEqual(len(doc["heightsDm"]), 990)
        self.assertEqual(len(doc["roads"]), 1)
        self.assertEqual(len(doc["sites"]), 32)

    def test_order_roles_and_previous_values(self):
        ops = [{"op": "edit", "index": 0, "kind": "soldier"},
               {"op": "remove", "index": 1},
               {"op": "edit", "index": 1, "angle": 90},
               {"op": "edit", "index": 0, "kind": "crate"}]
        doc, changes = edit(BASE, "flank", {"ops": ops})
        self.assertEqual(changes[0]["after"]["role"], "rifle")
        self.assertEqual(changes[2]["before"], BASE["sites"][2])
        self.assertEqual(doc["sites"][0]["role"], "")
        self.assertEqual(doc["sites"][1]["angle"], 90)

    def test_brush_and_road_removal(self):
        doc, _ = edit(BASE, "temp", SAMPLE)
        ops = [{"op": "terrain", "x": -64, "z": -76, "radius": 8, "delta": -6},
               {"op": "removeRoad", "index": 0}]
        final, _ = edit(doc, "east", {"ops": ops})
        self.assertEqual(final["heightsDm"][:3], [-40, -34, 0])
        self.assertEqual(final["roads"], [])
        self.assertEqual(doc["heightsDm"][0], 0)

    def test_invalid_commands(self):
        for op in [
            {"op": "shell", "cmd": "no"},
            {"op": "edit", "index": 50, "angle": 1},
            {"op": "edit", "index": 0, "x": 100},
            {"op": "edit", "index": 0, "x": True},
            {"op": "edit", "index": 0, "x": float("inf")},
            {"op": "edit", "index": 0, "kind": "alien"},
            {"op": "edit", "index": 0, "role": "sniper"},
            {"op": "edit", "index": 0, "file": "test"},
            {"op": "addRoad", "width": 9, "points": [{"x": 0, "z": 0}, {"x": .1, "z": .1}]},
            {"op": "goal", "x": 0, "z": 0, "radius": .5},
            {"op": "remove", "index": -1},
        ]:
            with self.subTest(op=op), self.assertRaises(ValueError):
                edit(BASE, "invalid", {"ops": [op]})

    def test_limits(self):
        for update in ({"sites": [BASE["sites"][-1]] * 33}, {"sites": [BASE["sites"][0]] * 257},
                       {"heightsDm": [0, 1]}, {"version": 9}, {"goalX": -65}, {"name": " "},
                       {"spawnYaw": 36001}, {"name": "车" * 65}, {"version": 1, "spawnX": 30}):
            with self.subTest(update=next(iter(update))), self.assertRaises(ValueError):
                check({**BASE, **update})


class Workspace(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name).resolve()
        replacement = patch.multiple(maps, ROOT=root, MAPS=root/"Unity/Assets/LetsTank/Resources/Maps",
                                     DRAFTS=root/".draft")
        replacement.start()
        self.addCleanup(replacement.stop)
        self.path = maps.file_for(maps.MAPS, "trial-yard")
        maps.save_new(self.path, BASE)

    def test_round_trip_no_inference(self):
        original = self.path.read_bytes()
        with patch.object(local_model, "request", side_effect=AssertionError("unexpected network")):
            with contextlib.redirect_stdout(io.StringIO()) as out:
                maps.main(["draft", "trial-yard", "east", "--proposal", str(Path(__file__).with_name("example.json"))])
            candidate = json.loads(out.getvalue())
            self.assertFalse((maps.MAPS / "east.json").exists())
            self.assertFalse((maps.MAPS / "east.json.meta").exists())
            self.assertEqual(candidate["changes"], maps.review("east")["changes"])
            with self.assertRaises(ValueError):
                maps.draft("trial-yard", "east", proposal=SAMPLE)
            maps.review("east", apply=True)
            self.assertEqual(maps.source("east")["name"], "东侧试车道")
            self.assertEqual(self.path.read_bytes(), original)
            with self.assertRaises(ValueError):
                maps.review("east", apply=True)

    def test_unity_meta_guid_collision_retry(self):
        existing, fresh = uuid.uuid4(), uuid.uuid4()
        old = maps.ROOT / "Unity/Assets/other.prefab.meta"
        old.write_text(f"fileFormatVersion: 2\nguid: {existing.hex}\n", encoding="utf8")
        maps.draft("trial-yard", "east", proposal=SAMPLE)
        with patch.object(maps.uuid, "uuid4", side_effect=[existing, fresh]):
            result = maps.review("east", apply=True)
        meta = maps.ROOT / result["meta"]
        self.assertEqual(meta, maps.MAPS / "east.json.meta")
        self.assertIn(f"guid: {fresh.hex}\nTextScriptImporter:\n", meta.read_text(encoding="utf8"))
        self.assertTrue(meta.read_bytes().endswith(b"\n"))
        self.assertIn(existing.hex, old.read_text(encoding="utf8"))

    def test_apply_preserves_existing_meta(self):
        maps.draft("trial-yard", "east", proposal=SAMPLE)
        meta = maps.MAPS / "east.json.meta"
        meta.write_bytes(b"leave intact")
        with self.assertRaises(ValueError):
            maps.review("east", apply=True)
        self.assertEqual(meta.read_bytes(), b"leave intact")
        self.assertFalse((maps.MAPS / "east.json").exists())

    def test_apply_rolls_back_only_its_own_meta(self):
        maps.draft("trial-yard", "east", proposal=SAMPLE)
        meta = maps.MAPS / "east.json.meta"
        with patch.object(maps, "save_new", side_effect=OSError("disk full")), self.assertRaises(OSError):
            maps.review("east", apply=True)
        self.assertFalse(meta.exists())
        self.assertFalse((maps.MAPS / "east.json").exists())

        def concurrent_edit(path, doc):
            meta.write_bytes(b"concurrent metadata")
            path.write_bytes(b"concurrent map")
            raise FileExistsError("concurrent save")

        with patch.object(maps, "save_new", side_effect=concurrent_edit), self.assertRaises(FileExistsError):
            maps.review("east", apply=True)
        self.assertEqual(meta.read_bytes(), b"concurrent metadata")
        self.assertEqual((maps.MAPS / "east.json").read_bytes(), b"concurrent map")

    def test_modified_source_or_proposal(self):
        maps.draft("trial-yard", "new", proposal=SAMPLE)
        self.path.write_text(json.dumps({**BASE, "name": "changed"}), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "原地图"):
            maps.review("new", apply=True)
        self.path.write_text(json.dumps(BASE), encoding="utf8")
        file = maps.file_for(maps.DRAFTS, "new")
        entry = maps.load(file)
        entry["proposal"]["ops"][0]["op"] = "shell"
        file.write_text(json.dumps(entry), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "未知操作"):
            maps.review("new", apply=True)
        entry["proposal"] = {"ops": [{"op": "rename", "name": "other"}]}
        file.write_text(json.dumps(entry), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "草稿预览"):
            maps.review("new", apply=True)
        self.assertFalse((maps.MAPS / "new.json").exists())

    def test_conflicts_and_paths(self):
        (maps.MAPS / "orphan.json.meta").touch()
        for name in ("trial-yard", "../file", "C:/dir", "con", "a.b", "orphan", "a" * 33):
            with self.subTest(name=name), self.assertRaises(ValueError):
                maps.draft("trial-yard", name, proposal=SAMPLE)
        self.assertFalse(maps.DRAFTS.exists())

    def test_link(self):
        try:
            maps.DRAFTS.symlink_to(maps.MAPS, target_is_directory=True)
        except OSError:
            self.skipTest("Windows symlink permission unavailable")
        with self.assertRaises(ValueError):
            maps.draft("trial-yard", "link", proposal=SAMPLE)
        self.assertFalse((maps.MAPS / "link.json").exists())


class Model(unittest.TestCase):
    def test_json_only(self):
        for text in ('{"ops":[],"ops":[]}', '{"angle":NaN}', '{"x": Infinity}'):
            with self.assertRaises(ValueError):
                local_model.loads(text)

    def test_endpoint(self):
        for url in ("http://example.com/v1", "http://127.0.0.1.attacker.invalid/v1",
                    "http://127.0.0.1@localhost/v1", "http://10.0.0.10", "https://localhost/v1",
                    "http://[::2]:1234/v1", "http://localhost:1234/token"):
            with patch.dict(os.environ, LETS_TANK_BASE_URL=url), self.assertRaises(ValueError):
                local_model.endpoint()
        with patch.dict(os.environ, LETS_TANK_BASE_URL="http://[::1]:1234/v1/"):
            self.assertEqual(local_model.endpoint(), ("::1", 1234))

    def test_mock_local_chat(self):
        events = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def send_json(self, obj):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps(obj).encode())

            def do_GET(self):
                events.append(self.path)
                self.send_json({"data": [{"id": "deepseek-test"}, {"id": "other"}]})

            def do_POST(self):
                events.append(self.path)
                events.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
                text = "<think>notes</think>\n```json\n" + json.dumps(SAMPLE) + "\n```"
                self.send_json({"choices": [{"message": {"content": text}}]})

        with HTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                address = f"http://localhost:{server.server_port}/v1"
                with patch.dict(os.environ, LETS_TANK_BASE_URL=address, LETS_TANK_MODEL="",
                                LETS_TANK_API_KEY="", HTTP_PROXY="http://localhost:1"):
                    response = local_model.propose("改图", BASE, maps.SCHEMA)
            finally:
                server.shutdown()
                thread.join()
        self.assertEqual(response, SAMPLE)
        self.assertEqual(events[:2], ["/v1/models", "/v1/chat/completions"])
        self.assertEqual(events[2]["model"], "deepseek-test")
        self.assertEqual(json.loads(events[2]["messages"][1]["content"])["map"], BASE)


if __name__ == "__main__":
    unittest.main()
