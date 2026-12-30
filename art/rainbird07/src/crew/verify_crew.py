"""Validate Unity's GLB subset. python verify_crew.py [output_dir] [stock_dir].
Requires NumPy. Optional stock_dir compares attachment pivots, hierarchy,
inverse bind matrices and motion channels with stock crew.glb and hands.glb.
"""
import json,struct,gzip,sys,re
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent
OUT=Path(sys.argv[1]) if len(sys.argv)>1 else HERE
stock=Path(sys.argv[2]) if len(sys.argv)>2 else None
class GLB:
    def __init__(self,path):
        data=path.read_bytes()
        gz=path.with_suffix('.glb.gz')
        if gz.exists():assert gzip.decompress(gz.read_bytes())==data
        magic,version,size,jl,jm=struct.unpack_from('<4sIII4s',data)
        assert (magic,version,size,jm)==(b'glTF',2,len(data),b'JSON')
        assert 0<jl<8*2**20 and jl%4==0
        doc=self.doc=json.loads(data[20:20+jl])
        bl,bm=struct.unpack_from('<I4s',data,20+jl)
        assert 0<bl<64*2**20 and bl%4==0 and bm==b'BIN\0' and size==28+jl+bl
        assert not any(k in doc for k in ('extensionsRequired','images')) and len(doc['buffers'])==1
        assert 'uri' not in doc['buffers'][0]
        self.bin=data[28+jl:]
        self.byname={n['name']:n for n in doc['nodes']}
        self.nodes=doc['nodes']
        self.parents={self.nodes[j]['name']:p['name'] for p in self.nodes for j in p.get('children',[])}
        assert len(self.byname)==len(self.nodes)
    def get(self,i):
        a=self.doc['accessors'][i];v=self.doc['bufferViews'][a['bufferView']]
        assert 'sparse' not in a
        dt={5121:'u1',5123:'<u2',5126:'<f4'}[a['componentType']]
        w={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        step=np.dtype(dt).itemsize
        stride=v.get('byteStride',w*step)
        offset=v.get('byteOffset',0)+a.get('byteOffset',0)
        assert v.get('buffer',0)==0 and offset%step==0 and stride>=w*step
        assert (a['count']-1)*stride+w*step+a.get('byteOffset',0)<=v['byteLength']
        x=np.ndarray((a['count'],w),dt,self.bin,offset,(stride,step))
        if a.get('normalized'):x=x/np.iinfo(dt).max
        assert np.isfinite(x).all()
        return x
    def motions(self):
        out={}
        for a in self.doc['animations']:
            assert re.fullmatch('[A-Za-z0-9_]+',a['name'])
            for c in a['channels']:
                target=c['target']
                key=(a['name'],self.nodes[target['node']]['name'],target['path'])
                sample=a['samplers'][c['sampler']]
                t=self.get(sample['input'])[:,0];v=self.get(sample['output'])
                assert sample.get('interpolation','LINEAR') in ('LINEAR','STEP')
                assert np.all(np.diff(t)>0) and len(t)==len(v) and key not in out
                assert v.shape[1]=={'rotation':4,'translation':3,'scale':3}[key[2]]
                if key[2]=='rotation':assert np.max(abs(np.linalg.norm(v,axis=1)-1))<1e-4
                out[key]=(t,v)
        return out
    def scan(self):
        report={'triangles':0,'meshes':0,'maxVertices':0,'clips':[a['name'] for a in self.doc['animations']],'joints':[len(s['joints']) for s in self.doc['skins']]}
        for n in self.nodes:
            assert 'matrix' not in n
            if 'mesh' not in n:continue
            m=self.doc['meshes'][n['mesh']]
            assert len(m['primitives'])==1
            p=m['primitives'][0];att=p['attributes']
            assert p.get('mode',4)==4
            verts=self.get(att['POSITION']);normals=self.get(att['NORMAL'])
            colors=self.get(att['COLOR_0'])
            assert len(verts)==len(normals)==len(colors)
            assert np.min(colors)>=0 and np.max(colors)<=1
            assert np.max(abs(np.linalg.norm(normals,axis=1)-1))<.001
            ind=self.get(p['indices']).ravel()
            assert len(ind)%3==0 and ind.dtype==np.uint16 and max(ind)<len(verts)<=65535
            if 'skin' in n:
                s=self.doc['skins'][n['skin']]
                assert len(s['joints'])==len(self.get(s['inverseBindMatrices']))
                j=self.get(att['JOINTS_0']);w=self.get(att['WEIGHTS_0'])
                assert len(j)==len(w)==len(verts)
                assert np.max(abs(w.sum(axis=1)-1))<1.e-5 and np.max(j)<len(s['joints'])
            report['meshes']+=1;report['triangles']+=len(ind)//3;report['maxVertices']=max(report['maxVertices'],len(verts))
        report['motionChannels']=len(self.motions())
        return report
    def compare(self,src):
        assert set(src.byname)<=set(self.byname)
        err={}
        def qdiff(a,b):return np.minimum(np.linalg.norm(a-b,axis=-1),np.linalg.norm(a+b,axis=-1))
        for nm,n in src.byname.items():
            t=self.byname[nm]
            assert self.parents.get(nm)==src.parents.get(nm)
            delta=max(np.linalg.norm(np.array(n.get('translation',[0]*3))-t.get('translation',[0]*3)),
                np.linalg.norm(np.array(n.get('scale',[1]*3))-t.get('scale',[1]*3)),
                qdiff(np.array(n.get('rotation',[0,0,0,1])),np.array(t.get('rotation',[0,0,0,1]))))
            err[nm]=float(delta)
        print('rest',sorted(err.items(),key=lambda e:-e[1])[:5])
        ibm={}
        for og,ns in zip(src.doc['skins'],self.doc['skins']):
            M0={src.nodes[idx]['name']:m for idx,m in zip(og['joints'],src.get(og['inverseBindMatrices']))}
            M1={self.nodes[idx]['name']:m for idx,m in zip(ns['joints'],self.get(ns['inverseBindMatrices']))}
            assert M0.keys()==M1.keys()
            ibm.update({k:float(abs(M0[k]-M1[k]).max()) for k in M1})
        print('bind',sorted(ibm.items(),key=lambda e:-e[1])[:5])
        a=self.motions();old=src.motions()
        assert set(a)==set(old)
        motion={}
        for key,(t,v) in a.items():
            ot,ov=old[key]
            assert max(abs(float(t[0]-ot[0])),abs(float(t[-1]-ot[-1])))<.0001
            nearest=np.argmin(abs(t[None,:]-ot[:,None]),axis=1)
            mask=abs(t[nearest]-ot)<1e-5
            if not np.any(mask):continue
            if key[2]=='rotation':diff=qdiff(ov[mask],v[nearest[mask]])
            else:diff=np.linalg.norm(ov[mask]-v[nearest[mask]],axis=-1)
            if key[1].startswith('Fingers.') and key[2]=='rotation':continue
            motion[key]=float(diff.max())
        print('motion',sorted(motion.items(),key=lambda e:-e[1])[:4])
        report={'baselineNodesMatched':len(src.byname),'maxTRSError':max(err.values()),'maxBindError':max(ibm.values()),'maxOriginalKeyErrorExceptRetunedFingers':max(motion.values())}
        assert max(err.values())<.0001 and max(ibm.values())<.0001 and max(motion.values())<.001,report
        return report
for name in ['crew','hands']:
    file=GLB(OUT/(name+'.glb'))
    result=file.scan()
    if stock:result.update(file.compare(GLB(stock/(name+'.glb'))))
    print(name,json.dumps(result,ensure_ascii=False))
