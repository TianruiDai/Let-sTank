"""Local map CLI. No network unless models or a natural-language draft is requested."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import uuid

import local_model
from scene_ops import SCHEMA, check, edit, map_id, require

ROOT = Path(__file__).resolve().parents[2]
MAPS = ROOT / "Unity/Assets/LetsTank/Resources/Maps"
DRAFTS = ROOT / ".lets-tank/drafts"


def file_for(folder, name):
    path = folder / (map_id(name) + ".json")
    require(path.resolve() == path and not path.is_symlink(), f"拒绝经链接访问 {path}")
    return path


def read(stream):
    data = stream.read(local_model.LIMIT + 1)
    require(len(data) <= local_model.LIMIT, "JSON 文件超过 2 MiB")
    return local_model.loads(data.decode("utf-8-sig"))


def load(path):
    with path.open("rb") as stream:
        return read(stream)


def save_new(path, data):
    payload = (json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode()
    return publish(path, payload)


def publish(path, payload):
    """Publish only complete files. Unity ignores temporary names ending in ~."""
    path.parent.mkdir(parents=True, exist_ok=True)
    require(not path.exists(), f"{path.name} 已存在，请换一个 ID")
    tmp = tempfile.NamedTemporaryFile(dir=path.parent, suffix="~", delete=False)
    temp_path = Path(tmp.name)
    try:
        with tmp:
            tmp.write(payload)
        identity = temp_path.stat()
        if os.name == "nt":
            os.rename(temp_path, path)  # Windows refuses to replace an existing file.
        else:
            os.link(temp_path, path)  # Exclusive even when another process wins a race.
        return identity
    finally:
        temp_path.unlink(missing_ok=True)


def source(name):
    doc = load(file_for(MAPS, name))
    check(doc)
    require(doc["id"] == name, f"{name}.json 文件名与内部 id 不一致")
    return doc


def inventory(name=None):
    names = [name] if name else sorted(p.stem for p in MAPS.glob("*.json"))
    require(names, "未找到资源地图，请检查 Unity 工程目录")
    result = []
    for name in names:
        doc = source(name)
        result.append({"id": name, "name": doc["name"], "version": doc["version"],
                       "sites": len(doc["sites"]), "roads": len(doc.get("roads", []))})
    return result


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def ensure_available(name):
    path = file_for(MAPS, name)
    require(not os.path.lexists(path) and not os.path.lexists(path.with_suffix(".json.meta")),
            f"Unity 已有 {name}.json 或对应的 .meta，请换一个 ID")
    return path


def new_meta():
    used = set()
    for asset in (ROOT / "Unity/Assets").rglob("*.meta"):
        if asset.is_symlink() or not asset.is_file():
            continue
        with asset.open("rb") as stream:
            for line in stream:
                if line.startswith(b"guid:"):
                    used.add(line[5:].strip().lower())
                    break
    for _ in range(8):
        guid = uuid.uuid4().hex
        if guid.encode() not in used:
            return (f"fileFormatVersion: 2\nguid: {guid}\nTextScriptImporter:\n"
                    "  externalObjects: {}\n  userData:\n  assetBundleName:\n  assetBundleVariant:\n").encode()
    raise ValueError("无法为地图分配独立 GUID")


def publish_map(path, doc):
    # Make the importer available first, before Unity can generate its own GUID.
    meta = path.with_suffix(".json.meta")
    payload = new_meta()
    identity = publish(meta, payload)
    try:
        save_new(path, doc)
    except BaseException:
        # A concurrent author may have replaced or edited the sidecar. Keep theirs.
        try:
            if os.path.samestat(identity, meta.lstat()) and meta.read_bytes() == payload:
                meta.unlink()
        except FileNotFoundError:
            pass
        raise
    return meta


def preview(base, name, proposal):
    doc, changes = edit(base, name, proposal)
    result = {"base": base["id"], "id": doc["id"], "name": doc["name"],
              "version": doc["version"], "sites": len(doc["sites"]),
              "roads": len(doc.get("roads", [])), "changes": changes}
    return doc, result


def draft(base_id, name, prompt=None, proposal=None):
    path = file_for(DRAFTS, name)
    ensure_available(name)
    require(not path.exists(), f"草稿 {name} 已存在，请另取 ID 或用 diff 查看")
    base = source(base_id)
    if proposal is None:
        require(prompt and prompt.strip(), "请填写编辑要求")
        proposal = local_model.propose(prompt, base, SCHEMA)
    _, result = preview(base, name, proposal)
    save_new(path, {"base": base_id, "sha256": fingerprint(base), "proposal": proposal,
                    "preview": fingerprint(result)})
    return {**result, "draft": path.relative_to(ROOT).as_posix()}


def review(name, apply=False):
    entry = load(file_for(DRAFTS, name))
    require(isinstance(entry, dict) and set(entry) == {"base", "sha256", "proposal", "preview"}, "无效草稿")
    base = source(entry["base"])
    require(entry["sha256"] == fingerprint(base), "原地图已修改，请基于最新地图创建另一份草稿")
    doc, result = preview(base, name, entry["proposal"])
    require(entry["preview"] == fingerprint(result), "草稿预览已变化，请重新生成")
    if apply:
        path = ensure_available(name)
        meta = publish_map(path, doc)
        result["created"] = path.relative_to(ROOT).as_posix()
        result["meta"] = meta.relative_to(ROOT).as_posix()
    return result


def interactive():
    print("Let’s Tank | 本机地图助手")
    print("底图")
    for row in inventory():
        print(f"  {row['id']}   {row['name']}   {row['sites']} 个物件")
    base = input("底图 ID [trial-yard] > ").strip() or "trial-yard"
    name = input("新地图 ID（小写英文、数字、连字符）> ").strip()
    prompt = input("用中文描述本次修改 > ")
    print("正在请求本机模型…")
    print(json.dumps(draft(base, name, prompt), indent=2, ensure_ascii=False))
    if input("输入 YES 创建新地图，其他输入只保留草稿 > ").strip() == "YES":
        print(review(name, apply=True)["created"])
        print("回到 Unity，刷新地图工作台，打开新地图后保存并试玩。")
    else:
        print(f"已保留草稿，可运行 python tools/local_ai/maps.py diff {name}")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Let’s Tank 本机地图工具")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("list", "schema", "models", "interactive"):
        commands.add_parser(name)
    commands.add_parser("check").add_argument("id", nargs="?")
    create = commands.add_parser("draft")
    create.add_argument("base")
    create.add_argument("id")
    options = create.add_mutually_exclusive_group(required=True)
    options.add_argument("--prompt", help="请求本机模型")
    options.add_argument("--proposal", help="读取离线 JSON 路径，- 读取标准输入")
    for name in ("apply", "diff"):
        commands.add_parser(name).add_argument("id")
    args = parser.parse_args(argv)
    if args.command == "interactive":
        interactive()
        return
    if args.command == "models":
        result = local_model.models()
    elif args.command == "schema":
        result = SCHEMA
    elif args.command in ("list", "check"):
        result = inventory(getattr(args, "id", None))
    elif args.command == "draft":
        proposal = None
        if args.proposal is not None:
            proposal = read(sys.stdin.buffer) if args.proposal == "-" else load(Path(args.proposal))
            require(isinstance(proposal, dict), "提案需为含 ops 的 JSON 对象")
        result = draft(args.base, args.id, args.prompt, proposal)
    else:
        result = review(args.id, apply=args.command == "apply")
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    try:
        main()
    except (ValueError, OSError, EOFError, RecursionError, RuntimeError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        sys.exit(1)
