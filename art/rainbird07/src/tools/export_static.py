"""Rainbird 07 | rigid parts, Blender 4.3.2, NumPy supplied by Blender.
blender -b -t 2 --python-exit-code 1 -P export_static.py -- masters candidates [pack ...]
Keep mounts.json next to this script. Exported GLBs are preview candidates.
This only bakes linear base colours. Cycles lighting, noise, clearcoat and emission
strength stay in the .blend. All module variants share their installation points.
"""
from pathlib import Path
import bpy, json, math, struct, sys
from mathutils import Matrix,Vector,Quaternion
import numpy as np
HERE=Path(__file__).resolve().parent
MOUNTS=json.loads((HERE/'mounts.json').read_text('utf-8'))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
src=Path(args[0]) if args else Path('masters')
dst=Path(args[1]) if len(args)>1 else Path('candidates')
dst.mkdir(exist_ok=True,parents=True)
axis=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
def make_trs(m):
    loc,q,scale=m.decompose()
    return dict(translation=list(loc),rotation=[q.x,q.y,q.z,q.w],scale=list(scale))
def mat(n):
    x,y,z,w=n.get('rotation',(0,0,0,1))
    return Matrix.LocRotScale(Vector(n.get('translation',(0,0,0))),Quaternion((w,x,y,z)),Vector(n.get('scale',(1,1,1))))
def vec(source,attr,size,typ=np.float32):
    out=np.empty(len(source)*size,dtype=typ)
    source.foreach_get(attr,out)
    return out.reshape(-1,size)
def geometry(ob,rel):
    me=ob.to_mesh() if ob.type!='MESH' else ob.data
    me.calc_loop_triangles()
    tri=vec(me.loop_triangles,'loops',3,np.int32)
    vertex=vec(me.loops,'vertex_index',1,np.int32).ravel()
    nor=vec(me.corner_normals,'vector',3)
    uvw=np.array(rel.to_3x3(),dtype=np.float64)
    co=vec(me.vertices,'co',3)@uvw.T+np.array(rel.translation)
    if np.linalg.det(uvw)<0:tri=tri[:,[0,2,1]]
    nor=nor@np.linalg.inv(uvw)
    norm=np.linalg.norm(nor,axis=1)
    nor/=np.maximum(norm[:,None],1e-10)
    if len(tri):
        # Reject collapsed fillets, replace invalid custom corner normals if present.
        points=co[vertex[tri]]
        crossed=np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
        mag=np.linalg.norm(crossed,axis=1)
        good=mag>1e-14
        if np.any(norm<1e-9):
            for j in range(3):
                ii=(norm[tri[:,j]]<1e-9)&good
                nor[tri[ii,j]]=crossed[ii]/mag[ii,None]
        tri=tri[good]
    if not len(tri):return None
    assert len(me.materials)>0,ob.name
    colors=np.array([list(slot.material.diffuse_color) for slot in ob.material_slots])
    col=colors[vec(me.polygons,'material_index',1,np.int32).ravel().repeat(vec(me.polygons,'loop_total',1,np.int32).ravel())]
    col[:,3]=1
    return np.column_stack([co[vertex],nor,col]),tri
def assemble(obs,root,dg):
    offset=0; arrays=[];indices=[]
    inv=axis@root.matrix_world.inverted()
    for o in obs:
        ob=o.evaluated_get(dg)
        rel=inv@ob.matrix_world if o!=root else axis
        tup=geometry(ob,rel)
        if ob.type!="MESH":ob.to_mesh_clear()
        if tup is None:continue
        ar,tr=tup
        arrays.append(ar);indices.append(tr+offset);offset+=len(ar)
    assert arrays,root.name
    rows=np.concatenate(arrays)
    ix=np.concatenate(indices).ravel()
    # Stable weld with splits at hard normals and colour seams.
    key=np.rint(rows*np.array([1e7]*3+[1e5]*3+[65535]*4)).astype(np.int32)
    used=np.unique(ix)
    _,first,rev=np.unique(np.ascontiguousarray(key[used]).view('V40').ravel(),return_index=True,return_inverse=True)
    idx=np.empty(len(rows),dtype=np.int32);idx[used]=rev.ravel()
    pos=rows[used[first]]
    ids=idx[ix].reshape(-1,3)
    ids=ids[(ids[:,0]!=ids[:,1]) & (ids[:,0]!=ids[:,2]) & (ids[:,1]!=ids[:,2])]
    # The importer reads float32. Test the final, quantized positions, too.
    qp=pos[:,:3].astype('<f4')[ids]
    cross=np.cross(qp[:,1]-qp[:,0],qp[:,2]-qp[:,0])
    ids=ids[np.linalg.norm(cross,axis=1)>=1e-14]
    assert len(ids)>0 and np.allclose(np.linalg.norm(pos[:,3:6],axis=1),1,atol=3e-4),root.name
    return pos,ids
def chunks(rows,ids):
    # Do not emit 0xffff, glTF's 16-bit primitive restart marker.
    if len(rows)<=65535:
        yield rows,ids.ravel()
        return
    for block in np.array_split(ids,2):
        unique,new=np.unique(block.ravel(),return_inverse=True)
        yield from chunks(rows[unique],new.reshape(-1,3))
class Pack:
    def __init__(self,k,nodes,roots):
        self.bin=bytearray()
        self.doc=dict(asset={'version':'2.0','generator':'Rainbird • rigid parts'},scene=0,scenes=[dict(name=k,nodes=roots)],nodes=nodes,
            materials=[dict(name='Rainbird | vertex enamel',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=.31,roughnessFactor=.362))],
            bufferViews=[],accessors=[],meshes=[])
    def attr(self,data,key):
        integer=key in ('COLOR_0','indices')
        A=np.ascontiguousarray(data,dtype='<u2' if integer else '<f4')
        assert np.isfinite(A).all() and len(A)>0
        while len(self.bin)%4:self.bin.append(0)
        v=dict(buffer=0,byteOffset=len(self.bin),byteLength=A.nbytes,target=34963 if key=='indices' else 34962)
        self.bin.extend(A.tobytes())
        self.doc['bufferViews'].append(v)
        a=dict(bufferView=len(self.doc['bufferViews'])-1,componentType=5123 if integer else 5126,type='SCALAR' if A.ndim==1 else 'VEC'+str(A.shape[1]),count=len(A))
        if key=='COLOR_0':a['normalized']=True
        if key=='POSITION':a.update(min=A.min(0).tolist(),max=A.max(0).tolist())
        self.doc['accessors'].append(a)
        return len(self.doc['accessors'])-1
    def mesh(self,name,rows,ids):
        assert ids.min()>=0 and ids.max()<min(len(rows),65535)
        attrs={k:self.attr(v,k) for k,v in [('POSITION',rows[:,:3]),('NORMAL',rows[:,3:6]),('COLOR_0',np.rint(np.clip(rows[:,6:],0,1)*65535))]}
        prim=dict(attributes=attrs,indices=self.attr(ids,'indices'),mode=4,material=0)
        self.doc['meshes'].append(dict(name=name,primitives=[prim]))
        return len(self.doc['meshes'])-1
    def save(self,path):
        while len(self.bin)%4:self.bin.append(0)
        self.doc['buffers']=[{'byteLength':len(self.bin)}]
        h=json.dumps(self.doc,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode('utf-8')
        h+=b' '*(-len(h)%4)
        assert len(h)<=8*2**20 and len(self.bin)<=64*2**20
        raw=struct.pack('<4sIII4s',b'glTF',2,len(h)+len(self.bin)+28,len(h),b'JSON')+h+struct.pack('<I4s',len(self.bin),b'BIN\0')+self.bin
        path.write_bytes(raw)
        print('GLB',path,len(raw),len(self.doc['nodes']),len(self.doc['meshes']),flush=True)
def bake(k):
    print('Building',k,flush=True)
    bpy.ops.wm.open_mainfile(filepath=str((src/(k+'.blend')).resolve()))
    scene=bpy.context.scene;obs=scene.objects
    for o in obs:
        if o.hide_get():o.hide_set(False)
        if o.hide_viewport:o.hide_viewport=False
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    m=MOUNTS.get(k,dict(nodes=[],roots=[]))
    defs=m['nodes']
    nodes=[{i:j for i,j in q.items() if i!='mesh'} for q in defs]
    roots=list(m['roots'])
    lookup={q['name']:j for j,q in enumerate(nodes)}
    if k in ('items','oasis'):
        for ob in obs:
            if ob.type!='EMPTY' or ob.name in lookup:continue
            if k=='oasis' and ob.parent and ob.name.startswith(('Transit','Cell')):continue
            ent={'name':ob.name,**make_trs(axis@ob.matrix_local@axis.inverted())}
            lookup[ob.name]=len(nodes);nodes.append(ent)
        for j,q in enumerate(nodes):
            if j<len(defs):continue
            ob=obs[q['name']]
            if ob.parent:nodes[lookup[ob.parent.name]].setdefault('children',[]).append(j)
            else:roots.append(j)
    for j,q in enumerate(nodes):
        ob=obs[q['name']]
        x=axis@ob.matrix_local@axis.inverted()
        if k=='oasis' and j<len(defs):x.translation=mat(q).translation
        err=max(abs(v) for row in x-mat(q) for v in row)
        assert err<2e-5,(ob.name,err)
        par=[v['name'] for v in nodes if j in v.get('children',[])]
        assert par==([ob.parent.name] if ob.parent else []),(ob.name,par)
    # Keep the game's original eight scenery roots. Put new assets on two
    # separate display rows, with all origins still on the ground.
    if k=='oasis':
        for name,x,z in [('gate',-6,8),('wire',0,8),('paper',3.4,8),('palm',7,8),('truck',-4.4,14),('flak',3.1,14)]:
            nodes[lookup[name]]['translation']=[x,0,z]
    groups={name:[] for name in lookup}
    for ob in obs:
        if ob.type in {'LIGHT','CAMERA','EMPTY'}:continue
        assert ob.type in {'MESH','CURVE','FONT'},(k,ob.name,ob.type)
        anchor=ob
        while anchor and anchor.name not in groups:anchor=anchor.parent
        assert anchor,(k,ob.name)
        groups[anchor.name].append(ob)
    pack=Pack(k,nodes,roots)
    primary={};second=[]
    for name,parts in groups.items():
        j=lookup[name];q=nodes[j]
        if not parts:
            assert (j>=len(defs) or 'mesh' not in defs[j]) and q.get('children'),name
            continue
        ref=defs[j].get('mesh') if j<len(defs) else None
        ref=ref if ref is not None else ('new',j)
        if ref in primary:
            prev=primary[ref]
            assert len(parts)==1 and obs[prev].data==parts[0].data and name.startswith('Link')
            q['mesh']=nodes[lookup[prev]]['mesh']
            continue
        primary[ref]=name
        rows,tris=assemble(parts,obs[name],dg)
        for t,(a,b) in enumerate(chunks(rows,tris)):
            if not t:
                q['mesh']=pack.mesh(name,a,b)
                if isinstance(ref,int):assert q['mesh']==ref
            else:second.append((q,t,a,b))
    for q,t,a,b in second:
        # A plain name prevents Unity's prefix lookups from reading a chunk as a station or tread.
        name='Submesh_%03d'%len(nodes)
        q.setdefault('children',[]).append(len(nodes))
        nodes.append(dict(name=name,mesh=pack.mesh(name,a,b)))
    pack.save(dst/(k+'.glb'))
for k in args[2:] or ('sherman','cabin','guns','items','oasis','opposition'):bake(k)
