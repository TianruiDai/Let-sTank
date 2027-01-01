"""Blender entry point: export the Bellfoundry module and building libraries as FBX + manifest.

Run from the repository root:
    blender -b -P art/bellfoundry/build_blender.py -- [models_dir] [manifest_path] [--buildings-only]

Only Blender's own Python API is imported at module scope besides the pure
Python generators in this folder (meshkit/modules/specs), so the same geometry
is unit tested outside Blender.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402

import buildings  # noqa: E402
import modules  # noqa: E402
import specs  # noqa: E402

DEFAULT_MODELS = os.path.join(ROOT, "Unity", "Assets", "LetsTank", "Art", "Bellfoundry", "Models")
DEFAULT_MANIFEST = os.path.join(ROOT, "Unity", "Assets", "LetsTank", "Art", "Bellfoundry",
                                "Settings", "BellfoundryArtManifest.json")
SLOT_COLORS = {
    "brick": (0.51, 0.30, 0.25, 1.0),
    "stone": (0.49, 0.50, 0.52, 1.0),
    "wood": (0.29, 0.20, 0.16, 1.0),
    "metal": (0.27, 0.32, 0.36, 1.0),
    "glass_warm": (1.0, 0.86, 0.62, 1.0),
    "glass_cold": (0.86, 0.92, 1.0, 1.0),
    "glass_dark": (0.08, 0.10, 0.14, 1.0),
    "signage": (0.85, 0.79, 0.69, 1.0),
}


def parse_args():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    buildings_only = "--buildings-only" in extra
    extra = [arg for arg in extra if arg != "--buildings-only"]
    models_dir = extra[0] if len(extra) > 0 else DEFAULT_MODELS
    manifest = extra[1] if len(extra) > 1 else DEFAULT_MANIFEST
    return os.path.abspath(models_dir), os.path.abspath(manifest), buildings_only


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def slot_material(slot, cache):
    name = f"BF_{slot}"
    mat = cache.get(slot)
    if mat is None:
        mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        color = SLOT_COLORS.get(slot, (0.6, 0.6, 0.6, 1.0))
        mat.diffuse_color = color
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf is not None:
            bsdf.inputs["Base Color"].default_value = color
        cache[slot] = mat
    return mat


def mesh_object(name, mesh, material_cache):
    faces = [list(f[0]) for f in mesh.faces]
    data = bpy.data.meshes.new(name)
    data.from_pydata([list(v) for v in mesh.verts], [], faces)
    data.update()
    uv_layer = data.uv_layers.new(name="UVMap")
    slot_index = {slot: i for i, slot in enumerate(mesh.slots)}
    for i, slot in enumerate(mesh.slots):
        data.materials.append(slot_material(slot, material_cache))
    loop = 0
    for poly, (_, slot, uvs) in zip(data.polygons, mesh.faces):
        poly.material_index = slot_index[slot]
        poly.use_smooth = False
        for uv in uvs:
            uv_layer.data[loop].uv = (float(uv[0]), float(uv[1]))
            loop += 1
    data.validate()
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def export_fbx(objects, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.fbx(
        filepath=filepath,
        use_selection=True,
        global_scale=1.0,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        use_space_transform=True,
        bake_space_transform=True,
        object_types={"MESH"},
        use_mesh_modifiers=True,
        mesh_smooth_type="FACE",
        use_tspace=True,
        use_triangles=len(objects) > 1,  # planar end caps on building pipes and spires
        use_custom_props=False,
        path_mode="STRIP",
        embed_textures=False,
        axis_forward="-Z",
        axis_up="Y",
    )


def main():
    models_dir, manifest_path, buildings_only = parse_args()
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(os.path.dirname(manifest_path), exist_ok=True)
    reset_scene()
    built = modules.build_all()
    report = modules.build_report(built)
    if buildings_only and os.path.isfile(manifest_path):
        with open(manifest_path, encoding="utf-8") as handle:
            report = json.load(handle)
    city = buildings.build_all()
    report.update(buildings.build_report(city))
    errors = specs.validate_module_report(report) + specs.validate_building_report(report)
    if errors:
        for error in errors:
            print("LT_BF_BUILD_ERROR", error)
        raise SystemExit(1)
    material_cache = {}
    for name in (() if buildings_only else specs.MODULE_SPECS):
        mesh = built[name]
        obj = mesh_object(name, mesh, material_cache)
        export_fbx([obj], os.path.join(models_dir, f"{name}.fbx"))
        print(f"LT_BF_EXPORTED {name} tris={mesh.tris()} bounds={mesh.report(name)['bounds']}")
        bpy.data.objects.remove(obj, do_unlink=True)
    building_dir = os.path.join(models_dir, "Buildings")
    os.makedirs(building_dir, exist_ok=True)
    for name, building in city.items():
        children = [mesh_object(label, mesh, material_cache)
                    for label, mesh in zip(buildings.model_lod_names(name), building.lods)]
        export_fbx(children, os.path.join(building_dir, name + ".fbx"))
        print(f"LT_BF_EXPORTED {name} tris={[mesh.tris() for mesh in building.lods]}")
        for child in children:
            bpy.data.objects.remove(child, do_unlink=True)
    with open(manifest_path, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, indent=2, ensure_ascii=True)
        handle.write("\n")
    print(f"LT_BF_BUILD_OK modules={len(report['modules'])} buildings={len(city)} manifest={manifest_path}")


if __name__ == "__main__":
    main()
