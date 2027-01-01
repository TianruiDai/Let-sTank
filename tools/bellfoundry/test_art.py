"""M1 Bellfoundry art toolchain tests: palette, texture sets, module budgets, reports."""
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "art" / "bellfoundry"
sys.path.insert(0, str(ART))

import specs  # noqa: E402
import textures  # noqa: E402


def rgb(hex_color):
    hex_color = hex_color.lstrip("#")
    return tuple(int(hex_color[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


class SpecsTests(unittest.TestCase):
    def test_palette_contains_core_and_derived_colors(self):
        for key in ("sky", "shadow", "brick_wall", "gas_lamp", "indoor_light",
                    "industrial_metal", "wet_road", "brick_light", "brick_smoke",
                    "limestone", "patina", "wood_dark", "iron", "industrial_cold",
                    "warning_red", "battle_orange"):
            self.assertIn(key, specs.PALETTE, key)
        for key, value in specs.PALETTE.items():
            self.assertRegex(value, r"^#[0-9A-Fa-f]{6}$", key)

    def test_texture_sets_cover_six_shared_atlases(self):
        expected = {"brick", "stone", "wood_roof", "metal", "glass_emission", "signage"}
        self.assertEqual(set(specs.TEXTURE_SETS), expected)
        for name, entry in specs.TEXTURE_SETS.items():
            self.assertIn(entry["size"], (512, 1024), name)
            self.assertGreater(entry["tile_meters"], 0, name)
            self.assertGreater(len(entry["reference_colors"]), 0, name)
            for color in entry["reference_colors"]:
                self.assertIn(color, specs.PALETTE, f"{name}:{color}")

    def test_signage_regions_are_inside_atlas_and_do_not_overlap(self):
        rects = list(specs.SIGNAGE_REGIONS.items())
        for name, (x0, y0, x1, y1) in rects:
            self.assertTrue(0 <= x0 < x1 <= 1024, name)
            self.assertTrue(0 <= y0 < y1 <= 1024, name)
            self.assertEqual(specs.SIGNAGE_UV[name],
                             (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024), name)
        for i in range(len(rects)):
            for j in range(i + 1, len(rects)):
                a, b = rects[i][1], rects[j][1]
                overlap = a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
                self.assertFalse(overlap, (rects[i][0], rects[j][0]))

    def test_module_library_covers_doors_windows_cornices_chimneys_pipes_sills_signs(self):
        categories = {}
        for name, entry in specs.MODULE_SPECS.items():
            categories.setdefault(entry["category"], []).append(name)
            self.assertLessEqual(entry["max_tris"], 400, name)
            self.assertGreaterEqual(entry["max_tris"], 80, name)
            self.assertEqual(len(entry["max_size"]), 3, name)
            for value in entry["max_size"]:
                self.assertGreater(value, 0, name)
            self.assertIn(entry["slot"], specs.MATERIAL_SLOTS, name)
            for slot in entry["extra_slots"]:
                self.assertIn(slot, specs.MATERIAL_SLOTS, name)
        self.assertGreaterEqual(len(categories.get("door", [])), 4)
        self.assertGreaterEqual(len(categories.get("window", [])), 3)
        self.assertGreaterEqual(len(categories.get("cornice", [])), 4)
        self.assertGreaterEqual(len(categories.get("chimney", [])), 3)
        self.assertGreaterEqual(len(categories.get("pipe", [])), 3)
        self.assertGreaterEqual(len(categories.get("sill", [])), 2)
        self.assertGreaterEqual(len(categories.get("sign", [])), 4)
        self.assertGreaterEqual(len(specs.MODULE_SPECS), 20)
        # Every texture set must be used by at least one slot.
        used = set(specs.SLOT_TEXTURE.values())
        self.assertEqual(used, set(specs.TEXTURE_SETS))
        for slot in specs.MATERIAL_SLOTS:
            self.assertIn(slot, specs.SLOT_TEXTURE, slot)

    def test_module_report_validator(self):
        good = {"modules": [{
            "name": name, "tris": entry["max_tris"], "bounds": list(entry["max_size"]),
            "materials": [entry["slot"], *entry["extra_slots"]], "colliders": 0,
        } for name, entry in specs.MODULE_SPECS.items()]}
        self.assertEqual(specs.validate_module_report(good), [])
        bad = {"modules": [
            {"name": "door_single", "tris": 900, "bounds": [1, 0.1, 2], "materials": ["wood"], "colliders": 0},
            {"name": "door_single", "tris": 100, "bounds": [9, 0.1, 2], "materials": ["wood"], "colliders": 0},
            {"name": "unknown", "tris": 100, "bounds": [1, 0.1, 2], "materials": ["plasma"], "colliders": 1},
            {"name": "window_sash", "tris": 100, "bounds": [1, 0.2, 2], "materials": ["glass_warm", "plasma"], "colliders": 1},
        ]}
        errors = specs.validate_module_report(bad)
        self.assertTrue(any("tris" in e for e in errors), errors)
        self.assertTrue(any("bounds" in e for e in errors), errors)
        self.assertTrue(any("colliders" in e for e in errors), errors)
        self.assertTrue(any("material" in e for e in errors), errors)
        self.assertTrue(any("duplicate" in e for e in errors), errors)
        self.assertTrue(any("missing" in e for e in errors), errors)


class TextureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name)
        cls.written = textures.generate_all(cls.out)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_generate_all_writes_albedo_normal_mask(self):
        self.assertEqual(len(self.written), len(specs.TEXTURE_SETS) * 3)
        for name, entry in specs.TEXTURE_SETS.items():
            for kind in ("albedo", "normal", "mask"):
                path = self.out / f"{name}_{kind}.png"
                self.assertTrue(path.exists(), path)
                self.assertGreater(path.stat().st_size, 2000, path)
                from PIL import Image
                with Image.open(path) as image:
                    self.assertEqual(image.size, (entry["size"], entry["size"]), path)

    def test_albedo_uses_reference_palette_colors_and_is_not_flat(self):
        import numpy as np
        from PIL import Image
        for name, entry in specs.TEXTURE_SETS.items():
            with Image.open(self.out / f"{name}_albedo.png") as image:
                pixels = np.asarray(image.convert("RGB"), dtype=np.float32) / 255.0
            self.assertGreater(float(pixels.std()), 0.02, f"{name} albedo is flat")
            matched = 0
            for color_key in entry["reference_colors"]:
                target = np.array(rgb(specs.PALETTE[color_key]), dtype=np.float32)
                distance = np.sqrt(((pixels - target) ** 2).sum(axis=-1))
                ratio = float((distance < 0.12).mean())
                self.assertGreater(ratio, 0.01, f"{name} missing palette color {color_key} ({ratio:.3f})")
                matched += 1
            self.assertGreater(matched, 0, name)

    def test_normal_maps_are_valid_tangent_space(self):
        import numpy as np
        from PIL import Image
        for name in specs.TEXTURE_SETS:
            with Image.open(self.out / f"{name}_normal.png") as image:
                encoded = np.asarray(image.convert("RGB"), dtype=np.float32) / 255.0
            normal = encoded * 2.0 - 1.0
            self.assertGreater(float(normal[..., 2].mean()), 0.5, name)
            length = np.sqrt((normal ** 2).sum(axis=-1))
            self.assertLess(float(np.abs(length - 1.0).mean()), 0.08, name)

    def test_mask_channels_follow_metallic_ao_smoothness_contract(self):
        import numpy as np
        from PIL import Image
        expectation = {
            "brick": (0.0, 0.95), "stone": (0.0, 0.4), "wood_roof": (0.0, 0.4),
            "metal": (0.6, 1.0), "glass_emission": (0.0, 0.1), "signage": (0.0, 0.1),
        }
        for name, (metal_lo, metal_hi) in expectation.items():
            with Image.open(self.out / f"{name}_mask.png") as image:
                mask = np.asarray(image.convert("RGBA"), dtype=np.float32) / 255.0
            metallic = float(mask[..., 0].mean())
            self.assertGreaterEqual(metallic, metal_lo, name)
            self.assertLessEqual(metallic, metal_hi, name)
            self.assertGreater(float(mask[..., 1].std()), 0.01, f"{name} AO lacks variation")
            self.assertGreaterEqual(float(mask[..., 3].min()), 0.0, name)
            self.assertLessEqual(float(mask[..., 3].max()), 1.0, name)

    def test_generation_is_deterministic(self):
        with tempfile.TemporaryDirectory() as other:
            other = Path(other)
            textures.generate_all(other)
            for path in self.written:
                twin = other / path.name
                self.assertEqual(path.read_bytes(), twin.read_bytes(), path.name)


class ModuleLibraryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import modules
        cls.built = modules.build_all()

    def test_build_all_covers_library_and_passes_report_contract(self):
        self.assertEqual(set(self.built), set(specs.MODULE_SPECS))
        report = {"modules": [self.built[name].report(name) for name in specs.MODULE_SPECS]}
        self.assertEqual(specs.validate_module_report(report), [])

    def test_each_mesh_is_centred_bottom_and_well_formed(self):
        import math
        for name, entry in specs.MODULE_SPECS.items():
            mesh = self.built[name]
            self.assertGreater(mesh.tris(), 0, name)
            self.assertEqual(mesh.used_slots()[0], entry["slot"], name)
            self.assertEqual(set(mesh.used_slots()),
                             {entry["slot"], *entry["extra_slots"]}, name)
            xs = [v[0] for v in mesh.verts]
            ys = [v[1] for v in mesh.verts]
            zs = [v[2] for v in mesh.verts]
            self.assertAlmostEqual(min(zs), 0.0, places=4, msg=name)
            self.assertAlmostEqual(min(xs) + max(xs), 0.0, places=4, msg=name)
            self.assertAlmostEqual(min(ys) + max(ys), 0.0, places=4, msg=name)
            for indices, slot, uvs in mesh.faces:
                self.assertIn(slot, mesh.slots, name)
                self.assertEqual(len(indices), len(uvs), name)
                self.assertGreaterEqual(len(indices), 3, name)
                for i in indices:
                    self.assertTrue(0 <= i < len(mesh.verts), name)
                for u, v in uvs:
                    self.assertTrue(math.isfinite(u) and math.isfinite(v), name)
            for x, y, z in mesh.verts:
                self.assertTrue(all(math.isfinite(c) for c in (x, y, z)), name)


class RebuildToolTests(unittest.TestCase):
    """One-click pipeline: textures, Blender FBX export, Unity material/prefab build."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import rebuild
        cls.rebuild = rebuild

    def test_blender_command_runs_the_module_export_script(self):
        cmd = self.rebuild.blender_command("blender.exe")
        self.assertEqual(cmd[:3], ["blender.exe", "-b", "--factory-startup"])
        self.assertEqual(cmd[cmd.index("-P") + 1], str(ART / "build_blender.py"))

    def test_unity_command_builds_art_assets_in_batch_mode(self):
        cmd = self.rebuild.unity_command("Unity.exe", "setup.log")
        self.assertEqual(cmd[0], "Unity.exe")
        self.assertIn("-batchmode", cmd)
        self.assertIn("-quit", cmd)
        self.assertEqual(cmd[cmd.index("-projectPath") + 1], str(ROOT / "Unity"))
        self.assertEqual(cmd[cmd.index("-executeMethod") + 1],
                         "LetsTank.Editor.BellfoundryArtSetup.SetupAll")
        self.assertEqual(cmd[cmd.index("-logFile") + 1], "setup.log")

    def test_project_unity_version_matches_project_version_file(self):
        text = (ROOT / "Unity/ProjectSettings/ProjectVersion.txt").read_text(encoding="utf-8")
        version = next(line.split(":", 1)[1].strip()
                       for line in text.splitlines() if line.startswith("m_EditorVersion:"))
        self.assertEqual(self.rebuild.project_unity_version(), version)

    def test_parse_args_defaults_and_overrides(self):
        args = self.rebuild.parse_args([])
        self.assertFalse(args.skip_unity)
        self.assertIsNone(args.unity)
        self.assertIsNone(args.blender)
        args = self.rebuild.parse_args(["--skip-unity", "--unity", "U.exe", "--blender", "B.exe"])
        self.assertTrue(args.skip_unity)
        self.assertEqual(args.unity, "U.exe")
        self.assertEqual(args.blender, "B.exe")

    def test_missing_explicit_executables_are_rejected(self):
        with self.assertRaises(FileNotFoundError):
            self.rebuild.find_blender("missing-blender-executable")
        with self.assertRaises(FileNotFoundError):
            self.rebuild.find_unity("missing-unity-executable")


class UnityAssetPresenceTests(unittest.TestCase):
    """Checks the generated manifest when the one-click build has been run."""

    def test_manifest_on_disk_matches_module_report_contract(self):
        manifest = ROOT / "Unity/Assets/LetsTank/Art/Bellfoundry/Settings/BellfoundryArtManifest.json"
        if not manifest.exists():
            self.skipTest("M1 art build has not been run yet")
        import json
        report = json.loads(manifest.read_text(encoding="utf-8"))
        self.assertEqual(specs.validate_module_report(report), [])
        self.assertEqual({m["name"] for m in report["modules"]}, set(specs.MODULE_SPECS))


if __name__ == "__main__":
    unittest.main()
