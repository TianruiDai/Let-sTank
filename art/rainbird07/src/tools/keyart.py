"""Light the actual submitted meshes. Run on the posed copy with -- scene."""
import math,os,sys,bpy,random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from studio import *
from mathutils import Matrix,Vector
random.seed(712)
(root/'build').mkdir(exist_ok=True)
(root/'renders').mkdir(exist_ok=True)
s.name='RAINBIRD  /  Service bay 07'
X=V((.894427,.447214,0));Y=V((-.447214,.894427,0));Z=V((0,0,1))
def f(x=0,y=0,z=0):return X*x+Y*y+Z*z
def load(file,entries,where,angle):
    with bpy.data.libraries.load(str(root/file)) as (src,dst):dst.collections=[n for n in src.collections if entries is None or n.startswith(entries)]
    for c in dst.collections:
        if c is None:continue
        s.collection.children.link(c)
        for o in c.objects:
            if o.parent:continue
            o.location=f(*where);o.rotation_euler.z=angle
load('armor/sherman.blend',None,(-5.247,10.66,.025),math.pi+1.075)
load('bay/oasis.blend','01 ',(5.327,11.42,.0),-.085)
load('bay/oasis.blend','02 ',(-8.15,12.311,.0),.36)
load('bay/oasis.blend','04 ',(3.19,3.36,.002),.21)
load('bay/oasis.blend','05 ',(3.915,1.944,.002),.45)
load('bay/oasis.blend','06 ',(4.661,5.826,.002),.594)
bpy.context.view_layer.update()
s.world=bpy.data.worlds.new('Blue hour')
test='test' in sys.argv
output('bay_test' if test else 'Rainbird07',896 if test else 1664,504 if test else 936,4 if test else 24)
s.world.color=(.049,.082,.139)
s.view_settings.exposure=-.27
s.cycles.adaptive_threshold=.044
s.cycles.adaptive_min_samples=4 if test else 10
s.cycles.max_bounces=2
s.cycles.use_light_tree=True
s.cycles.filter_width=1.6
s.cycles.sample_clamp_direct=10
s.cycles.sample_clamp_indirect=1.25
art=bpy.data.collections.new('STAGE  /  docking rail • luminaires');s.collection.children.link(art)
def move(o):
    for c in list(o.users_collection):c.objects.unlink(o)
    art.objects.link(o);return o
def unit():
    m=bpy.data.meshes.new('Panel')
    import bmesh
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bm.to_mesh(m);bm.free()
    return m
pal={}
def tile(x,y,z,w,d,h,mat,bv=0,rot=0):
    idx=(w,d,h,mat)
    if idx not in pal:
        m=unit();m.transform(Matrix.Diagonal((w,d,h,1)));m.materials.append(mat);pal[idx]=m
    o=bpy.data.objects.new('Dock trim',pal[idx]);art.objects.link(o);o.location=f(x,y,z);o.rotation_euler.z=.463648+rot
    if bv:
        a=o.modifiers.new('Roll','BEVEL');a.width=bv;a.segments=2;an=o.modifiers.new('Highlight','WEIGHTED_NORMAL')
    return o
def glow(name,c,power):
    mat=paint(name,c);a=mat.node_tree.nodes.get('Principled BSDF');a.inputs['Emission Color'].default_value=(*c,1);a.inputs['Emission Strength'].default_value=power;return mat
def point(p,c,e,r=.15):
    l=bpy.data.lights.new('Practical','POINT');l.energy=e;l.color=c;l.shadow_soft_size=r
    move(add('Dock light',l,p))
deck=paint('Hardened slate',(.049,.069,.088),.34,.37)
N=deck.node_tree.nodes;L=deck.node_tree.links.new
p=N.get('Principled BSDF')
a=N.new('ShaderNodeTexCoord');a.location=(-890,110);b=N.new('ShaderNodeTexNoise');b.location=(-680,30);b.inputs['Scale'].default_value=5.7;b.inputs['Detail'].default_value=6;b.inputs['Roughness'].default_value=.673
L(a.outputs['Object'],b.inputs['Vector'])
r=N.new('ShaderNodeMapRange');r.location=(-410,0);r.inputs['To Min'].default_value=.135;r.inputs['To Max'].default_value=.577;L(b.outputs[0],r.inputs[0]);L(r.outputs[0],p.inputs['Roughness'])
bump=N.new('ShaderNodeBump');bump.location=(-364,-246);bump.inputs['Strength'].default_value=.22;bump.inputs['Distance'].default_value=.0085;L(b.outputs[0],bump.inputs['Height']);L(bump.outputs[0],p.inputs['Normal'])
gr=paint('Frame',(.017,.028,.049),.52,.34);seam=paint('Pitch',(.006,.009,.013),.21,.51)
orange=paint('Caution',(.85,.35,.03),.13,.469);blue=glow('Blue neon',(.026,.592,1),4.79);warm=glow('Tungsten',(1,.341,.037),5.13)
tile(0,2,-.126,34,29,.177,seam)
for j in range(-4,14):
    for i in range(-6,7):
        xx=1.711*i+.26+(j%2)*.204;yy=1.116*j+.071
        tile(xx,yy,-.0415,1.704,1.109,.083,deck,.009)
        if -3<=i<=3 and -3<j<4:
            for k in [-1,1]:
                tile(xx+.731*k,yy+.501,.00045,.123,.018,.001,seam)
                tile(xx+.731*k,yy-.49,.00045,.104,.018,.001,seam)
for sign in [-1,1]:
    for j in range(12):
        tile(1.496*sign,1.12*j-3.42,.001,.034,1.023,.002,orange)
    for i in range(54):tile(sign*(1.614+.044*i),-.563,.002,.017,.079,.003,seam)
    for j in range(5):
        x=sign*7.73;y=j*2.16-.152
        tile(x,y,4.34,.42,2.095,8.68,gr,.079)
        tile(x-sign*.21,y+.773,3.85,.354,.317,7.7,seam,.043)
        tile(x-sign*.313,y+.725,2.45,.188,.146,3.799,blue if j in [0,4] else warm,.046)
        for k in range(8):tile(x-sign*.274,y,.347+k*.25,.132,1.013,.089,deck,.028)
    for j in range(4):
        x=sign*(1.98+j*2.66)
        tile(x,14.55,6,2.624,.66,12,gr,.082)
        tile(x,14.136,4.3,.148,.34,8.6,seam)
        tile(x,13.921,4.6,.064,.069,6.7,blue)
for x in [-1.69,-.253,1.185]:
    tile(x,10.5,3.406,1.423,.46,6.812,gr,.081)
    tile(x-.509,10.218,3.406,.066,.115,6.812,deck,.031)
    for j in range(3):tile(x-.469,10.206,.278+j*.13,.319,.066,.078,deck,.012)
    for j in range(4):tile(x+.16,10.206,1.994+j*.39,.373,.092,.095,seam,.023)
point(f(.32,7.75,2.47),(.194,.606,1),420,1.527)
for j in range(72):
    x=random.uniform(-4.55,4.55);y=random.uniform(-1.8,5.6);z=random.uniform(.06,3.38)
    if abs(x)<.93 and y<.2:continue
    size=random.uniform(.0015,.009)
    o=tile(x,y,z,size,size,random.uniform(1,3)*size,warm if j%5==0 else blue if j%3==0 else deck,0,random.random()*6);o.rotation_euler.y=random.random()*2.66
for i in range(53):
    x=random.uniform(-2.69,2.77);y=random.uniform(-1.23,2.7)
    if abs(x)<.735:continue
    a=random.uniform(.007,.021)
    o=tile(x,y,.005,a*2.059,a,1.34*a,seam if i%2 else gr,.002,random.random()*7);o.rotation_euler.x=random.random()*.55
for v,e,sz,t,k,tgt in [
    ((-2.49,-2.785,4.26),384,3.01,(.83,.927,1),.645,(0,0,.98)),
    ((2.58,-.52,2.687),194,1.854,(1,.645,.349),.318,(.59,0,1.09)),
    ((.863,1.426,3.136),638,1.698,(.598,.855,1),.41,(0,0,.76)),
    ((-1.74,.549,1.982),182,.912,(.255,.645,1),.314,(0,0,1.263)),
    ((-5.02,8.79,5.59),438,3.84,(.422,.635,1),.75,(-3.793,6.013,1.294)),
    ((-6.12,12.41,5.34),693,2.73,(1,.501,.226),.184,(-3.6,6,1.6)),
    ((1.699,6.41,5.54),111,3.14,(.387,.699,1),.62,(0,9.31,1.962))]:
    p0=f(*tgt);move(area(p0,f(*v)-p0,e,sz,t,k=k))
point(f(1.34,1.227,.669),(1,.34,.075),44,.218)
point(f(-3.665,4.844,.36),(.032,.65,1),8,.562)
point(f(-.238,-.515,1.403),(.015,.683,1),2.24,.076)
cam=move(camera(f(-.72,-5.176,1.207),f(-.72,0,.956),3.5,44))
cam.data.dof.use_dof=True;cam.data.dof.focus_distance=4.974;cam.data.dof.aperture_fstop=.58;cam.data.dof.aperture_blades=7
s.use_nodes=True;tree=s.node_tree;tree.nodes.clear();nodes=tree.nodes;link=tree.links.new
a=nodes.new('CompositorNodeRLayers');a.location=(-700,0)
g=nodes.new('CompositorNodeGlare');g.glare_type='FOG_GLOW';g.size=7 if test else 8;g.quality='HIGH';g.threshold=1.19;g.mix=-.10;g.location=(-220,0)
bil=nodes.new('CompositorNodeBilateralblur');bil.iterations=1;bil.sigma_color=.28;bil.sigma_space=1.55;bil.location=(-478,0)
link(a.outputs['Image'],bil.inputs[0]);link(a.outputs['Image'],bil.inputs[1]);link(bil.outputs[0],g.inputs[0])
out=nodes.new('CompositorNodeComposite');out.location=(14,0);link(g.outputs[0],out.inputs[0])
for ar in bpy.context.screen.areas:
    if ar.type=='VIEW_3D':
        a=ar.spaces.active;a.region_3d.view_perspective='CAMERA';a.region_3d.view_camera_zoom=9;a.shading.color_type='MATERIAL';a.overlay.show_overlays=False
if not test:
    s.render.filepath='//Rainbird07.jpg'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/'Rainbird07.blend'),compress=True)
    s.render.filepath=str(root/'renders'/'Rainbird07.jpg')
render()
