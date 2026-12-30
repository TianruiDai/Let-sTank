"""ORBIT / Unity candidate exporter. Blender 4.3+, standard library and bundled NumPy.
Run blender -b -t 2 --python-exit-code 1 -P export_crew.py -- [masters_dir] [output_dir]
The input directory needs crew.blend and hands.blend. Never writes to the game.
"""
from pathlib import Path
import bpy, json, gzip, struct, sys, math, numpy as np
from mathutils import Matrix
HERE=Path(__file__).resolve().parent
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
SRC=Path(args[0]).resolve() if args else HERE
OUT=Path(args[1]).resolve() if len(args)>1 else HERE
OUT.mkdir(exist_ok=True,parents=True)
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
def trs(m):
    p,q,s=m.decompose()
    return {'translation':list(p),'rotation':[q.x,q.y,q.z,q.w],'scale':list(s)}
def local(p):
    return (p.parent.matrix.inverted()@p.matrix) if p.parent else C@p.matrix
def rest(b):
    return (b.parent.matrix_local.inverted()@b.matrix_local) if b.parent else C@b.matrix_local
def attr(values,key,count,dtype=np.float32):
    a=np.empty(len(values)*count,dtype=dtype)
    values.foreach_get(key,a)
    return a.reshape(-1,count)
def arrays(ob,joints=None):
    me=ob.data
    me.calc_loop_triangles()
    idx=attr(me.loop_triangles,'loops',3,np.int32)
    vids=attr(me.loops,'vertex_index',1,np.int32).ravel()
    nrm=attr(me.corner_normals,'vector',3)
    tint=me.color_attributes['OrbTint']
    color=attr(tint.data,'color',4)
    assert tint.domain=='POINT'
    if joints is not None:
        assert len(ob.vertex_groups)==1 and ob.vertex_groups[0].name in joints
        xf=C@ob.matrix_world
    else:
        xf=C
    # Split only discontinuous normals. All painted surfaces are disjoint islands.
    key=np.column_stack([vids,np.rint(nrm*1.e5).astype(np.int32)]).astype(np.int32)
    _,hits,remap=np.unique(key.view('V16').ravel(),return_index=True,return_inverse=True)
    vids=vids[hits]
    tri=remap.reshape(-1)[idx].astype(np.int32)
    p=attr(me.vertices,'co',3)[vids]@np.array(xf.to_3x3()).T+np.array(xf.translation)
    normal=nrm[hits]@np.array(xf.to_3x3().inverted())
    lengths=np.linalg.norm(normal,axis=1)
    assert np.all(lengths>.5), (ob.name,int(sum(lengths<.5)))
    normal/=lengths[:,None]
    attrs={'POSITION':p,'NORMAL':normal,'COLOR_0':np.rint(np.clip(color[vids],0,1)*65535).astype('<u2')}
    if joints is not None:
        jt=np.zeros((len(p),4),dtype=np.uint8)
        jt[:,0]=joints.index(ob.vertex_groups[0].name)
        wt=np.zeros((len(p),4),dtype=np.float32);wt[:,0]=1
        attrs['JOINTS_0']=jt;attrs['WEIGHTS_0']=wt
    return attrs,tri
class Pack:
    def __init__(self,kind):
        self.kind=kind
        self.bin=bytearray()
        self.doc={'asset':{'version':'2.0','generator':'ORBIT rigid shell authoring • Blender'},
                  'scene':0,'scenes':[{'name':kind,'nodes':[]}],
                  'nodes':[],'animations':[],'meshes':[],'skins':[],'bufferViews':[],'accessors':[],
                  'materials':[{'name':'ORBIT • vertex tints','pbrMetallicRoughness':{'metallicFactor':.29,'roughnessFactor':.365}}]}
    def add(self,a,t='VEC3',typ=5126,bounds=False,norm=False,target=None):
        a=np.ascontiguousarray(a,dtype={5126:'<f4',5121:'u1',5123:'<u2'}[typ])
        assert np.isfinite(a).all()
        raw=a.tobytes();idx=len(self.doc['bufferViews'])
        while len(self.bin)%4:self.bin.append(0)
        v={'buffer':0,'byteOffset':len(self.bin),'byteLength':len(raw)}
        if target:v['target']=target
        self.bin.extend(raw)
        self.doc['bufferViews'].append(v)
        item={'bufferView':idx,'componentType':typ,'count':len(a),'type':t}
        if bounds:
            item['min']=np.atleast_1d(a.min(axis=0)).tolist();item['max']=np.atleast_1d(a.max(axis=0)).tolist()
        if norm:item['normalized']=True
        self.doc['accessors'].append(item)
        return len(self.doc['accessors'])-1
    def node(self,name,parent,**kw):
        idx=len(self.doc['nodes']);self.doc['nodes'].append(dict(name=name,**kw))
        if parent is None:self.doc['scenes'][0]['nodes'].append(idx)
        else:self.doc['nodes'][parent].setdefault('children',[]).append(idx)
        return idx
    def arm(self,rig):
        self.rig=rig
        self.armnode=self.node(rig.name,None,**trs(C@rig.matrix_world@C.inverted()))
        self.joints=[];self.nodes={};ibm=[]
        for bo in rig.data.bones:
            parent=self.nodes[bo.parent.name] if bo.parent else self.armnode
            self.nodes[bo.name]=self.node(bo.name,parent,**trs(rest(bo)))
            self.joints.append(bo.name)
            ibm.append(np.array((C@rig.matrix_world@bo.matrix_local).inverted()).T.ravel())
        self.skin=len(self.doc['skins'])
        self.doc['skins'].append({'name':rig.name,'inverseBindMatrices':self.add(ibm,'MAT4'),'joints':list(self.nodes.values())})
    def motion(self,name,step):
        rig=self.rig
        scene=bpy.context.scene
        rig.animation_data.action=bpy.data.actions[name]
        frames=list(range(scene.frame_start,scene.frame_end+1,step))
        times=self.add(np.array(frames)/scene.render.fps,'SCALAR',bounds=True)
        pose=[]
        for f in frames:
            scene.frame_set(f)
            pose.append({p.name:trs(local(p)) for p in rig.pose.bones})
        clip={'name':name,'channels':[],'samplers':[]}
        for joint in self.joints:
            for path in ('translation','rotation','scale'):
                arr=np.array([p[joint][path] for p in pose],dtype=np.float32)
                if path=='rotation':
                    for i in range(1,len(arr)):
                        if np.dot(arr[i-1],arr[i])<0:arr[i]*=-1
                out=self.add(arr,'VEC4' if path=='rotation' else 'VEC3')
                clip['channels'].append({'sampler':len(clip['samplers']),'target':{'node':self.nodes[joint],'path':path}})
                clip['samplers'].append({'input':times,'output':out,'interpolation':'LINEAR'})
        self.doc['animations'].append(clip)
    def mesh(self,name,obs,skin=True):
        pieces=[];count=0
        def emit(pieces,part):
            n=name if part==0 else name+' • '+str(part+1)
            chunks={k:np.concatenate([x[0][k] for x in pieces]) for k in pieces[0][0]}
            raw=np.concatenate([x[1] for x in pieces]).ravel()
            assert raw.max()<65535 and raw.min()>=0
            attributes={}
            for k,a in chunks.items():
                typ={'COLOR_0':5123,'JOINTS_0':5121}.get(k,5126)
                attributes[k]=self.add(a,'VEC'+str(a.shape[1]),typ,k=='POSITION',k=='COLOR_0',34962)
            index=self.add(raw,'SCALAR',5123,target=34963)
            idx=len(self.doc['meshes'])
            self.doc['meshes'].append({'name':n,'primitives':[{'attributes':attributes,'indices':index,'material':0,'mode':4}]})
            if skin:self.node(n,self.armnode,mesh=idx,skin=self.skin)
            else:self.node(n,None,mesh=idx,**trs(C@obs[0].matrix_world@C.inverted()))
            print('GEOMETRY',n,len(chunks['POSITION']),'vertices',len(raw)//3,'triangles')
        part=0
        for o in obs:
            a,tri=arrays(o,self.joints if skin else None)
            n=len(a['POSITION'])
            if count+n>65535:emit(pieces,part);part+=1;pieces=[];count=0
            assert n<65535
            pieces.append((a,tri+count));count+=n
        emit(pieces,part)
    def save(self):
        while len(self.bin)%4:self.bin.append(0)
        self.doc['buffers']=[{'byteLength':len(self.bin)}]
        header=json.dumps(self.doc,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
        header+=b' '*(-len(header)%4)
        assert len(header)<8*2**20 and len(self.bin)<64*2**20
        raw=struct.pack('<4sIII4s',b'glTF',2,len(header)+len(self.bin)+28,len(header),b'JSON')+header+struct.pack('<I4s',len(self.bin),b'BIN\0')+self.bin
        p=OUT/(self.kind+'.glb');p.write_bytes(raw)
        gz=p.with_suffix('.glb.gz');gz.write_bytes(gzip.compress(bytes(raw),compresslevel=7,mtime=0))
        assert gzip.decompress(gz.read_bytes())==p.read_bytes()
for kind in ('crew','hands'):
    bpy.ops.wm.open_mainfile(filepath=str(SRC/(kind+'.blend')))
    O=bpy.data.objects
    meshes=[o for o in O if o.type=='MESH']
    for ob in meshes:ob.hide_viewport=True
    pack=Pack(kind)
    bpy.context.scene.frame_set(0)
    if kind=='crew':
        pack.arm(O['Swift'])
        pack.mesh('Scout • leather, cloth and brass',meshes)
        for name in ('angry','happy','sad','salute','shock','wink'):pack.motion(name,2)
    else:
        for side in ('_L','_R'):
            rig=O['Gauntlet'+side]
            pack.arm(rig)
            glove=[O['Glove'+side]]+[o for o in meshes if o.name.startswith('Digit • ') and o.parent==rig]
            assert len(glove)==16
            pack.mesh('Glove'+side,glove)
            pack.mesh('Strap'+side,[O['Strap'+side]])
            pack.mesh('Sleeve'+side,[O['Sleeve'+side]],False)
            pack.motion(rig.name,5)
    pack.save()
