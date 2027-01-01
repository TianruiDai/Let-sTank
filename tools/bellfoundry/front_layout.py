"""Build the frontline variant without reordering the original Double Lock sites.

From the repository root, run:
    python tools/bellfoundry/front_layout.py | python tools/local_ai/maps.py draft bellfoundry-locks bellfoundry-front --proposal -
    python tools/local_ai/maps.py diff bellfoundry-front
    python tools/local_ai/maps.py apply bellfoundry-front
"""
import json


def layout():
    ops = [dict(op="rename", name="雾港·双闸前线")]

    def add(kind, x, z, angle=0, role=""):
        ops.append(dict(op="add", kind=kind, x=x, z=z, angle=angle, role=role))

    # Park off the centre line so a wreck leaves the full route drivable.
    add("tank", 7, 3.3, -90, "tank")          # Tram street
    add("tank", -25.5, -28.7, 0, "tank")     # Back street
    add("tank", 23, -34.6, -90, "tank")      # Foundry yard

    # Pair each gunner with a forward sandbag position in map metres (+Z south).
    positions = [
        ((-17.4, -1.85, 0), (-17.4, -.8)),
        ((-8.15, 6.62, 180), (-8.15, 5.6)),
        ((-27.3, -14.9, 90), (-26.55, -15.4, 90)),
        ((9.7, -8.5, -90), (8.65, -8.5, 90)),
        ((34.65, -48.3, 90), (35.7, -48.4, 90)),
    ]
    for gunner, _ in positions:
        add("soldier", *gunner, role="gunner")
    for post in [(-15.75, 5.9, 180), (-16.2, -5.8, -90), (.8, -3.1, -90),
                 (6.7, -33.3, 0), (35.7, -26.35, -90), (36.2, -41, 0)]:
        add("soldier", *post, role="rifle")
    add("soldier", -13.3, -35.8, 0, "sniper")

    for _, cover in positions:
        add("sandbags", *cover)
    add("truck", -13, -1.8, 90)
    add("crate", -9.26, -2.1)
    add("drum", -8.08, -2.1)
    add("drum", 33.32, -26.3)
    add("crate", 6.9, -32.1)
    add("drum", 5.55, -32.0)
    return {"ops": ops}


if __name__ == "__main__":
    print(json.dumps(layout(), ensure_ascii=False))
