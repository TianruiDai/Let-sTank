import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import start


class Integration(unittest.TestCase):
    def test_codebuddy_profile(self):
        with patch.dict(os.environ, {"LETS_TANK_BASE_URL": "http://localhost:1234/v1",
                                     "LETS_TANK_API_KEY": "should-not-be-serialized",
                                     "DEEPSEEK_API_KEY": "no", "OPENAI_API_KEY": "no",
                                     "CODEBUDDY_SESSION_ID": "stale", "HTTPS_PROXY": "http://proxy.invalid"}):
            profile = start.config("deepseek-local", 32768)
            env = start.environment()
        dump = json.dumps(profile, ensure_ascii=False)
        self.assertNotIn("should-not-be-serialized", dump)
        model = profile["models"]["models"][0]
        self.assertEqual(model["id"], "deepseek-local")
        self.assertEqual(model["url"], "http://127.0.0.1:1234/v1/chat/completions")
        self.assertEqual(model["apiKey"], "${LETS_TANK_API_KEY}")
        self.assertEqual(model["maxInputTokens"], 32768)
        self.assertTrue(model["supportsToolCall"])
        self.assertEqual(profile["models"]["availableModels"], ["deepseek-local"])
        settings = profile["settings"]
        self.assertEqual(settings["model"], "custom-local:deepseek-local")
        self.assertFalse(settings["autoUpdates"])
        self.assertTrue(settings["trustAll"])
        self.assertEqual(settings["permissions"]["allow"], ["mcp__tank"])
        self.assertNotIn("DEEPSEEK_API_KEY", env)
        self.assertNotIn("OPENAI_API_KEY", env)
        self.assertNotIn("CODEBUDDY_SESSION_ID", env)
        self.assertNotIn("HTTPS_PROXY", env)
        self.assertEqual(env["DISABLE_TELEMETRY"], "1")
        self.assertEqual(env["DISABLE_AUTOUPDATER"], "1")
        self.assertEqual(env["CODEBUDDY_DISABLE_AUTO_MEMORY"], "1")
        self.assertEqual(env["CODEBUDDY_DISABLE_REMOTE_CONTROL"], "1")
        self.assertEqual(env["NO_PROXY"], "127.0.0.1,localhost,::1")
        self.assertEqual(env["LETS_TANK_API_KEY"], "should-not-be-serialized")
        self.assertEqual(Path(env["CODEBUDDY_CONFIG_DIR"]).parts[-2:], (".lets-tank", "codebuddy"))
        home = {k: os.environ[k] for k in ("HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH") if k in os.environ}
        with patch.dict(os.environ, home, clear=True):
            self.assertEqual(start.environment()["LETS_TANK_API_KEY"], "local-only")
        options = profile["mcp"]["mcpServers"]["tank"]
        self.assertEqual(options["type"], "stdio")
        self.assertFalse(options["defer_loading"])
        probe = b'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n'
        result = subprocess.run([options["command"], *options["args"]], cwd=start.ROOT,
                                input=probe, stdout=subprocess.PIPE, check=True, timeout=15)
        self.assertEqual([t["name"] for t in json.loads(result.stdout)["result"]["tools"]],
                         ["list_maps", "read_map", "draft_map", "review_map"])

    def test_cli_arguments_and_tools(self):
        with patch.dict(os.environ, {"LETS_TANK_BASE_URL": "http://127.0.0.1:11434/v1"}):
            profile = start.config("deepseek-local", 32768)
        windows = start.tools("nt").split(",")
        self.assertIn("NoDefer(mcp__tank__*)", windows)
        self.assertIn("PowerShell", windows)
        self.assertIn("Bash", windows)
        self.assertNotIn("PowerShell", start.tools("posix").split(","))
        for blocked in ("WebFetch", "WebSearch", "Agent", "ToolSearch"):
            self.assertNotIn(blocked, windows)
        args = start.arguments("codebuddy", profile, "mcp.json")
        self.assertEqual(args[0], "codebuddy")
        self.assertIn("custom-local:deepseek-local", args)
        self.assertIn("--strict-mcp-config", args)
        self.assertIn("--setting-sources", args)
        self.assertNotIn("-p", args)
        self.assertNotIn("-y", args)
        headless = start.arguments("codebuddy", profile, "mcp.json", headless=True, prompt="hello")
        self.assertIn("-p", headless)
        self.assertEqual(headless[headless.index("--output-format") + 1], "json")
        self.assertEqual(headless[-1], "hello")
        self.assertNotIn("-y", headless)
        with TemporaryDirectory() as tmp:
            paths = start.write_config(profile, Path(tmp) / "cfg")
            self.assertEqual([paths[k].name for k in ("models", "settings", "mcp")],
                             ["models.json", "settings.json", "mcp.json"])
            self.assertEqual(json.loads(paths["settings"].read_text(encoding="utf-8")), profile["settings"])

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
