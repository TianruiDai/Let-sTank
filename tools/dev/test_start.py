import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch
import start


class Integration(unittest.TestCase):
    def test_dsh_patch(self):
        with patch.dict(os.environ, {"LETS_TANK_BASE_URL": "http://localhost:1234/v1",
                                     "LETS_TANK_API_KEY": "should-not-be-serialized", "DEEPSEEK_API_KEY": "no"}):
            patch_list = start.config("deepseek-local", 32768)
            self.assertNotIn("should-not-be-serialized", json.dumps(patch_list))
            route, mcp = patch_list[0]["insert"]
            self.assertEqual(route["config"]["baseURL"], "http://127.0.0.1:1234/v1")
            self.assertEqual(patch_list[1]["config"], patch_list[2]["config"]["model"])
            self.assertNotIn("DEEPSEEK_API_KEY", start.environment())
            self.assertEqual(start.environment()["DSH_TELEMETRY_DISABLED"], "1")
            self.assertTrue(patch_list[-1]["disabled"])
            options = mcp["config"]
            probe = b'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n'
            result = subprocess.run([options["command"], *options["args"]], cwd=options["cwd"],
                                    input=probe, stdout=subprocess.PIPE, check=True, timeout=15)
            self.assertEqual([t["name"] for t in json.loads(result.stdout)["result"]["tools"]],
                             ["list_maps", "read_map", "draft_map", "review_map"])

    def test_reject_external_route(self):
        with patch.dict(os.environ, {"LETS_TANK_BASE_URL": "http://10.0.0.1:9000/v1"}):
            with self.assertRaises(ValueError):
                start.config("deepseek-local", 32768)
        with patch.dict(os.environ, {"LETS_TANK_BASE_URL": "http://127.0.0.1:11434/v1"}):
            with self.assertRaises(ValueError):
                start.config("deepseek:cloud", 32768)

    def test_ids_and_types_agree(self):
        src = start.ROOT / "Unity/Assets/LetsTank/Runtime/Maps/MapDocument.cs"
        import re, scene_ops
        kinds = src.read_text(encoding="utf-8").split("string[] Kinds = {", 1)[1].split("};", 1)[0]
        self.assertEqual(scene_ops.KINDS, re.findall('"([a-z]+)"', kinds))
        for row in start.maps.inventory():
            source = start.maps.MAPS / (row["id"] + ".json")
            self.assertTrue(Path(str(source) + ".meta").is_file(), source.name)
