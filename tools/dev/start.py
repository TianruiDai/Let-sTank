"""Project-local CodeBuddy Code launcher. No package installation and no writes to global settings."""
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

LOCAL_TOOLS = ("Bash", "Read", "Write", "Edit", "Glob", "Grep", "Skill", "AskUserQuestion")


def tools(platform=os.name):
    # Keep the model-facing tool list local and explicit. No web, cloud or subagent tools.
    names = [LOCAL_TOOLS[0], *(["PowerShell"] if platform == "nt" else []), *LOCAL_TOOLS[1:]]
    return ",".join([*names, "NoDefer(mcp__tank__*)"])


def config(model, context):
    # Return the isolated CodeBuddy profile files. Never serialize the API key.
    host, port = local_model.endpoint()
    host = f"[{host}]" if ":" in host else host
    if not isinstance(model, str) or not model.strip() or "cloud" in model.lower() or not model.isprintable():
        raise ValueError("请选择本机模型 ID")
    if not 8192 <= context <= 1048576:
        raise ValueError("上下文窗口应在 8192 至 1048576 之间")
    return {
        "models": {
            "models": [{"id": model, "name": "Let’s Tank · 本机", "vendor": "local",
                        "url": f"http://{host}:{port}/v1/chat/completions",
                        "apiKey": "${LETS_TANK_API_KEY}",
                        "maxInputTokens": context,
                        "maxOutputTokens": min(context // 4, 8192),
                        "supportsToolCall": True, "supportsImages": False}],
            "availableModels": [model],
        },
        "settings": {
            "model": "custom-local:" + model,
            "language": "简体中文",
            "autoUpdates": False,
            "trustAll": True,
            "promptSuggestionEnabled": False,
            "enableAllProjectMcpServers": False,
            "permissions": {"allow": ["mcp__tank"]},
        },
        "mcp": {"mcpServers": {"tank": {
            "type": "stdio", "command": sys.executable,
            "args": ["-B", "-X", "utf8", str(AI / "mcp_maps.py")],
            "defer_loading": False}}},
    }


def write_config(profile, directory):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    paths = {}
    for name in ("models", "settings", "mcp"):
        path = directory / (name + ".json")
        path.write_text(json.dumps(profile[name], ensure_ascii=False, indent=2), encoding="utf-8")
        paths[name] = path
    return paths


def environment():
    # Do not reuse other projects' cloud profiles, sessions, credentials or proxy settings.
    env = {k: v for k, v in os.environ.items()
           if not k.upper().startswith(("CODEBUDDY_", "CLAUDE_", "OPENAI_", "DEEPSEEK_", "ANTHROPIC_"))
           and not k.upper().endswith("_PROXY")}
    env.update(CODEBUDDY_CONFIG_DIR=str(Path.home() / ".lets-tank" / "codebuddy"),
               DISABLE_TELEMETRY="1", DISABLE_AUTOUPDATER="1",
               CODEBUDDY_DISABLE_AUTO_MEMORY="1", CODEBUDDY_DISABLE_CRON="1",
               CODEBUDDY_DISABLE_REMOTE_CONTROL="1", CODEBUDDY_DISABLE_PRODUCT_CACHE="1",
               CODEBUDDY_DISABLE_WEB_FETCH_REMOTE_API="1",
               NO_PROXY="127.0.0.1,localhost,::1")
    env.setdefault("LETS_TANK_API_KEY", "local-only")
    return env


def arguments(binary, profile, mcp_path, headless=False, prompt=None):
    args = [binary,
            "--model", profile["settings"]["model"],
            "--mcp-config", str(mcp_path), "--strict-mcp-config",
            "--setting-sources", "user",
            "--tools", tools(),
            "--append-system-prompt", "You are the local coding assistant for Let’s Tank. Use local tools only."]
    if headless:
        args += ["-p", "--output-format", "json", "--no-session-persistence", prompt]
    return args


def harness(check=False):
    binary = shutil.which("codebuddy")
    if not binary:
        raise ValueError("找不到 codebuddy。请安装 CodeBuddy Code CLI（npm install --global @tencent-ai/codebuddy-code）并将 codebuddy 加入 PATH。")
    model = os.environ.get("LETS_TANK_MODEL")
    if check:
        model = model or "deepseek-local-smoke"
    else:
        found = local_model.models()
        if model is None:
            choices = [k for k in found if "deepseek" in k.lower() and "cloud" not in k.lower()]
            if len(choices) == 1:
                model = choices[0]
        if not model or model not in found:
            raise ValueError("请把 LETS_TANK_MODEL 设为本机已加载的模型 ID。当前列表 " + repr(found))
    profile = config(model, int(os.getenv("LETS_TANK_CONTEXT", "32768")))
    env = environment()
    with TemporaryDirectory(prefix="lets-tank-") as tmp:
        if check:
            target = Path(tmp)
            env["CODEBUDDY_CONFIG_DIR"] = str(target)
        else:
            target = Path(env["CODEBUDDY_CONFIG_DIR"])
        paths = write_config(profile, target)
        if check:
            version = subprocess.run([binary, "--version"], cwd=ROOT, env=env,
                                     stdout=subprocess.PIPE, timeout=120, check=True)
            listed = subprocess.run([binary, "config", "list"], cwd=ROOT, env=env,
                                    stdout=subprocess.PIPE, timeout=120, check=True)
            if profile["settings"]["model"].encode() not in listed.stdout:
                raise ValueError("CodeBuddy 配置未加载本机模型 " + profile["settings"]["model"])
            print("CodeBuddy", version.stdout.decode("utf-8", "replace").strip(),
                  "profile + local model + map server OK")
            return
        print(f"工作区 {ROOT}\n本机模型 {model}\n隔离配置 {target}\n"
              "进入会话后请确认模型为 Let’s Tank · 本机。本地工具执行前会请求确认。", flush=True)
        command = arguments(binary, profile, paths["mcp"])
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
    for program in ("codebuddy", "node", "git", "dotnet"):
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
    choices = {"1": "codebuddy", "2": "draft", "3": "apply", "4": "check", "5": "doctor", "6": "unity"}
    print("Let’s Tank  /  本地开发\n1  启动 CodeBuddy Code（本地模型）\n2  中文地图草稿\n3  审阅并另存草稿\n"
          "4  快速检查\n5  检查本机环境\n6  Unity 测试（请先关闭编辑器）\n0  退出")
    return choices.get(input("选择 > ").strip())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["codebuddy", "check-codebuddy", "check", "full", "doctor", "draft", "apply", "unity"], nargs="?")
    cmd = parser.parse_args().action or menu()
    if cmd in ("codebuddy", "check-codebuddy"):
        harness(cmd == "check-codebuddy")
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
