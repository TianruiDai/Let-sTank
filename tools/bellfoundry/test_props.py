"""Geometry contracts for the street furniture. Blender is needed only to export."""
from pathlib import Path
import math
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "art/bellfoundry"))

import specs
import street_props


class StreetProps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.props = street_props.build_all()

    def test_bounds_and_budgets(self):
        limits = {
            "gas_lamp": ((.6, .6, 4.1), 550),
            "tram": ((2.6, 9, 5.25), 3000),
            "tram_wire": ((11.6, 10, 6), 850),
            "signal": ((.85, .85, 3.9), 500),
            "brick_wall": ((3.2, .5, 1.6), 180),
        }
        self.assertEqual(self.props.keys(), limits.keys())
        for name, (bounds, budget) in limits.items():
            mesh = self.props[name]
            self.assertIn(mesh.tris(), range(1, budget + 1), name)
            for i, (axis, target) in enumerate(zip(zip(*mesh.verts), bounds)):
                self.assertAlmostEqual(min(axis), 0 if i == 2 else -max(axis), places=6, msg=name)
                if name in ("gas_lamp", "signal"):
                    self.assertLessEqual(max(axis) - min(axis), target)
                else:
                    self.assertAlmostEqual(max(axis) - min(axis), target, places=6, msg=name)

    def test_materials_triangles_and_uvs(self):
        for name, mesh in self.props.items():
            self.assertEqual(mesh.slots, mesh.used_slots(), name)
            self.assertTrue(set(mesh.slots) <= set(specs.MATERIAL_SLOTS), name)
            for indices, slot, uvs in mesh.faces:
                self.assertIn(slot, mesh.slots)
                self.assertEqual(len(indices), len(uvs))
                self.assertIn(len(indices), (3, 4))
                self.assertTrue(all(math.isfinite(c) for uv in uvs for c in uv))
                if slot == "signage":
                    self.assertTrue(all(0 <= c <= 1 for uv in uvs for c in uv))
                if slot.startswith("glass_"):
                    self.assertTrue(all(.04 < u < .48 and .58 < v < .95 for u, v in uvs), name)
                for i in range(1, len(indices) - 1):
                    a, b, c = (mesh.verts[indices[j]] for j in (0, i, i + 1))
                    sides = sorted((math.dist(a, b), math.dist(b, c), math.dist(a, c)))
                    self.assertGreater(sides[0] + sides[1] - sides[2], 1e-8, name)

    def test_light_anchors(self):
        for name, slot, height in (("gas_lamp", "glass_warm", 3.45), ("signal", "glass_cold", 3.0)):
            mesh = self.props[name]
            lens = [mesh.verts[i][2] for ids, mat, _ in mesh.faces if mat == slot for i in ids]
            self.assertAlmostEqual((min(lens) + max(lens)) / 2, height)

    def test_overhead_wires_and_collector(self):
        gantry = self.props["tram_wire"]
        self.assertTrue(all(z > 5.1 for x, _, z in gantry.verts if abs(x) < 5))
        for side in (-1, 1):
            for end in (-5, 5):
                self.assertTrue(any(abs(x - side * .55) < .025 and abs(z - 5.25) < .03 and y == end
                                    for x, y, z in gantry.verts))
        collector = [(x, z) for x, _, z in self.props["tram"].verts if z > 5.24]
        self.assertGreater(max(abs(x) for x, _ in collector), .55)


if __name__ == "__main__":
    unittest.main()
