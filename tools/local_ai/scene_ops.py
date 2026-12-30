"""Pure operations on the Unity MapDocument contract, in authored (x,z) coordinates."""
import copy
import math
import re

KINDS = "house wall sandbags crate drum wire cache gate tower tent truck flak palm paper soldier tank plane".split()
ACTORS = {"soldier", "tank", "plane"}
COLS, ROWS, STEP = 33, 30, 4


def number(lo, hi, kind="number"):
    return {"type": kind, "minimum": lo, "maximum": hi}


def array(item, lo, hi):
    return {"type": "array", "items": item, "minItems": lo, "maxItems": hi}


def record(fields, required=None):
    return {"type": "object", "properties": fields, "additionalProperties": False,
            "required": list(fields) if required is None else required}


XY = {"x": number(-64, 64), "z": number(-76, 40)}
ANGLE = number(-36000, 36000)
NAME = {"type": "string", "minLength": 1, "maxLength": 64}
SITE = {**XY, "kind": {"enum": KINDS}, "angle": ANGLE,
        "role": {"enum": ["", "rifle", "sniper", "gunner", "tank", "plane"]}}
ROAD = {"width": number(1, 16), "points": array(record(XY), 2, 64)}
INDEX = {"index": number(0, 255, "integer")}
DM = array(number(-40, 80, "integer"), 0, COLS * ROWS)
DOCUMENT = record({
    "version": number(1, 2, "integer"), "name": NAME,
    "id": {"type": "string", "minLength": 1, "maxLength": 32},
    "sites": array(record(SITE, ["x", "z", "kind"]), 0, 256),
    "heightsDm": DM, "roads": array(record(ROAD), 0, 32),
    "spawnX": XY["x"], "spawnZ": XY["z"], "spawnYaw": ANGLE,
    "goalX": XY["x"], "goalZ": XY["z"], "goalRadius": number(0, 20)
}, ["version", "name", "id", "sites"])


def operation(name, fields, required=None):
    keys = list(fields) if required is None else required
    return record({"op": {"const": name}, **fields}, ["op", *keys])


OPERATIONS = {
    "rename": operation("rename", {"name": NAME}),
    "add": operation("add", SITE, ["kind", "x", "z"]),
    "edit": operation("edit", {**INDEX, **SITE}, ["index"]),
    "remove": operation("remove", INDEX),
    "addRoad": operation("addRoad", ROAD),
    "removeRoad": operation("removeRoad", {"index": number(0, 31, "integer")}),
    "spawn": operation("spawn", {**XY, "yaw": ANGLE}),
    "goal": operation("goal", {**XY, "radius": number(0, 20)}),
    "terrain": operation("terrain", {**XY, "radius": number(4, 80), "delta": number(-12, 12)}),
}
SCHEMA = record({"ops": array({"oneOf": list(OPERATIONS.values())}, 1, 256)})
SCHEMA["$schema"] = "https://json-schema.org/draft/2020-12/schema"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(value, rule, where):
    """Validate the small schema vocabulary used above. No external packages or references."""
    if "oneOf" in rule:
        name = value.get("op") if isinstance(value, dict) else None
        require(isinstance(name, str) and name in OPERATIONS, f"{where} 未知操作")
        validate(value, OPERATIONS[name], where)
    elif "const" in rule:
        require(value == rule["const"], f"{where} 与操作不匹配")
    elif "enum" in rule:
        require(value in rule["enum"], f"{where} 可选值为 {rule['enum']}")
    elif rule["type"] == "object":
        require(isinstance(value, dict), f"{where} 必须是对象")
        require(set(rule["required"]) <= value.keys(), f"{where} 缺少 {set(rule['required']) - value.keys()}")
        for key, field in value.items():
            require(key in rule["properties"], f"{where} 未知字段 {key!r}")
            validate(field, rule["properties"][key], f"{where}.{key}")
    elif rule["type"] == "array":
        lo, hi = rule["minItems"], rule["maxItems"]
        require(isinstance(value, list) and lo <= len(value) <= hi, f"{where} 需要 {lo}–{hi} 项")
        for i, field in enumerate(value):
            validate(field, rule["items"], f"{where}[{i}]")
    elif rule["type"] == "string":
        require(isinstance(value, str) and value.strip() and value.isprintable()
                and rule["minLength"] <= len(value.encode("utf-16-le")) // 2 <= rule["maxLength"],
                f"{where} 需要非空可打印字符串，最多 {rule['maxLength']} 个 UTF-16 单位")
    else:
        lo, hi = rule["minimum"], rule["maximum"]
        kinds = (int,) if rule["type"] == "integer" else (int, float)
        require(type(value) in kinds and lo <= value <= hi, f"{where} 需要 {lo}–{hi} 之间的 {rule['type']}")


def map_id(name):
    require(isinstance(name, str) and re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,31}", name)
            and not re.fullmatch(r"con|prn|aux|nul|com[1-9]|lpt[1-9]", name),
            "地图 ID 只能使用 1–32 个小写字母、数字、- 或 _，以字母或数字开头，避开 Windows 设备名")
    return name


def check(doc):
    validate(doc, DOCUMENT, "map")
    map_id(doc["id"])
    if doc["version"] == 1:
        require(not any(doc.get(key) for key in ("heightsDm", "roads", "spawnX", "spawnZ",
                                                "spawnYaw", "goalX", "goalZ", "goalRadius")),
                "启用地形、道路、出生点或终点需要 version=2")
    require(len(doc.get("heightsDm", [])) in (0, COLS * ROWS), "heightsDm 需为空或 990 个分米值")
    require(doc.get("goalRadius", 0) == 0 or doc["goalRadius"] >= 1, "终点半径需为 0 或 1–20 m")
    require(sum(s["kind"] in ACTORS for s in doc["sites"]) <= 32, "最多 32 个活动单位")
    for i, road in enumerate(doc.get("roads", [])):
        for a, b in zip(road["points"], road["points"][1:]):
            require(math.hypot(a["x"]-b["x"], a["z"]-b["z"]) >= 0.5, f"第 {i+1} 条路的相邻点间距小于 0.5 m")
    for i, site in enumerate(doc["sites"]):
        kind = site["kind"]
        allowed = {"soldier": ["rifle", "sniper", "gunner"], "plane": ["plane"], "tank": ["tank"]}
        require(not site.get("role") or site["role"] in allowed.get(kind, []), f"sites[{i}] 兵种不匹配")


def sculpt(doc, x, z, radius, delta):
    heights = doc.get("heightsDm") or [0] * (COLS * ROWS)
    changed = 0
    for j in range(ROWS):
        for i in range(COLS):
            d2 = (-64 + STEP*i - x)**2 + (-76 + STEP*j - z)**2
            if d2 >= radius**2:
                continue
            k = j * COLS + i
            weight = (1 - d2 / radius**2)**2
            updated = max(-40, min(80, round(heights[k] + delta * weight * 10)))
            changed += updated != heights[k]
            heights[k] = updated
    require(changed > 0, "地形笔刷未改变任何顶点，请调整半径、位置或强度")
    doc["heightsDm"] = heights
    return changed


def edit(base, new_id, proposal):
    check(base)
    validate(proposal, SCHEMA, "proposal")
    require(map_id(new_id) != base["id"], "请使用新的地图 ID")
    doc = copy.deepcopy(base)
    doc.update(version=2, id=new_id, name=new_id)
    changes = []
    for i, action in enumerate(proposal["ops"]):
        fields = dict(action)
        op = fields.pop("op")
        index = fields.pop("index", None)
        change = {"op": op}
        if index is not None:
            collection = doc.get("roads", []) if op == "removeRoad" else doc["sites"]
            require(index < len(collection), f"ops[{i}] 索引 {index} 无效")
            change.update(index=index, before=copy.deepcopy(collection[index]))
        if op in ("remove", "removeRoad"):
            collection.pop(index)
        elif op in ("add", "edit"):
            if op == "add":
                site = {"angle": 0}
                doc["sites"].append(site)
                change["index"] = len(doc["sites"]) - 1
            else:
                site = doc["sites"][index]
                if "kind" in fields and site["kind"] != fields["kind"]:
                    site.pop("role", None)
            site.update(fields)
            kind = site["kind"]
            if not site.get("role"):
                site["role"] = {"soldier": "rifle", "plane": "plane", "tank": "tank"}.get(kind, "")
            change["after"] = dict(site)
        elif op == "addRoad":
            doc.setdefault("roads", []).append(fields)
            change["after"] = fields
        elif op == "terrain":
            change.update(**fields, vertices=sculpt(doc, **fields))
        else:
            if op == "rename":
                updates = fields
            else:
                updates = {op + key.capitalize(): val for key, val in fields.items()}
            change.update(before={k: doc.get(k, 0) for k in updates}, after=updates)
            doc.update(updates)
        changes.append(change)
    check(doc)
    return doc, changes
