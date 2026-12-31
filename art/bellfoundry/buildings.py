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
# Lite components and the LOD calibration framework.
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
        _quad(m, [(-hw + f, -0.06, 0.78), (hw - f, -0.06, 0.78), (hw - f, -0.06, 0.83), (-hw + f, -0.06, 0.83)], frame)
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


class Plan:
    """A placed part with a lite and an optional richer variant."""

    def __init__(self, lite, full=None, dx=0.0, dy=0.0, dz=0.0, rot=0):
        self.lite = lite
        self.full = full if full is not None else lite
        self.dx, self.dy, self.dz, self.rot = dx, dy, dz, rot

    def lite_tris(self):
        return 0 if self.lite is None else self.lite.tris()

    def full_tris(self):
        return 0 if self.full is None else self.full.tris()


def _compose(plans, lo, hi, slots=None):
    """Merge lite plans, upgrading to full variants until tris reach [lo, hi]."""
    total = sum(p.lite_tris() for p in plans)
    chosen = set()
    if total < lo:
        upgrades = [p for p in plans if p.full.tris() > p.lite.tris()]
        upgrades.sort(key=lambda p: -(p.full.tris() - p.lite.tris()))
        for p in upgrades:
            if total >= lo:
                break
            delta = p.full.tris() - p.lite.tris()
            if total + delta <= hi:
                chosen.add(id(p))
                total += delta
    mesh = Mesh(list(slots or []))
    for p in plans:
        part = p.full if id(p) in chosen else p.lite
        if part is not None:
            mesh.merge(part, p.dx, p.dy, p.dz, p.rot)
    return mesh


def _lod_mesh(level, builder, lod0_tris, spec, slots):
    """Run a lite builder and calibrate it against the tier LOD ratio range."""
    tier = specs.BUILDING_TIERS[spec["tier"]]
    low, high = tier["ratios"][level - 1]
    lo = math.ceil(lod0_tris * low)
    hi = math.floor(lod0_tris * high)
    plans = builder()
    mesh = _compose(plans, lo, hi, slots)
    return mesh
