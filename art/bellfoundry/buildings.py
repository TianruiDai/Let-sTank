"""M2 Bellfoundry building library: 12 categories, LOD tiers, damaged and far variants.

Pure Python geometry on top of meshkit.Mesh and the M1 shared module library.
Every building returns a list of LOD meshes (index 0 = full detail) aligned on
the same bottom-centre origin, with `markers` recording design constraints
(sign clearance, balcony mount height, pipe projection).
"""
import math

import modules
import specs
from meshkit import Mesh

SHARED = modules.build_all()

MATERIAL_SLOTS = list(specs.MATERIAL_SLOTS)


class Building:
    """A finished building: one Mesh per LOD plus constraint markers."""

    def __init__(self, name, lods, markers=None):
        self.name = name
        self.lods = lods
        self.markers = markers or {}

    def report_entry(self):
        spec = specs.BUILDING_SPECS[self.name]
        return {
            "name": self.name,
            "category": spec["category"],
            "tier": spec["tier"],
            "base": spec["base"],
            "lods": [
                dict(mesh.report(f"{self.name}_lod{index}"), lod=index)
                for index, mesh in enumerate(self.lods)
            ],
        }


def _reorder_lod_report(entry):
    """Put the lod key first so the manifest reads naturally."""
    entry["lods"] = [
        {"lod": lod["lod"], "name": lod["name"], "tris": lod["tris"],
         "bounds": lod["bounds"], "materials": lod["materials"],
         "colliders": lod["colliders"]}
        for lod in entry["lods"]
    ]
    return entry


def model_lod_names(name):
    """Mesh object names inside <name>.fbx, one child object per LOD."""
    return [f"{name}_lod{index}" for index in range(specs.BUILDING_SPECS[name]["lods"])]


# ---------------------------------------------------------------------------
# Low level mesh helpers (front of a building faces -y, wall side +y).
# ---------------------------------------------------------------------------

def _box(mesh, x0, x1, y0, y1, z0, z1, slot, skip=("bottom",)):
    mesh.box(x0, x1, y0, y1, z0, z1, slot, skip)


def _quad(mesh, points, slot):
    mesh.add_quad(points, slot)


def _triangle(mesh, points, slot):
    mesh.add_polygon(points, slot)


def _merge(mesh, part, dx=0.0, dy=0.0, dz=0.0, rot=0):
    mesh.merge(SHARED[part] if isinstance(part, str) else part, dx, dy, dz, rot)


def _face_anchor(w, d, face, u, z, lift=0.0):
    """World placement for a module centred on a wall face.

    u runs along the wall (left -> right as seen from outside); lift moves the
    part outward from the wall plane.
    """
    if face == "front":
        return (u, -d / 2.0 - lift, z, 0)
    if face == "back":
        return (-u, d / 2.0 + lift, z, 180)
    if face == "right":
        return (w / 2.0 + lift, u, z, 90)
    if face == "left":
        return (-w / 2.0 - lift, -u, z, 270)
    raise ValueError(f"unknown face {face}")


def _place_module(mesh, module, w, d, face, u, z, lift=0.0):
    dx, dy, dz, rot = _face_anchor(w, d, face, u, z, lift)
    _merge(mesh, module, dx, dy, dz, rot)


def _place_wall_sign(mesh, module, w, d, face, u, z, projection=None):
    """Mount a wall-hung sign/clock so its back plate sits on the wall.

    projection limits how far the part reaches outward; None means flush.
    Returns the outward reach in metres.
    """
    part = SHARED[module]
    depth = part.bounds()[1]
    if projection is None:
        lift = depth / 2.0
    else:
        lift = projection - depth / 2.0
    dx, dy, dz, rot = _face_anchor(w, d, face, u, z, lift)
    _merge(mesh, part, dx, dy, dz, rot)
    return lift + depth / 2.0


def _gable_roof(mesh, x0, x1, y0, y1, z_eave, rise, roof_slot="wood",
                gable_slot="brick", ridge_axis="x", eave_overhang=0.0,
                soffit=True):
    """Pitched roof. ridge_axis='x' slopes face front/back, gables on sides."""
    if ridge_axis == "x":
        ya, yb = y0 - eave_overhang, y1 + eave_overhang
        cy = (y0 + y1) / 2.0
        zr = z_eave + rise
        # Front slope (faces -y, +z).
        _quad(mesh, [(x0, ya, z_eave), (x1, ya, z_eave), (x1, cy, zr), (x0, cy, zr)], roof_slot)
        # Back slope (faces +y, +z).
        _quad(mesh, [(x1, yb, z_eave), (x0, yb, z_eave), (x0, cy, zr), (x1, cy, zr)], roof_slot)
        # Gable ends.
        _triangle(mesh, [(x1, ya, z_eave), (x1, yb, z_eave), (x1, cy, zr)], gable_slot)
        _triangle(mesh, [(x0, yb, z_eave), (x0, ya, z_eave), (x0, cy, zr)], gable_slot)
        if soffit:
            # Downward soffit strips under the front/back eaves.
            _quad(mesh, [(x0, ya, z_eave), (x1, ya, z_eave), (x1, y0, z_eave), (x0, y0, z_eave)], roof_slot)
            _quad(mesh, [(x0, y1, z_eave), (x1, y1, z_eave), (x1, yb, z_eave), (x0, yb, z_eave)], roof_slot)
    else:
        xa, xb = x0 - eave_overhang, x1 + eave_overhang
        cx = (x0 + x1) / 2.0
        zr = z_eave + rise
        _quad(mesh, [(x0, y1, z_eave), (x0, y0, z_eave), (cx, y0, zr), (cx, y1, zr)], roof_slot)
        _quad(mesh, [(cx, y0, zr), (x1, y0, z_eave), (x1, y1, z_eave), (cx, y1, zr)], roof_slot)
        _triangle(mesh, [(x0, y0, z_eave), (x1, y0, z_eave), (cx, y0, zr)], gable_slot)
        _triangle(mesh, [(x1, y1, z_eave), (x0, y1, z_eave), (cx, y1, zr)], gable_slot)
        if soffit:
            _quad(mesh, [(xa, y0, z_eave), (x0, y0, z_eave), (x0, y1, z_eave), (xa, y1, z_eave)], roof_slot)
            _quad(mesh, [(x1, y1, z_eave), (xb, y1, z_eave), (xb, y0, z_eave), (x1, y0, z_eave)], roof_slot)


def _pyramid_roof(mesh, x0, x1, y0, y1, z_eave, apex_height, slot):
    """Four-sided pointed spire over a rectangular footprint."""
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    zr = z_eave + apex_height
    a, b, c, d = (x0, y0, z_eave), (x1, y0, z_eave), (x1, y1, z_eave), (x0, y1, z_eave)
    apex = (cx, cy, zr)
    _triangle(mesh, [a, b, apex], slot)
    _triangle(mesh, [b, c, apex], slot)
    _triangle(mesh, [c, d, apex], slot)
    _triangle(mesh, [d, a, apex], slot)


def _flat_cap(mesh, x0, x1, y0, y1, z, slot):
    _quad(mesh, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], slot)


def _strip_box(mesh, x0, x1, y0, y1, z0, z1, slot):
    """Open-bottom box used for trims, bands and parapets."""
    mesh.box(x0, x1, y0, y1, z0, z1, slot, ("bottom",))


def _band_ring(mesh, x0, x1, y0, y1, z0, z1, slot):
    """Four outward-facing quads forming a projecting band around a block."""
    _quad(mesh, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], slot)
    _quad(mesh, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], slot)
    _quad(mesh, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], slot)
    _quad(mesh, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], slot)
    _quad(mesh, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], slot)


# ---------------------------------------------------------------------------
# Lite components for the medium and distant meshes.
# Each lite part is centred bottom like a module (front faces -y).
# ---------------------------------------------------------------------------

def _lite_window(w=1.1, h=1.5, glass="glass_warm", frame="wood", detail=1):
    m = Mesh([glass, frame] + (["stone"] if frame != "stone" else []))
    hw = w / 2.0
    # Glass pane.
    _quad(m, [(-hw, -0.01, 0.12), (hw, -0.01, 0.12), (hw, -0.01, h), (-hw, -0.01, h)], glass)
    if detail <= 1:
        # Timber frame: head, sill and jambs in front of the glass.
        f = 0.09
        y = -0.05
        _quad(m, [(-hw, y, h - f), (hw, y, h - f), (hw, y, h), (-hw, y, h)], frame)
        _quad(m, [(-hw, y, 0.12), (hw, y, 0.12), (hw, y, 0.12 + f), (-hw, y, 0.12 + f)], frame)
        _quad(m, [(-hw, y, 0.12), (-hw + f, y, 0.12), (-hw + f, y, h), (-hw, y, h)], frame)
        _quad(m, [(hw - f, y, 0.12), (hw, y, 0.12), (hw, y, h), (hw - f, y, h)], frame)
        # Mullion and transom.
        _quad(m, [(-0.025, -0.06, 0.12), (0.025, -0.06, 0.12), (0.025, -0.06, h), (-0.025, -0.06, h)], frame)
        mid = h*.5 + .035
        _quad(m, [(-hw + f, -.062, mid), (hw - f, -.062, mid),
                  (hw - f, -.062, mid+.05), (-hw + f, -.062, mid+.05)], frame)
        # Stone/masonry sill and lintel slabs.
        if frame == "stone":
            _strip_box(m, -hw - 0.05, hw + 0.05, -0.12, 0.02, 0.0, 0.12, frame)
        else:
            _strip_box(m, -hw - 0.04, hw + 0.04, -0.12, 0.02, 0.0, 0.12, "stone")
    return m


def _lite_door(w=1.05, h=2.25, slot="wood", surround="stone", detail=1):
    m = Mesh([slot, surround])
    hw = w / 2.0
    _quad(m, [(-hw, -0.02, 0.0), (hw, -0.02, 0.0), (hw, -0.02, h), (-hw, -0.02, h)], slot)
    if detail <= 1:
        # Stone jambs and lintel.
        _strip_box(m, -hw - 0.12, -hw, -0.08, 0.05, 0.0, h + 0.12, surround)
        _strip_box(m, hw, hw + 0.12, -0.08, 0.05, 0.0, h + 0.12, surround)
        _strip_box(m, -hw - 0.12, hw + 0.12, -0.09, 0.05, h, h + 0.14, surround)
        # Recessed panels hint.
        _quad(m, [(-hw + 0.12, -0.03, 0.3), (hw - 0.12, -0.03, 0.3),
                  (hw - 0.12, -0.03, 1.0), (-hw + 0.12, -0.03, 1.0)], slot)
    return m


def _lite_cornice(width, depth=0.28, height=0.26, slot="stone", detail=1):
    m = Mesh([slot])
    half = width / 2.0
    if detail <= 1:
        _strip_box(m, -half, half, -depth, 0.0, 0.0, height * 0.5, slot)
        _strip_box(m, -half - 0.04, half + 0.04, -depth - 0.04, 0.0, height * 0.5, height, slot)
    else:
        _quad(m, [(-half, -depth, 0.0), (half, -depth, 0.0), (half, -depth, height), (-half, -depth, height)], slot)
        _quad(m, [(-half, -depth, 0.0), (-half, 0.0, 0.0), (-half, 0.0, height), (-half, -depth, height)], slot)
        _quad(m, [(half, -depth, 0.0), (half, -depth, height), (half, 0.0, height), (half, 0.0, 0.0)], slot)
    return m


def _lite_chimney(w=0.72, d=0.66, h=1.5, slot="brick", cap="metal", detail=1):
    m = Mesh([slot, cap])
    _strip_box(m, -w / 2, w / 2, -d / 2, d / 2, 0.0, h - 0.18, slot)
    if detail <= 1:
        _strip_box(m, -w / 2 - 0.05, w / 2 + 0.05, -d / 2 - 0.05, d / 2 + 0.05, h - 0.18, h, cap)
        # Pots.
        for x in (-w * 0.22, w * 0.22):
            m.prism(x, 0.0, h, h + 0.22, 0.07, 0.06, 6, cap)
    else:
        _quad(m, [(-w / 2, -d / 2, h), (w / 2, -d / 2, h), (w / 2, d / 2, h), (-w / 2, d / 2, h)], slot)
    return m


def _lite_pipe(h=2.6, slot="metal", detail=1):
    m = Mesh([slot])
    hw = 0.07
    _quad(m, [(-hw, -0.02, 0.0), (hw, -0.02, 0.0), (hw, -0.02, h), (-hw, -0.02, h)], slot)
    if detail <= 1:
        _quad(m, [(hw, -0.02, 0.0), (hw, 0.02, 0.0), (hw, 0.02, h), (hw, -0.02, h)], slot)
        _strip_box(m, -0.14, 0.14, -0.10, 0.02, h - 0.25, h, slot)
        _strip_box(m, -0.12, 0.12, -0.08, 0.02, 0.0, 0.16, slot)
    return m


def _lite_sign(width, height, region, slot="signage", frame="metal", detail=1):
    m = Mesh([slot, frame])
    hw, hh = width / 2.0, height
    if detail <= 1:
        _strip_box(m, -hw - 0.05, hw + 0.05, -0.08, 0.02, 0.0, hh, frame)
        m.sign_face(-hw, hw, -0.09, 0.06, hh - 0.06, region, "front")
    else:
        m.sign_face(-hw, hw, -0.02, 0.0, hh, region, "front")
    return m


def _lite_railing(width, height=0.9, slot="metal", detail=1):
    """Wrought iron balcony railing in local coords, front faces -y."""
    m = Mesh([slot])
    hw = width / 2.0
    _strip_box(m, -hw, hw, -0.04, 0.0, height - 0.06, height, slot)
    _strip_box(m, -hw, hw, -0.03, 0.0, 0.06, 0.12, slot)
    bars = 7 if detail <= 1 else 4
    for i in range(bars):
        x = -hw + 0.08 + (width - 0.16) * i / max(1, bars - 1)
        _quad(m, [(x - 0.02, -0.02, 0.12), (x + 0.02, -0.02, 0.12),
                  (x + 0.02, -0.02, height - 0.06), (x - 0.02, -0.02, height - 0.06)], slot)
    if detail <= 1:
        # Diagonal scroll braces between bars.
        for i in range(bars - 1):
            xa = -hw + 0.08 + (width - 0.16) * i / max(1, bars - 1)
            xb = -hw + 0.08 + (width - 0.16) * (i + 1) / max(1, bars - 1)
            if i % 2 == 0:
                _quad(m, [(xa, -0.015, 0.16), (xb, -0.015, 0.16),
                          (xa, -0.015, height - 0.12), (xa + 0.03, -0.015, height - 0.12)], slot)
    return m


# Site buildings are constructed at three levels of detail.  Keep the same
# openings, eaves and roofline at distance, simplifying ironwork and joinery.
FACES = ("front", "right", "back", "left")


def _fit(source, width=None, depth=None, height=None, glass=None):
    """Resize local geometry while preserving modular UVs and atlas regions."""
    source = SHARED[source] if isinstance(source, str) else source
    out = Mesh([])
    out.merge(source)
    scales = [dim / span if dim is not None else 1.0
              for dim, span in zip((width, depth, height), source.bounds())]
    out.verts = [(x * scales[0], y * scales[1], z * scales[2]) for x, y, z in out.verts]
    if glass:
        out.faces = [(idx, glass if mat.startswith("glass_") else mat, uv)
                     for idx, mat, uv in out.faces]
        out.slots = list(dict.fromkeys(mat for _, mat, _ in out.faces))
    return out


def _window(style, level, width, height, glass):
    if level == 0:
        return _fit(style, width, None, height, glass)
    # A slim sill and divider survive even on far row silhouettes.
    trim = {"window_sash": "wood", "window_arch": "stone", "window_factory": "metal"}[style]
    pane = _lite_window(width, height, glass, trim, level)
    hw = width / 2
    if level == 1:
        for x in (-hw, hw):
            _box(pane, x-.037, x+.037, -.09, .01, .10, height, trim)
        _box(pane, -hw, hw, -.11, .01, height-.07, height, trim)
    else:
        for z in (.12, height-.07):
            _quad(pane, [(-hw,-.043,z), (hw,-.043,z),
                         (hw,-.043,z+.065), (-hw,-.043,z+.065)], trim)
        _quad(pane, [(-.026,-.047,.12), (.026,-.047,.12),
                     (.026,-.047,height), (-.026,-.047,height)], trim)
    return pane


def _retail(name, lod, markers):
    """Terraces, corner public house, upper-floor flats over shops and offices."""
    pub, customs = name == "tavern", name == "customs_annex"
    shop = name.startswith("shop_")
    stone = "stone" if customs else "brick"
    corner = name == "house_corner" or pub
    w, d = 5.90, 4.92
    h = (5.05 if shop else 4.75 if pub else 4.46 if corner else 4.25)
    m = Mesh(MATERIAL_SLOTS)
    _box(m, -w/2, w/2, -d/2, d/2, 0, h, stone)
    _band_ring(m, -3, 3, -2.53, 2.53, 0, .24, "metal" if customs else "stone")
    _band_ring(m, -3, 3, -2.52, 2.52, h-.18, h+.04, "stone")
    if not shop:
        _gable_roof(m, -3, 3, -2.46, 2.46, h+.04, .74 if not pub else .57,
                    "metal" if customs else "wood", stone,
                    "y" if corner or customs else "x", .08, False)
        if not customs:
            stack = "chimney_res_b" if corner else "chimney_res_a"
            height = 5.76 if pub else 5.48
            x = 2.16 if name != "house_wide" else -2.05
            for cx in ((x, -x) if corner else (x,)):
                part = stack if not lod else _lite_chimney(detail=lod)
                _merge(m, _fit(part, .66, .60, 1.55), cx, .7, height - 1.55)
    else:
        # Parapets above the three-storey shop fronts.
        for side in (-1, 1):
            _strip_box(m, side*2.85-.1, side*2.85+.1, -2.4, 2.4, h, h+.36, "brick")
        _strip_box(m, -2.38, 2.38, -2.47, -2.31, h, h+.26, "stone")
    if lod < 2:
        _band_ring(m, -2.98, 2.98, -2.51, 2.51, 2.38, 2.48, "metal" if shop else "stone")
        for face in ("front", "back"):
            cornice = "cornice_6m" if not lod or face == "front" else _lite_cornice(w, .16, .28)
            _place_module(m, cornice, w, d, face, 0, h-.29, .05)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx, cy = 2.86*sx, 2.37*sy
                _box(m, cx-.14, cx+.14, cy-.14, cy+.14, .22, h-.2,
                     "wood" if pub or shop else "stone")
        if lod == 0:
            for face in ("front", "back"):
                u = -2.64 if face == "back" else 2.64
                _place_module(m, _fit("pipe_straight", height=h-.55), w, d, face, u, .03, .11)
                _place_module(m, "pipe_hopper", w, d, face, u, h-.57, .10)
    for face in FACES:
        frontage = face == "front" or (corner and face == "right")
        # Step down to flat trim on blind side walls of the narrow terraces.
        level = lod if frontage or (face == "back" and (not shop or lod == 1)) else min(2, lod + 1)
        if frontage:
            double = pub or customs or name == "house_wide"
            door = _fit("door_double" if double else "door_single", height=2.13 if shop or customs else 2.32)
            if level:
                door = _lite_door(1.62 if double else .95, 2.2, detail=lod)
            _place_module(m, door, w, d, face, 0, .02, .08)
        style = "window_arch" if pub or customs or name == "shop_b" else "window_sash"
        count = 3 if face in ("front", "back") and name != "house_wide" else 2
        rows = [(.6, 1.57), (2.68, 1.2)] if not shop else [(.48, 1.68), (2.63, .88), (3.8, .88)]
        for row, (z, wh) in enumerate(rows):
            xs = (-1.81, 0, 1.81) if count == 3 else (-1.46, 1.46)
            for i, x in enumerate(xs):
                if row == 0 and x == 0 and frontage:
                    continue
                gl = "glass_dark" if (i + 2*row + FACES.index(face)) % 3 == 1 else "glass_warm"
                ww = 1.35 if count == 3 else 1.48
                if face in ("right", "left"):
                    ww = 1.1
                if not row and (pub or shop) and face == "front":
                    ww = 1.54
                _place_module(m, _window(style, level, ww, wh, gl), w, d, face, x, z, .06)
                if level == 0 and face == "front" and not row and not corner:
                    _place_module(m, "sill_stone", w, d, face, x, z-.16, .075)
    if pub:
        sign = _fit("sign_tavern", depth=.57) if not lod else _lite_sign(.5, .47, "tavern", detail=lod)
        markers.update(sign_bottom=2.86, sign_projection=.57)
        _place_module(m, sign, w, d, "front", -2.47, 2.86, .285 if not lod else .36)
        _place_module(m, _balcony(3, lod, {}), w, d, "front", 0, 2.72, .22)
        _place_module(m, _lite_sign(1.7, .52, "tavern", frame="wood", detail=lod),
                      w, d, "right", 0, 2.23, .19)
    elif shop or customs:
        if customs or name == "shop_a":
            part = "sign_fascia" if not lod else _lite_sign(2.48, .51, "fascia", detail=lod)
            _place_module(m, part, w, d, "front", 0, 2.17, .20)
        else:
            part = "sign_blade" if not lod else _lite_sign(.32, .78, "blade", detail=lod)
            _place_module(m, part, w, d, "front", -2.64, 2.37, .21)
        if lod < 2:
            for x in (-1.8, 1.8):
                # Shallow projecting shop shades, never extending into the alley.
                _box(m, x-.86, x+.86, -2.80, -2.46, 2.18, 2.30, "metal", ())
    return m


def _workshop(name, lod, markers):
    m = Mesh(MATERIAL_SLOTS)
    roller = name == "warehouse"
    boiler = name == "boiler_house"
    w, d, h = 5.90, 4.93, 3.8 if roller else 4.04
    _box(m, -w/2, w/2, -d/2, d/2, 0, h, "brick")
    _band_ring(m, -3, 3, -2.5, 2.5, 0, .31, "metal")
    _band_ring(m, -3, 3, -2.5, 2.5, h-.13, h+.04, "metal")
    _gable_roof(m, -3, 3, -2.52, 2.52, h+.04, .87 if roller else 1.05,
                "metal", "brick", "y" if roller or boiler else "x", .08, False)
    for face in FACES:
        side = face in ("left", "right")
        if not side:
            door = "door_roller" if roller else "door_industrial"
            if lod:
                door = _lite_door(2.1, 2.52, "metal", "brick", lod)
            _place_module(m, door, w, d, face, 0, .02, .08)
        for j, x in enumerate((-1, 1)):
            span = 1.81 if side else 1.1
            glass = "glass_dark" if j and face in ("back", "left") else "glass_cold"
            part = _window("window_factory", lod, span, 1.47, glass)
            _place_module(m, part, w, d, face, x*(1.07 if side else 1.94), 1.39, .08)
        if lod < 2 or side:
            for x in (-1, 1):
                post = _lite_pipe(h-.3, detail=lod) if lod else _fit("pipe_straight", height=h-.3)
                _place_module(m, post, w, d, face, x*(2.65 if not side else 2.20), .22, .10)
        if side:
            _place_module(m, _window("window_factory", min(lod+1, 2), 4.25, .54, "glass_dark"),
                          w, d, face, 0, 3.04, .05)
    if boiler:
        markers["pipe_projection"] = .36
        for x in (-2.55, 2.55):
            radius = .12
            n = (10, 6, 4)[lod]
            m.prism(x, -2.69, .24, 3.32, radius, radius, n, "metal")
            if lod < 2:
                for z in (.4, 3.15):
                    m.prism(x, -2.69, z, z+.1, .136, .136, n, "metal")
        m.prism_between((-2.55, -2.69, 3.30), (2.55, -2.69, 3.30), .12, .12, n, "metal")
    elif not roller:
        _place_module(m, "sign_fascia" if not lod else _lite_sign(2.5, .55, "fascia", detail=lod),
                      w, d, "front", 0, 2.88, .10)
    return m


def _balcony(width, lod, markers):
    m = Mesh(["metal", "stone"])
    markers.update(mount_height=2.72, projection=.46)
    half = width / 2
    m.box(-half, half, -.23, .23, 0, .11, "stone")
    if lod == 2:
        _merge(m, _lite_railing(width, .8, detail=2), 0, -.17, .11)
        return m
    m.box(-half, half, -.225, -.16, .9, .97, "metal")
    m.box(-half, half, -.208, -.17, .18, .22, "metal")
    n = width * (5 if not lod else 3)
    for j in range(n + 1):
        x = (width-.10)*(j/n-.5)
        m.box(x-.018, x+.018, -.20, -.17, .12, .93, "metal")
        if not lod and j % 2 == 0:
            m.prism(x, -.185, .96, 1.048, .046, .017, 6, "metal")
    for side in (-1, 1):
        x = side*(half-.045)
        m.box(x-.03, x+.03, -.16, .23, .9, .97, "metal")
        for y in (-.025, .17):
            m.box(x-.02, x+.02, y-.023, y+.023, .1, .93, "metal")
    return m


def _porch(lod):
    # Radial voussoirs share the 1.8 m central opening. Separate inner and
    # outer arc profiles make the recess visible from either end of the porch.
    m = Mesh(["stone", "metal", "glass_warm"])
    for x in (-1.06, 1.06):
        _box(m, x-.16, x+.16, -.44, .44, 0, 1.94, "stone")
        _box(m, x-.21, x+.21, -.50, .5, 0, .24, "stone")
        _box(m, x-.20, x+.20, -.50, .5, 1.78, 1.94, "stone")
    n = 8 if lod else 17
    for j in range(n):
        a, b = j*math.pi/n, (j+1)*math.pi/n
        d = .49 if j % 2 == 0 else .46
        r = 1.29 if j*2+1 == n else 1.22

        def arc(angle, radius, y):
            return (radius*math.cos(angle), y, 1.94 + radius*math.sin(angle))

        front = [arc(a,.90,-d), arc(a,r,-d), arc(b,r,-d), arc(b,.90,-d)]
        back = [(x, d, z) for x, _, z in front]
        _quad(m, front, "stone")
        _quad(m, back[::-1], "stone")
        for i in (range(4) if not lod else (1, 3)):
            _quad(m, [front[i-1], back[i-1], back[i], front[i]], "stone")
    m.prism(0, 0, 2.59, 2.87, .033, .033, 6, "metal")
    m.prism(0, 0, 2.31, 2.60, .12, .15, 6, "glass_warm")
    m.prism(0, 0, 2.60, 2.68, .19, .04, 6, "metal")
    return m


def _shelter(lod):
    m = Mesh(MATERIAL_SLOTS)
    for x in (-1.10, 1.10):
        for y in (-.50, .50):
            m.prism(x, y, 0, 2.30, .056, .056, 6 if lod else 10, "metal")
            if not lod:
                m.prism(x, y, 0, .31, .10, .08, 8, "metal")
        _box(m, x-.025, x+.025, -.47, .47, .67, 2.12, "glass_cold")
    for x in (-.8, .8):
        _box(m, x-.045, x+.045, .025, .43, 0, .45, "metal")
    _box(m, -1, 1, 0, .44, .44, .52, "wood", ())
    _box(m, -1, 1, .38, .44, .6, .98, "wood", ())
    _box(m, -1.2, 1.2, -.66, .66, 2.20, 2.32, "metal", ())
    _gable_roof(m, -1.23, 1.23, -.7, .7, 2.32, .46, "metal", "wood", soffit=False)
    _merge(m, _lite_sign(1.66, .33, "fascia", detail=lod), 0, -.59, 2.06)
    return m


def _clocktower(name, lod):
    far = name.endswith("_far")
    m = Mesh(MATERIAL_SLOTS)
    # The suspended bell occupies a through-opening directly below the clock.
    _box(m, -1.38, 1.38, -1.38, 1.38, 0, 3.84, "stone")
    _box(m, -1.29, 1.29, -1.29, 1.29, 5.35, 7.16, "metal", ())
    for z, r in ((0,1.55), (.33,1.48), (3.70,1.53), (5.28,1.52), (7.02,1.58)):
        _box(m, -r, r, -r, r, z, z+.23, "stone", ())
    n = (30, 12, 8)[lod]
    for z0, z1, r0, r1 in ((4.05,4.17,.64,.62),(4.17,4.37,.62,.43),
                           (4.37,4.89,.43,.31),(4.89,5.01,.31,.12),
                           (5.01,5.40,.07,.07)):
        m.prism(0, 0, z0, z1, r0, r1, n, "metal", caps=z0 == 4.05)
    m.prism(0, 0, 3.98, 4.07, .09, .11, n, "glass_cold")
    for x in (-1.19, 1.19):
        for y in (-1.19, 1.19):
            _box(m, x-.24, x+.24, y-.24, y+.24, .25, 7.35, "stone")
            if lod < 2:
                for z in (.58, 3.3, 4.12, 4.97, 5.62, 6.79, 7.24):
                    _box(m, x-.29, x+.29, y-.29, y+.29, z, z+.13, "metal", ())
                _pyramid_roof(m, x-.21, x+.21, y-.21, y+.21, 7.35, .82, "metal")
    for face in FACES:
        dial = "clock_face" if not lod else _lite_sign(1.22, 1.22, "clock", detail=lod)
        _place_module(m, dial, 2.58, 2.58, face, 0, 5.55, .08)
        for x in (-.48, .48):
            glass = _window("window_arch", lod, .79, 2.25, "glass_cold")
            _place_module(m, glass, 2.76, 2.76, face, x, 1.00, .08)
        if lod < 2:
            part = "cornice_3m" if not lod else _lite_cornice(3, .16)
            _place_module(m, part, 2.83, 2.83, face, 0, 6.98, .105)
    _pyramid_roof(m, -1.39, 1.39, -1.39, 1.39, 7.26, 2.35, "metal")
    m.prism(0, 0, 9.38, 10.05, .072, .017, 8, "metal")
    return _fit(m, 9.5, 9.5, 28.3) if far else m


def _stack(name, lod):
    m = Mesh(MATERIAL_SLOTS)
    _box(m, -1.5, 1.5, -1.5, 1.5, 0, .37, "metal")
    _box(m, -1.40, 1.40, -1.40, 1.40, .37, 1.09, "brick")
    n = 12 if lod else 30
    m.prism(0, 0, 1.09, 6.87, 1.28, .73, n, "brick")
    for z in (1.15, 2.13, 3.02, 4.00, 5.07, 6.07, 6.65):
        r = 1.31 - (z - 1.09)*.095
        m.prism(0, 0, z, z+.087, r, r, n, "metal", caps=False)
    m.prism(0, 0, 6.85, 7.17, .76, .92, n, "brick", caps=False)
    m.prism(0, 0, 7.17, 7.31, .92, .92, n, "metal")
    for face in FACES:
        vent = _window("window_factory", 2 if lod else 1, 1.09, .62, "glass_warm")
        _place_module(m, vent, 2.77, 2.77, face, 0, .40, .017)
    if not lod:
        for side in (-1, 1):
            m.prism_between((side*.23,-1.30,.95), (side*.23,-.78,6.93), .035, .035, 8, "metal")
        for j in range(17):
            z = 1.12+j*.35
            y = -1.30+(z-.95)*.087
            _box(m, -.26, .26, y-.033, y+.033, z, z+.04, "metal", ())
    return _fit(m, 4.26, 4.26, 22.9) if name == "chimney_far" else m


def _landmark(name, lod):
    m = Mesh(MATERIAL_SLOTS)
    customs = name == "customs_far"
    w, d = (15.5, 11) if customs else (18, 23)
    h = 10.1 if customs else 9.42
    stone, glass = ("stone", "glass_warm") if customs else ("brick", "glass_cold")
    _box(m, -w/2, w/2, -d/2, d/2, 0, h, stone)
    for z in (0, h*.49, h-.25):
        _band_ring(m, -w/2-.24, w/2+.24, -d/2-.24, d/2+.24, z, z+.4, "metal")
    if customs:
        _gable_roof(m, -8, 8, -5.6, 5.6, h+.14, 2.61, "metal", stone, "y", soffit=False)
        # Portico, fluted columns and a triangular pediment.
        n = (12, 8, 4)[lod]
        for x in (-5.9, -3.55, -1.36, 1.36, 3.55, 5.9):
            m.prism(x, -6.24, .07, 8.81, .39, .31, n, stone)
            if lod < 2:
                for z in (0, 8.63):
                    m.prism(x, -6.24, z, z+.37, .49, .49, n, stone)
        _box(m, -6.6, 6.6, -6.89, -5.38, 8.93, 9.69, stone, ())
        _gable_roof(m, -6.6, 6.6, -6.92, -5.44, 9.69, 2.42, "metal", stone, "y", soffit=False)
        _place_module(m, "clock_face" if not lod else _lite_sign(1.2, 1.2, "clock", detail=lod),
                      w, 13.85, "front", 0, 10.01, .08)
    else:
        # Three steel roof trusses read as separate factory bays on the skyline.
        for x in (-6, 0, 6):
            _gable_roof(m, x-3, x+3, -11.74, 11.74, h+.15, 3.0,
                        "metal", stone, "y", soffit=False)
        _merge(m, _lite_sign(7.8, 1.58, "fascia", detail=lod), 0, -11.89, 8.27)
    for face in FACES:
        length = w if face in ("front", "back") else d
        count = int(length/2.8)
        for i in range(count):
            x = length*((i+.5)/count-.5)
            for j in range(2):
                style = "window_arch" if customs else "window_factory"
                level = lod if (face == "front" or customs and face == "back") else min(2, lod+1)
                win = _window(style, level, length/count*.67, 2.63, glass)
                _place_module(m, win, w, d, face, x, 1.1 + 4.3*j, .07)
    return m


def _rubble(name, lod, spec):
    """Collapsed shell and fractured masonry. No surviving emissive windows."""
    base = spec["base"]
    tower = base in ("chimney_stack", "clocktower")
    hero = spec["tier"] == "ruined_landmark"
    w, d = (2.88, 2.88) if tower else (5.89, 4.85)
    height = (3.51 if tower else 1.31) * (.91 if lod else 1)
    stone = "stone" if base in ("customs_annex", "clocktower") else "brick"
    beam = "metal" if "metal" in specs.BUILDING_SPECS[base]["required_slots"] else "wood"
    m = Mesh([stone, beam])
    _box(m, -w/2, w/2, -d/2, d/2, 0, .24, stone)
    phase = list(specs.BUILDING_SPECS).index(base)*.77
    for f, face in enumerate(FACES):
        strip = Mesh([stone])
        span = w if f % 2 == 0 else d - .44
        n = (7 if lod else 15) if hero else (5 if lod else 9)
        for j in range(n):
            x = span*(j/n-.5)
            sway = (math.sin(phase + f + j*4.25/n)+1)*.5
            h = .36 + height*(.6*sway + .22*(j%3)/2 + .13*math.cos(j*phase))
            _box(strip, x, x+span/n, 0, .22, .24, max(.32,h), stone)
        _place_module(m, strip, w, d, face, 0, 0)
    # Deterministic rubble positions. Keep the larger stones in both LODs.
    count = (22 if lod else 61) if hero else (12 if lod else 34)
    for j in range(count):
        a = phase + j*2.4
        r = math.sqrt((j*.618)%1)
        x, y = (w*.5-.47)*r*math.cos(a), (d*.5-.45)*r*math.sin(a)
        size = .14 + .11*(1-r)
        m.prism(x, y, .23, .32 + size*1.84, size*1.33, size*.85, 4, stone)
    for j in range(3 if lod else 6):
        a = phase + j*1.02
        x, y = (w*.5-.44)*math.cos(a), (d*.5-.44)*math.sin(a)
        m.prism_between((-x, -y, .29), (x, y, .78+.18*(j%3)), .12, .081, 4, beam)
    return m


def _build_lod(name, lod, markers):
    spec = specs.BUILDING_SPECS[name]
    if spec["base"]:
        return _rubble(name, lod, spec)
    if name == "arch_porch":
        return _porch(lod)
    if name == "tram_shelter":
        return _shelter(lod)
    if name.startswith("balcony_"):
        return _balcony(int(name[-2]), lod, markers)
    if name.startswith("clocktower"):
        return _clocktower(name, lod)
    if name.startswith("chimney"):
        return _stack(name, lod)
    if name in ("customs_far", "bellfoundry_far"):
        return _landmark(name, lod)
    if name in ("warehouse", "factory_shed", "boiler_house"):
        return _workshop(name, lod, markers)
    return _retail(name, lod, markers)


def build_all():
    result = {}
    for name, spec in specs.BUILDING_SPECS.items():
        markers = {}
        lods = [_build_lod(name, lod, markers if not lod else {}) for lod in range(spec["lods"])]
        # Reuse LOD0's origin even if the simplified meshes drop projecting trim.
        dx, dy, dz = lods[0].center_bottom()
        for mesh in lods[1:]:
            mesh.shift(-dx, -dy, -dz)
        for mesh in lods:
            mesh.slots = mesh.used_slots()
        result[name] = Building(name, lods, markers)
    return result


def build_report(built=None):
    built = built if built is not None else build_all()
    return {"buildings": [_reorder_lod_report(built[name].report_entry())
                          for name in specs.BUILDING_SPECS]}
