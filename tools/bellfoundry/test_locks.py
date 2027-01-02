"""Offline checks for the double-lock variant. Run python -B tools/bellfoundry/test_locks.py -v."""
from bisect import bisect_right
from collections import Counter
from itertools import combinations, pairwise
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "local_ai")]
import locks_layout
import scene_ops
from test_routes import MAP, FOOT, OFFSET, PROBE, bounds, point_gap, segment_gap, xy


def enclosed_area(sites, origin):
    """Flood-fill the static street enclosure, ignoring movable and soft cover.

    Use coordinate compression at exact footprint edges. Three inscribed boxes
    under-approximate each rounded foot collision, giving walkers *more* room
    than in play. Any path available to the wider hull would also be open here.
    """
    blocks = []
    diagonal = FOOT / math.sqrt(2)
    for site in sites:
        if site["kind"] not in ("house", "tower", "wall", "gate"):
            continue
        (left, right), (top, bottom) = bounds(site)
        for dx, dz in ((FOOT, 0), (0, FOOT), (diagonal, diagonal)):
            blocks.append((left-dx, right+dx, top-dz, bottom+dz))
    xs = sorted({x for block in blocks for x in block[:2]})
    zs = sorted({z for block in blocks for z in block[2:]})
    grid = [bytearray(len(xs)+1) for _ in range(len(zs)+1)]
    for left, right, top, bottom in blocks:
        a, b = bisect_right(xs, left), bisect_right(xs, right)
        for j in range(bisect_right(zs, top), bisect_right(zs, bottom)):
            grid[j][a:b] = b"\1" * (b-a)

    def cell(point):
        return bisect_right(xs, point[0]), bisect_right(zs, point[1])

    active = [cell(origin)]
    while active:
        i, j = active.pop()
        if not 0 <= i <= len(xs) or not 0 <= j <= len(zs) or grid[j][i]:
            continue
        grid[j][i] = 2
        active.extend(((i-1,j), (i+1,j), (i,j-1), (i,j+1)))
    return lambda point: grid[cell(point)[1]][cell(point)[0]] == 2


class LocksTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = json.loads(MAP.read_text(encoding="utf-8-sig"))
        cls.map = json.loads(MAP.with_name("bellfoundry-locks.json").read_text(encoding="utf-8-sig"))
        cls.sites = cls.map["sites"]
        cls.boxes = [bounds(site, opened=True) for site in cls.sites]
        cls.roads = [list(map(xy, road["points"])) for road in cls.map["roads"]]
        cls.spawn = (cls.map["spawnX"], cls.map["spawnZ"])
        cls.goal = (cls.map["goalX"], cls.map["goalZ"])

    def test_preserves_every_site_and_road_and_reuses_existing_models(self):
        proposal, extra = locks_layout.layout()
        rebuilt, _ = scene_ops.edit(self.base, "bellfoundry-locks", proposal)
        self.assertEqual(rebuilt, self.map)
        self.assertEqual(self.sites[:122], self.base["sites"])
        self.assertEqual(self.map["roads"][:4], self.base["roads"])
        path = locks_layout.FACADE_PATH
        self.assertEqual(json.loads(path.read_text(encoding="utf-8")), extra)
        models = json.loads(path.with_name("BellfoundryStreet.json").read_text(encoding="utf-8"))
        added = [xy(s) for s in self.sites[122:] if s["kind"] in ("house", "tower")]
        self.assertCountEqual(added, map(xy, extra["facades"]))
        self.assertLessEqual({f["model"] for f in extra["facades"]}, {f["model"] for f in models["facades"]})

    def test_no_overlap_or_blocked_lamp_posts(self):
        boxes = list(map(bounds, self.sites))
        for (i, a), (j, b) in combinations(enumerate(boxes), 2):
            self.assertTrue(any(min(h,k)-max(l,m) <= 1e-6 for (l,h),(m,k) in zip(a,b)), (i,j))
        layout = locks_layout.FACADE_PATH.with_name("BellfoundryStreet.json")
        for prop in json.loads(layout.read_text(encoding="utf-8"))["props"]:
            kind = prop["model"]
            radius = {"gas_lamp": .22, "signal": .31, "tram_wire": .17, "tram_shelter": 1.35}.get(kind)
            x,z = xy(prop)
            if not radius:
                continue
            if (x,z) == (12,-25):  # Unity moves this lamp, the Windows renderer omits it.
                x,z = 11.2,-19.1
            for px in (x-5.6,x+5.6) if kind=="tram_wire" else (x,):
                self.assertGreater(min(point_gap((px,z), box) for box in boxes), radius, prop)

    def clear(self, a, b, radius, breached=False):
        gap, index = min((segment_gap(a,b,box),i) for i,box in enumerate(self.boxes) if not breached or i!=122)
        self.assertGreater(gap, radius, (a,b,index))

    def test_two_full_tank_routes_and_loop_after_one_wall_removed(self):
        main, back, bay, _, lane = self.roads
        self.assertEqual(lane[0], main[5])
        self.assertEqual(lane[-1], bay[1])
        for route in ([self.spawn, *main[1:]], back, bay, lane):
            for p in route:
                self.clear(p,p,PROBE+OFFSET,route is lane)
            for a,b in pairwise(route):
                factor = OFFSET / math.dist(a,b)
                dx,dz = (b[0]-a[0])*factor, (b[1]-a[1])*factor
                self.clear((a[0]-dx,a[1]-dz), (b[0]+dx,b[1]+dz), PROBE, route is lane)

    def test_wall_needs_a_breach_for_the_tank_but_not_infantry(self):
        self.assertEqual((self.sites[122]["kind"], xy(self.sites[122])), ("wall", (13.5,-24)))
        self.assertEqual(segment_gap(*self.roads[4][1:3], self.boxes[122]), 0)
        # The wall spans the cross-section between the chimney and the shop row.
        north, south = self.boxes[124][1][1], self.boxes[48][1][0]
        start, end = self.boxes[122][1]
        for index in (124,48):
            lo,hi = self.boxes[index][0]
            self.assertLessEqual(lo, 13.5)
            self.assertGreaterEqual(hi, 13.5)
        self.assertLess(max(start-north,south-end), 2*PROBE)
        for a,b in pairwise([(9.25,-23.6),(12,-21),(15,-21),(17.5,-23.6)]):
            self.clear(a,b,FOOT)

    def test_interaction_walks_from_parked_tank(self):
        self.clear(*self.roads[3], FOOT)
        # North-facing tank beside either alley mouth. The hatch exit is 0.94 m aft.
        for x,side in ((-24,1),(5.5,-1)):
            self.clear((x,-13.94-OFFSET), (x,-13.94+OFFSET), PROBE)
            self.clear((x+2.83*side,-13), (-10.6,-13), .24)
        # East-facing service stop. Clear both exits and walk beyond the nose.
        self.clear((23.8-OFFSET,-25.2),(23.8+OFFSET,-25.2),PROBE)
        for z in (-28.03,-22.37):
            side = -27.6 if z < -25.2 else z
            path = [(22.86,z),(22.86,side),(27.6,side),(27.6,-23.5),(29.5,-23.5)]
            for a,b in pairwise(path):
                self.clear(a,b,.24)

    def test_no_perimeter_skip_with_gate_shut_even_after_breach(self):
        accessible = enclosed_area(self.sites[:122]+self.sites[123:], self.spawn)
        for point in (self.spawn, (-10.6,-13), (29.5,-23.5), (40,-57)):
            self.assertTrue(accessible(point), point)
        self.assertFalse(accessible((70,0)))
        self.assertFalse(accessible(self.goal))
        opened = enclosed_area([s for i,s in enumerate(self.sites) if i!=122 and s["kind"]!="gate"], self.spawn)
        self.assertTrue(opened(self.goal))
        self.assertFalse(opened((70,0)))

    def test_enemy_budget_and_spawn_sightlines(self):
        enemies = [s for s in self.sites if s["role"]]
        self.assertEqual(Counter(s["role"] for s in enemies), Counter(rifle=8,gunner=5,sniper=3,tank=1))
        cores = [tuple((lo+.6,hi-.6) for lo,hi in bounds(s)) for s in self.sites if s["kind"]=="house"]
        for enemy in enemies:
            self.assertTrue(any(segment_gap(xy(enemy), self.spawn, box)==0 for box in cores), enemy)
        # At the clock street exit both an MG and a sniper can cover the road.
        hard = [bounds(s) for s in self.sites if s["kind"] in ("house","wall","tower","truck")]
        exposed = {s["role"] for s in enemies
                   if all(segment_gap(xy(s), (5.5,-13), box)>0 for box in hard)}
        self.assertTrue({"gunner","sniper"}.issubset(exposed))


if __name__ == "__main__":
    unittest.main()
