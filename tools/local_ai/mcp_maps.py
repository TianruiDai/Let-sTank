"""Local MCP stdio server. Map data only, no model, shell, paths or apply tool."""
import json
import sys

import maps
from local_model import LIMIT, loads
from scene_ops import SCHEMA, record, validate

CURRENT = "2026-07-28"
LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
SERVER = {"name": "lets-tank-maps", "version": "1.0.0"}
CAPABILITIES = {"tools": {}}
# Declare the dialect only in the standalone CLI schema. A nested $schema
# would attempt to change dialects inside an MCP tool's inputSchema.
PROPOSAL = {key: value for key, value in SCHEMA.items() if key != "$schema"}
ID = {"type": "string", "minLength": 1, "maxLength": 32, "pattern": "^[a-z0-9][a-z0-9_-]*$"}


def tool(name, description, properties):
    return {"name": name, "description": description, "inputSchema": record(properties),
            "annotations": {"readOnlyHint": name != "draft_map", "destructiveHint": False, "openWorldHint": False}}


TOOLS = [
    tool("list_maps", "列出 Unity 资源地图的 ID、名称和规模。", {}),
    tool("read_map", "按地图 ID 读取原图，物件和道路都附有从 0 开始的 index。", {"id": ID}),
    tool("draft_map", "从 base 地图依次执行 proposal.ops，删除后索引递补。右为 +x，下为 +z，单位米。"
         "为新 id 创建本地草稿并显示变更；不会改动 Unity 文件。", {"base": ID, "id": ID, "proposal": PROPOSAL}),
    tool("review_map", "按草稿 ID 重新校验原图和操作，预览差异。", {"id": ID}),
]


def execute(name, args):
    if name == "list_maps":
        return {"maps": maps.inventory()}
    if name == "read_map":
        doc = maps.source(args["id"])
        for key in ("sites", "roads"):
            for index, item in enumerate(doc.get(key, [])):
                item["index"] = index
        return doc
    if name == "draft_map":
        return maps.draft(args["base"], args["id"], proposal=args["proposal"])
    if name == "review_map":
        return maps.review(args["id"])
    raise ValueError("未知工具")


def call(params):
    name = params.get("name")
    spec = next((item for item in TOOLS if item["name"] == name), None)
    if not spec:
        raise ValueError("未知地图工具")
    args = params.get("arguments", {})
    try:
        validate(args, spec["inputSchema"], "arguments")
        result = execute(name, args)
        text = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
        failed = False
    except (ValueError, OSError, RuntimeError) as error:
        text = "地图或草稿文件不可用，请核对 ID 和权限" if isinstance(error, OSError) else str(error)
        failed = True
    return {"content": [{"type": "text", "text": text}], "isError": failed}


def failure(rid, code, message, **data):
    error = {"code": code, "message": message}
    if data:
        error["data"] = data
    return {"jsonrpc": "2.0", "id": rid, "error": error}


def respond(req):
    if not isinstance(req, dict) or req.get("jsonrpc") != "2.0" or not isinstance(req.get("method"), str):
        return failure(None, -32600, "Invalid Request")
    if "id" not in req:
        return None  # Notifications must not invoke side effects.
    rid, method, params = req["id"], req["method"], req.get("params", {})
    if type(rid) not in (str, int):
        return failure(None, -32600, "Invalid request ID")
    if not isinstance(params, dict) or not isinstance(params.get("_meta", {}), dict):
        return failure(rid, -32602, "Invalid params")
    version = params.get("_meta", {}).get("io.modelcontextprotocol/protocolVersion")
    if version is not None and version != CURRENT:
        return failure(rid, -32022, "Unsupported protocol version", supported=[CURRENT, *LEGACY], requested=version)
    if method == "initialize":
        requested = params.get("protocolVersion")
        result = {"protocolVersion": requested if requested in LEGACY else LEGACY[0],
                  "capabilities": CAPABILITIES, "serverInfo": SERVER}
    elif method == "server/discover":
        result = {"supportedVersions": [CURRENT, *LEGACY], "capabilities": CAPABILITIES}
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        result = {"tools": TOOLS}
        if version == CURRENT:
            # The per-request protocol requires a cache policy on every list page.
            # Advertise the catalog only to the caller, without stale discovery.
            result.update(ttlMs=0, cacheScope="private")
    elif method == "tools/call":
        try:
            result = call(params)
        except ValueError as error:
            return failure(rid, -32602, str(error))
    else:
        return failure(rid, -32601, "Method not found")
    if version == CURRENT or method == "server/discover":
        result.update(resultType="complete", _meta={"io.modelcontextprotocol/serverInfo": SERVER})
    return {"jsonrpc": "2.0", "id": rid, "result": result}


def serve(reader, writer):
    while line := reader.readline(LIMIT + 1):
        if len(line) > LIMIT:
            while line and not line.endswith(b"\n"):
                line = reader.readline(LIMIT + 1)
            response = failure(None, -32600, "Request exceeds 2 MiB")
        else:
            try:
                response = respond(loads(line.decode("utf-8")))
            except (ValueError, RecursionError):
                response = failure(None, -32700, "Parse error")
        if response is not None:
            payload = json.dumps(response, ensure_ascii=False, separators=(",", ":"))
            writer.write(payload.encode("utf-8", "backslashreplace") + b"\n")
            writer.flush()


if __name__ == "__main__":
    serve(sys.stdin.buffer, sys.stdout.buffer)
