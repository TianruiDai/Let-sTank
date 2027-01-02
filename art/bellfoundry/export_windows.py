"""Pack the actual street meshes and their PBR textures into an offline GLB.

Run from the repository root with Python 3 and Pillow:
    python -B art/bellfoundry/export_windows.py

The model library is stored once. The player places each named node at (x,0,z)
using the map's positive angle around Y. Props use (180 - yaw) degrees instead.
"""
from collections import defaultdict
import gzip
from io import BytesIO
import json
from math import hypot
from pathlib import Path
import struct

from PIL import Image, ImageOps

import buildings
import specs
import street_props

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'Unity/Assets/LetsTank/Art/Bellfoundry'
OUTPUT = ROOT / 'art/runtime/bellfoundry/street.glb.gz'
# Linear-light tints and strengths. Keep brickwork and brass visible at dusk.
EMISSION = {
    'glass_warm': ([1, .55, .26], 2.2),
    'glass_cold': ([.17, .61, 1], 1.45),
    'signage': ([1, .86, .70], .39),
}


def models():
    layout = json.loads((ART / 'Resources/BellfoundryStreet.json').read_text(encoding='utf-8-sig'))
    names = {p['model'] for family in layout.values() for p in family}
    names.update(p['extra'] for p in layout['facades'] if p.get('extra'))
    names.add('brick_wall')
    library = {name: entry.lods[0] for name, entry in buildings.build_all().items()}
    library.update(street_props.build_all())
    return {name: library[name] for name in sorted(names)}


def orm(data):
    """Repack the URP mask channels as glTF occlusion/roughness/metallic."""
    metal, occlusion, _, smoothness = Image.open(BytesIO(data)).split()
    dst = BytesIO()
    Image.merge('RGB', (occlusion, ImageOps.invert(smoothness), metal)).save(dst, format='PNG')
    return dst.getvalue()


def align(b, padding=b'\0'):
    return b + padding * (-len(b) % 4)


def geometry(mesh):
    # Blender +Z up, -Y forward to glTF +Y up, +Z forward, preserving handedness.
    xyz = [(x, z, -y) for x, y, z in mesh.verts]
    parts = defaultdict(lambda: ([], [], [], []))
    for indices, slot, uv in mesh.faces:
        positions, normals, uvs, faces = parts[slot]
        start = len(positions)
        poly = [xyz[i] for i in indices]
        a, b, c = poly[:3]
        u, v, w = (x-y for x, y in zip(b, a))
        r, s, t = (x-y for x, y in zip(c, a))
        normal = v*t-w*s, w*r-u*t, u*s-v*r
        length = hypot(*normal)
        if length < 1e-12:
            raise ValueError(f"Degenerate face in {slot}")
        positions.extend(poly)
        normals.extend([tuple(i / length for i in normal)] * len(poly))
        uvs.extend((u, 1-v) for u, v in uv)
        # All shared library polygons are convex, including the cylinder caps.
        for k in range(1, len(poly)-1):
            faces.extend((start, start+k, start+k+1))
    return parts


class StreetPack:
    def __init__(self):
        self.binary = bytearray()
        self.doc = {
            'asset': {'version': '2.0', 'generator': 'Lets Tank / Bellfoundry'},
            'extensionsUsed': ['KHR_materials_emissive_strength'],
            'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [],
            'samplers': [{'wrapS': wrap, 'wrapT': wrap, 'magFilter': 9729, 'minFilter': 9987}
                         for wrap in (10497, 33071)],
            'materials': [], 'images': [], 'textures': [], 'accessors': [], 'bufferViews': [],
        }
        self.texture_sets = {}
        self.slots = {}

    def add(self, key, **entry):
        self.doc[key].append(entry)
        return len(self.doc[key])-1

    def buffer(self, data, **options):
        start = len(self.binary)
        self.binary.extend(align(data))
        return self.add('bufferViews', buffer=0, byteOffset=start, byteLength=len(data), **options)

    def texture(self, sheet, layer):
        data = (ART / 'Textures' / f'{sheet}_{layer}.png').read_bytes()
        if layer == 'mask':
            data = orm(data)
        image = self.add('images', name=f'{sheet}_{layer}', mimeType='image/png', bufferView=self.buffer(data))
        return {'index': self.add('textures', sampler=int(sheet == 'signage'), source=image)}

    def material(self, slot):
        if slot not in self.slots:
            sheet = specs.SLOT_TEXTURE[slot]
            if sheet not in self.texture_sets:
                self.texture_sets[sheet] = [self.texture(sheet, x) for x in ('albedo', 'normal', 'mask')]
            base, normal, mask = self.texture_sets[sheet]
            pbr = {'baseColorTexture': base, 'metallicRoughnessTexture': mask,
                   'metallicFactor': .66 if slot == 'metal' else 0}
            if slot == 'glass_dark':
                pbr['baseColorFactor'] = [.05, .08, .13, 1]
            material = {'name': 'BF_' + slot, 'pbrMetallicRoughness': pbr,
                        'normalTexture': dict(normal, scale=.62), 'occlusionTexture': mask}
            if slot in EMISSION:
                tint, strength = EMISSION[slot]
                material.update(emissiveTexture=base, emissiveFactor=tint,
                                extensions={'KHR_materials_emissive_strength': {'emissiveStrength': strength}})
            self.slots[slot] = self.add('materials', **material)
        return self.slots[slot]

    def vectors(self, values, bounds=False):
        n = len(values[0])
        item = struct.Struct('<'+'f'*n)
        packed = b''.join(item.pack(*v) for v in values)
        extent = {}
        if bounds:
            extent = {'min': list(map(min, zip(*values))), 'max': list(map(max, zip(*values)))}
            for key in extent:
                extent[key] = item.unpack(item.pack(*extent[key]))
        return self.add('accessors', bufferView=self.buffer(packed, target=34962),
                        componentType=5126, count=len(values), type='VEC'+str(n), **extent)

    def model(self, name, source):
        primitives = []
        for slot, (points, normals, uvs, faces) in geometry(source).items():
            attrs = {'POSITION': self.vectors(points, True), 'NORMAL': self.vectors(normals),
                     'TEXCOORD_0': self.vectors(uvs)}
            data = struct.pack(f'<{len(faces)}H', *faces)
            indices = self.add('accessors', bufferView=self.buffer(data, target=34963),
                               componentType=5123, count=len(faces), type='SCALAR')
            primitives.append({'attributes': attrs, 'indices': indices, 'material': self.material(slot)})
        mesh = self.add('meshes', name='geo_'+name, primitives=primitives)
        self.doc['scenes'][0]['nodes'].append(self.add('nodes', name=name, mesh=mesh))

    def glb(self):
        self.doc['buffers'] = [{'byteLength': len(self.binary)}]
        header = align(json.dumps(self.doc, separators=(',', ':'), allow_nan=False).encode('utf-8'), b' ')
        raw = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header)+len(self.binary), len(header), b'JSON')
        return raw + header + struct.pack('<I4s', len(self.binary), b'BIN\0') + self.binary


def main():
    library = models()
    pack = StreetPack()
    for name, mesh in library.items():
        pack.model(name, mesh)
    glb = pack.glb()
    data = gzip.compress(glb, compresslevel=9, mtime=0)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(data)
    print(f'{len(library)} assets, {sum(m.tris() for m in library.values())} triangles, '
          f'{len(pack.slots)} shared materials, {len(data):,} compressed bytes')


if __name__ == '__main__':
    main()
