"""Prepare the field hulls for Unity's restricted stock GLB reader.
Reuse the existing pivot hierarchy, other units, animations and stock art fallback.
"""
from pathlib import Path
import struct, json, gzip
from field_armor import read, save, repo, target
out=repo/'art/runtime/frontline'

def convert(name,variant):
    j,b=read(name)
    original=bytearray(b)
    data=gzip.open(target/variant, 'rb').read()
    meta_size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+meta_size]);bin_data=data[28+meta_size:]
    meshes={n['name']:n['mesh'] for n in j['nodes'] if 'mesh' in n}
    seen=set()
    def copy(i,narrow=False):
        rec=doc['accessors'][i].copy()
        view=doc['bufferViews'][rec['bufferView']].copy()
        start=view.get('byteOffset',0)
        chunk=bin_data[start:start+view['byteLength']]
        if rec['componentType']==5125:
            idx=struct.unpack('<%dI'%rec['count'],chunk)
            assert max(idx)<65536
            chunk=struct.pack('<%dH'%rec['count'],*idx)
            rec['componentType']=5123
        if narrow:
            assert rec['componentType']==5126 and rec['type']=='VEC3'
            chunk=b''.join(struct.pack('<fff',x*.65,y*.65,z) for x,y,z in struct.iter_unpack('<fff',chunk))
            for k in ['min','max']:
                if k in rec:rec[k]=[v*.65 if a!=2 else v for a,v in enumerate(rec[k])]
        view.update(byteLength=len(chunk),byteOffset=len(original))
        original.extend(chunk);original.extend(bytes(-len(original)%4))
        rec['bufferView']=len(j['bufferViews']);j['bufferViews'].append(view)
        j['accessors'].append(rec)
        return len(j['accessors'])-1
    for n in doc['nodes']:
        key=n['name'];slot=meshes[key]
        if slot in seen:continue
        seen.add(slot)
        pr=doc['meshes'][n['mesh']]['primitives'][0]
        dest=j['meshes'][slot]['primitives'][0]
        dest['attributes']={k:copy(i,k=='POSITION' and key in ('Cannon','LongGun')) for k,i in pr['attributes'].items()}
        dest['indices']=copy(pr['indices'])
    # Compact only the unreferenced geometry. These two packs use rigid nodes.
    assert 'animations' not in j and 'skins' not in j
    acc=j['accessors'];views=j['bufferViews'];result=bytearray()
    j['accessors']=[];j['bufferViews']=[]
    def add(i):
        r=acc[i].copy();v=views[r['bufferView']].copy()
        a=v.get('byteOffset',0)
        v['byteOffset']=len(result);result.extend(original[a:a+v['byteLength']])
        result.extend(bytes(-len(result)%4))
        r['bufferView']=len(j['bufferViews']);j['bufferViews'].append(v)
        j['accessors'].append(r)
        return len(j['accessors'])-1
    for m in j['meshes']:
        for pr in m['primitives']:
            pr['attributes']={k:add(v) for k,v in pr['attributes'].items()}
            if 'indices' in pr:pr['indices']=add(pr['indices'])
    assert all(r['componentType'] in (5121,5123,5126) for r in j['accessors'])
    out.mkdir(exist_ok=True);save(out/(name+'.glb.gz'),j,result)

if __name__=='__main__':
    convert('sherman','FieldTank.glb.gz')
    convert('opposition','FieldEnemy.glb.gz')
