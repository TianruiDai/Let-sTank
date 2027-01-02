"""Pure-Python mesh builder for the Bellfoundry shared module library.

Keeps geometry independent from Blender so modules can be unit tested. Axes
follow Blender: x = width, y = depth (front faces -y, wall side +y), z = up.
Every module's origin sits at the bottom centre of its bounding box.
"""
import math

import specs

TILE = {
    slot: specs.TEXTURE_SETS[specs.SLOT_TEXTURE[slot]]["tile_meters"]
    for slot in specs.MATERIAL_SLOTS
}


class Mesh:
    def __init__(self, slots):
        self.slots = list(slots)
        self.verts = []
        self.faces = []  # (indices, slot_name, uv_per_loop)

    def _vert(self, point):
        self.verts.append((float(point[0]), float(point[1]), float(point[2])))
        return len(self.verts) - 1

    def add_quad(self, points, slot, uvs=None):
        if slot not in self.slots:
            raise ValueError(f"slot {slot} not declared in {self.slots}")
        if len(points) != 4:
            raise ValueError("quad needs 4 points")
        if uvs is None:
            uvs = self._project(points, slot)
        idx = tuple(self._vert(p) for p in points)
        self.faces.append((idx, slot, tuple(uvs)))

    def add_polygon(self, points, slot, uvs=None):
        if slot not in self.slots:
            raise ValueError(f"slot {slot} not declared in {self.slots}")
        if uvs is None:
            uvs = self._project(points, slot)
        idx = tuple(self._vert(p) for p in points)
        self.faces.append((idx, slot, tuple(uvs)))

    def _project(self, points, slot):
        tile = TILE[slot]
        # Newell normal for arbitrary planar polygons.
        nx = ny = nz = 0.0
        n = len(points)
        for i in range(n):
            ax, ay, az = points[i]
            bx, by, bz = points[(i + 1) % n]
            nx += (ay - by) * (az + bz)
            ny += (az - bz) * (ax + bx)
            nz += (ax - bx) * (ay + by)
        ax, ay, az = abs(nx), abs(ny), abs(nz)
        uvs = []
        for x, y, z in points:
            if ay >= ax and ay >= az:
                u = (x if ny < 0 else -x) / tile
                v = z / tile
            elif ax >= az:
                u = (y if nx > 0 else -y) / tile
                v = z / tile
            else:
                u = (x if nz > 0 else -x) / tile
                v = y / tile
            uvs.append((u, v))
        return uvs

    def box(self, x0, x1, y0, y1, z0, z1, slot, skip=()):
        if x1 <= x0 or y1 <= y0 or z1 <= z0:
            raise ValueError("box must have positive extents")
        faces = {
            "front": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            "back": [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            "left": [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            "right": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
            "top": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            "bottom": [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
        }
        for name, pts in faces.items():
            if name not in skip:
                self.add_quad(pts, slot)

    def sign_face(self, x0, x1, y, z0, z1, region, facing="front"):
        rect = specs.SIGNAGE_UV[region]
        u0, v0, u1, v1 = rect
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        if facing == "front":
            pts = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
        elif facing == "back":
            pts = [(x1, y, z0), (x0, y, z0), (x0, y, z1), (x1, y, z1)]
        else:
            raise ValueError(f"unknown facing {facing}; use sign_face_side for sides")
        self.add_quad(pts, "signage", uvs)

    def sign_face_side(self, x, y0, y1, z0, z1, region, facing="right"):
        """Signage quad on an x=const plane, spanning y0..y1 and z0..z1."""
        u0, v0, u1, v1 = specs.SIGNAGE_UV[region]
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        if facing == "right":
            pts = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]
        elif facing == "left":
            pts = [(x, y1, z0), (x, y0, z0), (x, y0, z1), (x, y1, z1)]
        else:
            raise ValueError(f"unknown side facing {facing}")
        self.add_quad(pts, "signage", uvs)

    def prism(self, cx, cy, z0, z1, r0, r1, sides, slot, caps=True):
        """Sided prism/frustum along z; caps close both ends."""
        ring0, ring1 = [], []
        for i in range(sides):
            a = math.pi * 2.0 * i / sides + math.pi / sides
            c, s = math.cos(a), math.sin(a)
            ring0.append(self._vert((cx + r0 * c, cy + r0 * s, z0)))
            ring1.append(self._vert((cx + r1 * c, cy + r1 * s, z1)))
        circumference = math.pi * (r0 + r1)
        tile = TILE[slot]
        for i in range(sides):
            j = (i + 1) % sides
            u0 = circumference * i / sides / tile
            u1 = circumference * (i + 1) / sides / tile
            v0, v1 = z0 / tile, z1 / tile
            self.faces.append(((ring0[i], ring0[j], ring1[j], ring1[i]), slot,
                               ((u0, v0), (u1, v0), (u1, v1), (u0, v1))))
        if caps:
            top = [self.verts[k] for k in ring1]
            bot = [self.verts[k] for k in reversed(ring0)]
            self.faces.append((tuple(ring1), slot, self._project(top, slot)))
            self.faces.append((tuple(reversed(ring0)), slot, self._project(bot, slot)))

    def prism_between(self, p0, p1, r0, r1, sides, slot, caps=True):
        """Sided prism/frustum between two arbitrary points (used for elbows/drums)."""
        import math
        ax = [p1[i] - p0[i] for i in range(3)]
        length = math.sqrt(sum(c * c for c in ax))
        if length <= 0:
            raise ValueError("prism_between needs distinct endpoints")
        axis = [c / length for c in ax]
        ref = (0.0, 0.0, 1.0) if abs(axis[2]) < 0.9 else (1.0, 0.0, 0.0)
        u = [axis[1] * ref[2] - axis[2] * ref[1],
             axis[2] * ref[0] - axis[0] * ref[2],
             axis[0] * ref[1] - axis[1] * ref[0]]
        ul = math.sqrt(sum(c * c for c in u))
        u = [c / ul for c in u]
        v = [axis[1] * u[2] - axis[2] * u[1],
             axis[2] * u[0] - axis[0] * u[2],
             axis[0] * u[1] - axis[1] * u[0]]
        ring0, ring1 = [], []
        for i in range(sides):
            a = math.pi * 2.0 * i / sides + math.pi / sides
            c, s = math.cos(a), math.sin(a)
            off0 = [r0 * (c * u[k] + s * v[k]) for k in range(3)]
            off1 = [r1 * (c * u[k] + s * v[k]) for k in range(3)]
            ring0.append(self._vert([p0[k] + off0[k] for k in range(3)]))
            ring1.append(self._vert([p1[k] + off1[k] for k in range(3)]))
        circumference = math.pi * (r0 + r1)
        tile = TILE[slot]
        for i in range(sides):
            j = (i + 1) % sides
            u0 = circumference * i / sides / tile
            u1 = circumference * (i + 1) / sides / tile
            v0, v1 = 0.0, length / tile
            self.faces.append(((ring0[i], ring0[j], ring1[j], ring1[i]), slot,
                               ((u0, v0), (u1, v0), (u1, v1), (u0, v1))))
        if caps:
            top = [self.verts[k] for k in ring1]
            bot = [self.verts[k] for k in reversed(ring0)]
            self.faces.append((tuple(ring1), slot, self._project(top, slot)))
            self.faces.append((tuple(reversed(ring0)), slot, self._project(bot, slot)))

    def bounds(self):
        xs = [v[0] for v in self.verts]
        ys = [v[1] for v in self.verts]
        zs = [v[2] for v in self.verts]
        return [max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)]

    def center_bottom(self):
        """Recentre on the bottom-centre of the bounding box; returns the offset."""
        xs = [v[0] for v in self.verts]
        ys = [v[1] for v in self.verts]
        zs = [v[2] for v in self.verts]
        dx = (min(xs) + max(xs)) / 2.0
        dy = (min(ys) + max(ys)) / 2.0
        dz = min(zs)
        self.verts = [(x - dx, y - dy, z - dz) for x, y, z in self.verts]
        return (dx, dy, dz)

    def shift(self, dx=0.0, dy=0.0, dz=0.0):
        """Translate every vertex in place (used to align LODs on LOD0's origin)."""
        self.verts = [(x + dx, y + dy, z + dz) for x, y, z in self.verts]

    def merge(self, other, dx=0.0, dy=0.0, dz=0.0, rot=0):
        """Append another mesh, rotated about z in 90-degree steps then shifted.

        UVs and slot names are preserved, so shared modules and signage atlas
        regions slot straight into a composite building without re-unwrapping.
        """
        rot %= 360
        if rot not in (0, 90, 180, 270):
            raise ValueError("rot must be a multiple of 90 degrees")
        for slot in other.slots:
            if slot not in self.slots:
                if slot not in specs.MATERIAL_SLOTS:
                    raise ValueError(f"slot {slot} is not a shared material slot")
                self.slots.append(slot)
        base = len(self.verts)
        for x, y, z in other.verts:
            if rot == 90:
                x, y = -y, x
            elif rot == 180:
                x, y = -x, -y
            elif rot == 270:
                x, y = y, -x
            self.verts.append((x + dx, y + dy, z + dz))
        for indices, slot, uvs in other.faces:
            self.faces.append((tuple(base + i for i in indices), slot, uvs))

    def tris(self):
        return sum(len(f[0]) - 2 for f in self.faces)

    def used_slots(self):
        used = []
        for _, slot, _ in self.faces:
            if slot not in used:
                used.append(slot)
        return [s for s in self.slots if s in used]

    def report(self, name):
        return {
            "name": name,
            "tris": self.tris(),
            "bounds": [round(v, 4) for v in self.bounds()],
            "materials": self.used_slots(),
            "colliders": 0,
        }
