"""Test the real stdio process against a throwaway project copy."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import maps


def rpc(method, params=None, rid=1):
    request = {"jsonrpc": "2.0", "method": method, "params": params or {}}
    if rid is not None:
        request["id"] = rid
    return request


def invoke(name, args=None, rid=1):
    return rpc("tools/call", {"name": name, "arguments": args or {}}, rid)


def content(response):
    return json.loads(response["result"]["content"][0]["text"])


class StdioTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.tools = self.root / "tools/local_ai"
        self.tools.mkdir(parents=True)
        self.maps = self.root / maps.MAPS.relative_to(maps.ROOT)
        self.maps.mkdir(parents=True)
        for filename in ("maps.py", "scene_ops.py", "local_model.py", "mcp_maps.py"):
            shutil.copy(Path(__file__).with_name(filename), self.tools)
        shutil.copy(maps.MAPS / "trial-yard.json", self.maps)

    def run_rpc(self, *messages):
        payload = b"".join((msg if isinstance(msg, bytes) else json.dumps(
            msg, ensure_ascii=False).encode()) + b"\n" for msg in messages)
        child = subprocess.run([sys.executable, "-B", str(self.tools/"mcp_maps.py")],
                               input=payload, capture_output=True, timeout=12, cwd=self.root)
        self.assertEqual(child.returncode, 0, child.stderr)
        self.assertEqual(child.stderr, b"")
        return [json.loads(line) for line in child.stdout.splitlines()]

    def test_harness_session(self):
        args = {"base": "trial-yard", "id": "harbor",
                "proposal": {"ops": [{"op": "rename", "name": "港口"},
                                     {"op": "edit", "index": 0, "angle": 45}]}}
        results = self.run_rpc(
            rpc("initialize", {"protocolVersion": "2025-06-18"}),
            rpc("notifications/initialized", rid=None), rpc("ping", rid="p"), rpc("tools/list"),
            invoke("list_maps"), invoke("read_map", {"id": "trial-yard"}),
            invoke("draft_map", args), invoke("review_map", {"id": "harbor"}))
        self.assertEqual(len(results), 7)
        self.assertEqual(results[0]["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(results[1], {"jsonrpc": "2.0", "result": {}, "id": "p"})
        self.assertEqual([t["name"] for t in results[2]["result"]["tools"]],
                         ["list_maps", "read_map", "draft_map", "review_map"])
        self.assertEqual(content(results[3])["maps"][0]["id"], "trial-yard")
        self.assertEqual(content(results[4])["sites"][4]["index"], 4)
        self.assertEqual(content(results[5])["name"], "港口")
        self.assertEqual(content(results[6])["changes"][1]["after"]["angle"], 45)
        self.assertTrue((self.root/".lets-tank/drafts/harbor.json").is_file())
        self.assertEqual([p.name for p in self.maps.iterdir()], ["trial-yard.json"])

    def test_no_side_effects_on_invalid_calls(self):
        args = {"base": "trial-yard", "id": "test", "proposal": {"ops": [{"op": "remove", "index": 1}]}}
        results = self.run_rpc(
            b"{", b"x" * (2 * 1024 * 1024), rpc("invalid"), invoke("apply_map"),
            invoke("draft_map", args, rid=None), invoke("draft_map", {**args, "apply": True}),
            invoke("draft_map", {**args, "proposal": None}), invoke("read_map", {"id": "../../test"}),
            invoke("review_map", {"id": "unknown"}), rpc("ping"))
        self.assertEqual([r["error"]["code"] for r in results[:4]], [-32700, -32600, -32601, -32602])
        self.assertTrue(all(r["result"]["isError"] for r in results[4:8]))
        self.assertEqual(results[8]["result"], {})
        self.assertFalse((self.root/".lets-tank").exists())

    def test_per_request_discovery(self):
        version = "io.modelcontextprotocol/protocolVersion"
        discovery, listed, mismatch = self.run_rpc(
            rpc("server/discover", {"_meta": {version: "2026-07-28"}}),
            rpc("tools/list", {"_meta": {version: "2026-07-28"}}),
            rpc("tools/list", {"_meta": {version: "unknown"}}))
        self.assertIn("2026-07-28", discovery["result"]["supportedVersions"])
        self.assertEqual(listed["result"]["resultType"], "complete")
        self.assertEqual(listed["result"]["ttlMs"], 0)
        self.assertEqual(listed["result"]["cacheScope"], "private")
        self.assertEqual(mismatch["error"]["code"], -32022)


if __name__ == "__main__":
    unittest.main()
