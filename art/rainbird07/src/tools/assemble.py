import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
path=Path(__file__).resolve().parents[1]
dst=path/'build'/'masters'
dst.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene;s.name='OPPOSITION   /   09'
s.unit_settings.system='METRIC';s.world=bpy.data.worlds.new('Night');s.world.color=(.15,.18,.22)
for name,src in [('01   Patrol','crew/infantry'),('02   Tank','armor/enemy'),('03   Fighter','arsenal/plane')]:
    g=bpy.data.collections.new(name);s.collection.children.link(g)
    with bpy.data.libraries.load(str(path/(src+'.blend'))) as (i,o):o.objects=i.objects
    groups={}
    for ob in o.objects:
        if not ob or ob.type in ('LIGHT','CAMERA'):continue
        u=ob
        while u.parent:u=u.parent
        if u.name not in groups:
            cl=bpy.data.collections.new('Unit • '+u.name)
            groups[u.name]=cl;g.children.link(cl)
            cl.asset_mark();cl.asset_data.tags.new('LetsTank');cl.instance_offset=u.location
        groups[u.name].objects.link(ob)
    print(name,list(groups))
s.render.engine='CYCLES';s.cycles.use_denoising=False
for ar in bpy.context.screen.areas:
    if ar.type=='VIEW_3D':
        a=ar.spaces.active;a.overlay.show_overlays=False;a.shading.color_type='MATERIAL';a.shading.show_cavity=True;a.shading.cavity_type='BOTH';a.region_3d.view_location=(0,1.26,1.22);a.region_3d.view_distance=17.4
        a.region_3d.view_rotation=Vector((-4,16,-9)).to_track_quat('-Z','Y');a.region_3d.view_perspective='ORTHO'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dst/'opposition.blend'),compress=True)
