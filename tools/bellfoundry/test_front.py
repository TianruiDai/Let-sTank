"""Offline street, armour and firing-lane tests for the frontline variant.

Run python -B tools/bellfoundry/test_front.py -v from the repository root.
"""
from collections import Counter
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "local_ai")]
import front_layout
import scene_ops
import test_locks
from test_routes import MAP, FOOT, OFFSET, bounds, segment_gap, xy


class FrontTests(test_locks.LocksTests):
    """Rerun the full double-lock route, dismount, footprint and gate checks."""

    @classmethod
    def setUpClass(cls):
        cls.base = json.loads(MAP.with_name("bellfoundry-locks.json").read_text(encoding="utf-8-sig"))
        cls.map = json.loads(MAP.with_name("bellfoundry-front.json").read_text(encoding="utf-8-sig"))
        cls.sites = cls.map["sites"]
        cls.boxes = [bounds(site, opened=True) for site in cls.sites]
        cls.roads = [list(map(xy, road["points"])) for road in cls.map["roads"]]
        cls.spawn = (cls.map["spawnX"], cls.map["spawnZ"])
        cls.goal = (cls.map["goalX"], cls.map["goalZ"])

    def test_preserves_every_site_and_road_and_reuses_existing_models(self):
        rebuilt, _ = scene_ops.edit(self.base, "bellfoundry-front", front_layout.layout())
        self.assertEqual(rebuilt, self.map)
        self.assertEqual(self.sites[:230], self.base["sites"])
        self.assertEqual(self.map["roads"], self.base["roads"])
        self.assertEqual(len(self.sites), 256)
        self.assertEqual(Counter(s["kind"] for s in self.sites[230:] if not s["role"]),
                         Counter(sandbags=5, truck=1, crate=2, drum=3))

    def test_enemy_budget_and_spawn_sightlines(self):
        enemies = [s for s in self.sites if s["role"]]
        self.assertEqual(Counter(s["role"] for s in enemies), Counter(rifle=14, gunner=10, sniper=4, tank=4))
        # Check all three hull probe centres against buildings, ignoring soft cover.
        houses = [tuple((lo+.2, hi-.2) for lo, hi in bounds(s)) for s in self.sites if s["kind"] == "house"]
        for enemy in enemies:
            self.assertGreater(math.dist(xy(enemy), self.spawn), 28)
            for offset in (-OFFSET, 0, OFFSET):
                p = self.spawn[0], self.spawn[1] + offset
                self.assertTrue(any(segment_gap(xy(enemy), p, box) == 0 for box in houses), (enemy, p))

    def check_lane(self, actor, target):
        """A static projection against hard cover; over-sandbag fire is tested in play."""
        site = self.sites[actor]
        direction = math.radians(site["angle"])
        x, z = xy(site)
        dx, dz = target[0]-x, target[1]-z
        self.assertGreater(dx*math.sin(direction) + dz*math.cos(direction), .8*math.hypot(dx, dz))
        for i, other in enumerate(self.sites):
            if actor != i and other["kind"] in ("house", "tower", "wall", "truck", "tank", "gate"):
                self.assertGreater(segment_gap((x,z), target, bounds(other)), 0, (actor, target, i))

    def test_armour_covers_both_approaches_and_factory(self):
        for actor, target in [(230, (-24,2)), (231, (-24,-13)), (232, (16,-38)), (121, (25,-38))]:
            self.assertEqual(self.sites[actor]["kind"], "tank")
            self.check_lane(actor, target)

    def test_new_machine_guns_face_the_street_from_behind_cover(self):
        targets = [(-17.4,2), (-8.15,2), (-24,-14.9), (5.5,-8.5), (40,-48.3)]
        for actor, target in enumerate(targets, 233):
            gunner, cover = self.sites[actor], self.sites[actor+12]
            self.assertEqual((gunner["role"], cover["kind"]), ("gunner", "sandbags"))
            self.assertLess(math.dist(xy(gunner), xy(cover)), 1.2)
            self.assertEqual(segment_gap(xy(gunner), target, bounds(cover)), 0)
            self.check_lane(actor, target)

    def test_tram_street_breach_remains_accessible(self):
        # The brick facade can still be reached with HE and entered on foot.
        self.clear((-10,4), (-10,7.2), FOOT)
        self.assertEqual(segment_gap((-10,4), (-10,8), self.boxes[38]), 0)


if __name__ == "__main__":
    unittest.main()
