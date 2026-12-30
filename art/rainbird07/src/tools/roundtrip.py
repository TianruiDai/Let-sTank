"""Optional Blender smoke test. Run with -P roundtrip.py -- candidates"""
from pathlib import Path
import json, struct, sys, bpy
from mathutils import Matrix,Quaternion,Vector
folder=Path(sys.argv[sys.argv.index('--')+1])
basis=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
for k in ('sherman','cabin','guns','items','oasis','opposition'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path=(folder/(k+'.glb')).resolve()
    with path.open('rb') as f:
        f.seek(12);ln=struct.unpack('<II',f.read(8))[0];doc=json.loads(f.read(ln))
    bpy.ops.import_scene.gltf(filepath=str(path),merge_vertices=False)
    obs=bpy.context.scene.objects;bpy.context.view_layer.update()
    err=0;tris=0
    for n in doc['nodes']:
        ob=obs[n['name']]
        x,y,z,w=n.get('rotation',(0,0,0,1))
        m=Matrix.LocRotScale(Vector(n.get('translation',(0,0,0))),Quaternion((w,x,y,z)),Vector(n.get('scale',(1,1,1))))
        err=max(err,max(abs(f) for row in ob.matrix_local-basis.inverted()@m@basis for f in row))
        if 'mesh' in n:
            assert ob.type=='MESH' and ob.data.color_attributes,n['name']
            mesh=doc['meshes'][n['mesh']]
            idx=mesh['primitives'][0]['indices']
            assert len(ob.data.loop_triangles)*3==doc['accessors'][idx]['count']
            tris+=len(ob.data.loop_triangles)
    assert err<2e-5
    print('ROUNDTRIP',k,len(doc['nodes']),tris,err,flush=True)
