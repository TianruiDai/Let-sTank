"""Editable copies with packed artwork, NLA actions and PMX joint IDs."""
from pathlib import Path
import bpy
import sys
import json
import struct
from mathutils import Vector,Quaternion
from math import radians

root=Path(__file__).resolve().parents[1]
for_hands='--hands' in sys.argv
key=next((a for a in sys.argv if a in ['ceobe','tide','kokoro','miyabi']),'player')
title,credit={'ceobe':('小刻 · Sugar Rush','Ceobe'),'tide':('小刻 · Champagne Tide','tide'),'miyabi':('星见雅','miyabi'),'kokoro':('心','kokoro'),'player':('祀','PMX')}[key]
asset=('hands' if key=='player' else key+'Hands') if for_hands else key
source=root/('local' if for_hands else 'generated')/(asset+'.glb')
out=root/'local'/(asset+'.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=20
scene.frame_start=0
scene.frame_end=140 if for_hands else 60
scene.name=title+' · '+('第一人称双手' if for_hands else '雨燕号车组')
scene.view_settings.view_transform='Standard'
scene.unit_settings.system='METRIC'
bpy.ops.import_scene.gltf(filepath=str(source),bone_heuristic='BLENDER',import_pack_images=True)
with (root/'generated'/(key+'.glb')).open('rb') as f:
    f.seek(12)
    count=struct.unpack('<I',f.read(4))[0]
    f.seek(20)
    g=json.loads(f.read(count))
labels={n['name']:n.get('extras',{}).get('label','') for n in g['nodes']}
for ob in scene.objects:
    if ob.type=='ARMATURE':
        ob.data.display_type='STICK'
        ob.show_in_front=False
        for bone in ob.data.bones:
            if bone.name in labels:bone['PMX']=labels[bone.name]
    ob.select_set(False)
for act in bpy.data.actions:act.use_fake_user=True
notes=bpy.data.texts.new('角色说明与署名.txt')
notes.write('仅供本地验收。角色文件内保留原始骨骼编号，选中骨骼查看其 PMX 自定义属性。\n')
notes.write('双手的动作每隔 10 帧一组。\n' if for_hands else '在非线性动画编辑器中切换动作，面部形态键与身体姿态使用同名轨道。\n')
notes.write((root/('local/Readme-'+credit+'.txt')).read_text(encoding='utf-8-sig'))
if for_hands:
    # Place both independently controlled wrist sockets side by side.
    for side,suffix in [(-1,'L'),(1,'R')]:
        hand=bpy.data.objects['Gauntlet_'+suffix]
        arm=bpy.data.objects['Sleeve_'+suffix]
        hand.location=(.146*side,.08,0)
        arm.location=(.146*side,.013,-.01)
scene.frame_set(0 if for_hands else 21)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.overlay.show_overlays=False
        view.shading.type='SOLID'
        view.shading.color_type='TEXTURE'
        view.shading.light='STUDIO'
        view.region_3d.view_perspective='ORTHO'
        view.region_3d.view_rotation=Quaternion((1,0,0),radians(32 if for_hands else 90))
        view.region_3d.view_location=Vector((0,0,0 if for_hands else .98))
        view.region_3d.view_distance=1.03 if for_hands else 3.08
for i,n in enumerate(['放松','半握','张开','指向','推掌','托弹','抓握','手枪','扳机','长枪','长枪扳机','托枪','操纵杆','机枪','按压'] if for_hands else []):
    scene.timeline_markers.new(n,frame=i*10)
bpy.ops.file.pack_all()
print('RIG',[(arm.name,len(arm.bones)) for arm in bpy.data.armatures])
print('ACTIONS',len(bpy.data.actions),list(bpy.data.actions.keys())[:16])
print('IMAGES',[(im.name,im.packed_file is not None) for im in bpy.data.images])
assert len(bpy.data.armatures) and len(bpy.data.actions)>=(2 if for_hands else 7)
assert for_hands or sum(len(a.bones) for a in bpy.data.armatures)>=len(g['skins'][0]['joints'])
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
