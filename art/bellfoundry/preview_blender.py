"""Blender entry point: render an M1 style preview of the shared module library.

Run from the repository root:
    blender -b -P art/bellfoundry/preview_blender.py -- [output_png]

Builds a small night street facade out of the 23 modules, textures it with the
generated Bellfoundry atlases and renders the result for style review.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402

import modules  # noqa: E402
import specs  # noqa: E402

DEFAULT_OUT = os.path.join(ROOT, ".lets-tank", "previews", "bellfoundry_m1_preview.png")
TEXTURES = os.path.join(ROOT, "Unity", "Assets", "LetsTank", "Art", "Bellfoundry", "Textures")
EMISSION = {
    "glass_warm": ((1.0, 0.77, 0.47, 1.0), 6.0),
    "glass_cold": ((0.86, 0.92, 1.0, 1.0), 5.0),
    "glass_dark": ((0.10, 0.14, 0.20, 1.0), 0.25),
}


def image(name, data):
    path = os.path.join(TEXTURES, name)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    return img


def slot_material(slot, cache):
    mat = cache.get(slot)
    if mat is not None:
        return mat
    tex = specs.SLOT_TEXTURE[slot]
    mat = bpy.data.materials.new(f"BF_{slot}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    albedo = nt.nodes.new("ShaderNodeTexImage")
    albedo.image = image(f"{tex}_albedo.png", False)
    nt.links.new(albedo.outputs["Color"], bsdf.inputs["Base Color"])
    normal_tex = nt.nodes.new("ShaderNodeTexImage")
    normal_tex.image = image(f"{tex}_normal.png", True)
    normal_map = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
    nt.links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    mask = nt.nodes.new("ShaderNodeTexImage")
    mask.image = image(f"{tex}_mask.png", True)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(mask.outputs["Color"], sep.inputs["Color"])
    if slot == "metal":
        nt.links.new(sep.outputs["Red"], bsdf.inputs["Metallic"])
    else:
        bsdf.inputs["Metallic"].default_value = 0.0
    # Mask alpha holds smoothness; Principled expects roughness.
    invert = nt.nodes.new("ShaderNodeMath")
    invert.operation = "SUBTRACT"
    invert.inputs[0].default_value = 1.0
    nt.links.new(mask.outputs["Alpha"], invert.inputs[1])
    nt.links.new(invert.outputs["Value"], bsdf.inputs["Roughness"])
    if slot in EMISSION:
        # Keep the warm/cold atlas glow but tint emission via the palette.
        color, strength = EMISSION[slot]
        nt.links.new(albedo.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = strength
        if slot == "glass_cold":
            bsdf.inputs["Emission Color"].default_value = color
    cache[slot] = mat
    return mat


def add_mesh(name, mesh, materials):
    data = bpy.data.meshes.new(name)
    data.from_pydata([list(v) for v in mesh.verts], [], [list(f[0]) for f in mesh.faces])
    data.update()
    uv_layer = data.uv_layers.new(name="UVMap")
    slot_index = {slot: i for i, slot in enumerate(mesh.slots)}
    for slot in mesh.slots:
        data.materials.append(slot_material(slot, materials))
    loop = 0
    for poly, (_, slot, uvs) in zip(data.polygons, mesh.faces):
        poly.material_index = slot_index[slot]
        poly.use_smooth = False
        for u, v in uvs:
            uv_layer.data[loop].uv = (float(u), float(v))
            loop += 1
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def place(built, name, materials, x, y, z, rot_z=0.0):
    obj = add_mesh(f"{name}_{x:.2f}_{z:.2f}", built[name], materials)
    obj.location = (x, y, z)
    obj.rotation_euler = (0.0, 0.0, rot_z)
    return obj

def build_scene(built, materials):
    def block(x0, x1, height):
        m = modules.Mesh(["brick"])
        m.box(x0, x1, 0.0, 0.45, 0.0, height, "brick")
        return add_mesh(f"block_{x0}_{x1}", m, materials)

    block(-6.6, -2.6, 5.6)
    block(-2.6, 3.4, 6.2)
    block(3.4, 6.4, 5.2)
    block(6.4, 8.4, 4.0)

    # Four cornice lengths cap the four stepped blocks.
    place(built, "cornice_4m", materials, -4.6, -0.02, 5.26)
    place(built, "cornice_6m", materials, 0.4, -0.02, 5.86)
    place(built, "cornice_3m", materials, 4.9, -0.02, 4.86)
    place(built, "cornice_2m", materials, 7.4, -0.02, 3.66)

    # Left block: two doors, two sash windows with stone sills, tavern sign, blade.
    place(built, "door_double", materials, -5.35, -0.02, 0.0)
    place(built, "door_single", materials, -3.40, -0.02, 0.0)
    place(built, "sign_tavern", materials, -5.35, -0.03, 2.62)
    place(built, "sign_blade", materials, -4.19, -0.03, 1.40)
    for x in (-5.35, -3.40):
        place(built, "sill_stone", materials, x, -0.02, 3.39)
        place(built, "window_sash", materials, x, -0.02, 3.55)

    # Middle block: industrial + roller doors, fascia, arch window, clock.
    place(built, "door_industrial", materials, -1.25, -0.02, 0.0)
    place(built, "door_roller", materials, 1.40, -0.02, 0.0)
    place(built, "sign_fascia", materials, -1.25, -0.03, 2.82)
    place(built, "window_arch", materials, -1.25, -0.02, 3.55)
    place(built, "clock_face", materials, 1.40, -0.04, 3.90)

    # Right block: factory window with brick sill, sash window; corner downpipe.
    place(built, "window_factory", materials, 4.90, -0.02, 1.15)
    place(built, "sill_brick", materials, 4.90, -0.02, 1.01)
    place(built, "window_sash", materials, 4.90, -0.02, 3.15)
    place(built, "pipe_elbow", materials, 6.20, -0.02, 0.02)
    place(built, "pipe_straight", materials, 6.20, -0.02, 0.38)
    place(built, "pipe_hopper", materials, 6.20, -0.02, 3.00)

    # Roof chimneys.
    place(built, "chimney_res_a", materials, -5.40, 0.80, 5.60)
    place(built, "chimney_res_b", materials, 2.50, 0.80, 6.20)
    place(built, "chimney_industrial", materials, 0.40, 1.10, 6.20)
    place(built, "chimney_industrial", materials, 5.50, 1.10, 5.20)

    # Wet street plane.
    ground = bpy.data.materials.new("BF_WetRoad")
    ground.use_nodes = True
    gb = ground.node_tree.nodes.get("Principled BSDF")
    gb.inputs["Base Color"].default_value = (0.028, 0.045, 0.072, 1.0)
    gb.inputs["Roughness"].default_value = 0.22
    gm = bpy.data.meshes.new("street")
    gm.from_pydata([(-16, -12, 0), (16, -12, 0), (16, 6, 0), (-16, 6, 0)], [], [(0, 1, 2, 3)])
    gm.materials.append(ground)
    obj = bpy.data.objects.new("street", gm)
    bpy.context.collection.objects.link(obj)


def add_lights_world():
    scene = bpy.context.scene
    world = bpy.data.worlds.new("BF_NightWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.008, 0.022, 0.055, 1.0)
    bg.inputs["Strength"].default_value = 0.6
    scene.world = world

    moon = bpy.data.lights.new("BF_Moon", "SUN")
    moon.energy = 1.1
    moon.color = (0.56, 0.65, 0.78)
    moon_obj = bpy.data.objects.new("BF_Moon", moon)
    moon_obj.rotation_euler = (math.radians(52.0), 0.0, math.radians(-28.0))
    bpy.context.collection.objects.link(moon_obj)

    for i, (x, z, energy) in enumerate([
        (-5.35, 2.55, 180.0), (-3.4, 2.55, 120.0), (-1.25, 2.75, 220.0),
        (1.4, 2.65, 200.0), (4.9, 2.15, 160.0), (7.4, 1.8, 90.0),
    ]):
        lamp = bpy.data.lights.new(f"BF_Warm_{i}", "POINT")
        lamp.energy = energy
        lamp.color = (1.0, 0.70, 0.40)
        lamp.shadow_soft_size = 0.35
        lamp_obj = bpy.data.objects.new(f"BF_Warm_{i}", lamp)
        lamp_obj.location = (x, -1.35, z)
        bpy.context.collection.objects.link(lamp_obj)


def add_camera():
    cam_data = bpy.data.cameras.new("BF_Camera")
    cam_data.lens = 34.0
    cam = bpy.data.objects.new("BF_Camera", cam_data)
    cam.location = (1.0, -14.5, 3.1)
    target = bpy.data.objects.new("BF_Target", None)
    target.location = (0.9, 0.0, 3.25)
    bpy.context.collection.objects.link(cam)
    bpy.context.collection.objects.link(target)
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    bpy.context.scene.camera = cam


def render(path):
    scene = bpy.context.scene
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    scene.render.film_transparent = False
    try:
        scene.render.engine = "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = 32
    except Exception:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 24
        scene.cycles.device = "CPU"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.3
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    out_path = os.path.abspath(extra[0]) if extra else DEFAULT_OUT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built = modules.build_all()
    materials = {}
    build_scene(built, materials)
    add_lights_world()
    add_camera()
    render(out_path)
    print(f"LT_BF_PREVIEW_OK {out_path}")


if __name__ == "__main__":
    main()
