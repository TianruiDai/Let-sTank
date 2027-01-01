"""Emit the optional street extension in the workbench proposal format.

Run at the repo root to create a new draft, review, then apply:
    python tools/bellfoundry/locks_layout.py | python tools/local_ai/maps.py draft bellfoundry-street bellfoundry-locks --proposal -
    python tools/local_ai/maps.py diff bellfoundry-locks
    python tools/local_ai/maps.py apply bellfoundry-locks
    python tools/bellfoundry/locks_layout.py --facades
All positions are in map metres, with +Z south. Original site indices are stable.
"""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "Unity/Assets/LetsTank"
FACADE_PATH = ROOT / "Art/Bellfoundry/Resources/BellfoundryLocks.json"
WALL = (13.5, -24)
SHORTCUT = [(5.5, -26), (9.25, -23.6), (17.5, -23.6), (21, -26)]


def layout():
    ops = [dict(op="rename", name="雾港·双闸街区"),
           dict(op="addRoad", width=6.5, points=[dict(x=x, z=z) for x, z in SHORTCUT])]
    facades = []

    def add(kind, x, z, angle=0, role=""):
        ops.append(dict(op="add", kind=kind, x=x, z=z, angle=angle, role=role))

    def building(model, x, z, angle=0, flip=False):
        add("tower" if model == "chimney_stack" else "house", x, z, angle)
        f = dict(x=x, z=z, model=model)
        if flip:
            f["flip"] = True
        facades.append(f)

    # Brickwork across the short route. The southern 2.7 m gap is infantry-only.
    add("wall", *WALL, 90)
    add("wall", 15.15, -27.65)
    building("chimney_stack", 14.88, -29.63)

    # Tram depot and the back street. Fold the shopfronts inward at the fork.
    building("tavern", -43, 8.1, 90)
    building("house_corner", -43, 2, 90)
    building("house_narrow", -42.45, -3.7)
    building("shop_a", -36.3, -3.7)
    building("warehouse", -31, -30.1, 90)
    building("factory_shed", -30.8, -35.8)
    building("house_corner", -24.7, -38.7)
    building("shop_b", -18.6, -38.7)
    for x in (-45.95, -18.9):
        add("wall", x, 37, 90)
    add("wall", -28.9, -22.35, 90)
    add("wall", -27.5, -29.85, 90)

    # Factory roofs connect the west road to the customs building.
    building("warehouse", 5.825, -39.5)
    building("factory_shed", 6, -44.65)
    building("boiler_house", 5.8, -49.8)
    building("factory_shed", 23.1, -55.2)
    add("wall", 23.22, -51.5)
    building("warehouse", 30.8, -68.1, 90)
    building("house_corner", 31.1, -73.72)
    add("wall", 35.15, -60.5)
    add("wall", 44.7, -61.46)
    building("customs_annex", 50.9, -37.8, 0, True)
    building("warehouse", 46.65, -25.3, 90, True)
    building("factory_shed", 44.8, -15.35, 90, True)

    # A second row of tenements closes the east edge of the clock square.
    building("house_corner", 14.1, 4.35, 90, True)
    building("shop_b", 14.1, -1.85, 90, True)
    building("house_wide", 19.3, -5.25, 90, True)
    building("warehouse", 19.8, -16.2)
    building("boiler_house", 23.3, -10.8)
    add("wall", 13.75, -6.05)
    add("wall", 25.25, -14.52)

    # Join the half-metre seams in the original shell from behind, including
    # the gate's two ends. No kill volumes or invisible map bounds are needed.
    for x in (-45.9, -19.1):
        for z in (17.45, 23.95, 30.45):
            add("wall", x, z, 90)
    for x, z in [(43.83, -21), (44.25, -30.1), (43.4, -59.5), (47.75, -74.3)]:
        add("wall", x, z, 90)

    # Staggered cover. Keep the full sweep of each original tank route.
    for args in [
        ("truck", -37.1, 5.5, 90), ("sandbags", -32.4, 4.4, 90),
        ("crate", -36.15, 7.65), ("drum", -37.45, 7.65),
        ("wall", -27.85, 16.05, 90), ("sandbags", -36.1, 12.9, 90),
        ("crate", -38.55, 11.9), ("drum", -37.3, 13.15),
        ("wall", -27.12, -6.7, 90), ("crate", -26.99, -9.1),
        ("sandbags", -20.78, -10.75, 90), ("drum", -20.88, -8.15),
        ("crate", -21.15, -16.15), ("crate", -21.15, -17.45),
        ("wall", -22.7, -32.15), ("sandbags", -18.45, -34.95),
        ("truck", 0.9, -35.2, 90), ("drum", -3.3, -35.15),
        ("crate", 4.55, -35.7), ("sandbags", 4.7, -33.15),
        ("sandbags", -13.6, 5.75), ("crate", -11.25, 5.75),
        ("wall", -5.8, -2.05), ("drum", -3.5, -2.05),
        ("wall", 1.1, -7.45, 90), ("wall", 1.1, -10.75, 90),
        ("crate", 1.5, -15.1), ("sandbags", 1.45, -17.7, 90),
        ("wall", 9.7, -3.9, 90), ("crate", 9.7, -6.35),
        ("sandbags", 9.9, -11.15, 90), ("drum", 10.3, -13.35),
        ("wall", 10.15, -16.8, 90), ("crate", 10.1, -19.05),
        ("crate", 19.4, -19.35), ("drum", 20.6, -19.5),
        ("sandbags", 22.35, -20.85), ("wall", 26.1, -28.4),
        ("wall", 29.4, -28.4), ("drum", 29.9, -30.2),
        ("crate", 26.6, -29.5), ("sandbags", 24.15, -31.85),
        ("wall", 12.15, -43.05), ("sandbags", 22.5, -42.4),
        ("crate", 26.5, -41.95), ("drum", 28.1, -42.2),
        ("wall", 33.55, -33.25), ("sandbags", 37.2, -34.3),
        ("crate", 38.15, -35.7), ("wall", 44.35, -43.9, 90),
        ("sandbags", 44.55, -48.2, 90), ("crate", 45.1, -50.75),
        ("drum", 44.95, -52), ("wall", 35.55, -54.1, 90),
        ("sandbags", 35.65, -64.45, 90), ("crate", 44.7, -66.25),
    ]:
        add(*args)

    # Enfilade at the western bend, then alternating positions on the factory side.
    for x, z, role in [
        (-14.15, -5.55, "rifle"), (-28.05, -32.35, "sniper"),
        (-12.6, -25.5, "rifle"), (10.9, -15.65, "gunner"),
        (5.3, -34, "sniper"), (35.1, -24.5, "rifle"),
        (23.85, -32.7, "gunner"), (43.8, -49.98, "rifle"),
    ]:
        add("soldier", x, z, 0, role)
    return {"ops": ops}, {"facades": facades, "props": []}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--facades", action="store_true", help="Write the extra facade bindings into Resources")
    proposal, extra = layout()
    if parser.parse_args().facades:
        FACADE_PATH.write_text(json.dumps(extra, indent=2) + "\n", encoding="utf-8")
    else:
        print(json.dumps(proposal, ensure_ascii=False))
