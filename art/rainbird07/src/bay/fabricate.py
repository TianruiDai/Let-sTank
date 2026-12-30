"""Rainbird 07 | Qasr field kit • Blender 4.3 • Z upright, nose -Y, SI"""
import bpy, bmesh, sys, math, random, os
from pathlib import Path
from math import pi, sin, cos, tau
from mathutils import Matrix, Quaternion, Vector, Euler
BASE=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
s=bpy.context.scene
s.unit_settings.system='METRIC'
s.world=bpy.data.worlds.new("Hangar")
s.world.color=(.15,.18,.24)
mats={}
def material(key,name,h,m=.3,r=.34,e=0,grain=0):
    mat=bpy.data.materials.new('Q07  /  '+name)
    mat.use_nodes=True
    c=tuple(((x/255+.055)/1.055)**2.4 for x in bytes.fromhex(h))+(1,)
    mat.diffuse_color=c;mat.metallic=m;mat.roughness=r
    N=mat.node_tree.nodes;L=mat.node_tree.links.new
    p=N.get('Principled BSDF')
    for i,v in [('Metallic',m),('Roughness',r),('Base Color',c),('Coat Weight',.24 if r<.37 else .03)]:p.inputs[i].default_value=v
    if e:p.inputs['Emission Color'].default_value=c;p.inputs['Emission Strength'].default_value=e
    if grain:
        a=N.new('ShaderNodeTexCoord');a.location=(-1000,-150)
        b=N.new('ShaderNodeTexNoise');b.location=(-790,-150)
        L(a.outputs['Object'],b.inputs[0]);b.inputs['Scale'].default_value=grain;b.inputs['Detail'].default_value=4;b.inputs['Roughness'].default_value=.64
        f=N.new('ShaderNodeValToRGB');f.location=(-540,120)
        ramp=f.color_ramp
        ramp.elements[0].position=.295;ramp.elements[0].color=(.066,.056,.045,1)
        ramp.elements[1].position=.56;ramp.elements[1].color=c
        ramp.elements.new(.341).color=tuple(x*.77 for x in c[:3])+(1,)
        L(b.outputs[0],f.inputs[0]);L(f.outputs[0],p.inputs[0])
        bump=N.new('ShaderNodeBump');bump.location=(-370,-260);bump.inputs['Strength'].default_value=.23;bump.inputs['Distance'].default_value=.00072
        L(b.outputs[0],bump.inputs['Height']);L(bump.outputs[0],p.inputs['Normal'])
    mats[key]=mat
for data in [('w','Pearl','DFE5E3',.28,.31,0,27),('i','Ceramic','B2C3C5',.35,.38,0,34),('k','Seal','101B24',.18,.57),('g','Graphite','354553',.68,.32,0,36),('s','Pewter','8196A1',.74,.29,0,23),('b','Copper','CE8A4B',.68,.31),('o','Saffron','FC762C',.32,.33,0,26),('l','Lagoon','19DBFF',.2,.15,4.4),('a','Amber','FF991D',.25,.19,3.3),('d','Glass','183A46',.48,.115),('t','Marine','206575',.48,.36,0,16),('u','Khaki','BEA27D',.03,.73,0,64),('v','Camo','7E8268',.06,.73,0,48),('e','Red','A12427',.46,.31,0,18),('r','Vermilion','FF2D18',.18,.26,3.6),('h','Obsidian','534953',.56,.37,0,27),('f','Smoke','20222D',.59,.29,0,19),('j','Jade','568970',.03,.66,0,16),('y','New leaf','A5AD62',.04,.7),('n','Date','806346',.05,.68,0,26)]:material(*data)
X=(1,0,0);Y=(0,1,0);Z=(0,0,1);O=(0,0,0);D=(-1,1)
def obj(n,mesh,p,m=None,rot=O,parent=None):
    o=bpy.data.objects.new(n,mesh);col.objects.link(o);o.parent=parent if parent else root
    o.location=p
    if isinstance(rot,Quaternion):o.rotation_mode='QUATERNION';o.rotation_quaternion=rot
    else:o.rotation_euler=rot
    if m and not mesh.materials:mesh.materials.append(mats[m])
    if not mesh:o.empty_display_type='PLAIN_AXES';o.empty_display_size=.16
    return o
def begin(n,pos,label):
    global col,root
    col=bpy.data.collections.new(label)
    s.collection.children.link(col);root=None;root=obj(n,None,pos)
    root['refit']=n;root['unit']='m';col.instance_offset=pos
    col.asset_mark();col.asset_data.description='Rainbird 07   /   '+label
    col.asset_data.tags.new('LetsTank');col.asset_data.tags.new('Depot')
    return root
def joint(n,p,parent=None):
    q=obj(n,None,p,parent=parent);q['refit']=n;return q
meshes={}
def geom(n,v,f,m,p=O,b=0,rot=O,parent=None,smooth=False,cid=None):
    if cid not in meshes:
        me=bpy.data.meshes.new(n+' • '+m)
        me.from_pydata(v,[],f)
        if b or not smooth:
            bm=bmesh.new();bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
            if b:bmesh.ops.bevel(bm,geom=list(bm.edges),offset=b,segments=3 if b<.05 else 5,affect='EDGES',clamp_overlap=True,profile=.5)
            bm.to_mesh(me);bm.free()
        me.update()
        if b or smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
        if cid is not None:meshes[cid]=me
    else:me=meshes[cid]
    q=obj(n,me,p,m,rot,parent)
    if b:q.modifiers.new('Surface highlights','WEIGHTED_NORMAL').keep_sharp=True
    return q
def box(m,p,d,b=.018,rot=O,n='Shell',parent=None):
    b=min(min(d)*.47,b);v=[(x*d[0]*.5,y*d[1]*.5,z*d[2]*.5) for z in D for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    return geom(n,v,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],m,p,b,rot,parent,cid=('box',tuple(d),b,m))
def axis(a):
    return Vector(Z).rotation_difference(Vector(a).normalized())
def tube(m,p,r,h,a=Z,b=.006,N=28,r2=None,n='Ferrule',parent=None):
    b=min(h*.39,r*.26,b)
    v=[(R*cos(tau*j/N),R*sin(tau*j/N),z) for z,R in [(-h*.5,r),(h*.5,r2 or r)] for j in range(N)]
    f=[tuple(range(N))[::-1],tuple(range(N,N*2))]+[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]
    if N>10:
        key=('tube',r,h,r2,N,b,m)
        if key not in meshes:
            me=bpy.data.meshes.new(n+' • '+m);bm=bmesh.new();me.from_pydata(v,[],f);bm.from_mesh(me)
            if b:bmesh.ops.bevel(bm,geom=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<.000001],offset=b,segments=3,affect='EDGES',profile=.5)
            for face in bm.faces:face.smooth=True
            bm.to_mesh(me);bm.free();me.update();meshes[key]=me
        o=obj(n,meshes[key],p,m,axis(a),parent);q=o.modifiers.new('Lathe normals','WEIGHTED_NORMAL');q.weight=17;return o
    return geom(n,v,f,m,p,b,axis(a),parent,cid=('stud',m,r,h,r2,N,b))
def rod(m,a,b,r,n='Brace',N=12,parent=None):
    u=Vector(a);v=Vector(b)
    return tube(m,(u+v)*.5,r,(u-v).length,v-u,min(r*.23,.008),N,n=n,parent=parent)
def ring(m,p,r,w,a=Z,n='Gasket',N=36,M=8,parent=None):
    v=[];f=[]
    for i in range(N):
        for j in range(M):
            R=r+w*cos(j*tau/M);v.append((R*cos(i*tau/N),R*sin(i*tau/N),w*sin(j*tau/M)))
            l=i*M+j;t=(i+1)%N*M+j
            f.append((l,t,t-j+(j+1)%M,l-j+(j+1)%M))
    return geom(n,v,f,m,p,0,axis(a),parent,True,('ring',m,r,w,N,M))
def curve(m,pts,r,n='Conduit',parent=None,smooth=True):
    c=bpy.data.curves.new(n,'CURVE');c.dimensions='3D';c.resolution_u=4;c.bevel_depth=r;c.bevel_resolution=2;c.use_fill_caps=True
    t=c.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        t.bezier_points.add(len(pts)-1)
        for a,p in zip(t.bezier_points,pts):a.co=p;a.handle_left_type='AUTO';a.handle_right_type='AUTO'
    else:
        t.points.add(len(pts)-1)
        for a,p in zip(t.points,pts):a.co=(*p,1)
    return obj(n,c,O,m,parent=parent)
def label(m,txt,p,size,face=0,parent=None):
    c=bpy.data.curves.new('Stencil '+txt,'FONT');c.body=txt;c.align_x='CENTER';c.align_y='CENTER';c.extrude=.0008;c.size=size;c.offset=.0009;c.space_character=1.14
    return obj(txt,c,p,m,(pi/2,0,face),parent)
def sp(x,k):return math.copysign(abs(x)**k,x)
def loft(m,rings,n='Monocoque',p=O,rot=O,w=.58,N=36,parent=None):
    # z, half-width, half-depth, centre x, centre y
    v=[];f=[]
    for i,(z,a,b,x,y) in enumerate(rings):
        for j in range(N):
            v.append((x+a*sp(cos(j*tau/N),w),y+b*sp(sin(j*tau/N),w),z))
            k=i*N+j;l=i*N+(j+1)%N
            if i:f.append((k-N,l-N,l,k))
    f+=[tuple(range(N))[::-1],tuple(range(len(v)-N,len(v)))]
    return geom(n,v,f,m,p,0,rot,parent,True)
def bolt(p,r=.032,ax=Y,parent=None):
    tube('s',p,r,r*.42,ax,.002,6,n='Socket',parent=parent)
    tube('k',p,r*.47,r*.49,ax,.001,6,n='Inset',parent=parent)
def lamp(p,r,m='l',parent=None,a=(0,-1,0)):
    p=Vector(p);u=Vector(a)
    for i,(c,z,h,R) in enumerate([('k',0,.44,1.17),('s',.2,.21,1.06),('g',.32,.13,.95),('d',.41,.07,.81),(m,.445,.1,.585)]):
        tube(c,p+u*r*z,R*r,r*h,u,.012,36,n='Optic '+str(i),parent=parent)
    ring(m,p+u*r*.46,.81*r,.035*r,u,parent=parent)
def grille(p,w,h,bars=6,parent=None):
    x,y,z=p;box('k',p,(w,.045,h),.019,parent=parent)
    for j in range(bars):box('s',(x,y-.029,z+h*((j+.5)/bars-.5)*.91),(w*.89,.051,h*.36/bars),.009,(.2,0,0),'Louvre',parent)
def save(n):
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False
    bpy.context.view_layer.update()
    for a in bpy.context.screen.areas:
        if a.type=='VIEW_3D':
            sp=a.spaces.active;sp.overlay.show_overlays=False;sp.shading.color_type='MATERIAL';sp.shading.light='STUDIO';sp.shading.show_cavity=True;sp.shading.cavity_type='WORLD';sp.shading.curvature_ridge_factor=1.3
            rv=sp.region_3d;rv.view_distance=21;rv.view_location=(0,0,1.85);rv.view_rotation=Vector((-3,14,-6)).to_track_quat('-Z','Y');rv.view_perspective='ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(BASE/(n+'.blend')),compress=True)
