"""M2 Bellfoundry building library tests: 12 categories, LOD tiers, far and ruined variants."""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "art" / "bellfoundry"
sys.path.insert(0, str(ART))

import specs  # noqa: E402

MANIFEST = ROOT / "Unity/Assets/LetsTank/Art/Bellfoundry/Settings/BellfoundryArtManifest.json"
MODELS_DIR = ROOT / "Unity/Assets/LetsTank/Art/Bellfoundry/Models/Buildings"
PREFABS_DIR = ROOT / "Unity/Assets/LetsTank/Art/Bellfoundry/Resources/BellfoundryBuildings"


def normal_buildings():
    return {name: spec for name, spec in specs.BUILDING_SPECS.items()
            if spec["role"] != "ruined"}


def sample_report():
    """A minimal report that satisfies the M2 contract for every building."""
    buildings = []
    for name, spec in specs.BUILDING_SPECS.items():
        tier = specs.BUILDING_TIERS[spec["tier"]]
        low, high = tier["lod0"]
        lod0_tris = high
        lods = []
        tris = lod0_tris
        materials = list(spec["required_slots"]) or ["brick"]
        for index in range(tier["lods"]):
            if index > 0:
                ratio = sum(tier["ratios"][index - 1]) / 2.0
                tris = max(1, int(lod0_tris * ratio))
            lods.append({
                "lod": index,
                "name": f"{name}_lod{index}",
                "tris": tris,
                "bounds": list(spec["max_size"]),
                "materials": materials,
                "colliders": 0,
            })
        buildings.append({
            "name": name,
            "category": spec["category"],
            "tier": spec["tier"],
            "base": spec["base"],
            "lods": lods,
        })
    return {"buildings": buildings}


class BuildingSpecTests(unittest.TestCase):
    def test_twelve_categories_with_variants(self):
        self.assertEqual(len(specs.BUILDING_CLASSES), 12)
        by_class = {}
        for name, spec in specs.BUILDING_SPECS.items():
            by_class.setdefault(spec["category"], []).append(name)
        self.assertEqual(set(by_class), set(specs.BUILDING_CLASSES))
        for category, names in by_class.items():
            normal = [n for n in names if specs.BUILDING_SPECS[n]["role"] != "ruined"]
            self.assertGreaterEqual(len(normal), 1, category)

    def test_checklist_variant_counts(self):
        normal = normal_buildings()
        by_class = {}
        for name, spec in normal.items():
            by_class.setdefault(spec["category"], []).append(name)
        self.assertEqual({n for n in by_class["residential"]},
                         {"house_narrow", "house_wide", "house_corner"})
        self.assertEqual(len(by_class["commercial"]), 2)
        self.assertEqual(len(by_class["balcony"]), 3)
        self.assertEqual(len(by_class["clock_tower"]), 2)
        self.assertEqual(len(by_class["bell_foundry"]), 2)
        self.assertEqual(len(by_class["chimney"]), 2)
        self.assertEqual(len(by_class["customs"]), 2)
        self.assertEqual(len(by_class["tavern"]), 1)
        self.assertEqual(len(by_class["arcade_porch"]), 1)
        self.assertEqual(len(by_class["tram_shelter"]), 1)
        self.assertEqual(len(by_class["boiler_house"]), 1)
        self.assertEqual(len(by_class["warehouse"]), 1)
        # Every full-size building class owns a damaged variant; street ornaments do not.
        ruined = [name for name, spec in specs.BUILDING_SPECS.items()
                  if spec["role"] == "ruined"]
        self.assertEqual(len(ruined), 12)
        self.assertEqual({specs.BUILDING_SPECS[n]["category"] for n in ruined},
                         set(specs.BUILDING_CLASSES) - {"arcade_porch", "balcony", "tram_shelter"})

    def test_damaged_variants_reference_normal_bases(self):
        for name, spec in specs.BUILDING_SPECS.items():
            if spec["role"] != "ruined":
                self.assertEqual(spec["base"], "", name)
                continue
            base = specs.BUILDING_SPECS.get(spec["base"])
            self.assertIsNotNone(base, name)
            self.assertEqual(base["role"], "site", name)
            self.assertEqual(base["base"], "", name)
            self.assertEqual(base["category"], spec["category"], name)
            self.assertEqual(spec["tier"], "ruined_landmark" if base["tier"] == "landmark"
                             else "ruined_row", name)

    def test_budget_tiers_match_art_direction(self):
        self.assertEqual(specs.BUILDING_TIERS["landmark"]["lod0"], (3000, 8000))
        self.assertEqual(specs.BUILDING_TIERS["row"]["lod0"], (1500, 3500))
        self.assertEqual(specs.BUILDING_TIERS["far"]["lod0"], (1000, 4000))
        self.assertEqual(specs.BUILDING_TIERS["ornament"]["lod0"], (80, 900))
        self.assertEqual(specs.BUILDING_TIERS["ruined_landmark"]["lods"], 2)
        self.assertEqual(specs.BUILDING_TIERS["ruined_row"]["lods"], 2)
        for name, spec in specs.BUILDING_SPECS.items():
            tier = specs.BUILDING_TIERS[spec["tier"]]
            self.assertEqual(spec["lods"], tier["lods"], name)
            for axis in range(3):
                self.assertGreater(spec["min_size"][axis], 0, name)
                self.assertLessEqual(spec["min_size"][axis], spec["max_size"][axis], name)
            for slot in spec["required_slots"]:
                self.assertIn(slot, specs.MATERIAL_SLOTS, name)

    def test_site_building_footprints_and_projections_follow_checklist(self):
        normal = normal_buildings()
        # Terraced houses / shops / factory shed / boiler / warehouse / annex hug the
        # 6 x 5 m footprint with a small visual projection allowance.
        for name in ("house_narrow", "house_wide", "house_corner", "shop_a", "shop_b",
                     "factory_shed", "boiler_house", "customs_annex"):
            spec = normal[name]
            self.assertAlmostEqual(spec["min_size"][0], 6.0, places=2, msg=name)
            self.assertLessEqual(spec["max_size"][0], 6.0 + 2 * 0.40 + 1e-6, name)
            self.assertAlmostEqual(spec["min_size"][1], 5.0, places=2, msg=name)
            self.assertLessEqual(spec["max_size"][1], 5.0 + 2 * 0.40 + 1e-6, name)
        self.assertLessEqual(normal["house_narrow"]["max_size"][2], 5.6 + 1e-6)
        self.assertLessEqual(normal["warehouse"]["max_size"][2], 4.8 + 1e-6)
        self.assertLessEqual(normal["boiler_house"]["max_size"][2], 5.6 + 1e-6)
        # Arch porch is a free-standing 2-3 m wide, 0.8-1.2 m deep ornament.
        porch = normal["arch_porch"]
        self.assertEqual(porch["role"], "ornament")
        self.assertGreaterEqual(porch["min_size"][0], 2.0)
        self.assertLessEqual(porch["max_size"][0], 3.0)
        self.assertGreaterEqual(porch["min_size"][1], 0.8)
        self.assertLessEqual(porch["max_size"][1], 1.2)
        # Site clock tower and chimney stack fit the 3 x 3 m tower socket.
        tower = normal["clocktower"]
        self.assertEqual(tower["role"], "site")
        self.assertLessEqual(tower["max_size"][0], 3.4)
        self.assertLessEqual(tower["max_size"][1], 3.4)
        self.assertGreaterEqual(tower["max_size"][2], 9.0)
        stack = normal["chimney_stack"]
        self.assertLessEqual(stack["max_size"][0], 3.05)
        self.assertLessEqual(stack["max_size"][1], 3.05)
        self.assertGreaterEqual(stack["min_size"][2], 7.2)
        # Distant skyline pieces: factory, clock tower, chimneys and customs.
        for name in ("clocktower_far", "bellfoundry_far", "chimney_far", "customs_far"):
            self.assertEqual(normal[name]["role"], "far", name)
            self.assertGreaterEqual(normal[name]["max_size"][2], 12.0, name)
        foundry = normal["bellfoundry_far"]
        self.assertGreaterEqual(foundry["max_size"][0], 18.0)
        self.assertGreaterEqual(foundry["max_size"][1], 22.0)
        self.assertGreaterEqual(foundry["max_size"][2], 12.0)
        customs = normal["customs_far"]
        self.assertGreaterEqual(customs["max_size"][0], 14.0)
        self.assertGreaterEqual(customs["max_size"][1], 10.0)
        self.assertGreaterEqual(customs["max_size"][2], 12.0)
        chimney = normal["chimney_far"]
        self.assertGreaterEqual(chimney["min_size"][2], 18.0)
        self.assertLessEqual(chimney["max_size"][2], 28.0)

    def test_design_constraint_constants(self):
        self.assertEqual(specs.TAVERN_SIGN_MIN_BOTTOM, 2.8)
        self.assertEqual(specs.TAVERN_SIGN_MAX_PROJECTION, 0.6)
        self.assertEqual(specs.BALCONY_MIN_MOUNT_HEIGHT, 2.7)
        self.assertEqual(specs.BALCONY_MAX_PROJECTION, 0.5)
        tavern = specs.BUILDING_SPECS["tavern"]
        self.assertIn("signage", tavern["required_slots"])
        for name in ("balcony_2m", "balcony_3m", "balcony_4m"):
            spec = specs.BUILDING_SPECS[name]
            self.assertEqual(spec["role"], "ornament")
            self.assertLessEqual(spec["max_size"][1], 0.5)
            self.assertGreaterEqual(spec["min_size"][2], 0.8)

    def test_building_report_validator(self):
        good = sample_report()
        self.assertEqual(specs.validate_building_report(good), [])

        bad = sample_report()
        buildings = {b["name"]: b for b in bad["buildings"]}
        buildings["house_narrow"]["category"] = "tavern"
        buildings["house_wide"]["lods"][0]["tris"] = 99999
        buildings["house_corner"]["lods"][1]["tris"] = buildings["house_corner"]["lods"][0]["tris"]
        buildings["tavern"]["lods"][0]["bounds"] = [99.0, 99.0, 99.0]
        buildings["boiler_house"]["lods"][0]["bounds"] = [1.0, 1.0, 1.0]
        buildings["shop_a"]["lods"][0]["colliders"] = 1
        buildings["shop_b"]["lods"][0]["materials"] = ["brick", "plasma"]
        buildings["house_corner"]["lods"][0]["materials"] = ["brick"]
        buildings["clocktower"]["lods"] = buildings["clocktower"]["lods"][:1]
        buildings["tram_shelter"]["lods"][1]["tris"] = 1
        bad["buildings"] = [b for b in bad["buildings"] if b["name"] != "warehouse"]
        errors = specs.validate_building_report(bad)
        joined = "\n".join(errors)
        for needle in ("category", "outside budget", "ratio", "exceeds max", "below min",
                       "colliders", "unknown material", "missing required slot",
                       "expected 3 LODs", "missing building warehouse"):
            self.assertIn(needle, joined)
        # The house_corner edit above also reports missing required slots for row houses.
        self.assertIn("house_corner_lod0: missing required slot", joined)
        # Duplicate and unknown entries are reported too.
        dup = {"buildings": good["buildings"] + [dict(good["buildings"][0])]}
        dup["buildings"].append({"name": "mystery", "category": "residential"})
        errors = specs.validate_building_report(dup)
        self.assertTrue(any("duplicate" in e for e in errors), errors)
        self.assertTrue(any("unknown building" in e for e in errors), errors)
        self.assertEqual(specs.validate_building_report({"modules": []}),
                         ["building report must contain a buildings list"])


class BuildingLibraryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import buildings
        cls.mod = buildings
        cls.built = buildings.build_all()

    def test_build_all_covers_specs_and_passes_report_contract(self):
        self.assertEqual(set(self.built), set(specs.BUILDING_SPECS))
        report = self.mod.build_report(self.built)
        self.assertEqual(specs.validate_building_report(report), [])

    def test_checked_in_lod_manifest_matches_generator(self):
        saved = json.loads(MANIFEST.read_text(encoding="utf-8"))
        self.assertEqual(saved["buildings"], self.mod.build_report(self.built)["buildings"])

    def test_surface_area_and_street_facing_signs(self):
        for name, building in self.built.items():
            for level, mesh in enumerate(building.lods):
                label = f"{name}_lod{level}"
                has_street_sign = False
                for indices, slot, _ in mesh.faces:
                    # Newell's method covers the circular end caps as well as quads.
                    points = [mesh.verts[i] for i in indices]
                    nx = ny = nz = 0.0
                    for a, b in zip(points, points[1:] + points[:1]):
                        nx += (a[1] - b[1]) * (a[2] + b[2])
                        ny += (a[2] - b[2]) * (a[0] + b[0])
                        nz += (a[0] - b[0]) * (a[1] + b[1])
                    self.assertGreater(nx*nx + ny*ny + nz*nz, 1e-14, label)
                    if slot == "signage" and ny < 0 and max(p[1] for p in points) < 0:
                        has_street_sign = True
                if "signage" in specs.BUILDING_SPECS[name]["required_slots"]:
                    self.assertTrue(has_street_sign, label)

    def test_every_lod_mesh_is_well_formed(self):
        for name, spec in specs.BUILDING_SPECS.items():
            building = self.built[name]
            self.assertEqual(len(building.lods), spec["lods"], name)
            lod0_slots = set(building.lods[0].used_slots())
            xs0 = [v[0] for v in building.lods[0].verts]
            ys0 = [v[1] for v in building.lods[0].verts]
            fx = (min(xs0) + max(xs0)) / 2.0
            fy = (min(ys0) + max(ys0)) / 2.0
            for index, mesh in enumerate(building.lods):
                label = f"{name}_lod{index}"
                self.assertGreater(mesh.tris(), 0, label)
                used = mesh.used_slots()
                self.assertTrue(used, label)
                self.assertTrue(set(used) <= lod0_slots, f"{label} adds slots: {set(used) - lod0_slots}")
                xs = [v[0] for v in mesh.verts]
                ys = [v[1] for v in mesh.verts]
                zs = [v[2] for v in mesh.verts]
                self.assertAlmostEqual(min(zs), 0.0, places=4, msg=label)
                self.assertAlmostEqual((min(xs) + max(xs)) / 2.0, fx, delta=0.4, msg=label)
                self.assertAlmostEqual((min(ys) + max(ys)) / 2.0, fy, delta=0.4, msg=label)
                for indices, slot, uvs in mesh.faces:
                    self.assertIn(slot, mesh.slots, label)
                    self.assertEqual(len(indices), len(uvs), label)
                    self.assertGreaterEqual(len(indices), 3, label)
                    for i in indices:
                        self.assertTrue(0 <= i < len(mesh.verts), label)
                    for u, v in uvs:
                        self.assertTrue(math.isfinite(u) and math.isfinite(v), label)
                for x, y, z in mesh.verts:
                    self.assertTrue(all(math.isfinite(c) for c in (x, y, z)), label)

    def test_lod0_is_bottom_centred_like_the_module_library(self):
        for name, building in self.built.items():
            mesh = building.lods[0]
            xs = [v[0] for v in mesh.verts]
            ys = [v[1] for v in mesh.verts]
            zs = [v[2] for v in mesh.verts]
            self.assertAlmostEqual(min(xs) + max(xs), 0.0, places=3, msg=name)
            self.assertAlmostEqual(min(ys) + max(ys), 0.0, places=3, msg=name)
            self.assertAlmostEqual(min(zs), 0.0, places=3, msg=name)

    def test_ruined_variants_reuse_base_class_materials(self):
        for name, spec in specs.BUILDING_SPECS.items():
            if spec["role"] != "ruined":
                continue
            base = specs.BUILDING_SPECS[spec["base"]]
            slots = set(self.built[name].lods[0].used_slots())
            self.assertTrue(slots, name)
            self.assertTrue(slots <= set(base["required_slots"]),
                            f"{name} uses {slots - set(base['required_slots'])}")
            self.assertLess(self.built[name].lods[0].bounds()[2],
                            self.built[spec["base"]].lods[0].bounds()[2] + 0.01, name)

    def test_site_buildings_reuse_shared_modules_geometry(self):
        """LOD0 bakes window/door/cornice details from the M1 library (atlas UVs)."""
        import modules
        shared = modules.build_all()
        window_tris = shared["window_sash"].tris()
        for name in ("house_narrow", "house_wide", "house_corner", "tavern",
                     "shop_a", "shop_b", "factory_shed", "boiler_house",
                     "warehouse", "customs_annex"):
            mesh = self.built[name].lods[0]
            self.assertGreater(mesh.tris(), window_tris * 4, name)
            # Signage / clock atlas regions stay inside the shared signage atlas.
            for _, slot, uvs in mesh.faces:
                if slot != "signage":
                    continue
                for u, v in uvs:
                    self.assertTrue(0.0 <= u <= 1.0 and 0.0 <= v <= 1.0, name)

    def test_tavern_sign_projection_and_clearance(self):
        markers = self.built["tavern"].markers
        self.assertGreaterEqual(markers["sign_bottom"], specs.TAVERN_SIGN_MIN_BOTTOM - 1e-6)
        self.assertLessEqual(markers["sign_projection"], specs.TAVERN_SIGN_MAX_PROJECTION + 1e-6)
        self.assertGreater(markers["sign_projection"], 0.1)

    def test_balcony_mount_height_and_projection(self):
        for name in ("balcony_2m", "balcony_3m", "balcony_4m"):
            markers = self.built[name].markers
            self.assertGreaterEqual(markers["mount_height"], specs.BALCONY_MIN_MOUNT_HEIGHT - 1e-6)
            self.assertLessEqual(markers["projection"], specs.BALCONY_MAX_PROJECTION + 1e-6)
            self.assertGreater(markers["projection"], 0.05)
            bounds = self.built[name].lods[0].bounds()
            self.assertAlmostEqual(bounds[1], markers["projection"], delta=0.02, msg=name)

    def test_boiler_pipes_stay_within_projection_budget(self):
        bound = 5.0 + 2 * 0.4 + 0.02
        markers = self.built["boiler_house"].markers
        self.assertLessEqual(markers["pipe_projection"], 0.4 + 1e-6)
        bounds = self.built["boiler_house"].lods[0].bounds()
        self.assertLessEqual(bounds[0], 6.0 + 2 * 0.4 + 1e-6)
        self.assertLessEqual(bounds[1], bound)
        self.assertGreater(markers["pipe_projection"], 0.1)

    def test_model_lod_names_follow_prefab_contract(self):
        for name, spec in specs.BUILDING_SPECS.items():
            self.assertEqual(self.mod.model_lod_names(name),
                             [f"{name}_lod{i}" for i in range(spec["lods"])], name)


class UnityBuildingAssetPresenceTests(unittest.TestCase):
    def _manifest(self):
        if not MANIFEST.exists():
            self.skipTest("Bellfoundry art manifest has not been generated yet")
        return json.loads(MANIFEST.read_text(encoding="utf-8"))

    def test_manifest_on_disk_contains_valid_building_report(self):
        report = self._manifest()
        self.assertIn("buildings", report)
        self.assertEqual(specs.validate_building_report(report), [])
        self.assertEqual({b["name"] for b in report["buildings"]}, set(specs.BUILDING_SPECS))

    def test_building_fbx_and_prefab_exist_for_every_variant(self):
        report = self._manifest()
        self.assertIn("buildings", report, "M2 buildings missing from manifest; rerun rebuild.py")
        for name, spec in specs.BUILDING_SPECS.items():
            fbx = MODELS_DIR / f"{name}.fbx"
            prefab = PREFABS_DIR / f"{name}.prefab"
            self.assertTrue(fbx.exists(), fbx)
            self.assertTrue(prefab.exists(), prefab)
            data = fbx.read_bytes()
            for lod_name in self.mod_model_lod_names(name):
                self.assertIn(lod_name.encode("ascii"), data, f"{fbx} missing {lod_name}")
            text = prefab.read_text(encoding="utf-8", errors="replace")
            # These variants inherit their LODGroup from the imported FBX.
            # The Unity tests inspect the actual renderer lists and triangle counts.
            model_meta = Path(str(fbx) + ".meta").read_text(encoding="utf-8")
            guid = next(line.split()[1] for line in model_meta.splitlines() if line.startswith("guid:"))
            self.assertIn("m_SourcePrefab: {fileID: 100100000, guid: " + guid + ", type: 3}", text, prefab)
            self.assertTrue(Path(str(prefab) + ".meta").is_file())
            for lod in next(b for b in report["buildings"] if b["name"] == name)["lods"]:
                for slot in lod["materials"]:
                    self.assertIn("name: BF_" + slot, model_meta, name)

    def mod_model_lod_names(self, name):
        import buildings
        return buildings.model_lod_names(name)
