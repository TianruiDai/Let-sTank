"""Cross-check the visual dressing against the live, unmodified combat layout."""
import json
from itertools import pairwise
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "Unity/Assets/LetsTank"
ROOT = ASSETS / "Art/Bellfoundry"
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "art/bellfoundry"))
from test_routes import MAP, bounds, point_gap, segment_gap, xy
import specs
import street_props


class StreetLayoutTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.map = json.loads(MAP.read_text(encoding="utf-8-sig"))
        cls.scene = json.loads((ROOT / "Resources/BellfoundryStreet.json").read_text(encoding="utf-8"))
        cls.furniture = street_props.build_all()

    def test_every_shell_is_bound_once_and_matches_its_footprint(self):
        sockets = {xy(s):s["kind"] for s in self.map["sites"] if s["kind"] in ("house","tower")}
        facades = self.scene["facades"]
        self.assertCountEqual(sockets.keys(), [xy(p) for p in facades])
        for p in facades:
            spec = specs.BUILDING_SPECS[p["model"]]
            self.assertEqual(spec["role"], "site", p)
            self.assertEqual(sockets[xy(p)] == "tower", spec["category"] in ("clock_tower", "chimney"), p)
            if "extra" in p:
                self.assertEqual(specs.BUILDING_SPECS[p["extra"]]["role"], "ornament", p)

    def test_no_missing_resource_or_model_reference(self):
        names = {p["model"] for family in self.scene.values() for p in family}
        names.update(p["extra"] for p in self.scene["facades"] if "extra" in p)
        names.add("brick_wall")
        for name in names:
            prefab = ROOT / f"Resources/BellfoundryBuildings/{name}.prefab"
            text = prefab.read_text(encoding="utf-8")
            self.assertTrue(Path(str(prefab) + ".meta").is_file())
            folder = "Street" if name in self.furniture else "Buildings"
            model = ROOT / f"Models/{folder}/{name}.fbx"
            self.assertTrue(model.is_file())
            guid = Path(str(model) + ".meta").read_text(encoding="utf-8").split("guid: ")[1].split()[0]
            self.assertIn("m_SourcePrefab: {fileID: 100100000, guid: " + guid + ", type: 3}", text)

    def test_lamps_signals_wire_supports_and_stop_clear_the_tank_route(self):
        obstacles = [bounds(site) for site in self.map["sites"]]
        for p in self.scene["props"]:
            name = p["model"]
            x,z = xy(p)
            if name not in ("gas_lamp","signal","tram_wire","tram_shelter"):
                continue
            # Only the two feet of the wire span reach the ground.
            radius = {"gas_lamp":.22, "signal":.31, "tram_wire":.17, "tram_shelter":1.35}[name]
            for px in ([x-5.6,x+5.6] if name=="tram_wire" else [x]):
                self.assertGreater(min(point_gap((px,z),b) for b in obstacles), radius, p)
                for road in self.map["roads"][:3]:
                    for a,b in pairwise(road["points"]):
                        gap = segment_gap(xy(a),xy(b),((px,px),(z,z)))
                        self.assertGreater(gap,3.47+radius,p)
            if name == "tram_wire":
                self.assertGreater(self.furniture[name].bounds()[2], 5)

    def test_background_buildings_outside_the_playable_rectangle(self):
        playable = ((-64,64),(-76,40))
        for p in self.scene["props"]:
            model = p["model"]
            if model in ("gas_lamp","signal","tram_wire","tram_shelter"):
                continue
            if model in self.furniture:
                w,d,_ = self.furniture[model].bounds()
            else:
                w,d,_ = specs.BUILDING_SPECS[model]["max_size"]
            if p["yaw"] % 180: w,d = d,w
            x,z = xy(p)
            self.assertTrue(x+w/2 < playable[0][0] or x-w/2 > playable[0][1] or
                            z+d/2 < playable[1][0] or z-d/2 > playable[1][1],p)


if __name__ == "__main__":
    unittest.main()
