"""Shared M1/M2 art specifications for Bellfoundry Street.

Pure Python (no Blender/PIL imports) so the module specs, palette and report
validators can be unit tested and reused by the Blender and Unity steps.
"""
import math

# Core palette and derived tones from the approved art direction (sRGB hex).
PALETTE = {
    "sky": "#16283E",
    "shadow": "#253448",
    "brick_wall": "#824C40",
    "gas_lamp": "#FFC477",
    "indoor_light": "#FFDB9D",
    "industrial_metal": "#45515D",
    "wet_road": "#303C4B",
    "brick_light": "#9A6250",
    "brick_smoke": "#5E3A34",
    "limestone": "#7C7F84",
    "patina": "#4F7A6E",
    "wood_dark": "#4A3428",
    "iron": "#232A31",
    "industrial_cold": "#DCEBFF",
    "warning_red": "#FF3B30",
    "battle_orange": "#FF8A3D",
    "paper": "#D8CAB0",
    "ink": "#20242C",
    "brass": "#B08D57",
    "wood_tile": "#6B5A4A",
}

# Unity material slot names used by the shared module library.
MATERIAL_SLOTS = (
    "brick", "stone", "wood", "metal",
    "glass_warm", "glass_cold", "glass_dark", "signage",
)

SLOT_TEXTURE = {
    "brick": "brick",
    "stone": "stone",
    "wood": "wood_roof",
    "metal": "metal",
    "glass_warm": "glass_emission",
    "glass_cold": "glass_emission",
    "glass_dark": "glass_emission",
    "signage": "signage",
}

# Shared texture atlases: one 512/1024 PBR set (albedo, normal, mask) each.
# mask follows the URP mask-map convention: R metallic, G occlusion, B unused,
# A smoothness.
TEXTURE_SETS = {
    "brick": {
        "size": 512, "tile_meters": 2.0,
        "reference_colors": ["brick_wall", "brick_light", "brick_smoke", "limestone"],
    },
    "stone": {
        "size": 512, "tile_meters": 2.0,
        "reference_colors": ["limestone", "shadow"],
    },
    "wood_roof": {
        "size": 512, "tile_meters": 1.6,
        "reference_colors": ["wood_dark", "wood_tile", "brick_smoke"],
    },
    "metal": {
        "size": 512, "tile_meters": 1.5,
        "reference_colors": ["iron", "industrial_metal", "patina"],
    },
    "glass_emission": {
        "size": 512, "tile_meters": 1.2,
        "reference_colors": ["indoor_light", "gas_lamp", "iron"],
    },
    "signage": {
        "size": 1024, "tile_meters": 1.0,
        "reference_colors": ["paper", "warning_red", "wood_dark", "limestone",
                             "brass", "ink"],
    },
}

# Signage atlas regions in image pixels (x0, y0, x1, y1), 1024x1024 atlas.
# Each region's aspect matches the module face mapped onto it (sign_tavern
# 0.60x0.50, sign_blade 0.32x0.64, sign_fascia 2.14x0.37, clock_face disc
# square, posters/newspapers for M3) so lettering is never stretched.
SIGNAGE_REGIONS = {
    "tavern": (0, 0, 480, 400),
    "blade": (480, 0, 704, 448),
    "blade_b": (704, 0, 928, 448),
    "fascia": (0, 448, 1024, 624),
    "clock": (0, 624, 256, 880),
    "poster_a": (256, 624, 640, 880),
    "poster_b": (640, 624, 1024, 880),
    "paper_a": (0, 880, 144, 1024),
    "paper_b": (144, 880, 288, 1024),
    "poster_c": (288, 880, 520, 1024),
}

# UV rectangles of the signage atlas (u0, v0, u1, v1, origin bottom-left like
# Unity). Image rows are top-down, so v = 1 - row / 1024.
SIGNAGE_UV = {
    name: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
    for name, (x0, y0, x1, y1) in SIGNAGE_REGIONS.items()
}

# Shared module library. Bounds are [width(x), depth(y), height(z)] in metres in
# Blender space, origin at the bottom centre. Every module stays at or under
# 400 triangles so it can be combined on the 6 m building bays.
MODULE_SPECS = {
    # Doors
    "door_single": {"category": "door", "max_tris": 180, "max_size": (1.10, 0.20, 2.35),
                    "slot": "wood", "extra_slots": ["metal"]},
    "door_double": {"category": "door", "max_tris": 260, "max_size": (1.85, 0.22, 2.45),
                    "slot": "wood", "extra_slots": ["metal", "stone"]},
    "door_industrial": {"category": "door", "max_tris": 280, "max_size": (2.35, 0.24, 2.75),
                        "slot": "metal", "extra_slots": ["brick"]},
    "door_roller": {"category": "door", "max_tris": 280, "max_size": (2.55, 0.22, 2.65),
                    "slot": "metal", "extra_slots": ["brick"]},
    # Windows
    "window_sash": {"category": "window", "max_tris": 240, "max_size": (1.25, 0.22, 1.70),
                    "slot": "glass_warm", "extra_slots": ["wood", "stone"]},
    "window_arch": {"category": "window", "max_tris": 320, "max_size": (1.25, 0.24, 1.90),
                    "slot": "glass_warm", "extra_slots": ["stone"]},
    "window_factory": {"category": "window", "max_tris": 320, "max_size": (1.95, 0.20, 1.85),
                       "slot": "glass_cold", "extra_slots": ["metal"]},
    # Cornices (4 lengths)
    "cornice_2m": {"category": "cornice", "max_tris": 140, "max_size": (2.05, 0.30, 0.34),
                   "slot": "stone", "extra_slots": []},
    "cornice_3m": {"category": "cornice", "max_tris": 160, "max_size": (3.05, 0.30, 0.34),
                   "slot": "stone", "extra_slots": []},
    "cornice_4m": {"category": "cornice", "max_tris": 180, "max_size": (4.05, 0.30, 0.34),
                   "slot": "stone", "extra_slots": []},
    "cornice_6m": {"category": "cornice", "max_tris": 260, "max_size": (6.05, 0.30, 0.34),
                   "slot": "stone", "extra_slots": []},
    # Chimneys
    "chimney_res_a": {"category": "chimney", "max_tris": 280, "max_size": (0.72, 0.66, 1.75),
                      "slot": "brick", "extra_slots": ["metal"]},
    "chimney_res_b": {"category": "chimney", "max_tris": 280, "max_size": (0.92, 0.62, 2.15),
                      "slot": "brick", "extra_slots": ["stone"]},
    "chimney_industrial": {"category": "chimney", "max_tris": 400, "max_size": (1.30, 1.30, 3.20),
                           "slot": "brick", "extra_slots": ["metal"]},
    # Drain pipes
    "pipe_straight": {"category": "pipe", "max_tris": 130, "max_size": (0.18, 0.18, 2.60),
                      "slot": "metal", "extra_slots": []},
    "pipe_elbow": {"category": "pipe", "max_tris": 160, "max_size": (0.35, 0.35, 0.45),
                   "slot": "metal", "extra_slots": []},
    "pipe_hopper": {"category": "pipe", "max_tris": 220, "max_size": (0.42, 0.32, 0.55),
                    "slot": "metal", "extra_slots": []},
    # Window sills
    "sill_stone": {"category": "sill", "max_tris": 110, "max_size": (1.35, 0.28, 0.16),
                   "slot": "stone", "extra_slots": []},
    "sill_brick": {"category": "sill", "max_tris": 110, "max_size": (1.35, 0.22, 0.14),
                   "slot": "brick", "extra_slots": []},
    # Signs and clock face
    "sign_tavern": {"category": "sign", "max_tris": 300, "max_size": (0.95, 0.95, 0.80),
                    "slot": "wood", "extra_slots": ["metal", "signage"]},
    "sign_fascia": {"category": "sign", "max_tris": 240, "max_size": (2.55, 0.16, 0.55),
                    "slot": "metal", "extra_slots": ["signage"]},
    "sign_blade": {"category": "sign", "max_tris": 260, "max_size": (0.42, 0.18, 1.35),
                   "slot": "metal", "extra_slots": ["signage", "glass_cold"]},
    "clock_face": {"category": "sign", "max_tris": 280, "max_size": (1.35, 0.22, 1.35),
                   "slot": "stone", "extra_slots": ["metal", "signage"]},
}


def validate_module_report(report):
    """Return a list of contract violations for a generated module report."""
    errors = []
    if not isinstance(report, dict) or not isinstance(report.get("modules"), list):
        return ["module report must contain a modules list"]
    seen = set()
    for module in report["modules"]:
        name = module.get("name")
        spec = MODULE_SPECS.get(name)
        if spec is None:
            errors.append(f"unknown module {name}")
            continue
        if name in seen:
            errors.append(f"duplicate module {name}")
            continue
        seen.add(name)
        tris = module.get("tris")
        if not isinstance(tris, int) or tris <= 0:
            errors.append(f"{name}: tris must be a positive integer")
        elif tris > spec["max_tris"]:
            errors.append(f"{name}: tris {tris} exceeds budget {spec['max_tris']}")
        bounds = module.get("bounds")
        if not isinstance(bounds, list) or len(bounds) != 3:
            errors.append(f"{name}: bounds must be [width, depth, height]")
        else:
            for axis, (value, limit) in enumerate(zip(bounds, spec["max_size"])):
                if not isinstance(value, (int, float)) or value <= 0:
                    errors.append(f"{name}: bounds axis {axis} must be positive")
                elif value > limit * 1.02:
                    errors.append(f"{name}: bounds {value:.2f} exceeds limit {limit:.2f} on axis {axis}")
        if module.get("colliders") != 0:
            errors.append(f"{name}: colliders must be 0")
        materials = module.get("materials")
        if not isinstance(materials, list) or not materials:
            errors.append(f"{name}: materials missing")
        else:
            if materials[0] != spec["slot"]:
                errors.append(f"{name}: primary material {materials[0]} != {spec['slot']}")
            allowed = {spec["slot"], *spec["extra_slots"]}
            for slot in materials:
                if slot not in MATERIAL_SLOTS:
                    errors.append(f"{name}: unknown material slot {slot}")
                elif slot not in allowed:
                    errors.append(f"{name}: unexpected material slot {slot}")
            if len(set(materials)) != len(materials):
                errors.append(f"{name}: duplicate material slots")
    for name in MODULE_SPECS:
        if name not in seen:
            errors.append(f"missing module {name}")
    return errors


# ---------------------------------------------------------------------------
# M2 building library: 12 categories, LOD tiers, damaged and distant variants.
# Bounds are [width(x), depth(y), height(z)] in metres with a bottom-centre
# origin, matching meshkit and the M1 module contract.
# ---------------------------------------------------------------------------

BUILDING_CLASSES = {
    "residential": "Victorian red brick terraced houses",
    "tavern": "English corner tavern",
    "commercial": "Three-storey commercial buildings",
    "arcade_porch": "Arched stone porch",
    "balcony": "Wrought iron balconies",
    "clock_tower": "Pointed clock tower",
    "tram_shelter": "Tram shelter",
    "bell_foundry": "Bell foundry",
    "boiler_house": "Steam boiler house",
    "chimney": "Red brick industrial chimney",
    "warehouse": "Steel frame warehouse",
    "customs": "Harbour customs house",
}

# Budget tiers mirror the approved art direction table:
# landmark 3k-8k, row 1.5k-3.5k, far skyline 1k-4k, ornament props 80-900,
# plus ruined tiers (the damaged variants reuse the class materials).
# ratios are fractions of LOD0 triangles: [LOD1, (LOD2)].
BUILDING_TIERS = {
    "landmark": {"lods": 3, "lod0": (3000, 8000), "ratios": ((0.30, 0.50), (0.06, 0.18))},
    "row": {"lods": 3, "lod0": (1500, 3500), "ratios": ((0.30, 0.50), (0.06, 0.18))},
    "far": {"lods": 2, "lod0": (1000, 4000), "ratios": ((0.25, 0.45),)},
    "ornament": {"lods": 2, "lod0": (80, 900), "ratios": ((0.35, 0.65),)},
    "ruined_landmark": {"lods": 2, "lod0": (1000, 4500), "ratios": ((0.30, 0.60),)},
    "ruined_row": {"lods": 2, "lod0": (500, 2200), "ratios": ((0.30, 0.60),)},
}

_HOUSE_MAX = (6.70, 5.70, 5.60)
_RUINED_HOUSE_MIN = (4.50, 3.50, 1.00)
_RUINED_HOUSE_MAX = (6.70, 5.70, 4.80)


def _building(name, category, tier, min_size, max_size, required_slots,
              role="site", base=""):
    return {
        "name": name,
        "category": category,
        "tier": tier,
        "role": role,
        "base": base,
        "lods": BUILDING_TIERS[tier]["lods"],
        "min_size": tuple(min_size),
        "max_size": tuple(max_size),
        "required_slots": tuple(required_slots),
    }


BUILDING_SPECS = {
    # 1. Victorian red brick terraced houses (narrow / wide / corner).
    "house_narrow": _building("house_narrow", "residential", "row",
                              (6.0, 5.0, 4.3), _HOUSE_MAX,
                              ("brick", "wood", "glass_warm", "stone")),
    "house_wide": _building("house_wide", "residential", "row",
                            (6.0, 5.0, 4.3), _HOUSE_MAX,
                            ("brick", "wood", "glass_warm", "stone")),
    "house_corner": _building("house_corner", "residential", "row",
                              (6.0, 5.0, 4.3), _HOUSE_MAX,
                              ("brick", "wood", "glass_warm", "stone")),
    # 2. English corner tavern (featuring double facade, sign + balcony).
    "tavern": _building("tavern", "tavern", "landmark",
                        (6.0, 5.0, 4.3), (6.80, 6.00, 5.80),
                        ("brick", "wood", "glass_warm", "signage", "metal")),
    # 3. Three-storey commercial buildings (two variants).
    "shop_a": _building("shop_a", "commercial", "row",
                        (6.0, 5.0, 4.3), _HOUSE_MAX,
                        ("brick", "wood", "glass_warm", "signage", "metal")),
    "shop_b": _building("shop_b", "commercial", "row",
                        (6.0, 5.0, 4.3), _HOUSE_MAX,
                        ("brick", "wood", "glass_warm", "signage", "metal")),
    # 4. Arched stone porch (standalone ornament, no collision).
    "arch_porch": _building("arch_porch", "arcade_porch", "ornament",
                            (2.00, 0.80, 2.60), (3.00, 1.20, 3.60),
                            ("stone", "metal", "glass_warm"), role="ornament"),
    # 5. Wrought iron balconies in three widths.
    "balcony_2m": _building("balcony_2m", "balcony", "ornament",
                            (1.96, 0.30, 0.80), (2.04, 0.50, 1.15),
                            ("metal", "stone"), role="ornament"),
    "balcony_3m": _building("balcony_3m", "balcony", "ornament",
                            (2.96, 0.30, 0.80), (3.04, 0.50, 1.15),
                            ("metal", "stone"), role="ornament"),
    "balcony_4m": _building("balcony_4m", "balcony", "ornament",
                            (3.96, 0.30, 0.80), (4.04, 0.50, 1.15),
                            ("metal", "stone"), role="ornament"),
    # 6. Pointed clock tower: site tower (3x3 base) + distant skyline tower.
    "clocktower": _building("clocktower", "clock_tower", "landmark",
                            (3.0, 3.0, 7.3), (3.40, 3.40, 10.2),
                            ("stone", "metal", "signage", "glass_cold")),
    "clocktower_far": _building("clocktower_far", "clock_tower", "far",
                                (9.0, 9.0, 26.0), (11.0, 11.0, 29.0),
                                ("stone", "metal", "signage", "glass_cold"),
                                role="far"),
    # 7. Tram shelter.
    "tram_shelter": _building("tram_shelter", "tram_shelter", "ornament",
                              (2.20, 1.10, 2.60), (2.60, 1.50, 3.00),
                              ("metal", "glass_cold", "wood", "signage"),
                              role="ornament"),
    # 8. Bell foundry: distant landmark + site workshop shed variant.
    "bellfoundry_far": _building("bellfoundry_far", "bell_foundry", "far",
                                 (16.0, 22.0, 12.0), (20.0, 26.0, 15.0),
                                 ("brick", "metal", "glass_cold", "signage"),
                                 role="far"),
    "factory_shed": _building("factory_shed", "bell_foundry", "row",
                              (6.0, 5.0, 4.3), _HOUSE_MAX,
                              ("brick", "metal", "glass_cold", "signage")),
    # 9. Steam boiler house.
    "boiler_house": _building("boiler_house", "boiler_house", "row",
                              (6.0, 5.0, 4.3), (6.80, 5.80, 5.60),
                              ("brick", "metal", "glass_cold")),
    # 10. Red brick industrial chimney: site stack (fits the tower socket)
    # and distant skyline chimney (18-28 m).
    "chimney_stack": _building("chimney_stack", "chimney", "far",
                               (2.95, 2.95, 7.20), (3.05, 3.05, 7.35),
                               ("brick", "metal", "glass_warm")),
    "chimney_far": _building("chimney_far", "chimney", "far",
                             (2.50, 2.50, 18.0), (4.50, 4.50, 28.0),
                             ("brick", "metal", "glass_warm"), role="far"),
    # 11. Steel frame warehouse.
    "warehouse": _building("warehouse", "warehouse", "row",
                           (6.0, 5.0, 4.3), (6.70, 5.70, 4.80),
                           ("metal", "brick", "glass_cold")),
    # 12. Harbour customs house: distant landmark + site annex.
    "customs_far": _building("customs_far", "customs", "landmark",
                             (14.0, 10.0, 12.0), (18.0, 14.0, 15.5),
                             ("stone", "glass_warm", "metal", "signage"),
                             role="far"),
    "customs_annex": _building("customs_annex", "customs", "row",
                               (6.0, 5.0, 4.3), _HOUSE_MAX,
                               ("stone", "glass_warm", "metal", "signage")),

    # Damaged variants (stylised rubble and broken walls; no rule changes).
    "house_narrow_ruined": _building("house_narrow_ruined", "residential",
                                     "ruined_row", _RUINED_HOUSE_MIN,
                                     _RUINED_HOUSE_MAX, (),
                                     role="ruined", base="house_narrow"),
    "house_wide_ruined": _building("house_wide_ruined", "residential",
                                   "ruined_row", _RUINED_HOUSE_MIN,
                                   _RUINED_HOUSE_MAX, (),
                                   role="ruined", base="house_wide"),
    "house_corner_ruined": _building("house_corner_ruined", "residential",
                                     "ruined_row", _RUINED_HOUSE_MIN,
                                     _RUINED_HOUSE_MAX, (),
                                     role="ruined", base="house_corner"),
    "tavern_ruined": _building("tavern_ruined", "tavern", "ruined_landmark",
                               (5.00, 4.00, 1.00), (6.80, 6.00, 5.00), (),
                               role="ruined", base="tavern"),
    "shop_a_ruined": _building("shop_a_ruined", "commercial", "ruined_row",
                               _RUINED_HOUSE_MIN, _RUINED_HOUSE_MAX, (),
                               role="ruined", base="shop_a"),
    "shop_b_ruined": _building("shop_b_ruined", "commercial", "ruined_row",
                               _RUINED_HOUSE_MIN, _RUINED_HOUSE_MAX, (),
                               role="ruined", base="shop_b"),
    "clocktower_ruined": _building("clocktower_ruined", "clock_tower",
                                   "ruined_landmark",
                                   (2.50, 2.50, 2.50), (3.40, 3.40, 6.00), (),
                                   role="ruined", base="clocktower"),
    "factory_shed_ruined": _building("factory_shed_ruined", "bell_foundry",
                                     "ruined_row", _RUINED_HOUSE_MIN,
                                     _RUINED_HOUSE_MAX, (),
                                     role="ruined", base="factory_shed"),
    "boiler_house_ruined": _building("boiler_house_ruined", "boiler_house",
                                     "ruined_row", _RUINED_HOUSE_MIN,
                                     _RUINED_HOUSE_MAX, (),
                                     role="ruined", base="boiler_house"),
    "chimney_stack_ruined": _building("chimney_stack_ruined", "chimney",
                                      "ruined_row",
                                      (2.80, 2.80, 2.00), (3.05, 3.05, 4.50),
                                      (), role="ruined", base="chimney_stack"),
    "warehouse_ruined": _building("warehouse_ruined", "warehouse",
                                  "ruined_row", _RUINED_HOUSE_MIN,
                                  (6.70, 5.70, 4.20), (),
                                  role="ruined", base="warehouse"),
    "customs_annex_ruined": _building("customs_annex_ruined", "customs",
                                      "ruined_row", _RUINED_HOUSE_MIN,
                                      _RUINED_HOUSE_MAX, (),
                                      role="ruined", base="customs_annex"),
}

# Design constraints that are not derivable from mesh bounds alone.
TAVERN_SIGN_MIN_BOTTOM = 2.8
TAVERN_SIGN_MAX_PROJECTION = 0.6
BALCONY_MIN_MOUNT_HEIGHT = 2.7
BALCONY_MAX_PROJECTION = 0.5


def validate_building_report(report):
    """Return a list of contract violations for a generated building report."""
    errors = []
    if not isinstance(report, dict) or not isinstance(report.get("buildings"), list):
        return ["building report must contain a buildings list"]
    seen = set()
    for entry in report["buildings"]:
        if not isinstance(entry, dict):
            errors.append("building entry must be an object")
            continue
        name = entry.get("name")
        spec = BUILDING_SPECS.get(name)
        if spec is None:
            errors.append(f"unknown building {name}")
            continue
        if name in seen:
            errors.append(f"duplicate building {name}")
            continue
        seen.add(name)
        tier = BUILDING_TIERS[spec["tier"]]
        for field in ("category", "tier", "base"):
            if entry.get(field) != spec[field]:
                errors.append(f"{name}: {field} {entry.get(field)!r} != {spec[field]!r}")
        lods = entry.get("lods")
        if not isinstance(lods, list) or len(lods) != tier["lods"]:
            errors.append(f"{name}: expected {tier['lods']} LODs")
            continue
        lod0_tris = None
        lod0_bounds = None
        prev_tris = None
        for index, lod in enumerate(lods):
            lod_name = f"{name}_lod{index}"
            if not isinstance(lod, dict):
                errors.append(f"{lod_name}: lod must be an object")
                continue
            if lod.get("lod") != index:
                errors.append(f"{lod_name}: lod index must be {index}")
            if lod.get("name") != lod_name:
                errors.append(f"{lod_name}: name must be {lod_name}")
            tris = lod.get("tris")
            if not isinstance(tris, int) or tris <= 0:
                errors.append(f"{lod_name}: tris must be a positive integer")
                continue
            if index == 0:
                lod0_tris = tris
                low, high = tier["lod0"]
                if not low <= tris <= high:
                    errors.append(f"{lod_name}: tris {tris} outside budget {low}-{high}")
            else:
                ratio = tris / lod0_tris
                low, high = tier["ratios"][index - 1]
                if not low <= ratio <= high:
                    errors.append(f"{lod_name}: ratio {ratio:.3f} outside {low:.2f}-{high:.2f}")
                if tris >= prev_tris:
                    errors.append(f"{lod_name}: tris must decrease")
            prev_tris = tris
            bounds = lod.get("bounds")
            if not isinstance(bounds, list) or len(bounds) != 3:
                errors.append(f"{lod_name}: bounds must be [width, depth, height]")
            else:
                for axis, value in enumerate(bounds):
                    if not isinstance(value, (int, float)) or value <= 0:
                        errors.append(f"{lod_name}: bounds axis {axis} must be positive")
                    elif value > spec["max_size"][axis] * 1.02:
                        errors.append(f"{lod_name}: bounds {value:.2f} exceeds max "
                                      f"{spec['max_size'][axis]:.2f} on axis {axis}")
                if index == 0:
                    lod0_bounds = bounds
                    for axis, value in enumerate(bounds):
                        if isinstance(value, (int, float)) and value < spec["min_size"][axis] * 0.98:
                            errors.append(f"{lod_name}: bounds {value:.2f} below min "
                                          f"{spec['min_size'][axis]:.2f} on axis {axis}")
                elif lod0_bounds is not None:
                    for axis, value in enumerate(bounds):
                        if not isinstance(value, (int, float)):
                            continue
                        base = lod0_bounds[axis]
                        if value < base * 0.5 or value > base * 1.05:
                            errors.append(f"{lod_name}: bounds axis {axis} drifts from LOD0")
            if lod.get("colliders") != 0:
                errors.append(f"{lod_name}: colliders must be 0")
            materials = lod.get("materials")
            if not isinstance(materials, list) or not materials:
                errors.append(f"{lod_name}: materials missing")
            else:
                if len(set(materials)) != len(materials):
                    errors.append(f"{lod_name}: duplicate material slots")
                for slot in materials:
                    if slot not in MATERIAL_SLOTS:
                        errors.append(f"{lod_name}: unknown material slot {slot}")
                if index == 0:
                    for slot in spec["required_slots"]:
                        if slot not in materials:
                            errors.append(f"{lod_name}: missing required slot {slot}")
    for name, spec in BUILDING_SPECS.items():
        if name not in seen:
            errors.append(f"missing building {name}")
        if spec["base"]:
            base = BUILDING_SPECS.get(spec["base"])
            if base is None:
                errors.append(f"{name}: unknown base {spec['base']}")
            elif base["base"]:
                errors.append(f"{name}: base {spec['base']} is itself damaged")
            elif base["category"] != spec["category"]:
                errors.append(f"{name}: base category mismatch")
    return errors


# Short aliases used by the M2 validators and tools.
BUILDING_NAMES = tuple(BUILDING_SPECS)
