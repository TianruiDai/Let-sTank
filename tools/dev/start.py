"""Project-local DSH launcher. No package installation and no writes to global settings."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
AI = ROOT / "tools" / "local_ai"
sys.path.insert(0, str(AI))
import local_model
import maps


def local_preset():
    # Web ships its own agent presets. Disabling a host tool alone does not
    # remove the copy inside a preset. Start with an explicit local tool set.
    shell = "tool-pwsh" if os.name == "nt" else "tool-bash"
    names = ["persona", "agent-instructions", shell, "tool-fs", "tool-fs-search",
             "tool-jobs", "skill-filesystem", "tool-skill", "tool-ask-user", "tool-todo"]
    plugins = [{"id": name, "name": "@deepseek-ai/dsh-" + name} for name in names]
    plugins[0]["config"] = {"prefix": "You are the local coding assistant for Let’s Tank. Use local tools only."}
    plugins[1]["config"] = {"maxBytes": 65536}
    plugins.append({"id": "compaction", "name": "cordis:group", "group": True,
                    "isolate": {"compaction": True}, "config": [
                        {"id": name, "name": "@deepseek-ai/dsh-" + name}
                        for name in ("compaction-basic", "command-compact")]})
    return {"id": "preset-tank", "name": "@deepseek-ai/dsh-agent-preset",
            "config": {"id": "tank", "name": "Let’s Tank · 本机", "order": 0, "plugins": plugins}}


def config(model, context, web=True):
    # JSON is a YAML subset. Encode all paths, model IDs and URL values as data.
    host, port = local_model.endpoint()
    host = f"[{host}]" if ":" in host else host
    if not isinstance(model, str) or not model.strip() or "cloud" in model.lower() or not model.isprintable():
        raise ValueError("请选择本机模型 ID")
    if not 8192 <= context <= 1048576:
        raise ValueError("上下文窗口应在 8192 至 1048576 之间")
    route = {"provider": "tank-local", "model": model}
    provider = {"id": "llm-pi-ai-tank-local", "name": "@deepseek-ai/dsh-llm-pi-ai/provider",
                "config": {"provider": route["provider"], "displayName": "Let’s Tank · 本机",
                           "api": "openai-completions", "baseURL": f"http://{host}:{port}/v1",
                           "apiKeyEnv": "LETS_TANK_API_KEY", "compat": {"maxTokensField": "max_tokens"},
                           "models": [{"id": model, "contextWindow": context, "maxTokens": min(context // 4, 8192)}]}}
    mcp = {"id": "tank-maps", "name": "@deepseek-ai/dsh-mcp-client",
           "config": {"serverName": "tank", "transport": "stdio", "command": sys.executable,
                      "failOnStartupError": True,
                      "args": ["-B", "-X", "utf8", str(AI / "mcp_maps.py")], "cwd": str(ROOT)}}
    patch = [{"insert": [provider, mcp]},
            {"id": "agent-default-model", "config": route},
            {"id": "auxiliary-model", "config": {"model": route}},
            {"id": "session-log-deepseek", "config": {"enabled": False}},
            {"id": "llm-deepseek", "disabled": True},
            {"id": "llm-deepseek-account", "disabled": True},
            {"id": "tool-web", "disabled": True}]
    if web:
        patch[0]["insert"].append(local_preset())
        patch.append({"id": "agent-preset-registry", "config": {"default": "tank"}})
    return patch


def environment():
    # Do not reuse other projects' cloud profiles, sessions, credentials or proxy settings.
    env = {k: v for k, v in os.environ.items()
           if not k.upper().startswith(("DSH_", "OPENAI_", "DEEPSEEK_", "ANTHROPIC_"))
           and not k.upper().endswith("_PROXY")}
    env.update(DSH_HOME=str(Path.home() / ".lets-tank" / "dsh"),
               DSH_TELEMETRY_DISABLED="1", DSH_TELEMETRY_MODE="DISABLED",
               NO_PROXY="127.0.0.1,localhost,::1")
    env.setdefault("LETS_TANK_API_KEY", "local-only")
    return env


def harness(dump=False):
    binary = shutil.which("dsh")
    if not binary:
        raise ValueError("找不到 dsh。请安装官方 DeepSeek Harness CLI 并将 dsh 加入 PATH。")
    model = os.environ.get("LETS_TANK_MODEL")
    if dump:
        model = model or "deepseek-local-smoke"
    else:
        found = local_model.models()
        if model is None:
            choices = [k for k in found if "deepseek" in k.lower() and "cloud" not in k.lower()]
            if len(choices) == 1:
                model = choices[0]
        if not model or model not in found:
            raise ValueError("请把 LETS_TANK_MODEL 设为本机已加载的模型 ID。当前列表 " + repr(found))
    patch = config(model, int(os.getenv("LETS_TANK_CONTEXT", "32768")))
    env = environment()
    with TemporaryDirectory(prefix="lets-tank-") as tmp:
        path = Path(tmp) / "local.cordis.yml"
        path.write_text(json.dumps(patch, ensure_ascii=False, indent=2), encoding="utf-8")
        command = [binary, "web", "--patch", str(path)]
        if dump:
            env["DSH_HOME"] = str(Path(tmp) / "dsh")
            out = subprocess.run([*command, "--dump-config"], cwd=ROOT, env=env,
                                 stdout=subprocess.PIPE, timeout=120, check=True)
            for marker in (b"tank-local", b"preset-tank", b"mcp_maps.py", b"session-log-deepseek", b"agent-default-model"):
                if marker not in out.stdout:
                    raise ValueError("DSH 组合结果缺少 " + marker.decode())
            print("DSH profile + local model + map server OK")
            return
        print(f"工作区 {ROOT}\n本机模型 {model}\n打开新会话后，请确认使用 Let’s Tank · 本机 预设和 tank-local 模型。", flush=True)
        subprocess.run(command, cwd=ROOT, env=env, check=True)


def run(*args):
    subprocess.run(list(args), cwd=ROOT, check=True)


def check(full=False):
    run(sys.executable, "-B", str(AI / "maps.py"), "check")
    for path in ("tools/local_ai", "tools/dev"):
        run(sys.executable, "-B", "-m", "unittest", "discover", "-s", path, "-v")
    if full or shutil.which("node"):
        run("node", "tools/regression/check-unity.mjs")
    else:
        print("未发现 Node.js，已跳过资源和程序集检查")
    if full:
        # No implicit NuGet restore. With no SDK or package cache, surface the failure.
        run("dotnet", "run", "--no-restore", "--project", "tools/regression/dotnet", "-c", "Release")
        run("dotnet", "test", "--no-restore", "tools/regression/rules", "-c", "Release")


def doctor():
    print("仓库", ROOT)
    print("Python", sys.version.split()[0])
    for program in ("dsh", "node", "git", "dotnet"):
        print(program, shutil.which(program) or "未找到")
    version = (ROOT / "Unity/ProjectSettings/ProjectVersion.txt").read_text(encoding="utf-8")
    editor = re.search(r"m_EditorVersion: (\S+)", version).group(1)
    print("Unity 目标版本", editor)
    if os.name == "nt":
        exe = Path(os.environ.get("PROGRAMFILES", "C:/Program Files")) / "Unity/Hub/Editor" / editor / "Editor/Unity.exe"
        print("Unity", exe if exe.exists() else "默认路径未发现，请检查 Unity Hub")
    print("地图", ", ".join(row["id"] for row in maps.inventory()))
    print("本机推理地址", local_model.endpoint())
    try:
        print("已加载模型", repr(local_model.models()))
    except ValueError as error:
        print(error)


def menu():
    choices = {"1": "dsh", "2": "draft", "3": "apply", "4": "check", "5": "doctor", "6": "unity"}
    print("Let’s Tank  /  本地开发\n1  启动 DeepSeek Harness\n2  中文地图草稿\n3  审阅并另存草稿\n"
          "4  快速检查\n5  检查本机环境\n6  Unity 测试（请先关闭编辑器）\n0  退出")
    return choices.get(input("选择 > ").strip())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["dsh", "check-dsh", "check", "full", "doctor", "draft", "apply", "unity"], nargs="?")
    cmd = parser.parse_args().action or menu()
    if cmd in ("dsh", "check-dsh"):
        harness(cmd == "check-dsh")
    elif cmd in ("check", "full"):
        check(cmd == "full")
    elif cmd == "doctor":
        doctor()
    elif cmd == "draft":
        maps.interactive()
    elif cmd == "apply":
        name = input("草稿 ID > ").strip()
        print(json.dumps(maps.review(name), ensure_ascii=False, indent=2))
        if input("输入 YES 创建新地图 > ").strip() == "YES":
            print(maps.review(name, apply=True)["created"])
    elif cmd == "unity":
        if os.name != "nt":
            raise ValueError("自动 Unity 测试入口用于 Windows，其他平台请用 Unity Test Runner")
        run("powershell.exe", "-NoProfile", "-File", "tools/verify-unity.ps1")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, EOFError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
