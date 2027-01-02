"""Render two environment studies using the Unity street layout and source meshes.

From the project root, tested with Blender 4.3:
    blender -b --factory-startup -P art/bellfoundry/preview_street.py -- --out .lets-tank/previews

The Cycles previews show static scenery and rain.
The paving, sky and practical lighting approximate the in-game URP materials.
"""
import argparse
import gzip
import json
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ASSETS = ROOT / "Unity/Assets/LetsTank"
sys.path.insert(0, str(HERE))
import buildings
import preview_blender as art

SHOTS = [
    ((-27.9, -8.35, 1.67), (-9.5, 1.45, 3.62), 24),
    ((3.75, -2.25, 1.1), (-10, -1.0, 3.5), 21),
]


def link(name, data, position=(0, 0, 0), angle=0):
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler.z = math.radians(angle)
    return obj


def light(x, y, z, color, watts, size=.4):
    lamp = bpy.data.lights.new('Practical', 'POINT')
    lamp.energy, lamp.color, lamp.shadow_soft_size = watts, color, size
    return link('Practical', lamp, (x, y, z))


def stock(sites):
    # Restore the actual Rainbird props, without importing gameplay actors.
    source = ROOT / "art/runtime/rainbird07/oasis.glb.gz"
    with tempfile.TemporaryDirectory() as tmp:
        model = Path(tmp) / "oasis.glb"
        model.write_bytes(gzip.decompress(source.read_bytes()))
        bpy.ops.import_scene.gltf(filepath=str(model))
    originals = list(bpy.context.scene.objects)

    def copy_children(src, parent):
        for child in src.children:
            new = child.copy()
            bpy.context.collection.objects.link(new)
            new.parent = parent
            copy_children(child, new)

    for site in sites:
        kind = site['kind']
        if kind not in ('crate', 'drum', 'truck', 'sandbags', 'gate'):
            continue
        obj = bpy.data.objects[kind]
        instance = link(kind, obj.data, (site['x'], -site['z'], 0), site['angle'])
        copy_children(obj, instance)
    for obj in originals:
        bpy.data.objects.remove(obj, do_unlink=True)


def slots():
    result = {}
    for name, tint, watts in [
        ('glass_warm', (1, .56, .23, 1), 2.6),
        ('glass_dark', (.06, .09, .18, 1), .18),
        ('glass_cold', (.21, .66, 1, 1), 1.2),
        ('signage', (1, .85, .63, 1), .72),
    ]:
        mat = art.slot_material(name, result)
        tree = mat.node_tree
        shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
        source = shader.inputs['Base Color'].links[0].from_socket
        mix = tree.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1
        mix.inputs[2].default_value = tint
        tree.links.new(source, mix.inputs[1])
        for key in ('Emission Color', 'Base Color'):
            tree.links.new(mix.outputs[0], shader.inputs[key])
        shader.inputs['Emission Strength'].default_value = watts
        mat.cycles.emission_sampling = 'NONE'
    return result


def buildings_and_props(doc, street):
    library = {name: model.lods[0] for name, model in buildings.build_all().items()}
    import street_props
    library.update(street_props.build_all())
    materials = slots()
    shared = {}

    def place(name, x, y, z, angle):
        if name not in shared:
            obj = art.add_mesh(name, library[name], materials)
            obj.location = (x, y, z)
            obj.rotation_euler.z = math.radians(angle)
            shared[name] = obj.data
        else:
            obj = link(name, shared[name], (x, y, z), angle)
        if name == 'gas_lamp':
            obj.visible_shadow = False

    angles = {(s['x'], s['z']): s['angle'] for s in doc['sites']}
    for site in doc['sites']:
        if site['kind'] == 'wall':
            place('brick_wall', site['x'], -site['z'], 0, site['angle'])
    for row in street['facades']:
        x, y, name = row['x'], -row['z'], row['model']
        angle = angles[x, -y] + (180 if row.get('flip') else 0)
        place(name, x, y, 0, angle)
        normal = Vector((math.sin(math.radians(angle)), -math.cos(math.radians(angle))))
        if row.get('extra'):
            extra = row['extra']
            pos = Vector((x, y)) + normal * (2.97 if extra == 'arch_porch' else 2.72)
            place(extra, *pos, 0 if extra == 'arch_porch' else 2.72, angle)
        if name in ('tavern', 'shop_a', 'shop_b', 'customs_annex'):
            pos = Vector((x, y)) + normal * 3.76
            light(*pos, 2.4, (1, .49, .18), 68, 1.2)
        if name == 'clocktower':
            light(x, y - .85, 4.5, (1, .37, .07), 290, .24)
            light(x - 1.68, y - .87, 4.53, (1, .44, .11), 105, .72)
            light(x + 1.64, y - .67, 4.37, (1, .44, .11), 125, .72)
            light(x - 1.3, y - 3, 6.0, (1, .64, .33), 115, .72)
    for p in street['props']:
        x, y = p['x'], -p['z']
        place(p['model'], x, y, 0, 180 - p['yaw'])
        if p['model'] == 'gas_lamp':
            light(x, y, 3.44, (1, .43, .11), 685, .3)
        elif p['model'] == 'signal':
            light(x, y, 2.7, (.05, 1, .57), 96)


def material(name, rgb, rough, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return mat


def paving():
    mat = material('Glazed granite', (.085, .111, .16), .19)
    nodes, wire = mat.node_tree.nodes, mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    coords = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    blocks = nodes.new('ShaderNodeTexBrick')
    wire(coords, blocks.inputs['Vector'])
    for key, value in [('Scale', 1), ('Brick Width', .5), ('Row Height', .25),
                       ('Mortar Size', .009), ('Mortar Smooth', .88),
                       ('Color1', (.078, .099, .127, 1)), ('Color2', (.135, .145, .16, 1)),
                       ('Mortar', (.012, .017, .032, 1))]:
        blocks.inputs[key].default_value = value
    wire(blocks.outputs[0], shader.inputs['Base Color'])
    pools = nodes.new('ShaderNodeTexNoise')
    wire(coords, pools.inputs[0])
    pools.inputs['Scale'].default_value = .64
    pools.inputs['Detail'].default_value = 5
    rough = nodes.new('ShaderNodeMapRange')
    for key, value in [('From Min', .31), ('From Max', .62), ('To Min', .04), ('To Max', .31)]:
        rough.inputs[key].default_value = value
    wire(pools.outputs[0], rough.inputs[0])
    wire(rough.outputs[0], shader.inputs['Roughness'])
    previous = None
    for tex, depth, inv in [(blocks.outputs['Fac'], .009, True), (pools.outputs[0], .012, False)]:
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = depth
        bump.inputs['Strength'].default_value = .56
        bump.invert = inv
        wire(tex, bump.inputs['Height'])
        if previous is not None:
            wire(previous, bump.inputs['Normal'])
        previous = bump.outputs[0]
    wire(previous, shader.inputs['Normal'])
    bpy.ops.mesh.primitive_plane_add(size=350)
    bpy.context.object.data.materials.append(mat)


def rails(road):
    points = [Vector((p['x'], -p['z'])) for p in road['points']]
    path = points[:1]
    for a, p, b in zip(points, points[1:], points[2:]):
        def inset(q):
            d = q - p
            return p + d.normalized() * min(4, d.length * .4)
        start, end = inset(a), inset(b)
        for step in range(17):
            t = step / 16
            path.append(start.lerp(p, t).lerp(p.lerp(end, t), t))
    path.append(points[-1] + (points[-2] - points[-1]).normalized() * 7.1)
    steel = material('Rail head', (.32, .38, .41), .17, .85)
    joint = material('Groove', (.015, .018, .022), .32, .37)
    for side in (-1, 1):
        verts, faces = [], []
        for i, p in enumerate(path):
            d = path[min(i+1, len(path)-1)] - path[max(0, i-1)]
            right = Vector((d.y, -d.x)).normalized()
            for j, edge in enumerate((-.098, -.038, .038, .098)):
                v = p + right * (side*.7175 + edge)
                verts.append((*v, .022 if j in (1, 2) else .012))
                k = len(verts) - 1
                if i and j:
                    faces.append((k-5, k-4, k, k-1))
        mesh = bpy.data.meshes.new('Rails')
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(joint)
        mesh.materials.append(steel)
        for j, f in enumerate(mesh.polygons):
            f.material_index = int(j % 3 == 1)
        link('Rails', mesh)


def drizzle():
    # Narrow slanted facets seen only by camera rays. The same seed keeps
    # placement stable across review renders at different resolutions.
    rand = random.Random(44)
    verts, faces = [], []
    for _ in range(6400):
        x, y, z = rand.uniform(-33, 11), rand.uniform(-12, 12), rand.uniform(.3, 13)
        w, height = rand.uniform(.0006, .0026), rand.uniform(.07, .24)
        dx, dy = .19 * height, .08 * height
        k = len(verts)
        verts.extend(((x, y-w, z), (x, y+w, z), (x+dx, y+dy+w, z+height), (x+dx, y+dy-w, z+height)))
        faces.append((k, k+1, k+2, k+3))
    mesh = bpy.data.meshes.new('Drizzle')
    mesh.from_pydata(verts, [], faces)
    mat = material('Rain', (0, 0, 0), .78)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Emission Color'].default_value = (.18, .29, .4, 1)
    shader.inputs['Emission Strength'].default_value = .73
    mat.cycles.emission_sampling = 'NONE'
    mesh.materials.append(mat)
    rain = link('Drizzle', mesh)
    rain.visible_shadow = rain.visible_diffuse = rain.visible_glossy = False


def lighting(scene):
    world = scene.world = bpy.data.worlds.new('Dusk')
    world.use_nodes = True
    world.cycles.sampling_method = 'MANUAL'
    world.cycles.sample_map_resolution = 256
    nodes, wire = world.node_tree.nodes, world.node_tree.links.new
    normal = nodes.new('ShaderNodeTexCoord').outputs['Normal']
    xyz = nodes.new('ShaderNodeSeparateXYZ')
    wire(normal, xyz.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.29, .38, .68, 1)
    ramp.color_ramp.elements[1].color = (.003, .013, .064, 1)
    ramp.color_ramp.elements[1].position = .53
    elevation = nodes.new('ShaderNodeMath')
    elevation.operation = 'ABSOLUTE'
    wire(xyz.outputs['Z'], elevation.inputs[0])
    wire(elevation.outputs[0], ramp.inputs[0])
    cloud = nodes.new('ShaderNodeTexNoise')
    cloud.inputs['Scale'].default_value = 5.4
    cloud.inputs['Detail'].default_value = 8
    wire(normal, cloud.inputs['Vector'])
    blend = nodes.new('ShaderNodeMixRGB')
    blend.blend_type = 'MULTIPLY'
    blend.inputs[0].default_value = .93
    wire(ramp.outputs[0], blend.inputs[1])
    wire(cloud.outputs[0], blend.inputs[2])
    wire(blend.outputs[0], nodes.get('Background').inputs['Color'])
    sun = bpy.data.lights.new('Moon', 'SUN')
    sun.energy, sun.angle, sun.color = 1.46, .19, (.4, .58, 1)
    link('Moon', sun).rotation_euler = (math.radians(54), 0, math.radians(-44))
    world.mist_settings.start = 3
    world.mist_settings.depth = 83
    world.mist_settings.falloff = 'LINEAR'
    bpy.context.view_layer.use_pass_mist = True
    bpy.context.view_layer.use_pass_diffuse_color = True
    bpy.context.view_layer.use_pass_normal = True
    # Blender 5 uses a stand-alone compositor tree with a group output.
    if hasattr(scene, 'compositing_node_group'):
        tree = bpy.data.node_groups.new('Bellfoundry grading', 'CompositorNodeTree')
        scene.compositing_node_group = tree
        tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        output = tree.nodes.new('NodeGroupOutput')
    else:
        scene.use_nodes = True
        tree = scene.node_tree
        tree.nodes.clear()
        output = tree.nodes.new('CompositorNodeComposite')
    nodes, wire = tree.nodes, tree.links.new
    render = nodes.new('CompositorNodeRLayers')
    mist = nodes.new('CompositorNodeMixRGB')
    mist.inputs[2].default_value = (.043, .088, .16, 1)
    fog = nodes.new('CompositorNodeMath')
    fog.operation = 'MULTIPLY'
    fog.inputs[1].default_value = .57
    wire(render.outputs['Mist'], fog.inputs[0])
    wire(fog.outputs[0], mist.inputs[0])
    # Edge-aware pass for CPU builds that ship without OpenImageDenoise.
    edge = nodes.new('CompositorNodeMixRGB')
    edge.blend_type = 'ADD'
    edge.inputs[0].default_value = .44
    wire(render.outputs['DiffCol'], edge.inputs[1])
    wire(render.outputs['Normal'], edge.inputs[2])
    blur = nodes.new('CompositorNodeBilateralblur')
    blur.sigma_color = .095
    blur.sigma_space = 1.7
    blur.iterations = 1
    wire(render.outputs['Image'], blur.inputs[0])
    wire(edge.outputs[0], blur.inputs[1])
    wire(blur.outputs[0], mist.inputs[1])
    glow = nodes.new('CompositorNodeGlare')
    glow.glare_type = 'FOG_GLOW'
    glow.quality = 'HIGH'
    if 'Threshold' in glow.inputs:
        glow.inputs['Threshold'].default_value = .95
    else:
        glow.threshold = .95
        glow.size = 8
        glow.mix = .0
    wire(mist.outputs[0], glow.inputs[0])
    wire(glow.outputs[0], output.inputs[0])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=ROOT / '.lets-tank/previews')
    parser.add_argument('--width', type=int, default=1440)
    parser.add_argument('--samples', type=int, default=24)
    parser.add_argument('--views', type=int, nargs='+', choices=(1, 2), default=[1, 2])
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.out.mkdir(parents=True, exist_ok=True)
    doc = json.loads((ASSETS / 'Resources/Maps/bellfoundry-street.json').read_text(encoding='utf8'))
    street = json.loads((ASSETS / 'Art/Bellfoundry/Resources/BellfoundryStreet.json').read_text(encoding='utf8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    stock(doc['sites'])
    buildings_and_props(doc, street)
    paving()
    rails(doc['roads'][0])
    drizzle()
    lighting(scene)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 0
    scene.cycles.glossy_bounces = 2
    scene.cycles.sample_clamp_indirect = 3
    scene.cycles.sample_clamp_direct = 4
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * 9 / 16)
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.use_persistent_data = True
    scene.camera = cam = link('Lens', bpy.data.cameras.new('Lens'))
    for idx in args.views:
        pos, target, cam.data.lens = SHOTS[idx-1]
        cam.location = pos
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(args.out.resolve() / f'bell_view{idx}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
