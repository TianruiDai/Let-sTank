"""Rainbird | studio lighting for approved images. Open a .blend in background, pass -- ID."""
import bpy,os,sys,math,random
from mathutils import Vector,Matrix
from pathlib import Path
V=Vector
root=Path(__file__).resolve().parent.parent
s=bpy.context.scene;key=sys.argv[sys.argv.index('--')+1]
for o in list(s.objects):
    if o.type in {'LIGHT','CAMERA'}:bpy.data.objects.remove(o,do_unlink=True)
def add(n,d,p=(0,0,0)):
    o=bpy.data.objects.new(n,d);s.collection.objects.link(o);o.location=p;return o
def area(c,v,w,size,rgb,target=None,k=1):
    light=bpy.data.lights.new('Area','AREA');light.shape='RECTANGLE';light.energy=w;light.size=size;light.size_y=size*k;light.color=rgb
    a=add('Softbox',light,c+V(v));a.rotation_euler=((target if target!=None else c)-a.location).to_track_quat('-Z','Y').to_euler();return a
def camera(p,t,scale,focal=None):
    d=bpy.data.cameras.new('Proof');d.type='ORTHO' if not focal else 'PERSP';d.ortho_scale=scale;d.clip_start=.005
    if focal:d.lens=focal
    o=add('Proof',d,p);o.rotation_euler=(V(t)-o.location).to_track_quat('-Z','Y').to_euler();s.camera=o;return o
def output(name,w,h,samples=20):
    s.render.engine='CYCLES';s.cycles.samples=samples;s.cycles.use_denoising=False;s.cycles.max_bounces=3;s.cycles.diffuse_bounces=1;s.cycles.glossy_bounces=2
    s.cycles.sample_clamp_indirect=2.5;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.06;s.cycles.adaptive_min_samples=min(6,samples)
    s.render.resolution_percentage=100;s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=False
    s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=96
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
    s.world=bpy.data.worlds.new('Dock');s.world.color=(.175,.214,.265)
    s.render.filepath=str(root/'renders'/(name+'.jpg'))
def slab(p,d,m):
    bpy.ops.mesh.primitive_cube_add(location=p);g=bpy.context.object;g.scale=d;g.data.materials.append(m);return g
def paint(n,c,m=.08,r=.38):
    q=bpy.data.materials.new(n);q.use_nodes=True;P=q.node_tree.nodes['Principled BSDF'].inputs
    P['Base Color'].default_value=c+(1,);P['Metallic'].default_value=m;P['Roughness'].default_value=r;q.diffuse_color=c+(1,);return q
def stage(c,delta,floor,side):
    # wide soft source and restrained kicker
    c=V(c);Q=V(side).to_track_quat('Z','Y');x=V(side);x.z=0;x.normalize();y=V((-x.y,x.x,0));z=V((0,0,1))
    for a,b,h,en,sz,col,k in [(1.12,-.95,1.46,99,1.35,(.81,.91,1),.65),(.62,1.28,.64,49,.85,(1,.789,.58),1.3),(-.9,.31,1.25,164,1,(.5,.78,1),.21),(-.88,-.89,.46,78,.66,(.55,.76,1),.22)]:
        area(c,(x*a+y*b+z*h)*delta,en*delta**2,sz*delta,col,k=k)
    if floor!=None:
        m=paint('Basalt',(.033,.047,.065),.24,.42)
        slab((c.x,c.y,floor-.021*delta),(delta*100,delta*100,delta*.02),m)
def framing(dir,ratio,margin=.11,ground=True):
    dg=bpy.context.evaluated_depsgraph_get()
    vs=[]
    for ob in s.objects:
        if ob.type in ('MESH','FONT','CURVE') and not ob.hide_render:
            q=ob.evaluated_get(dg)
            vs.extend([q.matrix_world@V(x) for x in q.bound_box])
    d=V(dir).normalized();rot=d.to_track_quat('Z','Y')
    coords=[rot.inverted()@v for v in vs]
    low=V([min(q[i] for q in coords) for i in range(3)]);high=V([max(q[i] for q in coords) for i in range(3)])
    c=rot@((low+high)*.5);sz=high-low;scale=max(sz.x,sz.y*ratio)*(1+margin)
    print('PROOF',key,c,scale)
    camera(c+d*scale*3.1,c,scale);stage(c,scale,(0 if key in ('base','convoy','storage','range','infantry','plane','enemy') else min(v.z for v in vs)) if ground else None,dir)
def render():
    bpy.ops.render.render(write_still=True)
if __name__=='__main__' and key!='scene':
    settings={'crew':((4,-8,2.35),880,995,True),'hands':((4,3,3),1080,752,False),'sherman':((-6.2,8,4.2),1280,900,True),'guns':((-5,1.45,1.12),1200,940,False),'items':((-2.4,3,.86),1080,770,False),'cabin':((4,-4,7),1200,920,False),'infantry':((2,-11,2.9),1320,680,True),'plane':((6,-7,3.2),1200,775,True),'enemy':((6,-8,4.2),1200,830,True)}
    d,w,h,gr=settings.get(key,((4,-7,3),940,790,True));N=13
    if 'test' in sys.argv:N=3;w=int(w*.6);h=int(h*.6)
    output(key,w,h,N)
    if key=='cabin':
        for o in list(s.objects):
            if o.name.startswith(('Station_lamp','Station_hatch')):
                for obj in [o,*o.children_recursive]:obj.hide_render=True
            if o.name.startswith(('Overhead','Seal','Rib','Clasp','Workstrip')) and o.matrix_world.translation.z>1.3:o.hide_render=True
    if key=='crew':c=V((0,-.07,.96));camera((4,-8,3),c,2.269);stage(c,2.3,-.005,d)
    elif key=='sherman':c=V((0,.25,1.67));camera(c+V(d)*2,c,7.962);stage(c,7.55,-.029,d)
    elif key=='hands':c=V((0,-.15,0));camera((4,3,3),c,.805);stage(c,.81,None,d)
    else:framing(d,w/h,.116,gr)
    render()
