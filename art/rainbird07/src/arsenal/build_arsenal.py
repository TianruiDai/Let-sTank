"""Let's Tank | original field kit. Blender 4.3+. Run with blender -b -t 2 -P build_arsenal.py
Outputs guns.blend, items.blend and plane.blend next to this script. Use an empty
folder for rebuilding. To select one category, append -- --guns-only, -- --items-only
or -- --plane-only. An additional --preview writes the inspection renders as PNG.

All measurements describe fictional game props in a Z-up scene. Collections are
marked as Blender assets with instancing offsets. Grip and animation pivots follow
the existing game transforms. Sidearms, long guns and knife point +Y. The aircraft
points -Y. The top-level empties are placed for inspection. To mount an individual
asset at the origin, reset the root's translation and retain all local offsets.
Rotation and scale on the root are already identity.
"""
import bpy, os, math, sys
from mathutils import Vector, Matrix
from math import sin, cos, pi, sqrt, atan2
from pathlib import Path
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
sc.render.engine='CYCLES'
sc.cycles.samples=24
sc.cycles.use_denoising=False
sc.world=bpy.data.worlds.new("Arsenal | Neutral")
sc.world.color=(.21,.24,.29)
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
def rgb(c):
    def inv(c): return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(inv(int(c[i:i+2],16)/255) for i in [0,2,4])+(1,)
def mat(name,col,met=.2,rough=.33,em=0,noise=False):
    m=bpy.data.materials.new('LT  /  '+name); m.use_nodes=True;m.diffuse_color=rgb(col)
    m.metallic=met; m.roughness=rough
    t=m.node_tree;n=t.nodes.new; link=t.links.new
    b=t.nodes.get('Principled BSDF'); b.location=(0,0)
    def val(k,v): b.inputs[k].default_value=v
    val("Base Color",rgb(col));val("Metallic",met);val("Roughness",rough)
    if em: val("Emission Color",rgb(col));val("Emission Strength",em)
    if noise:
        # Narrow procedural trench/fleck threshold. Base color stays constant in exports.
        co=n('ShaderNodeTexCoord');co.location=(-900,-300)
        ns=n('ShaderNodeTexNoise');ns.location=(-673,-282)
        ns.inputs['Scale'].default_value=272
        ns.inputs['Detail'].default_value=3
        ns.inputs['Roughness'].default_value=.65
        link(co.outputs['Object'],ns.inputs['Vector'])
        ramp=n('ShaderNodeValToRGB');ramp.location=(-445,-318)
        a,z=ramp.color_ramp.elements; a.position=.22; z.position=.84
        a.color=(max(rough-.135,.08),)*3+(1,); z.color=(rough+.19,)*3+(1,)
        link(ns.outputs['Fac'],ramp.inputs['Fac']);link(ramp.outputs[0],b.inputs["Roughness"])
        bp=n('ShaderNodeBump');bp.location=(-207,-485)
        bp.inputs['Strength'].default_value=.14;bp.inputs['Distance'].default_value=.00012
        link(ns.outputs['Fac'],bp.inputs['Height']);link(bp.outputs['Normal'],b.inputs['Normal'])
        val('Coat Weight',.17)
        if name in ('Moon pearl','Tangerine enamel','Porcelain shade','Rescue'):
            # Sparse bare-metal nicks in the enamel. A second frequency stretches
            # the scars along the object, leaving undamaged expanses of paint.
            vec=n('ShaderNodeVectorMath');vec.operation='MULTIPLY';vec.location=(-931,314)
            vec.inputs[1].default_value=(1,.41,2.8);link(co.outputs['Object'],vec.inputs[0])
            scratches=n('ShaderNodeTexNoise');scratches.location=(-696,338)
            scratches.inputs['Scale'].default_value=185;scratches.inputs['Detail'].default_value=2.3
            scratches.inputs['Roughness'].default_value=.53
            link(vec.outputs[0],scratches.inputs['Vector'])
            wear=n('ShaderNodeValToRGB');wear.location=(-431,287)
            a,z=wear.color_ramp.elements;a.position=.716;z.position=.748
            a.color=rgb(col);z.color=rgb('4a555d')
            link(scratches.outputs['Fac'],wear.inputs['Fac']);link(wear.outputs[0],b.inputs['Base Color'])
    return m
W=mat("Moon pearl",'dfe5e3',.23,.295,noise=True)
S=mat("Porcelain shade",'96aab4',.36,.38,noise=True)
T=mat("Brushed titanium",'83939e',.82,.28,noise=True)
L=mat("Nickel rim",'c4d0d3',.86,.245,noise=True)
K=mat("Graphite steel",'354352',.73,.31,noise=True)
D=mat("Midnight",'192531',.42,.39,noise=True)
R=mat("Vulcanized rubber",'26303c',.09,.61,noise=True)
B=mat("Deep inset",'09111b',.23,.53)
O=mat("Tangerine enamel",'f1792d',.29,.36,noise=True)
A=mat("Pale brass",'be8856',.69,.3)
I=mat("Optical blue",'075066',.45,.125)
C=mat("Arc blue",'10ceff',.27,.21,3.7)
Y=mat("Flare",'ff921f',.25,.21,4.6)
H=mat("Arc center",'a3f6ff',.1,.16,5.5)
F=mat("Flare center",'ffdf79',.1,.16,5.6)
GREEN=mat("Rescue",'24837a',.31,.31,noise=True)
# Convenience coordinates u=forward, v=up, w=left, in millimeters.
def loc(u,v,w=0):return Vector((-w,u,v))*.001
def empty(n,p=(0,0,0),parent=None):
    o=bpy.data.objects.new(n,None); col.objects.link(o)
    o.empty_display_size=.012;o.empty_display_type='PLAIN_AXES'
    if parent:o.parent=parent
    o.location=loc(*p)
    return o
assets={}
def begin(n,desc,row,usage,grip=(0,0,0)):
    global col,root,part,shift
    col=bpy.data.collections.new(n)
    sc.collection.children.link(col)
    col.asset_mark()
    col.asset_data.description=desc
    col.asset_data.author='LetsTank | Field kit'
    col.asset_data.tags.new('LT');col.asset_data.tags.new(usage)
    root=empty(n,row);part=root;shift=Vector((0,0,0));assets[n]=root
    col.instance_offset=loc(*row)
    root['family']=usage;root['description']=desc;root['origin']='grip / +Y forward / +Z up'
def mount(name,p=(0,0,0)):
    global part,shift
    part=empty(name,p,root) if name else root;shift=loc(*p)
    return part
def sock(name,p):
    return empty(name,p,root)
def mesh(name,verts,faces,m,be=0,segs=3,flat=False):
    center=sum(verts,Vector((0,0,0)))/len(verts)
    me=bpy.data.meshes.new(name);me.from_pydata([v-center for v in verts],[],faces);me.update()
    o=bpy.data.objects.new(name,me);col.objects.link(o)
    o.parent=part; o.location=center-shift
    me.materials.append(m)
    if be:
        mod=o.modifiers.new('Rolled edges','BEVEL');mod.width=be*.001;mod.segments=segs;mod.limit_method='ANGLE';mod.angle_limit=.47;mod.harden_normals=True
        mod.use_clamp_overlap=True;mod.miter_outer='MITER_ARC'
        mod=o.modifiers.new('Satin normals','WEIGHTED_NORMAL');mod.keep_sharp=True;mod.weight=45
    if not flat:
        for f in me.polygons:f.use_smooth=True
    return o
def plate(name,p,d,m=W,b=2,w=0,seg=3):
    # Profile in side elevation, extruded through the width.
    if sum(x*y1-y*x1 for (x,y),(x1,y1) in zip(p,p[1:]+p[:1]))>0:p=p[::-1]
    # +u cross +v = -w. Clockwise loop is +w.
    vs=[loc(x,y,z) for z in (w-d/2,w+d/2) for x,y in p]
    N=len(p)
    f=[list(range(N))[::-1],list(range(N,2*N))]
    f.extend([(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)])
    return mesh(name,vs,f,m,b,seg,flat=not b)
def box(name,u,v,l,h,d,m=W,b=2,w=0,angle=0,seg=3):
    c,s=cos(angle),sin(angle)
    return plate(name,[(u+x*c-y*s,v+x*s+y*c) for x,y in ((-l/2,-h/2),(l/2,-h/2),(l/2,h/2),(-l/2,h/2))],d,m,b,w,seg)
def bar(name,p,q,h,d,m=T,b=1,w=0):
    x,y=p;xx,yy=q
    return box(name,(x+xx)/2,(y+yy)/2,math.hypot(xx-x,yy-y),h,d,m,b,w,atan2(yy-y,xx-x))
def lathe(name,u,v,w,profile,m,ax='u',N=32,closed=False):
    # Profile runs from back to face around the local axis. End return makes an annulus.
    Z={'u':Vector((0,1,0)),'v':Vector((0,0,1)),'w':Vector((-1,0,0)),'-w':Vector((1,0,0))}[ax]
    X=Vector((0,0,1)) if 'w' in ax else Vector((1,0,0))
    Y=Z.cross(X)
    vs=[];fs=[];p=loc(u,v,w)
    for z,r in profile:
        for i in range(N):vs.append(p+.001*(z*Z+r*(cos(i*2*pi/N)*X+sin(i*2*pi/N)*Y)))
    K=len(profile)
    for j in range(K if closed else K-1):
        a=j*N;c=((j+1)%K)*N
        for i in range(N):
            q=(i+1)%N;fs.append([a+i,a+q,c+q,c+i])
    if not closed:fs+=[list(range(N))[::-1],list(range((K-1)*N,K*N))]
    o=mesh(name,vs,fs,m)
    for j,f in enumerate(o.data.polygons):
        if N<=8 or j>=N*(K if closed else K-1) or profile[j//N][0]==profile[(j//N+1)%K][0]:f.use_smooth=False
    return o
def cyl(name,u,v,r,len_,m=K,b=1,w=0,ax='u',N=32):
    a=len_*.5;b=min(b,r*.35,a*.92)
    f=[(-a,r-b),(-a+.3*b,r-.3*b),(-a+b,r),(a-b,r),(a-.3*b,r-.3*b),(a,r-b)] if b>0 else [(-a,r),(a,r)]
    return lathe(name,u,v,w,f,m,ax,N)
def ring(name,u,v,r,i,h,m=T,b=.55,w=0,ax='u',N=32):
    a=h/2;b=min(b,a*.89,(r-i)*.45)
    f=[(-a,r-b),(-a+b,r),(a-b,r),(a,r-b),(a,i+b),(a-b,i),(-a+b,i),(-a,i+b)] if b>0 else [(-a,r),(a,r),(a,i),(-a,i)]
    return lathe(name,u,v,w,f,m,ax,N,closed=True)
def stud(u,v,w,r=2.35,sides=(-1,1),tone=T):
    for s in sides:
        ax='w' if s==1 else '-w'
        cyl('Counterbore',u,v,r*1.32,.78,B,.16,w*s,ax,16)
        cyl('Titanium fastener',u,v,r,1.2,tone,.3,(w+.33)*s,ax,16)
        cyl('Star socket',u,v,r*.51,.2,D,0,(w+1)*s,ax,6)
def text(label,u,v,w,h,ink=D):
    # Convert the built-in vector glyphs once, no external font or texture needed.
    cu=bpy.data.curves.new('Stencil','FONT');cu.body=label;cu.align_x='CENTER';cu.align_y='CENTER'
    cu.size=.001*h;cu.space_character=1.18;cu.offset=.00009;cu.resolution_u=4
    o=bpy.data.objects.new('Stencil '+label,cu);col.objects.link(o)
    dg=bpy.context.evaluated_depsgraph_get()
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg)
    bpy.data.objects.remove(o,do_unlink=True);bpy.data.curves.remove(cu)
    me.materials.append(ink)
    for s in [-1,1]:
        o=bpy.data.objects.new('Stencil • '+label,me);col.objects.link(o)
        o.parent=part;o.location=loc(u,v,w*s)-shift
        o.rotation_euler=(pi/2,0,-pi/2*s)
def window(u,v,w,l,h,lum=C):
    for s in [-1,1]:
        box('Sealed inspection port',u,v,l,h,2.2,D,1.05,w*s)
        box('Power meter',u,v,l*.75,h*.39,1.6,lum,.7,(w+.98)*s)
def optic(u,v,w,r,tone=Y):
    for s in [-1,1]:
        ax='w' if s>0 else '-w'
        for t,rr,d,m in [(0,1.2,.24,D),(.15,1.04,.21,T),(.29,.86,.12,K),(.37,.69,.1,A if tone==Y else I),(.43,.59,.09,tone),(.489,.36,.045,F if tone==Y else H)]:
            cyl('Reactor lens',u,v,rr*r,d*r,m,.04*r,(w+t*r)*s,ax,28)
        ring('Reactor seal',u,v,r*.98,r*.85,r*.25,K,.3,(w+.28*r)*s,ax,24)
def muzzle(u,v,r,w=0,tone=C):
    a=r
    # Concave emitter with a deep shaded cavity and two-stage inner iris.
    lathe('Emitter | beveled shroud',u,v,w,[(-1.75*a,.87*a),(-1.5*a,a),(-.19*a,a),(-.09*a,.96*a),(0,.88*a),(0,.73*a),(-.11*a,.64*a),(-1.75*a,.64*a)],T,'u',32,True)
    ring('Polished lip',u-.12*r,v,r*.985,r*.88,r*.16,L,.33,w)
    ring('Ceramic liner',u-.61*r,v,r*.642,r*.52,r*.94,B,.1,w)
    ring('Emitter arc',u-.48*r,v,r*.53,r*.44,r*.12,tone,.17,w)
    cyl('Recess',u-r*.8,v,r*.57,r*.35,B,.1,w)
    cyl('Emitter core',u-r*.595,v,r*.28,r*.08,tone,.2,w)
    for j in [1.36,1.12]:
        ring('Heat sink',u-r*j,v,r*1.06,r*.87,r*.15,K,.3,w)
def finbank(u,v,w,n,gap,h,angle=.33,m=D):
    for s in [-1,1]:
        for i in range(n):
            t=u+(i-(n-1)/2)*gap
            box('Vent inset',t,v,gap*.62,h,1.45,m,.69,s*w,angle)
            box('Vent lip',t-gap*.23,v,gap*.105,h*.82,1.0,T,.29,s*(w+.62),angle)
def grip(heavy=False):
    wid=48 if heavy else 42
    box('Grip frame',-10,-57,52,117,wid,D,8,0,-.218,5)
    for s in (-1,1):
        box('Grip molded surround',-13,-63,46,94,8,K,3.9,(wid/2-1)*s,-.218)
        box('Slip-resistant insert',-13,-63,40,86,7,R,3.2,(wid/2+1.6)*s,-.218)
        for j in range(-3,4):
            box('Cushion rib',-13+1.63*j,-63+7.4*j,34,4.9,3.8,D,1.89,(wid/2+4.65)*s,-.218,3)
    stud(-6,-30,wid/2+5,2.65)
    stud(-20,-95,wid/2+5,2.65)
    for i in range(5):
        v=-47-i*11;box('Rear stippling',-34.5-i*2.5,v,6.3,6,wid*.63,R,2.8,0,-.218)
def guard(front=83):
    plate('Guard',[(front,5),(front-7,-36),(front-17,-44),(15,-43),(11,-35),(front-19,-35),(front-14,-31),(front-10,5)],19,K,2.9)
    plate('Trigger',[(34,-3),(34,-15),(38,-23),(47,-29),(53,-28),(45,-22),(42,-16),(43,-3)],12,A,1.8)
    stud(front-9,-26,9.4,2)
def energycell(heavy=False):
    mount(root.name+'_magazine')
    box('Power cassette',-14,-72,39,100 if heavy else 89,31,K,4,0,-.218)
    base=-124 if heavy else -115
    box('Cassette flange',-25,base+4,56,13,47,T,3,0,-.182)
    box('Impact bumper',-25,base,60,12,51,D,4.7,0,-.182)
    for s in [-1,1]:
        box('Pull tab',-25,base,24,3,3,O,1,25*s,-.182)
def sight(rear,front,v):
    for w in (-13,13):
        box('Low light rear sight',rear,v-4,21,14,11,D,2.75,w)
        cyl('Rear sight bead',rear-10.45,v-1,2.35,1.1,C,.31,w,N=16)
    box('Blade',front,v-6,15,17,8,D,2.4)
    cyl('Blade bead',front-7.5,v-1,2.6,1.2,Y,.24,0,N=16)
def serial(u,v,w,h,num='08',m=D):
    # Vertical index band and two-sided registry.
    text(num,u,v,w+.38,h,m)
    for s in [-1,1]:
        for i in [-1,0,1]:
            box('Index ticks',u+(h*.75+i*2.9)*s,v,1.3,h*(.25 if i!=0 else .47),.55,m,.12,s*w)
def service():
    begin('M1911','Pistol  /  LUMEN · single arc  /  pistol',(137,335),'pistol')
    mount('M1911_frame'); grip();guard(77)
    plate('Underframe',[(-53,4),(-46,-6),(-16,-16),(21,-18),(49,-10),(122,-10),(138,1),(138,14),(-42,14)],41,K,5,0,4)
    box('Lower rail',99,-7,53,10,35,D,2.6)
    for i in range(4):box('Rail tooth',84+i*10,-13,5,5,29,T,1.3)
    for u in [-23,13,68]:stud(u,-1,20.3,2.7)
    cyl('Forward node',161,24,13.4,39,D,1.6)
    muzzle(194,24,12.9)
    mount('M1911_slide')
    box('Charge housing',64,27,208,40,45,D,9.5,0,0,6)
    plate('Shell • aft',[(-46,13),(-45,35),(-31,48),(37,48),(21,12),(-30,10)],50,W,6.8,0,5)
    plate('Shell • nose',[(27,12),(43,48),(147,48),(168,38),(168,16),(146,5),(118,5),(113,12)],50,W,5.7,0,5)
    plate('Sleeve gasket',[(119,5),(136,5),(154,43),(143,47),(137,47)],51,O,1.9)
    finbank(-14,28,25,5,7,19,-.34)
    window(61,33,25,41,10)
    serial(101,29,25,15,'01')
    stud(41,20,25);stud(152,25,25)
    box('Slide spine',55,46,149,6,19,T,2.2)
    box('Locking plate',-44,25,9,24,35,K,4)
    cyl('Rear fire selector',-49,26,9,3,T,.7)
    cyl('Rear lit ring',-51,26,6.9,1,C,.25)
    cyl('Rear plug',-52,26,5.5,1.7,D,.25)
    sight(-25,143,53)
    energycell(False)
def eagle():
    begin('Eagle','Heavy pistol  /  TRIAD · three independent emitters  /  pistol2',(-285,335),'pistol2')
    mount('Eagle_frame');grip(True);guard(90)
    plate('Lower shell',[(-61,3),(-48,-7),(-22,-15),(47,-15),(62,-10),(151,-10),(170,-1),(169,15),(-48,15)],50,K,5.5,0,4)
    box('Baseplate',116,-10,57,9,43,D,3.1)
    for i in range(5):box('Cooling ridge',96+i*10,-14,5,6,38,T,1.4)
    stud(-21,-1,25,3.6);stud(57,0,25,3.4)
    box('Power spine',125,27,140,63,73,K,15,0,0,7)
    box('Flux joint',178,27,24,70,81,D,10,0,0,6)
    box('Isolation band',175,27,14,69,83,O,6,0,0,4)
    box('Front bulkhead',189,27,16,67,80,S,7.5,0,0,5)
    for w,v,u in [(0,44,238.0),(-18.8,12,231.0),(18.8,12,231.0)]:
        cyl('Emitter • base',197,v,17.9,24,K,2.1,w)
        cyl('Emitter • sealing ring',202,v,18.2,4.3,A,1,w)
        cyl('Emitter • sleeve',209,v,14.5,19,D,1,w)
        muzzle(u,v,14.7,w,C if v==44 else Y)
    plate('Ceramic jacket',[(67,4),(75,50),(86,61),(149,61),(165,49),(165,7),(153,-4),(81,-4)],84,W,10.3,0,6)
    for s in (-1,1):
        plate('Finned recess',[(109,8),(119,27),(157,27),(157,11),(149,5),(116,5)],3,D,1.4,42*s)
        for j in range(4):box('Raked cooling fin',121+8*j,16,3.2,14,2.4,T,.9,44*s,-.27)
        box('Identification tab',139,43,29,2.4,1.2,O,.46,42*s)
    stud(154,39,42)
    optic(92,28,42,18,Y)
    text('TRI',135,35,42.3,10)
    box('Spine',117,58,72,10,34,K,3.1)
    for j in range(4):box('Spine vent',92+15*j,63,10,5,24,S,1.8)
    mount('Eagle_slide')
    box('Slide',6,26,121,54,63,D,11,0,0,5)
    plate('Shell • breech',[(-54,12),(-54,39),(-39,54),(51,54),(61,40),(57,18),(46,9),(-42,8)],71,W,8.1,0,5)
    plate('Bolt gasket',[(55,5),(51,47),(67,56),(70,43),(67,6)],74,T,5)
    finbank(-22,28,35.5,4,8,21,.28)
    serial(21,34,35.6,17,'03')
    window(22,19,35.5,30,8,C)
    box('Rear port',-54,31,15,37,53,K,6)
    cyl('Aft seal',-62,30,14,4,D,.84)
    cyl('Status light',-64,30,10,2.2,Y,.65)
    cyl('Status ring',-65,30,8,2,K,.53)
    cyl('Pilot',-66,30,3.8,.8,C,.13)
    sight(-30,152,68)
    box('Rear saddle',-30,55,27,10,41,D,3.1)
    energycell(True)
def thompson():
    begin('Thompson','Compact carbine  /  SWIFT · vertical magazine  /  smg',(-115,47),'smg')
    mount('Thompson_body');grip();guard(87)
    box('Heel bumper',-309,-77,22,126,56,R,8.5,0,-.045,4)
    for j in range(8):box('Buttstock tread',-317+.52*j,-118+11*j,10,6.9,37,D,2.2)
    plate('Open-frame stock | heel',[(-306,-18),(-257,-16),(-245,-37),(-258,-104),(-285,-134),(-307,-134)],54,W,7,0,4)
    plate('Open-frame stock | comb',[(-295,-17),(-230,-7),(-150,22),(-109,21),(-81,-14),(-164,-27),(-263,-53),(-299,-55)],46,S,7,0,4)
    plate('Shoulder pad',[(-289,-18),(-229,-3),(-169,21),(-155,20),(-145,2),(-241,-28),(-291,-37)],51,R,6,0,4)
    bar('Stock spar',(-280,-109),(-107,-6),18,35,K,6.5)
    bar('Heel insert',(-280,-109),(-194,-57),21,38,O,5)
    stud(-281,-108,26.9,5);stud(-277,-34,27,4)
    box('Stock clamp',-143,7,31,58,57,D,6)
    box('Adjustment catch',-141,4,14,43,60,T,5)
    plate('Underframe',[(-126,12),(-100,-10),(-16,-15),(70,-14),(117,-30),(198,-30),(216,6),(200,29),(-106,29)],51,K,6.1,0,4)
    box('Primary chassis',39,32,359,60,64,D,12.5,0,0,5)
    plate('Rear fairing',[(-127,7),(-130,48),(-114,65),(-50,65),(-28,45),(-36,13),(-49,5)],70,W,9.1,0,5)
    plate('Fore fairing',[(-34,11),(-23,43),(-45,66),(189,66),(216,46),(214,17),(200,5),(134,5),(117,-7),(55,-7),(41,7)],71,W,7,0,5)
    box('Spine',52,64,276,12,28,K,3.4)
    for j in range(11):box('Rail cleat',-76+j*14,70,9,5.9,31,T,1.3)
    optic(-83,33,35,15,C);stud(-111,20,35)
    for s in (-1,1):
        plate('Receiver inset',[(-13,29),(-5,46),(103,46),(96,29)],2.7,K,1.1,s*35.5)
        box('Bolt race',44,37.5,88,8,1.4,B,.6,37*s)
    cyl('Latch',21,37,7,33,T,.92,48,ax='w')
    cyl('Latch cap',21,37,10,16,K,2,59,ax='w')
    cyl('Latch tip',21,37,6.5,4,L,.7,67,ax='w')
    window(79,13,35.5,38,8,Y)
    serial(133,38,35.5,21,'07')
    finbank(181,34,35.5,4,8,24,-.32)
    stud(9,18,35.5,3.6);stud(167,17,35.5,3.8)
    box('Receiver band',210,26,20,65,74,O,7)
    # Fore grip: a dark vented bridge over an inset light strip.
    cyl('Injector',361,30,18,275,K,1.3)
    for j in range(10):cyl('Cooling fin',224+9*j,30,23.5,5,T,.95)
    plate('Curved hand stop',[(215,27),(245,30),(292,14),(384,14),(396,34),(422,26),(417,-7),(402,-24),(236,-28),(216,-14)],64,W,8,0,4)
    box('Fore grip inset',323,-4,125,31,66,R,7.8)
    for j in range(10):box('Fore grip • rib',272+j*11.4,-8,7.5,34,69,K,3.5,0,-.14)
    stud(238,0,32,4);stud(406,4,32,3.9)
    box('Upper bridge',355,34,115,42,58,W,9)
    finbank(353,34,29,7,11,18,.32)
    cyl('Shim',425,30,23,12,D,1)
    cyl('Upper jacket',465,30,24,66,S,2)
    for j in range(4):cyl('Dampener',441+j*12,30,25.5,5,D,.6)
    cyl('End collar',496,30,24.5,18,O,2)
    muzzle(534,30,21)
    sight(-96,481,80)
    box('Rear ramp',-96,67,33,11,46,D,2.5)
    box('Front ramp',481,61,24,22,19,K,3)
    mount('Thompson_magazine')
    plate('Battery rail',[(135,-9),(194,-9),(196,-106),(202,-174),(211,-199),(146,-202),(135,-110)],45,K,4)
    plate('Cell guard',[(137,-60),(194,-60),(200,-171),(146,-171)],49,W,4.5)
    box('Holder',164,-48,65,27,54,D,4.4)
    box('Seal',164,-59,64,10,56,O,3)
    box('Drop shoe',178,-197,71,19,54,D,4.2)
    for s in (-1,1):
        box('Remaining charge',166,-114,12,87,3,D,1.1,s*24.5,.059)
        for j in range(7):box('Charge tick',164+j*.65,-84-j*10,6,5,2.2,C if j>1 else T,.75,s*26)
def scope():
    # Two separate cradles and a stepped lens hood. Axis matches the source sight.
    v=91
    for u in [-32,138]:
        box('Scope cradle',u,58,27,37,41,K,4.7)
        box('Scope clamp',u,56,18,18,48,T,3.1)
        stud(u,55,24,3)
        cyl('Compression ring',u,v,24,25,D,1.8)
        for t in [-9,9]:cyl('Clamp rim',u+t,v,25,3,T,.7)
    lathe('Scope tube',0,v,0,[(-151,30),(-145,33),(-94,33),(-88,29),(-77,29),(-75,27),(-65,19),(156,19),(181,33),(186,34),(240,34)],W,'u',40)
    for u in [-144,-135,-126,-117]:
        cyl('Ocular tread',u,v,35.5,5.5,R,.87)
    cyl('Iris ring',-105,v,36,14,K,2)
    cyl('Focus collar',-95,v,34.5,4,O,.8)
    ring('Eyecup',-154,v,36,27,18,R,1.45,N=40)
    ring('Rear reticle',-154,v,27,24,6,A,.7,N=40)
    cyl('Rear glass',-153,v,24,4,I,1.1,N=40)
    ring('Interior light',-155.15,v,23,22,1.1,C,.24,N=40)
    for u in [185,237]:cyl('Objective rim',u,v,35,5,T,1)
    cyl('Objective stripe',201,v,34.5,12,O,1)
    cyl('Field lens',241,v,31,4,D,.72,N=40)
    ring('Glare collar',247,v,36,29,19,K,1.48,N=40)
    ring('Arc light',246,v,27,25,3,C,.39,N=40)
    cyl('Lens',243,v,27,3,I,1,N=40)
    box('Rangefinder node',54,v,48,47,49,K,9)
    optic(54,v,24,18,C)
    for z,r,d,m in [(116,18,5,D),(121,20,8,S),(126,19,6,K),(130,17,4,D),(133,12,4,A)]:
        cyl('Trim dial',54,z,r,d,m,.65,0,'v')
    for j in range(16):
        a=pi*j/8
        cyl('Adjuster tooth',54+19.5*cos(a),123,1.65,9,K,.25,19.5*sin(a),'v',8)
    box('Zero mark',54,135,14,1.1,3,D,.4)
def scout():
    begin('Scout','Recon carbine  /  POLAR · optical sights  /  rifle',(-210,-345),'rifle')
    mount('Scout_body')
    plate('Chassis',[(-317,1),(-144,8),(-92,6),(-52,-8),(-18,7),(34,21),(555,20),(559,-14),(459,-23),(123,-29),(17,-15),(-51,-50),(-170,-82),(-282,-122),(-320,-122)],47,D,5)
    plate('Buttstock shell',[(-323,8),(-148,12),(-115,-18),(-130,-55),(-231,-86),(-288,-122),(-323,-122)],55,W,8.5,0,5)
    box('Comb cushion',-229,4,177,30,60,R,11,0,0,5)
    box('Shoulder pad',-325,-57,17,140,59,K,7.5)
    for j in range(8):box('Corduroy tread',-332,-105+14*j,9,9,41,R,3.5)
    for s in (-1,1):
        plate('Stock channel',[(-297,-32),(-193,-28),(-188,-37),(-287,-80),(-301,-74)],3.2,K,1.3,s*27.5)
        bar('Stock brace',(-287,-47),(-223,-43),6,2.1,T,.8,29*s)
    window(-264,-59,29,47,9,Y);stud(-304,-97,27,4.1);stud(-150,-30,27.5,4.1)
    box('Stock clip',-119,-20,26,73,52,O,5)
    bar('Palm rest',(-86,-33),(-28,-11),42,48,R,11)
    for j in range(5):box('Palm groove',-93+j*11,-35+j*4,6,29,50,K,2.8,0,-.22)
    guard(79)
    plate('Receiver sled',[(-42,-1),(9,-22),(89,-29),(121,-49),(174,-51),(205,-29),(303,-31),(300,14),(-21,14)],55,K,4)
    box('Chamber',72,24,215,39,45,D,9.1,0,0,5)
    box('Breech collar',-24,22,16,43,47,T,5)
    plate('Forward shell',[(55,26),(88,38),(152,38),(207,27),(275,24),(300,4),(298,-23),(212,-24),(176,-9),(91,-9),(55,-1)],63,W,6.8,0,5)
    serial(121,13,31.5,21,'12');window(222,3,31.5,69,11)
    stud(74,12,31.5,3);stud(278,-7,31.5,3.6)
    box('Power block',133,-37,76,31,47,D,4)
    box('Power block heel',133,-52,78,11,50,T,3)
    finbank(136,-36,27.5,4,10,13,.27)
    box('Cooling channel',414,4,254,53,53,K,9.9)
    cyl('Accelerator core',474,18,14,524,T,1.5)
    for j in range(11):box('Hand rest • flute',300+11.4*j,-4,8,54,61,R,3.7,0,-.16)
    plate('Heat shield',[(423,-23),(423,27),(450,36),(562,36),(591,18),(587,-15),(530,-21)],60,W,7.4)
    box('Forward band',432,7,18,62,64,O,6)
    finbank(489,11,30,6,12,24,.35)
    stud(562,6,30,4.4)
    cyl('Shield collar',586,16,26,22,D,1.7)
    for j in range(6):cyl('Sleeve tooth',606+j*9.1,18,17,5,D,.55)
    cyl('Emitter collar',669,18,19,18,O,1)
    cyl('Silencing crown',699,18,23.5,54,W,3.2)
    for j in [-1,1]:cyl('Sleeve rim',699+20*j,18,24.25,4,T,.68)
    muzzle(752,18,18)
    scope()
    mount('Scout_bolt',(0,25,0))
    cyl('Sliding bolt',44,25,14,188,T,1.8)
    for j in range(3):cyl('Bolt cap',-46+j*6.7,25,18,4.9,D if j!=1 else O,.85)
    cyl('Bolt indicator',-51,25,9,5,T,1.1)
    cyl('Bolt power',-54,25,5.4,1.5,C,.3)
    cyl('Bolt arm',0,25,8,55,T,1.45,30,'w')
    bar('Offset lever',(1,27),(-25,-43),15,16,T,5.1,53)
    lathe('Lever knob',-26,-44,53,[(-13,7),(-10,13),(-5,16),(5,18),(13,16),(20,11),(23,5)],D,'w',24)
    cyl('Lever cap',-26,-44,16,4,O,.5,65,'w')
    cyl('Lock button',-26,-44,6,4,T,.9,75,'w')
def finish(name,scale,target=(0,0,0),direction=(-3,1.15,.78)):
    multiplier=9 if name=='plane' else 1
    env=bpy.data.collections.new('Studio');sc.collection.children.link(env)
    def aimed(id,dat,p):
        o=bpy.data.objects.new(id,dat);env.objects.link(o)
        o.location=Vector(p)+Vector(target)
        o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        o.hide_set(True)
        return o
    for id,p,power,clr,sz in [
        ('Key',(-1.1,.6,1.6),63,(1,.91,.8),1.4),('Fill',(-1,-1.2,.35),32,(.6,.8,1),1.1),
        ('Rim',(.83,.64,1.05),69,(.6,.87,1),.8),('Kicker',(-.2,-.6,-1.3),15,(.74,.85,1),1.4)]:
        dat=bpy.data.lights.new(id,'AREA');dat.energy=power*multiplier**2;dat.color=clr;dat.size=sz*multiplier
        aimed(id,dat,Vector(p)*multiplier)
    cam=bpy.data.cameras.new('Camera');sc.camera=aimed('Camera',cam,direction)
    cam.type='ORTHO';cam.ortho_scale=scale
    sc.render.resolution_x=1500;sc.render.resolution_y=1150;sc.render.resolution_percentage=100
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.overlay.show_overlays=False;v.clip_start=.001
            v.shading.color_type='MATERIAL';v.shading.light='STUDIO'
            v.shading.show_cavity=True;v.shading.cavity_type='BOTH'
            v.region_3d.view_rotation=sc.camera.rotation_euler.to_quaternion()
            v.region_3d.view_location=Vector(target);v.region_3d.view_distance=scale*.92
            v.region_3d.view_perspective='ORTHO'
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.view_layer.update()
    for o in [o for o in sc.objects if o.type=='MESH']:
        if o.data.validate():raise ValueError('Malformed mesh '+o.name)
    print('Saved',name, [a for a in assets],len(sc.objects),'objects')
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
    if '--preview' in sys.argv:
        sc.render.filepath=str(out/(name+'.png'))
        sc.render.resolution_percentage=80;sc.cycles.samples=6
        bpy.ops.render.render(write_still=True)

def screen(s,z):
    # Stagger the six pickups parallel to the catalogue camera.
    return (-s*.625,z,s*.78)
def rotate_xz():
    # Unity's repair and fuel props span X (the sidearms span Y).
    rot=Matrix.Rotation(-pi*.5,3,'Z')
    for o in col.objects:
        if o.parent==root:
            o.location=rot@o.location
            o.rotation_euler=(rot@o.rotation_euler.to_matrix()).to_euler()
def wrench():
    begin('wrench','Repair  /  TORQUE · insulated spanner',screen(453,-18),'wrench')
    mount('wrench_shaft')
    plate('Hardened shank',[(-15,-108),(-19,63),(-29,100),(-34,116),(34,116),(29,100),(19,62),(15,-108)],25,T,5)
    box('Palm grip',0,-25,39,134,30,R,8,0,0,5)
    for j in range(9):
        box('Grip chevron',0,-79+j*13,42,9,32,D,3.9,0,0,3)
    for v in [-92,39]:box('Stop band',0,v,43,11,33,O,4.4)
    box('Ferrule',0,68,44,47,32,W,7.8)
    window(0,66,16,23,9,C)
    ring('Socket | hanging loop',0,-122,27,14,25,T,3.1,0,'w',32)
    for s in [-1,1]:
        ring('Socket inset',0,-122,21,14,4.1,K,.85,12*s,'w',20)
    mount('wrench_head',(0,132,0))
    plate('Forged claw',[(-32,90),(-54,115),(-55,175),(-43,221),(-25,221),(-25,163),(-14,152),(14,152),(25,163),(25,221),(43,221),(55,175),(54,115),(32,90)],34,T,5.5)
    for s in (-1,1):
        plate('Claw protector',[(x*s,y) for x,y in [(28,154),(43,144),(54,161),(53,181),(47,202),(29,196)]],39,W,3.9)
        box('Jaw',23*s,188,8,53,29,K,2.1)
        for j in range(6):box('Gripping pad',19*s,168+j*8,5,4.5,26,D,1.28)
        plate('Power case',[(-44,112),(-27,91),(27,91),(44,112),(44,132),(36,145),(-36,145),(-44,132)],8,W,3.5,19*s)
    optic(0,118,23,19,Y)
    for x in [-31,31]:stud(x,119,23,3.4)
    rotate_xz()
def knife():
    begin('knife','Melee  /  GLINT · folding field knife',screen(152,-183),'knife')
    mount('knife_grip')
    box('Tang',0,0,139,35,22,K,5.1)
    plate('Grip',[(-64,21),(37,21),(61,14),(60,-21),(45,-25),(31,-18),(-34,-17),(-45,-23),(-64,-21)],33,W,6.6,0,5)
    box('Grip inset',-7,0,82,38,36,R,8)
    for j in range(6):box('Grip flute',-37+j*12,0,7.4,37,38,D,3.6,0,-.18)
    box('Emitter guard',64,-1,17,90,32,T,5)
    box('Guard band',67,-1,9,72,34,D,3.6)
    for s in [-1,1]:box('Hilt marker',57,-6,10,50,11,O,3.2,11*s)
    optic(44,1,16,10,C)
    stud(-56,0,16.6,3.7)
    ring('Pommel ring',-70,1,16,8,21,K,1.4,0,'w')
    mount('knife_blade',(65,0,0))
    plate('Blade | spine',[(66,19),(124,19),(134,24),(211,23),(267,7),(217,-14),(176,-21),(92,-22),(85,-14),(68,-14)],9.8,L,1.15)
    plate('Blade | dark flat',[(69,17),(133,17),(144,22),(206,21),(257,7),(205,-5),(139,-11),(104,-11),(96,-5),(69,-5)],11,K,1.35)
    plate('Blade | ceramic cleat',[(71,22),(120,22),(135,15),(115,-14),(71,-17)],15,W,2.3)
    stud(87,6,7.4,3.5)
    for s in [-1,1]:
        plate('Blade | lumen channel',[(128,1),(141,7),(202,8),(232,6),(199,3),(141,-2)],1.15,C,.35,5.5*s)
        for i in range(3):box('Guard gill',105+i*6,4,2.8,13,1.4,D,.62,7.5*s,-.25)
def cell(id,s):
    hot=id=='HE'
    accent=O if hot else K
    light=Y if hot else C
    begin(id,'Turret pickup  /  '+('Flare' if hot else 'Prism')+' · '+id,screen(s,-42),id)
    mount(id+'_cell')
    lathe('Core jacket',0,0,0,[(-185,51),(-180,52),(-132,52),(-111,49),(121,49),(135,51),(168,51),(178,45)],A,'v',48)
    for v,r,h,m in [(-187,60,14,K),(-177,55,5,T),(-157,54,12,D),(-137,54,6,T),(-126,54,9,accent),(-50,52,127,W),(66,51,98,W),(12,53,14,K),(17,54,3,light),(118,53,11,accent),(132,52,9,T),(163,52,9,D),(174,50,8,accent)]:
        cyl('Cartridge sleeve',0,v,r,h,m,1.35,0,'v',48)
    for k in range(8):
        a=k*2*pi/8
        for v,l,w,d,m in [(-55,76,12,52,D),(-55,59,5,53,T),(146,16,9,51,K)]:
            o=box('Case strake',0,v,w,l,3.15,m,1.4,d);o.location=Matrix.Rotation(a,3,'Z')@o.location;o.rotation_euler.z=a
    for side in [-1,1]:
        box('ID badge',0,68,64,70,9,D,4,50*side)
        box('Badge lip',0,68,57,59,5.5,accent,2.5,54*side)
        box('Mark',0,50,31,4,1.2,light,.5,57*side)
    text(id,0,75,57.2,28,W)
    mount(id+'_cap',(0,185,0))
    if hot:
        lathe('Flare dome',0,177,0,[(0,44),(16,45),(54,45),(72,43),(86,38),(98,30),(108,20),(112,11)],O,'v',48)
        for z,r,h,m in [(194,46,6,K),(201,46,5,Y),(233,45.5,9,T),(288,17,8,D),(296,13,10,A),(303,10,6,F)]:
            cyl('Flare dome | band',0,z,r,h,m,.92,0,'v',40)
    else:
        lathe('Prism cap',0,173,0,[(0,45),(16,46),(57,40),(82,34),(101,26),(119,15),(130,6),(132,2)],K,'v',40)
        for z,r,h,m in [(194,46,6,T),(199,45,3,C),(226,41.5,5,S),(261,33,5,T)]:
            cyl('Prism cap | band',0,z,r,h,m,.72,0,'v',40)
    rotate_xz()
def can(id,s):
    tone=O if id=='canA' else GREEN
    light=Y if id=='canA' else C
    begin(id,'Fuel  /  Relay · '+id[-1],screen(s,189),id)
    mount(id+'_tank')
    plate('Pressed fuel tank',[(-112,-256),(-112,-35),(-84,14),(80,14),(112,-15),(112,-253),(93,-275),(-93,-275)],126,K,14,0,6)
    plate('Protective shell',[(-109,-252),(-109,-33),(-79,9),(80,9),(109,-20),(109,-251),(88,-269),(-88,-269)],134,W,17,0,6)
    box('Base boot',0,-259,227,33,137,R,13.4,0,0,5)
    box('Boot band',0,-239,221,13,136,tone,5)
    for u in [-85,85]:
        box('Corner bumper',u,-132,27,223,138,S,10.2)
        for z in [-225,-47]:stud(u,z,69,5.25)
    plate('Reinforced shoulder',[(-111,-39),(-111,-22),(-78,15),(76,15),(107,-12),(107,-37)],137,tone,7.8)
    for side in [-1,1]:
        plate('Tank inset',[(-60,-55),(-47,-46),(45,-46),(60,-60),(60,-208),(45,-222),(-44,-222),(-60,-204)],8,S,3.9,65*side)
        for a in [-1,1]:
            bar('Pressed diagonal',(-51,-134-68*a),(51,-134+68*a),17,9,W,4,69*side)
        box('Tank insignia',0,-134,80,84,13,D,6.2,72*side)
        # Die-cut oil droplet in a recessed placard.
        plate('Oil drop',[(-17,-121),(-10,-109),(0,-94),(14,-112),(16,-120),(13,-129),(6,-134),(-6,-134),(-14,-129)],3.1,tone,1.26,78.5*side)
    text('FUEL  '+id[-1],0,-154,79,14.3,W)
    window(0,-25,68.5,72,12,light)
    box('Lower seam',0,-210,87,6.5,136,T,2.5)
    for side in [-1,1]:
        box('Fuel sight housing',112*side,-135,9,162,68,S,4.2)
        box('Fuel sight window',116*side,-135,6,148,42,D,2.6)
        box('Fuel sight glass',119*side,-135,3,126,24,I,1.3)
        for index in range(8):
            box('Fuel index',121*side,-191+16*index,2.7,5,15 if index%2 else 20,light if index<(6 if id=='canA' else 4) else T,1.17)
        for z in [-37,-226]:
            box('Shoulder lip',111*side,z,10,16,100,K,3)
        for z in [-37,-226]:
            for x in [-34,34]:cyl('Band stud',117*side,z,4.6,4,T,.7,x,'u',12)
    mount(id+'_handle',(0,56,0))
    for u in [-1,1]:
        plate('Loop root',[(u*x,y) for x,y in [(46,11),(69,11),(68,47),(59,65),(45,65)]],37,K,4.8)
    box('Handle core',0,56,122,20,35,T,6)
    box('Handle',0,56,92,26,40,R,7)
    for k in range(7):box('Handle tread',-36+12*k,56,7.5,28,41,D,3.1)
    mount(id+'_cap',(84,3,0))
    for z,r,h,m in [(5,26,11,D),(14,19,15,T),(23,23,14,D),(27,24,7,K),(33,19,5,tone)]:
        cyl('Fuel cap',84,z,r,h,m,1.1,0,'v',24)
    for j in range(8):
        a=j*pi/4;cyl('Cap lug',84+22.5*cos(a),24,2.8,12,S,.54,22.5*sin(a),'v',8)
    rotate_xz()
if '--items-only' not in sys.argv and '--plane-only' not in sys.argv:
    service();eagle();thompson();scout()
    finish('guns',1.31,(0,-.004,-.018))
if '--guns-only' not in sys.argv and '--plane-only' not in sys.argv:
    # Clear the first sheet without dropping the shared material palette.
    bpy.data.batch_remove(ids=list(bpy.data.objects)+list(bpy.data.collections)+list(bpy.data.meshes)+list(bpy.data.cameras)+list(bpy.data.lights))
    assets.clear()
    sc.cycles.samples=24
    cell('AP',-423);cell('HE',-251);can('canA',-27);can('canB',229);wrench();knife()
    finish('items',1.195,(0,0,0),(-2.4,3,.86))
# The aircraft shares the hard-surface utilities and the graphite paints.
def skin(label,stations,m,axis=0,side=1,N=32,power=1.0):
    """Elliptic loft. Longitudinal, dihedral and mirrored stations."""
    v=[];f=[]
    def signed(a):return math.copysign(abs(a)**power,a)
    for station in stations:
        if len(station)==4:u,z,rr,tt=station;x=0
        else:x,u,z,rr,tt=station
        for j in range(N):
            a=j*2*pi/N
            if axis==0:v.append(loc(u,z+tt*signed(sin(a)),x+rr*signed(cos(a))))
            else:v.append(loc(u+rr*signed(cos(a)),z+tt*signed(sin(a)),x*side))
    for k in range(len(stations)-1):
        for j in range(N):
            a=k*N+j;b=k*N+(j+1)%N
            f.append((a,b,b+N,a+N))
    f.extend([list(range(N))[::-1],list(range(len(v)-N,len(v)))])
    if axis==1 and side>0:f=[p[::-1] for p in f]
    o=mesh(label,v,f,m)
    for ff in o.data.polygons[-2:]:ff.use_smooth=False
    return o
def pinrod(label,p,q,r,m):
    a=loc(*p);b=loc(*q)
    mid=tuple((i+j)*.5 for i,j in zip(p,q))
    o=cyl(label,mid[0],mid[1],r,(b-a).length*1000,m,r*.16,mid[2],'v',18)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return o
def aircraft():
    begin('Axis_plane_body','Air patrol  /  KESTREL · intercept drone', (4800,0),'Axis_plane')
    root['refit']=root.name;root['origin']='fuselage / -Y forward / +Z up'
    red=mat('Signal crimson','be2436',.48,.29,noise=True)
    wine=mat('Oxide dark','631f2c',.53,.31,noise=True)
    iron=mat('Dark titanium','515e70',.73,.34,noise=True)
    visor=mat('Canopy glass','132b41',.57,.123)
    led=mat('Ruby','ff1525',.22,.24,4.6)
    hot=mat('Lens','ff6751',.12,.21,5.5)
    pearl=mat('Light titanium','b4beca',.68,.31,noise=True)
    # The fat radial cowl and a high glass blister give the patrol a compact,
    # friendly silhouette. The tail boom is pinched and slightly upswept.
    body=[(-4520,1060,24,35),(-4430,1090,145,172),(-4150,1120,244,257),(-3500,1170,294,317),(-2780,1260,367,392),(-1850,1370,439,467),(-1190,1440,560,542),(-310,1540,682,637),(410,1640,752,704),(1020,1710,759,727),(1620,1770,747,726),(2020,1835,712,705),(2490,1900,636,679),(3140,2000,549,592),(3510,2052,463,468)]
    skin('Fuselage | monocoque',body,K,0,1,44,.88)
    for u,v,r in [(-3450,1170,307),(-1930,1362,438),(-1550,1401,502)]:
        skin('Tail bands',[(u-60,v-7,r-8,r+15),(u-48,v-5,r+9,r+29),(u+65,v+6,r+27,r+45),(u+82,v+8,r+16,r+36)],red if u==-1930 else iron,0,1,36,.87)
    skin('Top deck • glazing rim',[(-1470,1710,80,60),(-1120,1760,478,310),(-550,1920,606,461),(0,2020,657,559),(660,2120,687,572),(1080,2160,658,562),(1490,2220,565,426),(1750,2240,413,272),(1870,2200,75,48)],D,0,1,44,.77)
    canopy=[(-1090,1810,61,56),(-782,1910,422,306),(-320,2000,583,515),(220,2120,643,591),(630,2150,643,627),(925,2200,628,588),(1210,2280,559,470),(1520,2350,437,257),(1680,2335,277,75)]
    skin('Smoked canopy',canopy,visor,0,1,48,.76)
    for u,v,w,z,c in [(-334,1999,593,530,iron),(901,2198,639,598,iron),(971,2211,630,582,red)]:
        skin('Canopy | frame',[(u-31,v-8,w-3,z-8),(u-22,v-5,w+10,z+7),(u+22,v+5,w+10,z+7),(u+31,v+9,w-1,z-3)],c,0,1,40,.76)
    for s in [-1,1]:
        bar('Canopy seal',(-487,2016),(1333,2256),68,63,iron,23,635*s)
        bar('Canopy red running light',(-56,2089),(704,2192),28,32,led,13,665*s)
        # Side badges are mounted on a reinforced oval service cover.
        cyl('Service panel',802,1814,291,126,D,29,s*721,'w')
        cyl('Service panel • trim',802,1814,259,49,iron,16,s*784,'w')
        cyl('Service panel • cap',802,1814,220,33,K,8,s*809,'w')
        ring('Service inlay',802,1814,222,207,10,red,1.2,s*829,'w')
        for j in range(8):
            a=j*pi/4
            cyl('Flanged bolt',802+240*cos(a),1814+240*sin(a),14,14,L,2,809*s,'w',8)
    text('09',802,1814,829,211,pearl)
    # Cowling, exhaust stack and hollow radiator.
    skin('Radial cowling',[(1780,1815,704,691),(1930,1824,767,754),(2280,1881,761,739),(2790,1952,726,686),(3170,2001,646,619),(3400,2052,604,578)],iron,0,1,44,.9)
    skin('Cowl | upper lip',[(1900,1828,756,750),(1950,1830,773,764),(2070,1855,772,762),(2097,1859,762,752)],red,0,1,44,.9)
    for s in [-1,1]:
        plate('Exhaust register',[(2018,1814),(2121,1998),(2852,2107),(2983,2000),(2861,1807),(2160,1711)],111,D,35,706*s)
        for j in range(5):
            u,z=2211+142*j,1859+19*j
            bar('Exhaust grilles',(u-63,z-77),(u+40,z+110),93,73,K,26,776*s)
            bar('Exhaust vanes',(u-80,z-78),(u+20,z+111),38,38,red if j==0 else T,13,812*s)
        for j in range(3):
            u=2170+245*j
            cyl('Cowl bolt',u,2120+37*j,25,56,T,5,713*s,'w',8)
    cyl('Radial cowl • lip',3360,2052,616,330,D,40,0,'u',48)
    cyl('Contrast band',3370,2052,624,155,red,15,0,'u',48)
    ring('Intake sleeve',3570,2052,616,479,211,iron,29,0,'u',52)
    ring('Intake lip',3650,2052,592,501,114,T,14,0,'u',52)
    ring('Inner glow',3640,2052,480,457,47,led,7,0,'u',48)
    for j in range(18):
        a=j*pi/9
        pinrod('Cooling vane',(3557,2052+259*cos(a),259*sin(a)),(3566,2052+450*cos(a+.17),450*sin(a+.17)),21,T)
    cyl('Hub shaft',3642,2052,258,218,K,33)
    # Twin swept lifting surfaces with recessed underwing lamps.
    for s in (-1,1):
        stations=[(390,1010,1280,1180,252),(680,1020,1275,1160,252),(1190,1030,1290,1100,234),(2300,980,1360,990,195),(3560,890,1420,854,168),(4510,749,1470,686,141),(4930,637,1511,572,113),(5140,597,1535,376,83),(5240,578,1552,185,34)]
        skin('Wing | swept airfoil',stations,iron,1,s,32,.76)
        for x,u,z,w,h,g,c in [(1280,1024,1295,1097,239,82,K),(2130,988,1349,1018,211,78,K),(3280,913,1409,903,183,75,K),(3970,830,1441,805,171,53,L),(4215,792,1457,763,164,339,red),(4470,754,1469,705,156,58,T)]:
            skin('Wing | recognition cuff',[(x-g*.5,u+g*.06,z-g*.021,w+g*.09,h+2),(x+g*.5,u-g*.06,z+g*.021,w-g*.09,h-2)],c,1,s,32,.76)
        skin('Winglet',[(4690,716,1494,661,141),(5020,630,1512,532,131),(5170,553,1570,378,109),(5250,480,1620,141,52)],K,1,s,28,.81)
        skin('Wingtip light',[(5180,571,1623,334,66),(5240,505,1644,210,62),(5260,480,1655,119,37)],led,1,s,24,.82)
        for x,u in [(1771,1274),(3365,1132)]:
            pinrod('Leading-edge probe',(u,1380+(x-1771)*.048,x*s),(u+946,1380+(x-1771)*.048,x*s),42,T)
            cyl('Probe lamp',u+951,1380+(x-1771)*.048,38,53,led,8,x*s)
        x=2590*s
        lathe('Underslung nacelle',850,1280,x,[(-841,98),(-600,198),(-337,269),(0,307),(660,324),(1050,296),(1170,243)],D,'u',40)
        for u,r,h,c in [(817,321,105,red),(1430,325,530,K),(1480,332,62,L),(1725,323,117,red)]:
            cyl('Nacelle fairing',u,1280,r,h,c,14,x,'u',40)
        ring('Nacelle hood',1920,1280,319,248,290,iron,25,x,'u',40)
        cyl('Nacelle liner',2021,1280,243,69,B,13,x)
        ring('Ruby halo',2054,1280,207,181,28,led,6,x)
        cyl('Bulb',2064,1280,143,61,wine,23,x)
        cyl('Lamp',2096,1280,87,24,hot,11,x)
        for j in range(6):
            a=j*pi/3;cyl('Lamp socket',2065,1280+274*cos(a),13,14,T,1,x+274*sin(a),'u',8)
        # Split tail and small stabilizers.
        skin('Stabilizer',[(165,-3865,1236,655,113),(710,-3938,1298,573,91),(1550,-4098,1422,379,75),(1810,-4130,1481,219,53),(1840,-4144,1491,84,19)],iron,1,s,28,.78)
        skin('Tail stripe',[(1260,-4038,1384,472,96),(1460,-4080,1411,419,93)],red,1,s,28,.78)
    plate('Vertical rudder',[(-4478,1078),(-4465,1733),(-4325,2351),(-4173,2464),(-3931,2462),(-3511,1910),(-2974,1455)],203,K,73,0,5)
    plate('Rudder enamel',[(-4380,2145),(-4325,2351),(-4173,2464),(-3931,2462),(-3708,2166)],212,red,21)
    plate('Rudder inset',[(-4329,2022),(-4329,1421),(-3540,1562),(-3887,2022)],215,iron,27)
    text('09',-4068,1776,110,283,pearl)
    # Independently animated gear.
    g=mount('Axis_plane_gear');g['refit']=g.name
    for s in [-1,1]:
        p=(1712,342,1177*s);q=(1350,1264,804*s)
        pinrod('Landing leg',p,q,75,T);pinrod('Shock strut',(1489,783,992*s),q,112,K)
        pinrod('Support arm',(1712,342,1065*s),(835,1134,1405*s),37,T)
        pinrod('Support arm',(1712,342,1065*s),(1479,1189,1562*s),31,K)
        lathe('Tire',1712,342,1177*s,[(-105,204),(-105,281),(-77,325),(-40,342),(40,342),(77,325),(105,281),(105,204)],R,'w',40,True)
        cyl('Wheel rim',1712,342,209,222,iron,14,1177*s,'w')
        ring('Wheel band',1712,342,182,151,230,T,7,1177*s,'w')
        cyl('Wheel inset',1712,342,141,234,D,11,1177*s,'w')
        cyl('Axle',1712,342,79,256,red,7,1177*s,'w')
        for j in range(7):
            a=2*pi*j/7;cyl('Wheel stud',1712+119*sin(a),342+119*cos(a),12,25,L,2,1294*s,'w',8)
    pinrod('Tail strut',(-3975,158,0),(-3700,946,0),58,T)
    cyl('Tail wheel',-3975,167,167,134,R,34,0,'w')
    cyl('Tail wheel rim',-3975,167,97,141,T,8,0,'w')
    cyl('Tail axle',-3975,167,43,152,D,8,0,'w')
    prop=mount('Axis_plane_prop',(3805,2052.410125732,0));prop['refit']=prop.name
    for j in range(3):
        a=pi+j*2*pi/3
        def blade(name,profile,d,m,b):
            o=plate(name,profile,d,m,b,0,4)
            matx=Matrix.Rotation(-a,3,'Y')@Matrix.Rotation(-pi*.5,3,'Z')
            o.location=matx@(o.location+shift)
            o.rotation_euler=matx.to_euler()
        blade('Rotor | swept paddle',[(-70,205),(-136,563),(-143,1049),(-59,1500),(19,1602),(113,1604),(178,1534),(169,1257),(84,694),(78,218)],105,D,38)
        blade('Rotor | leading edge',[(-124,537),(-146,1048),(-78,1395),(-42,1391),(-111,1047),(-86,539)],111,iron,10)
        blade('Rotor | tip',[(-79,1395),(-57,1496),(19,1604),(113,1604),(177,1530),(172,1398)],114,red,18)
        blade('Rotor | flash',[(-91,1326),(-80,1382),(172,1382),(172,1326)],112,L,11)
    lathe('Spinner',3805,2052.41,0,[(-66,292),(7,376),(103,414),(225,407),(441,351),(552,282),(613,189)],iron,'u',48)
    for u,r,h,c in [(3977,419,92,red),(4195,377,48,D),(4360,281,75,K),(4410,252,48,T),(4432,220,37,D),(4450,192,45,led),(4470,149,47,wine),(4490,99,47,hot)]:
        cyl('Spinner | lens collar',u,2052.41,r,h,c,11,0,'u',44)
    # Rotate the source shapes, preserving identity transforms on animated nodes.
    rot=Matrix.Rotation(pi,3,'Z')
    for o in col.objects:
        if o==root:continue
        o.location=rot@o.location
        if o.type=='MESH':o.rotation_euler=(rot@o.rotation_euler.to_matrix()).to_euler()
if '--guns-only' not in sys.argv and '--items-only' not in sys.argv:
    bpy.data.batch_remove(ids=list(bpy.data.objects)+list(bpy.data.collections)+list(bpy.data.meshes)+list(bpy.data.cameras)+list(bpy.data.lights))
    assets.clear();sc.cycles.samples=24
    aircraft();finish('plane',11.9,(0,4.66,1.43),(13,-21,10))
