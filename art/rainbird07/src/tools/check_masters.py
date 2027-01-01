"""Reopen the submitted Blender files, validate local dependencies and inventory."""
from pathlib import Path
import bpy,sys,json
root=Path(sys.argv[sys.argv.index('--')+1]).resolve()
out={}
for f in [root/'Rainbird07.blend',*sorted((root/'masters').glob('*.blend'))]:
    bpy.ops.wm.open_mainfile(filepath=str(f),load_ui=False)
    s=bpy.context.scene
    assert not list(bpy.data.libraries)
    missing=[p for p in bpy.utils.blend_paths(absolute=True,packed=False) if p and not Path(p).exists()]
    if missing:print('Unresolved',f,missing)
    assert not missing
    out[f.name]={'meshObjects':sum(o.type=='MESH' for o in s.objects),'materials':len(bpy.data.materials),'bones':{o.name:len(o.data.bones) for o in s.objects if o.type=='ARMATURE'},'actions':[a.name for a in bpy.data.actions],'linkedLibraries':len(bpy.data.libraries),'missing':missing}
    assert out[f.name]['meshObjects']>0
    if f.stem=='Rainbird07':assert s.camera and s.objects.get('Hull') and s.objects.get('Eagle')
    if f.stem=='cabin':assert sum(o.name.startswith('Station_') for o in s.objects)==70
    if f.stem=='sherman':assert sum(o.name.startswith('Link') for o in s.objects)==168
    if f.stem=='oasis':assert len([o for o in s.objects if o.parent is None])==14
    if f.stem=='opposition':assert len([o for o in s.objects if o.parent is None])==5
assert len(out)==9
print(json.dumps(out,indent=2,ensure_ascii=False))
if 'save' in sys.argv:(root/'audit'/'masters.json').write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding='utf-8')
