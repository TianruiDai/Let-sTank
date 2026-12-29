"""Rain Swift | mechanical model shop. Blender 4.3.2.
Run from art/ after node src/forms.mjs. Design units are metres in game space.
Each output node shares the local frame of its corresponding game pivot.
"""
import bpy, bmesh, json, math, sys, base64, random, gzip
from math import sin,cos,pi,tau
import numpy as np
from mathutils import Vector, Matrix
from pathlib import Path
base=Path(__file__).resolve().parents[1]
out=base/'generated'
sys.path.insert(0,str(base/'src'))
A=Matrix.Rotation(pi/2,4,'X')
def xyz(p):return Vector((p[0],-p[2],p[1]))
def rgb(c):
    if isinstance(c,str): c=int(c,16)
    return (c>>16,(c>>8)&255,c&255)
class Part:
    def __init__(self,name):
        self.name=name;self.V=[];self.C=[]
    def tris(self,p,c):
        a=np.asarray(p,dtype=np.float32).reshape(-1,3,3)
        self.V.append(a)
        self.C.append(np.broadcast_to(rgb(c),a.shape).copy() if isinstance(c,(int,str)) else np.asarray(c).reshape(a.shape))
    def solid(self,c,pts,faces):
        p=np.asarray(pts)
        t=[]
        for f in faces:
            for i in range(1,len(f)-1):t.append([f[0],f[i],f[i+1]])
        self.tris(p[t],c)
    def box(self,c,x,y,z,w,h,d,bev=0,rx=0,ry=0,rz=0):
        # A clipped plate profile keeps highlights crisp at game scale.
        a,b=w/2,h/2;r=min(bev,a*.8,b*.8)
        ring=[(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)] if r else [(-a,-b),(a,-b),(a,b),(-a,b)]
        pts=[(u,v,k*d/2) for k in [-1,1] for u,v in ring]
        if rx or ry or rz:
            mat=Matrix.Rotation(rz,3,'Z')@Matrix.Rotation(ry,3,'Y')@Matrix.Rotation(rx,3,'X')
            pts=[mat@Vector(p) for p in pts]
        n=len(ring)
        faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
        faces.extend((j,(j+1)%n,(j+1)%n+n,n+j) for j in range(n))
        self.solid(c,np.array(pts)+[x,y,z],faces)
    def tube(self,c,a,b,r,n=10,r2=None):
        a,b=Vector(a),Vector(b)
        w=(b-a).normalized();u=w.orthogonal().normalized();v=w.cross(u)
        ring=[cos(tau*j/n)*u+sin(tau*j/n)*v for j in range(n)]
        pts=[a+r*p for p in ring]+[b+(r if r2 is None else r2)*p for p in ring]
        self.solid(c,pts,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(j,(j+1)%n,(j+1)%n+n,n+j) for j in range(n)])
    def rim(self,c,at,axis,r,t,n=24,m=6):
        normal=Vector(axis).normalized();x=normal.orthogonal().normalized();y=normal.cross(x)
        pts=[];faces=[]
        for i in range(n):
            u=cos(i*tau/n)*x+sin(i*tau/n)*y
            for j in range(m):
                pts.append(Vector(at)+(r+t*cos(j*tau/m))*u+t*sin(j*tau/m)*normal)
                q=i*m+j;nextI=(i+1)%n*m;nextJ=(j+1)%m
                faces.append([q,nextI+j,nextI+nextJ,i*m+nextJ])
        self.solid(c,pts,faces)
    def strap(self,c,points,r,n=7):
        for a,b in zip(points,points[1:]):self.tube(c,a,b,r,n)
    def gem(self,c,at,size,n=12,h=6):
        ring=[];faces=[]
        for i in range(h+1):
            phi=pi*(i/h-.5)
            for j in range(n):
                a=j*tau/n
                ring.append(np.array(at)+np.array(size)*[cos(a)*cos(phi),sin(a)*cos(phi),sin(phi)])
                k=i*n+j;l=i*n+(j+1)%n
                if i<h:faces.append([k,l,l+n,k+n])
        self.solid(c,ring,faces)
    def star(self,center,axis,r):
        q=Vector(center);n=Vector(axis).normalized();u=Vector((0,1,0));u=(u-n*u.dot(n)).normalized();v=n.cross(u)
        points=[q+r*(.41 if i%2 else 1)*(u*cos(i*pi/5)+v*sin(i*pi/5)) for i in range(10)]
        self.solid('fff8dd',[q,*points],[(0,i+1,(i+1)%10+1) for i in range(10)])
        self.rim('fff8dd',center,axis,r*1.145,r*.042,36,5)
    def mesh(self,mat,finish):
        v,c=np.concatenate(self.V),np.concatenate(self.C).astype(np.float64)
        # Weld seams in Blender, leave independent corner colours across paint breaks.
        v=np.round(v,6)
        norm=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
        mag=np.linalg.norm(norm,axis=1);keep=mag>1e-10
        v,c=v[keep],c[keep]
        up=norm[keep,1]/mag[keep]
        centers=v.mean(axis=1)
        # Sun bleaching, warm dust on low edges and restrained baked occlusion.
        if finish:
            o=np.clip((.66-centers[:,1])/.66,0,1) if self.name in ('Hull','SuspensionR','SuspensionL','house','crate','drum') else 0
            f=.955+.061*up
            c*=f[:,None,None]
            if isinstance(o,np.ndarray):
                weight=(o**2*.21)[:,None,None]
                c=(1-weight)*c+weight*np.array([171,131,82])
        v=v.reshape(-1,3)[:,[0,2,1]]
        v[:,1]*=-1
        pts,idx=np.unique(v,return_inverse=True,axis=0)
        idx=idx.reshape(-1,3)
        me=bpy.data.meshes.new(self.name+' · cast')
        me.from_pydata(pts.tolist(),[],idx.tolist());me.update()
        ca=me.color_attributes.new(name='Enamel',type='BYTE_COLOR',domain='CORNER')
        colour=np.ones((len(me.loops),4),dtype=np.float32)
        colour[:,:3]=np.clip(c.reshape(-1,3)/255,0,1)
        ca.data.foreach_set('color_srgb',colour.ravel())
        me.color_attributes.active_color=ca;me.materials.append(mat)
        return bpy.data.objects.new(self.name,me)
def paint():
    m=bpy.data.materials.new('Workshop • baked enamel')
    m.use_nodes=True
    n=m.node_tree.nodes;shader=n['Principled BSDF']
    shader.inputs['Roughness'].default_value=.79
    shader.inputs['Metallic'].default_value=.065
    att=n.new('ShaderNodeVertexColor');att.layer_name='Enamel';att.location=(-440,260)
    m.node_tree.links.new(att.outputs['Color'],shader.inputs['Base Color'])
    return m
def layer(name):
    c=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(c);return c
def readforms(bundle):
    nodes=json.loads((out/(bundle+'.forms')).read_text())
    parts={};frames={};parents={}
    for k,node in nodes.items():
        part=parts[k]=Part(k)
        frames[k]=Matrix(np.array(node['matrix']).reshape(4,4).T);parents[k]=node['parent']
        for vp,cp in node['chunks']:
            part.tris(np.frombuffer(base64.b64decode(vp),dtype='<f'),np.frombuffer(base64.b64decode(cp),dtype='uint8'))
    return parts,frames,parents
def save(bundle,parts,frames,parents):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    mats=paint();obs={};groups={}
    for k,p in parts.items():
        key=k.split('_')[1] if k.startswith(('Axis_','Station_')) else k
        if key not in groups: groups[key]=layer(key)
        obj=p.mesh(mats,True);groups[key].objects.link(obj)
        if parents.get(k):obj.parent=obs[parents[k]]
        obj.matrix_basis=A@frames.get(k,Matrix.Identity(4))@A.inverted()
        obj['refit']=k;obs[k]=obj
    if bundle=='sherman':
        # Linked duplicates are editable via a single source shoe.
        path=[(-2.59,.69),(-2.58,.94),(-2.4,1.10),(2.38,1.10),(2.56,.94),(2.60,.70),(2.52,.51),(1.87,.075),(1.70,.042),(-1.70,.042),(-1.88,.08),(-2.5,.51),(-2.59,.69)]
        dist=[math.dist(a,b) for a,b in zip(path,path[1:])]
        for side in [-1,1]:
            for i in range(84):
                ob=obs['Link'] if i==0 and side<0 else obs['Link'].copy()
                if ob!=obs['Link']:groups['Link'].objects.link(ob)
                s=(i+.5)*sum(dist)/84
                for j,h in enumerate(dist):
                    if s<h:break
                    s-=h
                a=Vector(path[j]);delta=Vector(path[j+1])-a
                z,y=a+delta*(s/h)
                ob.location=xyz((side*1.115,y,z));ob.rotation_euler.x=math.atan2(-delta.y,delta.x)
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            sh=area.spaces.active.shading;sh.type='SOLID';sh.color_type='VERTEX';sh.show_cavity=True
            area.spaces.active.region_3d.view_distance={'cabin':5,'sherman':9,'opposition':21,'oasis':28}[bundle]
            area.spaces.active.region_3d.view_location=(0,0,1)
            area.spaces.active.overlay.show_floor=False
    path=out/(bundle+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_animations=False,export_extras=True,export_normals=True,
        export_texcoords=False,export_cameras=False,export_lights=False)
    # Alternate modules live at their exact installation points. Hide the spare set only in Blender.
    for name in ('HeavyMG','LongGun'):
        if name in obs:obs[name].hide_set(True);obs[name].hide_render=True
    if bundle=='cabin':
        for k,o in obs.items():
            if ('slot' in k and k.endswith('_2')) or 'Castturret' in k or 'Hull' in k:o.hide_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(bundle+'.blend')),compress=True)
    compressed=base/'runtime'/(bundle+'.glb.gz')
    compressed.write_bytes(gzip.compress(path.read_bytes(),compresslevel=9,mtime=0))
    print(bundle,len(obs),'components',path.stat().st_size,'bytes',compressed.stat().st_size,'packed')
if __name__=='__main__':
    from tooling import enrich
    for key in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['sherman','cabin','opposition','oasis']):
        parts,frames,parents=readforms(key)
        enrich(key,parts,frames,parents,Part)
        if key in ("opposition","oasis"):
            from fieldwork import detailing
            detailing(key,parts)
        save(key,parts,frames,parents)
