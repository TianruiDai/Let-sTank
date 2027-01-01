"""Check the initial Bellfoundry layout offline, in authored (x, z) metres.

Run: python -B tools/bellfoundry/test_routes.py -v
This is a static clearance check. MapResourceTests exercises the moving gate
and goal with the production tick, and Unity owns the rendered scene.
"""
import json
import math
import unittest
from collections import Counter
from itertools import combinations, pairwise, product
from pathlib import Path

MAP = Path(__file__).resolve().parents[2] / "Unity/Assets/LetsTank/Resources/Maps/bellfoundry-street.json"
# Ground footprints from FieldLayout.Site. Reject unknown kinds or non-cardinal
# orientations rather than accidentally treating an unsupported site as empty.
SIZE = {
    "house": (6, 5), "wall": (3.2, .5), "tower": (3, 3), "gate": (6, .28),
    "truck": (2.35, 5.6), "crate": (1.2, 1.2), "drum": (.78, .78),
    "sandbags": (3.2, .7), "soldier": (.66, .58), "tank": (3, 5.8),
}
PROBE, OFFSET = 1.75, 1.72  # Simulation/Tank.cs, three collinear hull circles
FOOT = .23  # Simulation/Cabin.cs


def xy(p):
    return p["x"], p["z"]


def bounds(site, *, opened=False):
    """Return two intervals, one for X and one for Z."""
    x, z = xy(site)
    w, d = SIZE[site["kind"]]
    angle = site.get("angle", 0)
    if angle % 90:
        raise ValueError(f"Angled footprint requires an oriented-box check: {site}")
    if angle % 180:
        w, d = d, w
    if opened and site["kind"] == "gate":
        # FieldContacts.Blocked keeps the post at local +X after opening.
        yaw = math.radians(180 - angle)
        x += 2.92 * math.cos(yaw)
        z += 2.92 * math.sin(yaw)
        w = d = .3
    return ((x - w / 2, x + w / 2), (z - d / 2, z + d / 2))


def point_gap(p, box):
    return math.hypot(*(max(lo - x, x - hi, 0) for x, (lo, hi) in zip(p, box)))


def segment_gap(a, b, box):
    """Exact minimum distance, including intersections and rounded corners."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dz * dz
    if length2 == 0:
        return point_gap(a, box)
    first, last = 0., 1.
    for x, delta, (lo, hi) in zip(a, (dx, dz), box):
        if not delta:
            if not lo <= x <= hi:
                break
        else:
            near, far = sorted(((lo - x) / delta, (hi - x) / delta))
            first, last = max(first, near), min(last, far)
            if first > last:
                break
    else:
        return 0.
    # Disjoint: the closest pair contains an endpoint or a box corner.
    gap = min(point_gap(a, box), point_gap(b, box))
    for x, z in product(*box):
        t = ((x - a[0]) * dx + (z - a[1]) * dz) / length2
        if 0 < t < 1:
            gap = min(gap, math.hypot(a[0] + t * dx - x, a[1] + t * dz - z))
    return gap


class BellfoundryRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        doc = json.loads(MAP.read_text(encoding="utf-8-sig"))
        cls.doc = doc
        cls.sites = doc["sites"]
        cls.obstacles = [bounds(s, opened=True) for s in cls.sites]
        cls.spawn = (doc["spawnX"], doc["spawnZ"])
        cls.goal = (doc["goalX"], doc["goalZ"])
        cls.main, cls.back, cls.bay, cls.alley = [
            list(map(xy, road["points"])) for road in doc["roads"]
        ]

    def test_route_connections(self):
        self.assertEqual(self.doc["id"], MAP.stem)
        self.assertEqual(self.doc["version"], 2)
        self.assertFalse(any(self.doc.get("heightsDm", [])), "Sight tests require flat ground")
        self.assertEqual(self.doc["spawnYaw"], 0)
        self.assertEqual(self.main[0][0], self.spawn[0])
        self.assertGreaterEqual(self.main[0][1], self.spawn[1])
        self.assertGreater(self.spawn[1], self.main[1][1])
        self.assertEqual(self.main[-1], self.goal)
        self.assertEqual(self.doc["goalRadius"], 6)
        self.assertIn(self.back[0], self.main)
        self.assertIn(self.back[-1], self.main)
        self.assertIn(self.bay[0], self.main)
        for p, road in ((self.alley[0], self.back), (self.alley[-1], self.main)):
            self.assertTrue(any(segment_gap(a, b, tuple((x, x) for x in p)) < 1e-6
                                for a, b in pairwise(road)), p)

    def test_no_initial_overlap_including_units_and_closed_gate(self):
        boxes = list(map(bounds, self.sites))
        for (i, a), (j, b) in combinations(enumerate(boxes), 2):
            self.assertTrue(any(min(hi, hi2) - max(lo, lo2) <= 1e-6
                                for (lo, hi), (lo2, hi2) in zip(a, b)), f"sites[{i}] / sites[{j}]")

    def assert_clear(self, a, b, radius):
        gap, hurdle = min((segment_gap(a, b, box), i) for i, box in enumerate(self.obstacles))
        self.assertGreater(gap, radius, f"{a} -> {b}, sites[{hurdle}]")

    def test_hull_sweep_and_pivot_at_every_turn(self):
        # The first strip continues 6 m behind the spawn. Drive from the spawn.
        for road in ([self.spawn, *self.main[1:]], self.back, self.bay):
            for p in road:
                self.assert_clear(p, p, PROBE + OFFSET)
            for a, b in pairwise(road):
                # Adjacent probe sweeps overlap for segments at least OFFSET long.
                self.assertGreaterEqual(math.dist(a, b), OFFSET)
                factor = OFFSET / math.dist(a, b)
                dx, dz = (b[0] - a[0]) * factor, (b[1] - a[1]) * factor
                self.assert_clear((a[0] - dx, a[1] - dz), (b[0] + dx, b[1] + dz), PROBE)

    def test_alley_is_walkable_but_too_narrow_for_the_hull(self):
        for a, b in pairwise(self.alley):
            self.assert_clear(a, b, FOOT)
        # Check the physical gap in the row houses, independently of paint width.
        x, z = (sum(pair) / 2 for pair in zip(self.alley[0], self.alley[-1]))
        walls = [depth for ((left, right), depth), site in zip(self.obstacles, self.sites)
                 if left <= x <= right and site["kind"] == "house"]
        width = min(lo for lo, _ in walls if lo > z) - max(hi for _, hi in walls if hi < z)
        self.assertGreaterEqual(width, self.doc["roads"][3]["width"])
        self.assertLess(width, 2 * PROBE)

    def test_service_walkway_with_tank_parked_facing_east(self):
        # Walk the entire perimeter outside Cabin.Pass's 1.93 x 3.54 half-extents.
        x, z = self.bay[-1]
        ring = [(x - 3.7, z - 2.1), (x + 3.7, z - 2.1),
                (x + 3.7, z + 2.1), (x - 3.7, z + 2.1)]
        for a, b in pairwise(ring + ring[:1]):
            self.assert_clear(a, b, FOOT)
        for side in (-1, 1):
            self.assert_clear((x - .94, z + 2.83 * side), (x - .94, z + 2.1 * side), .24)

    def test_spawn_cover_crossfire_and_service_shelter(self):
        actors = [s for s in self.sites if s.get("role")]
        self.assertEqual(Counter(s["role"] for s in actors), Counter(rifle=4, gunner=3, sniper=1, tank=1))
        # Only count rays passing through the core of full-height masonry.
        cores = [tuple((lo + .6, hi - .6) for lo, hi in bounds(s))
                 for s in self.sites if s["kind"] == "house"]
        for s in actors:
            self.assertTrue(any(segment_gap(xy(s), self.spawn, box) == 0 for box in cores), s)
        tank = next(s for s in actors if s["kind"] == "tank")
        self.assertEqual((180 - tank["angle"]) % 360, 270)
        self.assertTrue(any(segment_gap(xy(tank), self.bay[-1], box) == 0 for box in cores))
        for s in self.sites:
            if s is not tank:
                self.assertGreater(segment_gap(xy(tank), self.bay[0], bounds(s)), 0, s)


if __name__ == "__main__":
    unittest.main()
