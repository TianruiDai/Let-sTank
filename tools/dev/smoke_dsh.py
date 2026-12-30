"""Integration probe with the installed dsh binary and an in-memory loopback stub.

The fake provider can only request the read-only list_maps tool. Never log the
incoming prompt, keys, repository contents or process environment.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
from unittest.mock import patch

import start


class Chat(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            self.send_error(404)
            return
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if data.get("model") != "deepseek-local-smoke" or not data.get("stream"):
            self.send_error(400)
            return
        names = {t["function"]["name"] for t in data.get("tools", []) if "function" in t}
        if not names:
            # Auxiliary requests such as a session title have no tool catalog.
            delta, stop = {"content": "Map list"}, "stop"
        elif not self.server.requested:
            required = {"mcp__tank__" + name for name in ("list_maps", "read_map", "draft_map", "review_map")}
            if not required <= names:
                print("Expected native map tools. Offered tools", sorted(names), flush=True)
                self.send_error(400)
                return
            self.server.requested = True
            delta = {"tool_calls": [{"index": 0, "id": "call_map1", "type": "function",
                                     "function": {"name": "mcp__tank__list_maps", "arguments": "{}"}}]}
            stop = "tool_calls"
        else:
            self.server.answered = any(m.get("role") == "tool" and "dune-pass" in str(m.get("content"))
                                       for m in data["messages"])
            if not self.server.answered:
                errors = [k for k in ("permission", "denied", "invalid", "unavailable", "schema")
                          if any(k in str(m.get("content")).lower() for m in data["messages"] if m.get("role") == "tool")]
                print("Tool returned no sample map. Error categories", errors, flush=True)
            delta, stop = {"content": "TANK_LOCAL_OK"}, "stop"
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for fields, reason in [({"role": "assistant"}, None), (delta, None), ({}, stop)]:
            frame = {"id": "chatcmpl-tank", "object": "chat.completion.chunk", "created": 1,
                     "model": data["model"], "choices": [{"index": 0, "delta": fields, "finish_reason": reason}]}
            self.wfile.write(("data: " + json.dumps(frame) + "\n\n").encode())
        self.wfile.write(b"data: [DONE]\n\n")


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), Chat) as server, tempfile.TemporaryDirectory() as work:
        server.requested = server.answered = False
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/v1"
        with patch.dict(start.os.environ, LETS_TANK_BASE_URL=url, LETS_TANK_API_KEY="local-smoke"):
            rows = start.config("deepseek-local-smoke", 32768, web=False)
            env = start.environment()
        rows.extend([{"id": "tool-registry-native", "disabled": False},
                     {"id": "tool-registry-ptc", "disabled": True}])
        config = Path(work) / "local.yml"
        config.write_text(json.dumps(rows), encoding="utf-8")
        env["DSH_HOME"] = str(Path(work) / "home")
        try:
            result = subprocess.run([shutil.which("dsh"), "headless", "--patch", str(config),
                                     "List maps using only mcp__tank__list_maps."],
                                    env=env, cwd=start.ROOT, stdout=subprocess.PIPE,
                                    stdin=subprocess.DEVNULL, timeout=100, check=True)
        finally:
            server.shutdown()
        if not server.requested or not server.answered or b"TANK_LOCAL_OK" not in result.stdout:
            raise RuntimeError(f"Loopback check failed (requested={server.requested}, answered={server.answered})")
        print("Local DSH -> mock chat -> map MCP -> mock chat OK")


if __name__ == "__main__":
    main()
