"""Shared module library geometry (23 modules) built on meshkit.Mesh."""
from meshkit import Mesh
import specs

# Each builder returns a centred Mesh declared with its allowed material slots
# (primary first, then the approved extras). Geometry is modelled around a
# bottom-centre origin; front faces -y, wall side +y.


def _slots(name):
    spec = specs.MODULE_SPECS[name]
    return [spec["slot"], *spec["extra_slots"]]


def door_single():
    m = Mesh(_slots("door_single"))  # wood, metal
    # Frame: two posts and a lintel.
    m.box(-0.55, -0.44, -0.10, 0.08, 0.0, 2.24, "wood")
    m.box(0.44, 0.55, -0.10, 0.08, 0.0, 2.24, "wood")
    m.box(-0.55, 0.55, -0.10, 0.08, 2.24, 2.35, "wood")
    # Door leaf with two raised panels.
    m.box(-0.44, 0.44, -0.04, 0.06, 0.04, 2.24, "wood")
    m.box(-0.34, 0.34, -0.065, -0.04, 0.32, 1.02, "wood")
    m.box(-0.34, 0.34, -0.065, -0.04, 1.22, 2.00, "wood")
    # Metal fittings: kick plate, handle, letter slot, two hinges.
    m.box(-0.40, 0.40, -0.05, -0.04, 0.06, 0.22, "metal")
    m.box(0.30, 0.37, -0.10, -0.03, 1.00, 1.12, "metal")
    m.box(-0.16, 0.16, -0.055, -0.04, 1.66, 1.74, "metal")
    m.box(-0.44, -0.40, -0.05, -0.02, 0.42, 0.56, "metal")
    m.box(-0.44, -0.40, -0.05, -0.02, 1.78, 1.92, "metal")
    return m


def door_double():
    m = Mesh(_slots("door_double"))  # wood, metal, stone
    # Stone surround: piers, lintel, threshold.
    m.box(-0.925, -0.78, -0.09, 0.11, 0.0, 2.32, "stone")
    m.box(0.78, 0.925, -0.09, 0.11, 0.0, 2.32, "stone")
    m.box(-0.925, 0.925, -0.11, 0.11, 2.32, 2.45, "stone")
    m.box(-0.78, 0.78, -0.11, 0.11, 0.0, 0.07, "stone")
    # Two timber leaves, each with two panels.
    for sign in (-1, 1):
        x0, x1 = (0.02, 0.78) if sign > 0 else (-0.78, -0.02)
        m.box(x0, x1, -0.04, 0.06, 0.07, 2.32, "wood")
        m.box(x0 + 0.08, x1 - 0.08, -0.065, -0.03, 0.28, 1.08, "wood")
        m.box(x0 + 0.08, x1 - 0.08, -0.065, -0.03, 1.28, 2.10, "wood")
    # Metal handles and kick plates.
    m.box(-0.14, -0.07, -0.10, -0.03, 1.02, 1.16, "metal")
    m.box(0.07, 0.14, -0.10, -0.03, 1.02, 1.16, "metal")
    m.box(-0.72, -0.08, -0.055, -0.03, 0.10, 0.24, "metal")
    m.box(0.08, 0.72, -0.055, -0.03, 0.10, 0.24, "metal")
    return m


def door_industrial():
    m = Mesh(_slots("door_industrial"))  # metal, brick
    # Brick jambs and lintel.
    m.box(-1.175, -1.00, -0.12, 0.12, 0.0, 2.75, "brick")
    m.box(1.00, 1.175, -0.12, 0.12, 0.0, 2.75, "brick")
    m.box(-1.00, 1.00, -0.10, 0.12, 2.48, 2.75, "brick")
    # Steel sliding leaf with ribs and rail.
    m.box(-1.00, 1.00, -0.03, 0.06, 0.03, 2.48, "metal")
    for z in (0.48, 1.22, 1.96):
        m.box(-0.96, 0.96, -0.065, -0.03, z, z + 0.12, "metal")
    m.box(-1.00, 1.00, -0.12, -0.03, 2.38, 2.48, "metal")
    m.box(0.72, 0.82, -0.11, -0.03, 1.05, 1.28, "metal")
    return m


def door_roller():
    m = Mesh(_slots("door_roller"))  # metal, brick
    m.box(-1.275, -1.12, -0.11, 0.11, 0.0, 2.65, "brick")
    m.box(1.12, 1.275, -0.11, 0.11, 0.0, 2.65, "brick")
    m.box(-1.12, 1.12, -0.09, 0.11, 2.46, 2.65, "brick")
    # Roller curtain: base sheet, 6 raised slats and the roller housing.
    m.box(-1.12, 1.12, -0.02, 0.05, 0.0, 2.32, "metal")
    for i in range(6):
        z = 0.18 + i * 0.35
        m.box(-1.12, 1.12, -0.055, -0.02, z, z + 0.08, "metal")
    m.box(-1.10, 1.10, -0.10, 0.03, 2.26, 2.40, "metal")
    m.box(-0.14, 0.14, -0.08, -0.055, 0.62, 0.72, "metal")
    return m


def window_sash():
    m = Mesh(_slots("window_sash"))  # glass_warm, wood, stone
    # Stone sill and lintel.
    m.box(-0.625, 0.625, -0.11, 0.11, 0.0, 0.12, "stone")
    m.box(-0.625, 0.625, -0.08, 0.11, 1.58, 1.70, "stone")
    # Timber frame.
    m.box(-0.56, -0.48, -0.06, 0.08, 0.12, 1.58, "wood")
    m.box(0.48, 0.56, -0.06, 0.08, 0.12, 1.58, "wood")
    m.box(-0.48, 0.48, -0.06, 0.08, 0.12, 0.20, "wood")
    m.box(-0.48, 0.48, -0.06, 0.08, 1.50, 1.58, "wood")
    # Glass pane with timber muntins in front.
    m.box(-0.48, 0.48, -0.02, 0.03, 0.20, 1.50, "glass_warm")
    m.box(-0.025, 0.025, -0.05, 0.02, 0.20, 1.50, "wood")
    m.box(-0.48, 0.48, -0.05, 0.02, 0.82, 0.87, "wood")
    m.box(-0.48, 0.48, -0.05, 0.02, 0.33, 0.37, "wood")
    m.box(-0.48, 0.48, -0.05, 0.02, 1.33, 1.37, "wood")
    return m


def window_arch():
    m = Mesh(_slots("window_arch"))  # glass_warm, stone
    # Stone jambs and a stepped voussoir arch; the opening steps inward.
    m.box(-0.625, -0.47, -0.10, 0.12, 0.0, 1.35, "stone")
    m.box(0.47, 0.625, -0.10, 0.12, 0.0, 1.35, "stone")
    m.box(-0.625, -0.42, -0.10, 0.12, 1.35, 1.90, "stone")
    m.box(0.42, 0.625, -0.10, 0.12, 1.35, 1.90, "stone")
    m.box(-0.42, -0.16, -0.10, 0.12, 1.60, 1.90, "stone")
    m.box(0.16, 0.42, -0.10, 0.12, 1.60, 1.90, "stone")
    m.box(-0.16, 0.16, -0.10, 0.12, 1.74, 1.90, "stone")
    # Sill, mullion and transom.
    m.box(-0.625, 0.625, -0.12, 0.12, 0.0, 0.12, "stone")
    m.box(-0.025, 0.025, -0.06, 0.02, 0.12, 1.60, "stone")
    m.box(-0.47, 0.47, -0.06, 0.02, 0.80, 0.85, "stone")
    # Stepped glass panes filling the arched opening.
    m.box(-0.47, 0.47, -0.02, 0.03, 0.12, 1.60, "glass_warm")
    m.box(-0.16, 0.16, -0.02, 0.03, 1.60, 1.74, "glass_warm")
    return m


def window_factory():
    m = Mesh(_slots("window_factory"))  # glass_cold, metal
    # Steel outer frame.
    m.box(-0.975, -0.90, -0.08, 0.04, 0.0, 1.85, "metal")
    m.box(0.90, 0.975, -0.08, 0.04, 0.0, 1.85, "metal")
    m.box(-0.90, 0.90, -0.08, 0.04, 0.0, 0.12, "metal")
    m.box(-0.90, 0.90, -0.08, 0.04, 1.74, 1.85, "metal")
    # Glass sheet.
    m.box(-0.90, 0.90, -0.02, 0.02, 0.12, 1.74, "glass_cold")
    # Steel glazing bars (2 vertical, 2 horizontal).
    m.box(-0.32, -0.27, -0.06, 0.01, 0.12, 1.74, "metal")
    m.box(0.27, 0.32, -0.06, 0.01, 0.12, 1.74, "metal")
    m.box(-0.90, 0.90, -0.06, 0.01, 0.62, 0.67, "metal")
    m.box(-0.90, 0.90, -0.06, 0.01, 1.19, 1.24, "metal")
    # Window guard rail at mid height.
    m.box(-0.95, 0.95, -0.10, -0.06, 0.94, 0.99, "metal")
    return m


def _cornice(name, width, teeth):
    m = Mesh(_slots(name))
    half = width / 2.0
    m.box(-half + 0.04, half - 0.04, -0.10, 0.15, 0.0, 0.12, "stone")
    m.box(-half, half, -0.15, 0.15, 0.12, 0.24, "stone")
    m.box(-half, half, -0.13, 0.15, 0.24, 0.34, "stone")
    # Dentils along the underside of the projecting course.
    usable = width - 0.30
    for i in range(teeth):
        c = -half + 0.15 + usable * (i + 0.5) / teeth
        m.box(c - 0.055, c + 0.055, -0.15, -0.10, 0.02, 0.12, "stone")
    return m


def cornice_2m():
    return _cornice("cornice_2m", 2.05, 5)


def cornice_3m():
    return _cornice("cornice_3m", 3.05, 7)


def cornice_4m():
    return _cornice("cornice_4m", 4.05, 9)


def cornice_6m():
    return _cornice("cornice_6m", 6.05, 13)


def chimney_res_a():
    m = Mesh(_slots("chimney_res_a"))  # brick, metal
    # Stack shaft, corbelled shoulder, iron cap slab and two iron pots.
    m.box(-0.36, 0.36, -0.33, 0.33, 0.0, 1.25, "brick")
    m.box(-0.32, 0.32, -0.29, 0.29, 1.25, 1.44, "brick")
    m.box(-0.36, 0.36, -0.33, 0.33, 1.44, 1.53, "metal")
    for cx in (-0.16, 0.16):
        m.prism(cx, 0.0, 1.53, 1.75, 0.085, 0.07, 6, "metal")
    return m


def chimney_res_b():
    m = Mesh(_slots("chimney_res_b"))  # brick, stone
    # Wider stack with stone banding and a stone cap carrying two pots.
    m.box(-0.45, 0.45, -0.30, 0.30, 0.0, 1.30, "brick")
    m.box(-0.46, 0.46, -0.31, 0.31, 1.30, 1.42, "stone")
    m.box(-0.40, 0.40, -0.27, 0.27, 1.42, 1.92, "brick")
    m.box(-0.46, 0.46, -0.31, 0.31, 1.92, 2.03, "stone")
    for cx in (-0.20, 0.20):
        m.prism(cx, 0.0, 2.03, 2.15, 0.10, 0.08, 8, "stone")
    return m


def chimney_industrial():
    m = Mesh(_slots("chimney_industrial"))  # brick, metal
    # Octagonal tapered stack: plinth, shaft, iron bands and iron crown.
    m.prism(0.0, 0.0, 0.0, 0.35, 0.65, 0.65, 8, "brick")
    m.prism(0.0, 0.0, 0.35, 2.60, 0.65, 0.42, 8, "brick", caps=False)
    for z in (0.95, 1.85):
        r = 0.65 + (0.42 - 0.65) * ((z + 0.06 - 0.35) / (2.60 - 0.35)) + 0.015
        m.prism(0.0, 0.0, z, z + 0.12, r, r, 8, "metal", caps=False)
    m.prism(0.0, 0.0, 2.60, 2.92, 0.46, 0.50, 8, "metal", caps=False)
    m.prism(0.0, 0.0, 2.92, 3.20, 0.50, 0.47, 8, "metal")
    # Iron access rungs bolted to the front face.
    for z in (0.55, 0.90, 1.25, 1.60, 1.95, 2.30):
        r = 0.65 + (0.42 - 0.65) * ((z - 0.35) / (2.60 - 0.35))
        y = -r * 0.9236
        m.box(-0.12, 0.12, y - 0.035, y + 0.035, z, z + 0.04, "metal")
    return m


def pipe_straight():
    m = Mesh(_slots("pipe_straight"))  # metal
    # Down pipe with two clamped collar rings.
    m.prism(0.0, 0.0, 0.0, 2.60, 0.082, 0.082, 8, "metal")
    for z in (0.15, 2.30):
        m.prism(0.0, 0.0, z, z + 0.10, 0.089, 0.089, 8, "metal")
    return m


def pipe_elbow():
    m = Mesh(_slots("pipe_elbow"))  # metal
    # Vertical drop bending into a horizontal outlet towards +x.
    m.prism_between((-0.09, 0.0, 0.0), (-0.09, 0.0, 0.30), 0.075, 0.075, 8, "metal")
    m.prism_between((-0.09, 0.0, 0.30), (0.10, 0.0, 0.30), 0.075, 0.075, 8, "metal")
    m.prism(-0.09, 0.0, 0.04, 0.11, 0.082, 0.082, 8, "metal")
    return m


def pipe_hopper():
    m = Mesh(_slots("pipe_hopper"))  # metal
    # Wall hopper head: rim, body, funnel throat and outlet pipe.
    m.box(-0.21, 0.21, -0.16, 0.16, 0.50, 0.55, "metal")
    m.box(-0.20, 0.20, -0.15, 0.15, 0.32, 0.50, "metal")
    m.box(-0.13, 0.13, -0.10, 0.10, 0.18, 0.32, "metal")
    m.prism(0.0, 0.0, 0.0, 0.18, 0.065, 0.065, 8, "metal")
    return m


def sill_stone():
    m = Mesh(_slots("sill_stone"))  # stone
    # Slab, drip course and two corbel brackets.
    m.box(-0.675, 0.675, -0.14, 0.10, 0.07, 0.16, "stone")
    m.box(-0.675, 0.675, -0.14, -0.11, 0.10, 0.16, "stone")
    m.box(-0.64, 0.64, -0.11, 0.08, 0.0, 0.07, "stone")
    for x in (-0.50, 0.50):
        m.box(x - 0.07, x + 0.07, -0.10, 0.02, 0.0, 0.07, "stone")
    return m


def sill_brick():
    m = Mesh(_slots("sill_brick"))  # brick
    # Top slab, lower course and a row of projecting brick headers.
    m.box(-0.675, 0.675, -0.11, 0.11, 0.07, 0.14, "brick")
    m.box(-0.64, 0.64, -0.09, 0.11, 0.0, 0.07, "brick")
    for i in range(5):
        c = -0.50 + i * 0.25
        m.box(c - 0.05, c + 0.05, -0.11, -0.07, 0.0, 0.05, "brick")
    return m


def sign_tavern():
    m = Mesh(_slots("sign_tavern"))  # wood, metal, signage
    # Wall plate and projecting iron arm.
    m.box(-0.04, 0.04, 0.44, 0.48, 0.0, 0.80, "metal")
    m.box(-0.03, 0.03, -0.30, 0.48, 0.72, 0.80, "metal")
    m.box(-0.025, 0.025, 0.22, 0.46, 0.56, 0.72, "metal")
    # Two chains holding the timber board.
    for x in (-0.19, 0.19):
        m.box(x - 0.012, x + 0.012, -0.10, -0.076, 0.52, 0.74, "metal")
    m.box(-0.26, 0.26, -0.15, -0.09, 0.52, 0.58, "wood")
    m.box(-0.24, 0.24, -0.13, -0.07, 0.14, 0.54, "wood")
    # Hand-painted faces front and back (0.46 x 0.383 m matches the atlas region).
    m.sign_face(-0.23, 0.23, -0.137, 0.152, 0.535, "tavern", "front")
    m.sign_face(-0.23, 0.23, -0.063, 0.152, 0.535, "tavern", "back")
    return m


def sign_fascia():
    m = Mesh(_slots("sign_fascia"))  # metal, signage
    # Steel tray with top/bottom rails and end caps around the painted fascia.
    m.box(-1.22, 1.22, -0.06, 0.06, 0.055, 0.475, "metal")
    m.box(-1.275, 1.275, -0.08, 0.08, 0.0, 0.055, "metal")
    m.box(-1.275, 1.275, -0.08, 0.08, 0.475, 0.55, "metal")
    m.box(-1.275, -1.22, -0.08, 0.08, 0.055, 0.475, "metal")
    m.box(1.22, 1.275, -0.08, 0.08, 0.055, 0.475, "metal")
    m.sign_face(-1.22, 1.22, -0.063, 0.055, 0.475, "fascia", "front")
    return m


def sign_blade():
    m = Mesh(_slots("sign_blade"))  # metal, signage, glass_cold
    # Vertical blade sign: steel housing, lightbox panel and double-sided art.
    m.box(-0.18, 0.18, -0.05, 0.05, 0.0, 1.30, "metal")
    m.box(-0.18, 0.18, -0.08, 0.08, 1.30, 1.35, "metal")
    for x in (-0.15, 0.15):
        m.box(x - 0.03, x + 0.03, 0.05, 0.09, 1.18, 1.33, "metal")
    m.box(-0.16, 0.16, -0.07, 0.07, 0.08, 0.60, "glass_cold")
    m.sign_face(-0.15, 0.15, -0.056, 0.66, 1.26, "blade", "front")
    m.sign_face(-0.15, 0.15, 0.056, 0.66, 1.26, "blade_b", "back")
    return m


def clock_face():
    m = Mesh(_slots("clock_face"))  # stone, metal, signage
    # Round stone drum facing -y, painted dial, iron hub and two hands.
    m.prism_between((0.0, 0.10, 0.675), (0.0, -0.075, 0.675), 0.675, 0.675, 16, "stone")
    m.sign_face(-0.48, 0.48, -0.081, 0.195, 1.155, "clock", "front")
    m.prism_between((0.0, -0.075, 0.675), (0.0, -0.108, 0.675), 0.05, 0.05, 8, "metal")
    m.box(-0.02, 0.02, -0.10, -0.082, 0.675, 1.02, "metal")
    m.box(0.0, 0.28, -0.10, -0.082, 0.655, 0.695, "metal")
    return m


BUILDERS = {
    "door_single": door_single,
    "door_double": door_double,
    "door_industrial": door_industrial,
    "door_roller": door_roller,
    "window_sash": window_sash,
    "window_arch": window_arch,
    "window_factory": window_factory,
    "cornice_2m": cornice_2m,
    "cornice_3m": cornice_3m,
    "cornice_4m": cornice_4m,
    "cornice_6m": cornice_6m,
    "chimney_res_a": chimney_res_a,
    "chimney_res_b": chimney_res_b,
    "chimney_industrial": chimney_industrial,
    "pipe_straight": pipe_straight,
    "pipe_elbow": pipe_elbow,
    "pipe_hopper": pipe_hopper,
    "sill_stone": sill_stone,
    "sill_brick": sill_brick,
    "sign_tavern": sign_tavern,
    "sign_fascia": sign_fascia,
    "sign_blade": sign_blade,
    "clock_face": clock_face,
}


def build_all():
    """Build every module, centred on its bottom-centre origin."""
    built = {}
    for name in specs.MODULE_SPECS:
        mesh = BUILDERS[name]()
        mesh.center_bottom()
        built[name] = mesh
    return built


def build_report(built=None):
    if built is None:
        built = build_all()
    return {"modules": [built[name].report(name) for name in specs.MODULE_SPECS]}
