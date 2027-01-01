"""Bellfoundry street furniture. X across the street, Y along it, Z up.

    blender -b --factory-startup --python-exit-code 1 -P art/bellfoundry/street_props.py

Only the export entry point needs Blender. Each prop is a single mesh.
"""
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from meshkit import Mesh
import specs

# Pigments already in the signage atlas: the hanging bell, blackout poster band
# and the left paper margin. Keep these inside the printed shapes to avoid bleed.
SWATCH = {"brass": (220, 135, 260, 166), "red": (648, 627, 779, 647),
          "cream": (264, 704, 305, 839)}


class Prop(Mesh):
    def __init__(self):
        super().__init__([*specs.MATERIAL_SLOTS, *SWATCH])

    def _project(self, points, slot):
        return super()._project(points, "signage" if slot in SWATCH else slot)

    def finish(self):
        # Resolve colour accents to the *existing* signage material. Normalise
        # each planar projection so even long tram panels stay inside one patch.
        faces = []
        for ids, slot, uv in self.faces:
            # Single-pane glazing avoids the window texture's mullions cutting
            # through lanterns, round headlamps or the tram's real muntins.
            if slot in SWATCH or slot.startswith("glass_"):
                x0, y0, x1, y1 = SWATCH.get(slot, (64, 64, 450, 405))
                u, v = zip(*uv)
                du, dv = max(u) - min(u), max(v) - min(v)
                uv = tuple(((x0 + (x1 - x0) * (a - min(u)) / du) / 1024,
                            1 - (y1 - (y1 - y0) * (b - min(v)) / dv) / 1024)
                           for a, b in uv)
                if slot in SWATCH:
                    slot = "signage"
            # The only n-gons are convex end caps. FBX tangents need triangles
            # or quads, so use a fan without duplicating their boundary vertices.
            if len(ids) > 4:
                for j in range(1, len(ids)-1):
                    faces.append(((ids[0], ids[j], ids[j+1]), slot, (uv[0], uv[j], uv[j+1])))
            else:
                faces.append((ids, slot, uv))
        self.faces = faces
        self.slots = self.used_slots()
        self.center_bottom()
        return self

    def rod(self, a, b, radius, slot="metal", sides=5, caps=False):
        self.prism_between(a, b, radius, radius, sides, "metal", caps)
        if slot != "metal":
            # Reproject each side separately when using a small atlas patch.
            for j in range(-(sides + (2 if caps else 0)), 0):
                ids = self.faces[j][0]
                self.faces[j] = ids, slot, self._project([self.verts[i] for i in ids], slot)

    def turn(self, x, y, rings, sides=8, slot="metal"):
        """Continuous lathe profile without internal caps."""
        for (z, r), (top, radius) in zip(rings, rings[1:]):
            self.prism(x, y, z, top, r, radius, sides, slot, caps=False)


def gas_lamp():
    m = Prop()
    # Cast shoe, flared foot and slender column with the lamplighter's ladder rest.
    m.turn(0, 0, [(0, .18), (.1, .18), (.15, .14), (.54, .125), (.63, .08),
                  (.7, .08), (.76, .063), (2.84, .047), (2.9, .077),
                  (3.04, .077), (3.14, .16), (3.18, .16)])
    m.rod((-.25, 0, 2.94), (.25, 0, 2.94), .024, caps=True)
    for h, w in ((.67, .09), (2.9, .083), (3.16, .17)):
        m.rod((0, 0, h), (0, 0, h+.025), w, "brass", 8, caps=True)
    # Hexagonal lantern with raked glazing bars, vented cap and pointed finial.
    m.prism(0, 0, 3.18, 3.72, .146, .239, 6, "glass_warm")
    for i in range(6):
        a = (i + .5) * math.pi / 3
        x, y = math.cos(a), math.sin(a)
        m.rod((.146*x, .146*y, 3.18), (.239*x, .239*y, 3.72), .016, sides=4)
    m.prism(0, 0, 3.72, 3.76, .286, .286, 6, "metal")
    m.turn(0, 0, [(3.76, .284), (3.89, .088), (3.93, .075),
                  (3.95, .098), (3.99, .033), (4.08, .005)], 6)
    return m


def signal():
    m = Prop()
    m.box(-.19, .19, -.16, .16, 0, .2, "stone")
    m.turn(0, 0, [(.2, .154), (.53, .12), (.59, .075),
                  (2.44, .075), (2.55, .14), (2.7, .14)])
    for z in (.66, 1.18, 1.7, 2.22):
        m.rod((0, 0, z), (0, 0, z+.13), .08, "cream", 8)
    m.box(-.264, .264, -.13, .15, 2.63, 3.72, "metal")
    m.box(-.305, .305, -.155, -.129, 2.58, 3.77, "metal")
    # Broad caps shield the inactive upper lens and cool lower lens from rain.
    for height, slot in ((3, "glass_cold"), (3.48, "glass_dark")):
        m.rod((0, -.15, height), (0, -.21, height), .202, "brass", 12, caps=True)
        m.rod((0, -.21, height), (0, -.238, height), .166, slot, 12, caps=True)
        m.box(-.235, .235, -.389, -.14, height+.193, height+.224, "metal")
        for x in (-.222, .222):
            m.box(x-.013, x+.013, -.339, -.14, height+.04, height+.193, "metal")
    return m


def brick_wall():
    m = Prop()
    m.box(-1.6, 1.6, -.235, .235, 0, .17, "stone", ("bottom",))
    m.box(-1.59, 1.59, -.16, .16, .17, 1.36, "brick", ("bottom", "top"))
    for x in (-1.42, 1.42):
        m.box(x-.165, x+.165, -.225, .225, .17, 1.41, "brick", ("bottom", "top"))
        m.box(x-.18, x+.18, -.25, .25, 1.41, 1.53, "stone", ("bottom",))
        m.box(x-.15, x+.15, -.215, .215, 1.53, 1.6, "stone", ("bottom",))
    m.box(-1.265, 1.265, -.19, .19, 1.36, 1.41, "brick", ("top", "bottom"))
    for i in range(4):
        x = -.93 + i * .62
        m.box(x-.309, x+.309, -.22, .22, 1.41, 1.5, "stone")
    return m


def tram_wire():
    m = Prop()
    # Tile at ten-metre intervals along Y. The contact wire is level while
    # each messenger hangs lower between gantries.
    for side in (-1, 1):
        x = 5.6 * side
        m.box(x-.2, x+.2, -.2, .2, 0, .32, "stone")
        m.turn(x, 0, [(.32, .166), (.87, .166), (.98, .105), (5.47, .078),
                      (5.62, .12), (5.74, .103), (5.8, .132), (6, .012)])
        m.rod((x, 0, 4.81), (side*4.38, 0, 5.58), .05)
        m.rod((x, 0, 5.82), (side*.55, 0, 5.58), .022)
        m.rod((x, 0, .99), (x, 0, 1.11), .113, "cream", 8)
        contact = side*.55
        m.rod((contact, -5, 5.25), (contact, 5, 5.25), .021, sides=4)
        m.rod((contact, 0, 5.25), (contact, 0, 5.64), .026)
        for h in (5.37, 5.42, 5.47):
            m.rod((contact, 0, h), (contact, 0, h+.032), .066, "cream", 6, caps=True)
        for direction in (-1, 1):
            # End the tilted rod on a vertical seam shared with the next tile.
            first = len(m.verts)
            m.rod((contact, 0, 5.56), (contact, direction*5, 5.37), .014, sides=4)
            for j in range(first, len(m.verts)):
                a, b, c = m.verts[j]
                m.verts[j] = (a, direction*5 if abs(b) > 4 else 0., c)
            m.rod((contact, 2.6*direction, 5.25), (contact, 2.6*direction, 5.46), .014, sides=4)
    m.box(-5.68, 5.68, -.043, .043, 5.535, 5.625, "metal")
    return m


def _tram_belt(m, half_width, half_length, z0, z1, slot):
    """Chamfered end platforms carry the tram's wraparound livery."""
    x, y = half_width, half_length
    rim = [(-x+.33, -y), (x-.33, -y), (x, -y+.39), (x, y-.39),
           (x-.33, y), (-x+.33, y), (-x, y-.39), (-x, -y+.39)]
    for (a, b), (c, d) in zip(rim, rim[1:] + rim[:1]):
        m.add_quad([(a,b,z0), (c,d,z0), (c,d,z1), (a,b,z1)], slot)
    m.add_polygon([(a,b,z1) for a,b in rim], slot)
    m.add_polygon([(a,b,z0) for a,b in reversed(rim)], slot)


def tram():
    m = Prop()
    m.box(-.91, .91, -3.93, 3.93, .36, .73, "metal")
    # Two sprung bogies and four axles. Wheel flanges touch the rail at z=0.
    for side in (-1, 1):
        for centre in (-2.45, 2.45):
            for y in (centre-.6, centre+.6):
                r = .35 / math.cos(math.pi/12)
                m.rod((side*.68, y, .35), (side*.84, y, .35), r, sides=12, caps=True)
                m.rod((side*.84, y, .35), (side*1.04, y, .35), .126, "brass", 8, caps=True)
            x = side*.979
            m.box(x-.064, x+.064, centre-.92, centre+.92, .43, .59, "metal")
    # Oxide-red skirts, brass waist rails and warm ivory window surrounds.
    _tram_belt(m, 1.24, 4.27, .64, 1.65, "red")
    _tram_belt(m, 1.217, 4.244, 1.65, 2.94, "cream")
    _tram_belt(m, 1.27, 4.3, 2.94, 3.12, "red")
    for z in (.73, 1.57, 2.83):
        _tram_belt(m, 1.25, 4.28, z, z+.046, "brass")
    for side in (-1, 1):
        # Tall repeated windows, top lights and inset wood sliding doors.
        x = 1.231 * side
        for n in range(-3, 4):
            y = n*.798
            slot = "glass_warm" if n in (-2, 1) else "glass_dark"
            m.box(x-.018, x+.018, y-.36, y+.36, 1.69, 2.792, slot)
            m.box(1.254*side-.011, 1.254*side+.011, y-.367, y+.367, 2.47, 2.51, "wood")
        for end in (-1, 1):
            y = 3.34*end
            m.box(x-.026, x+.026, y-.5, y+.5, .69, 2.825, "wood")
            m.box(x-.069, x+.069, y-.5, y+.5, .535, .66, "metal")
            for dy in (-.23, .23):
                m.box(1.26*side-.014, 1.26*side+.014, y+dy-.188, y+dy+.188,
                      1.43, 2.63, "glass_dark")
            m.rod((side*1.28, y, 1.19), (side*1.28, y, 2.25), .016, "brass", 5, caps=True)
        m.sign_face_side(side*1.244, -.57, .57, .785, 1.545, "poster_a" if side < 0 else "poster_b",
                         "left" if side < 0 else "right")
        # Double-ended cab with destination blind, central headlamp and buffers.
        y = 4.258 * side
        for x in (-.565, 0, .565):
            m.box(x-.257, x+.257, y-.019, y+.019, 1.684, 2.57, "glass_dark")
        m.sign_face(-.748, .748, side*4.251, 2.575, 2.825, "fascia", "front" if side < 0 else "back")
        m.rod((0, side*4.26, 1.18), (0, side*4.37, 1.18), .185, "brass", 12, caps=True)
        m.rod((0, side*4.37, 1.18), (0, side*4.402, 1.18), .136, "glass_warm", 12, caps=True)
        m.box(-.87, .87, side*4.371-.129, side*4.371+.129, .54, .72, "metal")
        for x in (-.724, .724):
            m.rod((x, side*4.27, 1.17), (x, side*4.295, 1.17), .064, "cream", 8, caps=True)
    # Stepped canopy with raised monitor roof, ventilator slots and pantograph.
    _tram_belt(m, 1.3, 4.36, 3.12, 3.197, "metal")
    _tram_belt(m, 1.19, 4.24, 3.197, 3.306, "cream")
    m.box(-.64, .64, -3.35, 3.35, 3.306, 3.53, "metal")
    m.box(-.71, .71, -3.42, 3.42, 3.53, 3.612, "wood")
    for side in (-1, 1):
        for i in range(-3, 4):
            m.box(side*.646-.012, side*.646+.012, i*.91-.32, i*.91+.32, 3.34, 3.49, "glass_dark")
        x = side*.364
        for end in (-1, 1):
            m.rod((x, 0, 3.6), (x, end*1.27, 4.48), .04)
            m.rod((x, end*1.27, 4.48), (x, 0, 5.21), .034)
        m.rod((-.42, side*1.27, 4.48), (.42, side*1.27, 4.48), .061, caps=True)
    m.box(-.74, .74, -.078, .078, 5.17, 5.25, "metal")
    return m


def build_all():
    return {fn.__name__: fn().finish() for fn in (gas_lamp, tram, tram_wire, brick_wall, signal)}


def export():
    import build_blender as fb
    out = Path(fb.DEFAULT_MODELS) / "Street"
    out.mkdir(parents=True, exist_ok=True)
    fb.reset_scene()
    materials = {}
    for name, mesh in build_all().items():
        obj = fb.mesh_object(name, mesh, materials)
        fb.export_fbx([obj], str(out / (name + ".fbx")))
        fb.bpy.data.objects.remove(obj, do_unlink=True)
        print("LT_BF_STREET", mesh.report(name))


if __name__ == "__main__":
    export()
