"""Read-only validator of the static glTF candidate profile for Let's Tank.
python verify_static.py candidates [pack ...] > static-validation.json
Requires NumPy. Use mounts.json shipped next to this file.
"""
import json,struct,sys
from pathlib import Path
import numpy as np
base=json.loads((Path(__file__).resolve().parent/'mounts.json').read_text('utf-8'))
src=Path(sys.argv[1]) if len(sys.argv)>1 else Path('candidates')
def validate(pack):
    path=src/(pack+'.glb')
    raw=path.read_bytes()
    magic,version,ln,j,key=struct.unpack_from('<4sIII4s',raw,0)
    assert (magic,version,ln,key)==(b'glTF',2,len(raw),b'JSON') and j<=8*2**20 and j%4==0
    obj=json.loads(raw[20:20+j])
    b,key=struct.unpack_from('<I4s',raw,20+j)
    data=raw[28+j:]
    assert b==len(data)<=64*2**20 and key==b'BIN\0' and b%4==0
    assert obj['buffers']==[{'byteLength':b}]
    assert not any(k in obj for k in ['extensionsRequired','images','cameras','skins'])
    def read(aid,t,ctype,norm=False):
        a=obj['accessors'][aid]
        assert a['componentType']==ctype and a['type']==t and not a.get('sparse') and bool(a.get('normalized',False))==norm
        v=obj['bufferViews'][a['bufferView']];d={5123:'<u2',5126:'<f4'}[ctype]
        rows=a['count'];cols={'VEC3':3,'VEC4':4,'SCALAR':1}[t]
        length=rows*cols*np.dtype(d).itemsize
        assert rows>0 and v['buffer']==0 and v['byteOffset']%4==0 and not a.get('byteOffset') and not v.get('byteStride')
        assert v['byteLength']==length and v['byteOffset']+length<=b
        array=np.frombuffer(data,dtype=d,count=rows*cols,offset=v['byteOffset']).reshape(-1,cols)
        assert np.isfinite(array).all()
        if t=='VEC3' and 'min' in a:
            assert np.array_equal(array.min(0),a['min']) and np.array_equal(array.max(0),a['max'])
        return array
    tri=[];nvert=[];peak=0;err=0;usedcolors=set();degenerate=0
    for m in obj['meshes']:
        p,=m['primitives']
        assert p['mode']==4 and 0<=p['material']<len(obj['materials'])
        a=p['attributes']
        assert set(a)=={'POSITION','NORMAL','COLOR_0'}
        pos=read(a['POSITION'],'VEC3',5126)
        normal=read(a['NORMAL'],'VEC3',5126)
        color=read(a['COLOR_0'],'VEC4',5123,True)
        ind=read(p['indices'],'SCALAR',5123).reshape(-1,3)
        assert np.all(color[:,3]==65535)
        assert len(color)==len(normal)==len(pos) and 0<=ind.min()<=ind.max()<len(pos)<=65535
        assert 'min' in obj['accessors'][a['POSITION']]
        peak=max(peak,int(ind.max()));err=max(err,float(np.max(abs(np.linalg.norm(normal,axis=1)-1))))
        assert err<1.e-4
        q=pos[ind];cr=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
        degenerate+=int(np.sum(np.linalg.norm(cr,axis=1)<1e-14))
        usedcolors.update(np.unique(color.copy().view('uint64')).tolist())
        tri.append(len(ind));nvert.append(len(pos))
    assert len(usedcolors)>4 and degenerate==0
    nodes=obj['nodes'];roots=obj['scenes'][0]['nodes'];visited=set();visible=0
    def visit(i):
        nonlocal visible
        assert i not in visited and 0<=i<len(nodes)
        visited.add(i)
        n=nodes[i]
        assert not any(k in n for k in ('matrix','camera','skin'))
        assert abs(np.linalg.norm(n.get('rotation',[0,0,0,1]))-1)<1e-5
        if 'mesh' in n:visible+=tri[n['mesh']]
        for child in n.get('children',[]):visit(child)
    for i in roots:visit(i)
    assert len(visited)==len(nodes)
    reference=base.get(pack,{'nodes':[],'roots':[]})
    N=len(reference['nodes'])
    for i,old in enumerate(reference['nodes']):
        n=nodes[i]
        for tag in ('translation','rotation','scale','mesh','name'):
            assert n.get(tag)==old.get(tag),(pack,tag,n['name'])
        assert [j for j in n.get('children',[]) if j<N]==old.get('children',[])
    assert [i for i in roots if i<N]==reference['roots']
    if pack=='sherman':
        belts=[n['mesh'] for n in nodes if n['name'].startswith('Link')]
        assert len(belts)==168 and len(set(belts))==1
    if pack=='items':assert {nodes[i]['name'] for i in roots}=={'canA','canB','HE','AP','wrench','knife'}
    if pack=='oasis':assert len(roots)==14 and {'Pivot','Flak_Yaw','Flak_Pitch','Lookout Azimuth'}<={n['name'] for n in nodes}
    return dict(status='PASS',bytes=len(raw),roots=len(roots),nodes=len(nodes),originalNodesChecked=N,meshes=len(tri),primitivesPerMesh=1,trianglesUnique=sum(tri),trianglesAllVariants=visible,degenerateTriangles=degenerate,uniqueTints=len(usedcolors),peakIndex=peak,vertices=sum(nvert),maxNormalError=err,indexType='UNSIGNED_SHORT',colorType='UNSIGNED_SHORT normalized RGBA')
if __name__=='__main__':
    print(json.dumps({k:validate(k) for k in sys.argv[2:] or ('sherman','cabin','guns','items','oasis','opposition')},indent=2))
