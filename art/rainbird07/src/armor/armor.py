"""Let's Tank | Rainbird, crew stations and Sentinel. Self-contained Blender 4.3.2 generators.

Run each target in a fresh Blender process. This writes a new file alongside this
script, overwriting an existing output of the same name. Work in a scratch folder.
  blender -b -t 2 --python-exit-code 1 -P armor.py                 # sherman.blend
  blender -b -t 2 --python-exit-code 1 -P armor.py -- interior     # cabin.blend
  blender -b -t 2 --python-exit-code 1 -P armor.py -- enemy        # enemy.blend

For a small test still add 'preview' to the arguments after '--'. Units are metres,
Z up. Rainbird's nose points along +Y. Sentinel faces -Y at its original assembly
offset. Nodes are compatible with the reference poses. Native materials require
vertex-colour baking with a single primitive per mesh before game integration.
"""
import bpy, bmesh, math, os, sys
from math import radians as D, pi, cos, sin, tan, sqrt, atan2
from mathutils import Vector, Euler, Matrix
from pathlib import Path
ROOT=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.unit_settings.system='METRIC'; S.unit_settings.length_unit='METERS'
S.name='LT | Armor'
def color(c):
    return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
def finish(name,c,metal=.15,rough=.31,power=0,weather=None):
    m=bpy.data.materials.new('LT.A | '+name)
    m.use_nodes=True; m.diffuse_color=color(c);m.metallic=metal; m.roughness=rough
    N=m.node_tree.nodes; L=m.node_tree.links.new; p=N.get('Principled BSDF'); q=p.inputs
    q['Base Color'].default_value=color(c)
    q['Metallic'].default_value=metal; q['Roughness'].default_value=rough
    if power:
        q['Emission Color'].default_value=color(c); q['Emission Strength'].default_value=power
    if weather:
        q['Coat Weight'].default_value=.27; q['Coat Roughness'].default_value=.27
        def n(kind,x,y):
            a=N.new('ShaderNode'+kind);a.location=(x,y);return a
        coord=n('TexCoord',-1210,40)
        # Small, widely dispersed scars on enamel, plus abrasion at panel edges in Cycles.
        tex=n('TexNoise',-1000,100); tex.inputs['Scale'].default_value=54;tex.inputs['Detail'].default_value=4;tex.inputs['Roughness'].default_value=.68
        L(coord.outputs['Object'],tex.inputs['Vector'])
        geo=n('NewGeometry',-1000,-380)
        gain=n('Math',-750,-350); gain.operation='MULTIPLY_ADD'; L(geo.outputs['Pointiness'],gain.inputs[0]);gain.inputs[1].default_value=1.55;gain.inputs[2].default_value=-.79
        mx=n('Math',-530,130);mx.operation='ADD'; L(tex.outputs[0],mx.inputs[0]);L(gain.outputs[0],mx.inputs[1])
        ramp=n('ValToRGB',-320,210); e=ramp.color_ramp.elements
        e[0].position=.32; e[0].color=color(c); e[1].position=.815; e[1].color=color(weather)
        a=e.new(.796);a.color=tuple(.85*f for f in color(c)[:3])+(1,)
        L(mx.outputs[0],ramp.inputs[0]); L(ramp.outputs[0],q['Base Color'])
        ro=n('MapRange',-400,-90);ro.inputs['To Min'].default_value=rough-.10;ro.inputs['To Max'].default_value=rough+.135
        L(tex.outputs[0],ro.inputs[0]);L(ro.outputs[0],q['Roughness'])
        bump=n('Bump',-300,-400); bump.inputs['Strength'].default_value=.15; bump.inputs['Distance'].default_value=.00075
        L(tex.outputs[0],bump.inputs['Height']);L(bump.outputs[0],q['Normal'])
    return m
W=finish('Sea salt | worn enamel','DFE5E3',.28,.265,weather='61584F')
P=finish('Pearl | ceramic inserts','F2F1E8',.18,.245)
G=finish('Dove | cast composite','9AACAF',.38,.34,weather='595350')
Dk=finish('Slate | deep plates','30404C',.61,.32,weather='687781')
B=finish('Basalt | painted steel','17232E',.52,.33)
K=finish('Carbon | recess','090F17',.18,.43)
R=finish('Graphite | tire','20272C',.04,.57)
I=finish('Titanium | brushed','64747E',.79,.32)
H=finish('Nickel | bright cut','A7B8C4',.83,.21)
T=finish('Brake | heat darkened','534A45',.67,.34)
O=finish('Signal | lacquer','EB681F',.24,.29,weather='524638')
A=finish('Copper | anodized','D08D46',.64,.275)
C=finish('Glacier | active','36E2FF',.15,.16,3.8)
C2=finish('Cryo | lens','C3F5FF',.02,.13,8)
U=finish('Amber | active','FF9E27',.05,.2,3.2)
V=finish('Stop | marker','F34120',.04,.23,1.65)
F=finish('Optical | interference','064160',.5,.115)
L=finish('Display | recessed','0F2C40',.22,.18,.36)
Y=finish('Bakelite | upholstery','504842',.02,.48)
cache={}
X=(0,pi/2,0); J=(pi/2,0,0); Z=(0,0,0)
def collection(name):
    global col
    col=bpy.data.collections.new(name); S.collection.children.link(col); return col
def obj(name,mesh,loc,rot=Z,parent=None):
    ob=bpy.data.objects.new(name,mesh); col.objects.link(ob)
    if parent:
        ob.parent=parent; loc=Vector(loc)-Vector(parent['_anchor'])
    ob.location=loc
    if isinstance(rot,Matrix): ob.rotation_euler=rot.to_euler()
    else: ob.rotation_euler=rot
    return ob
def node(name,loc=Z,parent=None,axis=''):
    ob=obj(name,None,loc,parent=parent);ob['_anchor']=tuple(float(q) for q in loc)
    ob.empty_display_type='PLAIN_AXES';ob.empty_display_size=.065
    if axis:ob['Joint']=axis
    return ob
def piece(name,par,pos,m,key,make,rot=Z,b=0,k=2,smooth=False):
    token=(m.name,key)
    if token not in cache:
        verts,faces=make(); me=bpy.data.meshes.new(name+' | mesh')
        me.from_pydata(verts,[],faces);me.materials.append(m); me.update()
        if smooth or b:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(44))
        cache[token]=me
    ob=obj(name,cache[token],pos,rot,par)
    if b:
        mod=ob.modifiers.new('Fillet','BEVEL'); mod.width=b;mod.segments=k;mod.harden_normals=True;mod.limit_method='ANGLE';mod.angle_limit=.52
        norm=ob.modifiers.new('Plate normals','WEIGHTED_NORMAL');norm.keep_sharp=True;norm.weight=75
    return ob
def bridge(a,j,k):
    return [(a+i,a+(i+1)%k,a+j+(i+1)%k,a+j+i) for i in range(k)]
def close(rings,loop=False):
    l=len(rings[0]);v=sum(rings,[]);f=[]
    for j in range(len(rings)-1):f.extend(bridge(j*l,l,l))
    if loop:f.extend(bridge(len(v)-l,l-len(v),l))
    else:f+=[tuple(range(l-1,-1,-1)),tuple(range(len(v)-l,len(v)))]
    return v,f
def box(p,name,pos,d,m=W,b=0,k=2,rot=Z):
    def geo():
        x,y,z=(q/2 for q in d)
        return close([[(-x,-y,a),(x,-y,a),(x,y,a),(-x,y,a)] for a in (-z,z)])
    return piece(name,p,pos,m,('b',tuple(d)),geo,rot,b,k)
def profile(p,name,pos,steps,m,rot=Z,n=32,loop=False,smooth=True):
    # ordered profile from rear to front, (z,radius). Last steps form the return of a hollow part.
    def geo():
        return close([[(r*cos(2*pi*j/n),r*sin(2*pi*j/n),z) for j in range(n)] for z,r in steps],loop)
    return piece(name,p,pos,m,('s',tuple(steps),n,loop,smooth),geo,rot,smooth=smooth)
def cyl(p,name,pos,r,d,m=I,rot=Z,n=24,b=0):
    h=d/2; steps=((-h,r-b),(-h+b,r),(h-b,r),(h,r-b)) if b else ((-h,r),(h,r))
    return profile(p,name,pos,steps,m,rot,n,False,n>=12)
def band(p,name,pos,r,t,d,m=I,rot=Z,n=32,b=0):
    h=d/2
    a=((-h,r-b),(-h+b,r),(h-b,r),(h,r-b),(h,r-t+b),(h-b,r-t),(-h+b,r-t),(-h,r-t+b)) if b else ((-h,r),(h,r),(h,r-t),(-h,r-t))
    return profile(p,name,pos,a,m,rot,n,True)
def loft(p,name,pos,steps,m,rot=Z,s=7,loop=False,b=0):
    # steps: (height,width,length,rounding,xoffset,yoffset)
    def geo():
        rings=[]
        for st in steps:
            h,w,l,r,*xy=st;x,y=xy if xy else (0,0)
            u=w/2-r;v=l/2-r
            rings.append([(x+sx*u+r*cos((i+j/s)*pi/2),y+sy*v+r*sin((i+j/s)*pi/2),h) for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for j in range(s+1)])
        return close(rings,loop)
    return piece(name,p,pos,m,('l',tuple(steps),loop,s),geo,rot,b,2,True)
def pill(p,name,pos,d,r,m=W,edge=.01,rot=Z,s=6):
    w,l,h=d; e=min(edge,h*.44,r*.87)
    ts=[(-h/2,w-2*e,l-2*e,r-e),(-h/2+e,w,l,r),(h/2-e,w,l,r),(h/2,w-2*e,l-2*e,r-e)]
    return loft(p,name,pos,ts,m,rot,s)
def pipe(p,name,a,b,r,m,n=12):
    v=Vector(b)-Vector(a)
    return cyl(p,name,(Vector(a)+Vector(b))*.5,r,v.length,m,v.to_track_quat('Z','Y').to_matrix(),n)
def rail(p,name,points,r,m,n=10):
    # mitered joins
    def geo():
        q=[Vector(z) for z in points]; rings=[];normal=None
        for i,t in enumerate(q):
            a=(q[i]-q[i-1]).normalized() if i else (q[1]-q[0]).normalized()
            b=(q[i+1]-q[i]).normalized() if i<len(q)-1 else a
            u=(a+b).normalized()
            normal=normal if normal is not None else u.orthogonal().normalized()
            v=u.cross(normal).normalized()
            if v.length<.1: v=u.orthogonal().normalized()
            normal=v.cross(u).normalized()
            rings.append([tuple(t+r*(normal*cos(j*2*pi/n)+v*sin(j*2*pi/n))) for j in range(n)])
        return close(rings)
    return piece(name,p,Z,m,('rail',tuple(points),r,n),geo,smooth=True)
def bolt(p,pos,r=.024,rot=Z,m=H):
    return cyl(p,'Hex lock',pos,r,r*.65,m,rot,6)
def decal(p,name,pos,poly,m,rot=Z,h=.002):
    def geo():return close([[(x,y,z) for x,y in poly] for z in (-h/2,h/2)])
    return piece(name,p,pos,m,('dec',tuple(poly),h),geo,rot)
def matrot(a=0,b=0,c=0): return Euler((D(a),D(b),D(c))).to_matrix()
# Exterior master is authored nose toward -Y. The final rigid coordinate change
# preserves the game's zero local rotations and puts its nose toward +Y.
def side(s): return matrot(90,0,s*90)
def optic(p,x,y,z,r,m=C,core=C2):
    for name,a,b,dep,off,base in [
        ('Sock',1.22,1.22,.48,.04,K),('Outer seal',1.15,.15,.34,.24,I),('Ceramic hood',1.10,.12,.36,.32,W),
        ('Index gasket',.985,.183,.19,.37,B),('Diaphragm',.84,.14,.14,.415,H),('Collector',.72,.72,.08,.352,F),
        ('Iris',.67,.042,.037,.414,m),('Inner ring',.596,.052,.052,.419,I),('Seal',.54,.05,.043,.43,F)]:
        if b==a:cyl(p,name,(x,y-off*r,z),a*r,dep*r,base,J,40,.026*r)
        else: band(p,name,(x,y-off*r,z),a*r,b*r,dep*r,base,J,40)
    profile(p,'Convex aperture',(x,y,z),[(d*r,a*r) for d,a in [(.36,.50),(.447,.50),(.509,.445),(.557,.315),(.57,.16)]],core,J,40)
    for i in range(6):bolt(p,(x+r*.91*cos(pi*i/3),y-r*.475,z+r*.91*sin(pi*i/3)),r*.048,J,H)
def roadwheel(p,s,y,z,r,end):
    h=node('Idler' if end else 'Road wheel',(s*1.115,y,z),p,'X spin')
    def q(a):return (s*(1.115+a),y,z)
    cyl(h,'Tire',q(0),r,.367,R,X,32,.023)
    band(h,'Steel rim',q(.18),r*.85,.037,.031,I,X,32)
    cyl(h,'Pressed well',q(.179),r*.769,.04,B,X,32,.009)
    band(h,'Accent',q(.203),r*.737,.011,.012,O if end else G,X,32)
    cyl(h,'Bearing cage',q(.211),r*.482,.052,I,X,12,.009)
    cyl(h,'Hub',q(.24),r*.31,.042,W if not end else O,X,24,.009)
    cyl(h,'Lock',q(.266),r*.14,.016,B,X,6)
    for k in range(8):
        a=k*pi/4
        bolt(h,(q(.204)[0],y+r*.603*cos(a),z+r*.603*sin(a)),r*.057,X,T if end else H)
        if end:box(h,'Drive lug',(s*1.115,y+r*.97*cos(a),z+r*.97*sin(a)),(.28,.049,.08),I,.005,1,(a,0,0))
def running(hull):
    for s in (-1,1):
        p=node('SuspensionL' if s>0 else 'SuspensionR',Z,hull);sg=side(s)
        box(p,'Suspension beam',(s*1.025,0,.695),(.3,4.52,.48),B,.08,3)
        for y in (-2.241,2.241):roadwheel(p,s,y,.755,.302,True)
        for y in (-1.475,-.738,0,.738,1.475): roadwheel(p,s,y,.438,.344,False)
        for y in (-1.11,-.369,.369,1.11):
            cyl(p,'Return roller',(s*1.115,y,.892),.155,.29,R,X,20,.011)
            cyl(p,'Return hub',(s*1.115,y,.892),.096,.32,G,X,16,.01)
            for d in (-1,1):
                pipe(p,'Swing arm',(s*1.205,y+.23*d,.486),(s*1.235,y,.764),.061,I)
        for y in (-1.985,-.994,0,.994,1.985):
            box(p,'Upper seal',(s*1.352,y,1.167),(.127,.988,.281),K,.045,3)
            pill(p,'Skirt',(s*1.4,y,1.119),(.971,.386,.098),.074,G if abs(y)>1.1 else W,.018,sg)
            pill(p,'Rub rail',(s*1.449,y,1.013),(.816,.071,.018),.031,Dk,.005,sg,3)
            for j in (-1,1):bolt(p,(s*1.457,y+j*.39,1.19),.028,X,I)
            if abs(y)>.1:
                for j in (-1,1):box(p,'Shoe clip',(s*1.459,y+j*.222,1.292),(.042,.099,.194),I,.014)
            else:
                for j in range(-2,3):box(p,'Cooler fin',(s*1.457,y+j*.103,1.182),(.018,.051,.138),B,.007,2,(D(-22)*s,0,0))
    # One shared, multimaterial link. Replicate the 84-link original belt path exactly.
    base=node('Shoe pattern',Z)
    box(base,'Plate',Z,(.45,.125,.064),I,.009,1)
    box(base,'Rubber',(.0,0,.033),(.352,.112,.026),R,.006,1)
    cyl(base,'Pivot',(0,.061,0),.023,.467,Dk,X,10)
    for s in (-1,1):
        box(base,'Chevron',(s*.085,0,.05),(.173,.036,.016),Dk,0,1,(0,0,s*.22))
        cyl(base,'Pin',(s*.234,.061,0),.014,.01,H,X,6)
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    verts=[];faces=[];ind=[]; paints=[I,R,Dk,H];obs=list(base.children)
    for ob in obs:
        me=ob.evaluated_get(dg).data;off=len(verts)
        verts.extend([tuple(ob.matrix_basis@v.co) for v in me.vertices])
        faces.extend([tuple(off+k for k in f.vertices) for f in me.polygons])
        ind.extend([paints.index(ob.data.materials[0])]*len(me.polygons))
    for ob in obs+[base]: bpy.data.objects.remove(ob,do_unlink=True)
    me=bpy.data.meshes.new('Shared tread • 84 per belt')
    me.from_pydata(verts,[],faces);me.update()
    for m in paints: me.materials.append(m)
    for f,i in zip(me.polygons,ind):f.material_index=i
    path=[(-2.59,.69),(-2.58,.94),(-2.4,1.10),(2.38,1.10),(2.56,.94),(2.60,.70),(2.52,.51),(1.87,.075),(1.70,.042),(-1.70,.042),(-1.88,.08),(-2.5,.51),(-2.59,.69)]
    lengths=[math.dist(a,b) for a,b in zip(path,path[1:])]
    for sign in (1,-1):
        for k in range(84):
            u=(k+.5)*sum(lengths)/84
            for i,h in enumerate(lengths):
                if u<h: break
                u-=h
            a=Vector(path[i]); delta=Vector(path[i+1])-a
            y,z=a+delta*(u/h)
            obj('Link',me,(sign*1.115,y,z),(atan2(delta.y,delta.x),0,0),hull)
def grip(p,x,y,z,w,r=.017,m=I):
    rail(p,'Grab handle',[(x+t*w,y,z+u*w) for t,u in [(-.5,0),(-.5,.175),(-.421,.246),(.421,.246),(.5,.175),(.5,0)]],r,m)
    for t in (-.5,.5):cyl(p,'Foot',(x+t*w,y,z),r*1.6,r*1.5,T,Z,12)
def insignia(p,pos,rot,scale=1,m=P):
    # stylised swift
    for sign in (-1,1):
        for i in range(3):
            poly=[(.02+i*.022,.029-i*.077),(.26-i*.049,.123-i*.09),(.205-i*.05,.047-i*.085),(.024+i*.022,-.022-i*.077)]
            if sign>0:poly.reverse()
            decal(p,'Feather',pos,[(sign*x*scale,z*scale) for x,z in poly],m,rot)
    decal(p,'Beak',pos,[(0,-.161*scale),(.042*scale,.014*scale),(0,.096*scale),(-.042*scale,.014*scale)],O,rot)
def hullbody(hull):
    p=hull
    loft(p,'Keel',Z,[(.266,1.403,3.96,.18),(.337,1.652,4.132,.25),(.791,1.805,5.133,.27),(1.23,1.811,5.155,.302)],Dk,b=.026)
    loft(p,'Perimeter gasket',Z,[(1.12,2.621,5.083,.35),(1.239,2.827,5.282,.392),(1.369,2.821,5.284,.392)],B,b=.024)
    loft(p,'Monocoque',Z,[(1.251,2.75,5.19,.32),(1.32,2.83,5.26,.352),(1.431,2.83,5.255,.376),(1.57,2.69,4.9,.438,0,.09),(1.614,2.56,4.715,.447,0,.114),(1.635,2.409,4.531,.469,0,.147)],W,b=.014)
    front=node('Nose | recovery', (0,-2.44,1.155),p)
    loft(front,'Bow',Z,[(.463,1.404,1.58,.21,0,-1.51),(.693,1.675,1.535,.242,0,-1.887),(.859,1.706,1.562,.242,0,-1.924),(1.113,1.771,1.595,.263,0,-1.886),(1.273,1.754,1.443,.311,0,-1.852)],G,b=.028)
    pill(front,'Intake',(0,-2.681,.9),(1.218,.409,.116),.123,B,.022,J)
    pill(front,'Inlet',(0,-2.745,.913),(.765,.236,.046),.067,K,.009,J)
    for i in range(-4,5):box(front,'Vent blade',(i*.074,-2.766,.917),(.036,.03,.19),I,.006,2,(0,.28,0))
    for s in (-1,1):
        x=s*.653
        box(front,'Recovery cheek',(x,-2.562,.822),(.241,.3,.396),Dk,.062,3)
        band(front,'Tow eye',(x,-2.752,.849),.102,.044,.119,O,X,28,.008)
        pipe(front,'Eye axle',(x-.086,-2.753,.85),(x+.086,-2.753,.85),.035,H)
        for yy in (-2.575,-2.469):
            bolt(front,(x,yy,1.022),.029,Z,H)
    pill(front,'Front fascia',(0,-2.602,1.368),(1.689,.398,.153),.134,Dk,.024,J)
    pill(front,'Badge',(0,-2.69,1.359),(.669,.353,.123),.086,W,.022,J)
    insignia(front,(0,-2.753,1.366),J,.898,B)
    # Bow gun and its alternative on the original pitch / yaw pivot.
    x=-.54;z=1.399;y=-2.457
    cyl(front,'Ball seat',(x,y-.195,z),.177,.211,B,J,32,.016)
    band(front,'Gimbal',(x,y-.279,z),.152,.038,.082,I,J,36,.007)
    for mg in ['BowGun','HeavyMG']:
        h=node(mg,(x,y,z),hull,'X pitch / Z yaw')
        fst=mg=='HeavyMG'
        profile(h,'Pan sphere',(x,y,z),[(.23,.108),(.32,.116),(.348,.099),(.38,.071)],T,J)
        cyl(h,'Cooling jacket',(x,y-.553,z),.074 if fst else .047,.39,Dk,J,24,.008)
        for i in range(5):band(h,'Finned collar',(x,y-.412-i*.044,z),.091 if fst else .057,.02,.017,H if i==0 else I,J,20)
        band(h,'Bore',(x,y-.754,z),.078 if fst else .054,.023,.106,B,J,24,.005)
        band(h,'Muzzle stripe',(x,y-.754,z),.08 if fst else .057,.01,.032,O if fst else H,J,24)
        if fst:box(h,'Range finder',(x+.081,y-.522,z),(.082,.214,.095),G,.017)
    optic(front,.554,-2.704,1.391,.137,U,U)
    for s in (-1,1):
        x=s*1.132;f=node('Mudguard',(x,-2.121,1.406),hull);rg=side(s)
        box(f,'Forehead',(x,-2.104,1.428),(.651,1.185,.512),W,.173,5)
        pill(f,'Inset',(x,-2.675,1.393),(.539,.341,.097),.154,B,.026,J)
        optic(f,x,-2.722,1.403,.136)
        for d in (-1,1):
            pill(f,'Position lamp',(x+d*.202,-2.726,1.391),(.047,.136,.022),.022,U if d==s else C,.005,J,4)
        grip(f,x,-2.209,1.681,.322)
        # Deposited fender stripes
        box(f,'Flight mark',(x,-1.919,1.685),(.393,.087,.006),O,.002,1)
        box(f,'Flight mark',(x,-1.848,1.685),(.393,.024,.006),B,.002,1)
        for i in range(3):
            y0=(i-1)*.99
            box(p,'Shoulder',(s*1.21,y0,1.476),(.469,.98,.284),W,.082,4)
            pill(p,'Panel',(s*1.438,y0,1.446),(.747,.19,.033),.055,Dk,.009,rg)
            if i==1:
                for j in range(4):
                    pill(p,'Telemetry',(s*1.459,y0+.148*(j-1.5),1.45),(.117,.047,.019),.018,U if j==0 else C,.005,rg,3)
            else:
                for j in range(7):box(p,'Cooling vane',(s*1.458,y0+.086*(j-3),1.447),(.029,.029,.116),I,.006,1,(-.288*s,0,0))
            for d in (-1,1):
                bolt(p,(s*1.275,y0+d*.342,1.625),.025,Z,I)
        box(p,'Quarter',(s*1.159,2.033,1.445),(.57,1.093,.411),W,.111,4)
        pill(p,'Tail lamp',(s*1.137,2.588,1.395),(.408,.197,.079),.07,B,.013,J)
        for j in (-1,0,1):
            pill(p,'Brake',(s*1.137+j*.106,2.632,1.398),(.089,.106,.019),.023,U if j==s else V,.006,J)
        # shoulder deck and rear cooling
        x=s*.623
        pill(p,'Heat exchanger',(x,1.856,1.639),(1.038,1.12,.086),.132,Dk,.022)
        cyl(p,'Exhaust fan',(x,1.876,1.686),.409,.018,K,Z,36)
        for i in range(10):
            a=i*pi/5
            box(p,'Impeller',(x+.228*cos(a),1.876+.228*sin(a),1.696),(.331,.101,.02),I,.006,1,(0,0,a+.4))
        cyl(p,'Motor',(x,1.876,1.706),.124,.038,G,Z,20,.009)
        for j in range(-3,4):box(p,'Outlet',(x+j*.103,1.876,1.735),(.043,.916,.063),B,.011,2,(0,.22,0))
        grip(p,s*1.206,2.23,1.645,.249)
        # Rear stowage
        box(p,'Radiator',(s*.48,2.516,1.271),(.9,.357,.578),Dk,.088,4)
        for j in range(-2,3):box(p,'Radiator grille',(s*.48,2.707,1.276+j*.083),(.707,.045,.047),I,.01,2,(.247,0,0))
        for j in (-1,1):
            band(p,'Exhaust',(s*.534+j*.13,2.663,.865),.116,.029,.278,T,J,20,.01)
            cyl(p,'Pipe interior',(s*.534+j*.13,2.658,.865),.088,.02,K,J,20)
    for s in (-1,1):
        pill(p,'Prow viewport',(s*.636,-1.901,1.624),(.527,.259,.157),.096,I,.033)
        pill(p,'Glass',(s*.636,-2.025,1.653),(.376,.058,.033),.016,F,.008,J)
        pill(p,'Sight',(s*.636,-2.045,1.651),(.275,.018,.013),.007,C,.003,J)
    cyl(p,'Turret race',(0,-.29,1.67),1.023,.146,B,Z,64,.021)
    band(p,'Traverse stripe',(0,-.29,1.666),1.036,.021,.028,O,Z,64)
def guns(t):
    z=2.17;y=-1.17;p=node('Mantlet',(0,y,z),t,'X pitch')
    cyl(p,'Trunnion',(0,y,z),.295,.779,Dk,X,44,.035)
    for s in (-1,1):
        cyl(p,'Axle',(s*.387,y,z),.188,.083,I,X,32,.016)
        cyl(p,'Hub',(s*.437,y,z),.13,.038,O,X,32,.009)
    pill(p,'Barbette',(0,y-.098,z),(.71,.651,.383),.242,W,.067,J)
    profile(p,'Armoured collar',(0,y,z),[(.231,.316),(.289,.332),(.328,.327),(.367,.296),(.491,.27),(.512,.24)],Dk,J,52)
    for i in range(10):
        a=i*pi/5
        bolt(p,(.28*cos(a),y-.36,z+.28*sin(a)),.025,J,H)
    profile(p,'Dust boot',(0,y,z),[(.449,.236),(.511,.254),(.577,.245),(.691,.195),(.735,.19)],R,J,48)
    for j in range(4):band(p,'Bellow',(0,y-.491-j*.059,z),.266-j*.015,.038,.037,B,J,44,.006)
    for name in ('Cannon','LongGun'):
        g=node(name,(0,y,z),p,'Y recoil')
        long=name=='LongGun'; end=2.98 if long else 2.50
        profile(g,'Cold bore',(0,y,z),[(.597,.151),(.787,.165),(1.004,.144),(end-.14,.105)],I,J,44)
        profile(g,'Guide',(0,y,z),[(.72,.187),(.755,.209),(.857,.209),(.887,.193),(1.321,.183),(1.356,.161)],W,J,48)
        band(g,'Clamping rail',(0,y-.827,z),.216,.019,.059,O,J,44)
        for j in range(3):band(g,'Index',(0,y-1.365-j*.057,z),.166-j*.003,.026,.042,B,J,36,.006)
        for s in (-1,1):
            for j in range(-1,2): box(g,'Bolt notch',(s*.19,y-1.095-j*.093,z),(.023,.042,.084),Dk,.007,2,(.317,0,0))
        if long:
            cyl(g,'Fin pack',(0,y-2,z),.157,.624,B,J,32,.015)
            for j in range(8):band(g,'Fin',(0,y-1.775-j*.069,z),.178,.037,.036,H,J,32,.008)
        else:
            band(g,'Pressure band',(0,y-1.72,z),.158,.031,.088,T,J,36,.008)
        # Hollow flared brake
        profile(g,'Bore lining',(0,y-end,z),[(-.56,.133),(-.33,.152),(-.026,.146),(0,.13),(0,.091),(-.017,.082),(-.316,.082)],B,J,44,True)
        profile(g,'Shroud',(0,y-end,z),[(-.552,.148),(-.519,.168),(-.455,.166),(-.388,.197),(-.116,.197),(-.079,.17),(-.079,.139),(-.552,.118)],W if not long else Dk,J,44,True)
        band(g,'Safety marking',(0,y-end+.157,z),.2,.014,.079,O,J,44)
        band(g,'Lip',(0,y-end+.033,z),.164,.024,.041,H,J,44,.007)
        band(g,'Ready',(0,y-end+.429,z),.181,.017,.021,C,J,44)
        for i in range(8):
            a=i*pi/4
            box(g,'Port',(sin(a)*.193,y-end+.298,z+cos(a)*.193),(.102,.157,.013),B,.006,2,(0,a,0))
def turret(h):
    p=node('Turret',(0,-.29,1.70),h,'Z yaw')
    loft(p,'Lower ring',Z,[(1.708,1.803,2.15,.762,0,-.085),(1.828,2.091,2.414,.688,0,-.03),(2.145,2.115,2.469,.587,0,-.049),(2.56,1.979,2.322,.617,0,-.061)],Dk,b=.017)
    loft(p,'Dome',Z,[(1.858,2.097,2.405,.675,0,-.055),(1.941,2.179,2.562,.653,0,-.065),(2.217,2.202,2.602,.669,0,-.074),(2.396,2.161,2.534,.658,0,-.063),(2.531,2.038,2.32,.636,0,-.081),(2.6,1.842,2.103,.584,0,-.095),(2.626,1.637,1.911,.515,0,-.106)],W,s=10,b=.012)
    # Main optic on a broad, rounded gunner's mask
    pill(p,'Sensor well',(.604,-1.219,2.226),(.664,.659,.351),.242,B,.056,J,9)
    optic(p,.625,-1.406,2.248,.237)
    for i in range(3):
        cyl(p,'Satellite',(.849,-1.381,2.072+.049*i),.018,.04,U if i==0 else C,J,12)
    pill(p,'Range module',(-.611,-1.255,2.247),(.552,.42,.263),.111,G,.041,J)
    pill(p,'Spectrometer',(-.611,-1.392,2.247),(.471,.331,.094),.088,B,.021,J)
    optic(p,-.691,-1.447,2.262,.103,U,U)
    for j in range(3):
        pill(p,'Receiver',(-.486,-1.444,2.19+j*.076),(.109,.021,.017),.01,C if j else I,.003,J,3)
    guns(p)
    for s in (-1,1):
        rg=side(s)
        pill(p,'Cheek seal',(s*1.069,-.102,2.216),(1.479,.611,.112),.194,B,.03,rg)
        pill(p,'Cheek',(s*1.109,-.107,2.232),(1.417,.574,.136),.186,P,.04,rg)
        for j in (-1,1):
            for k in (-1,1):
                bolt(p,(s*1.188,-.107+j*.555,2.232+k*.171),.024,X,I)
        # Signal stripe and custom 07 recessed number
        for j in range(2):
            box(p,'Belt mark',(s*1.181,-.505+j*.092,2.234),(.008,.10 if j==0 else .029,.488),O if j==0 else B,.002,1,(.25,0,0))
        def label(y,z):return (s*1.181,-.015+s*y,2.249+z)
        for j in (-1,1):
            box(p,'Stencil',label(-.108+j*.071,0),(.009,.044,.249),Dk,.002,1)
            box(p,'Stencil',label(-.108,j*.123),(.009,.135,.048),Dk,.002,1)
        box(p,'Stencil',label(.121,.123),(.009,.186,.048),Dk,.002,1)
        box(p,'Stencil',label(.144,-.019),(.009,.052,.266),Dk,.002,1,(-s*.317,0,0))
        for j in range(4):
            box(p,'Tally',label(-.146+j*.055,-.187),(.009,.037,.01),O if j<2 else I)
        # smoke launchers
        for j in range(3):
            at=(s*(.925+j*.069),.613+j*.134,2.209-j*.044)
            a=Vector((.28*s,-.418,.864)).normalized()
            orr=a.to_track_quat('Z','Y').to_matrix()
            cyl(p,'Smoke cup',at,.089,.41,B,orr,22,.015)
            cyl(p,'Collar',Vector(at)+a*.135,.096,.067,I,orr,22,.007)
            cyl(p,'Copper cap',Vector(at)+a*.206,.071,.017,T,orr,22)
            pipe(p,'Mount',(.653*s,.688,2.072),at,.061,Dk)
        p0=(s*.762,.462,2.555)
        cyl(p,'Aerial base',p0,.097,.123,B,Z,20,.017)
        for j in range(4):cyl(p,'Boot',(s*.762,.462,2.643+j*.034),.068-.006*j,.024,I,Z,18,.005)
        tip=(s*.841,.635,3.839 if s<0 else 3.347)
        pipe(p,'Antenna',(s*.762,.462,2.73),tip,.013,Dk)
        cyl(p,'Beacon',tip,.024,.084,O,Z,12,.005)
        rail(p,'Hand rail',[(s*.951,-.607,2.486),(s*.967,-.607,2.602),(s*.967,-.552,2.639),(s*.967,.105,2.639),(s*.967,.162,2.606),(s*.951,.162,2.495)],.021,I)
    # Rear utility pod
    box(p,'Bustle',(0,1.149,2.17),(1.624,.574,.651),G,.163,5)
    for j in (-1,1):
        pill(p,'External bin',(j*.387,1.428,2.186),(.707,.469,.078),.097,B,.014,J)
        for u in range(-2,3):box(p,'Louvre',(j*.387,1.466,2.186+u*.068),(.529,.056,.036),I,.009,2,(.283,0,0))
        grip(p,j*.398,1.161,2.493,.316)
    # Cupola with periscopes, hatch and rescue bar
    for s in (-1,1):
        x=s*.429;y=.148 if s>0 else -.232
        r=.407 if s>0 else .339
        cyl(p,'Socket',(x,y,2.628),r,.128,B,Z,40,.018)
        cyl(p,'Castle',(x,y,2.691),r*.982,.096,G,Z,40,.019)
        for j in range(8):
            a=j*pi/4
            box(p,'Periscope',(x+r*.972*sin(a),y-r*.972*cos(a),2.676),(.152,.036,.069),F,.013,2,(0,0,a))
        hing=node('Hatch • commander' if s>0 else 'Hatch • loader',(x,y+r*.705,2.763),p,'X hinge')
        cyl(hing,'Hatch',(x,y,2.755),.86*r,.075,W,Z,44,.014)
        cyl(hing,'Pressing',(x,y,2.79),.677*r,.036,P,Z,44,.01)
        grip(hing,x,y-.111,2.805,.245)
        for i in (-1,1):
            box(hing,'Hinge',(x+i*.128,y+r*.749,2.782),(.081,.136,.071),I,.015)
            cyl(hing,'Hinge pin',(x+i*.128,y+r*.739,2.796),.034,.123,B,X,16)
        if s>0: insignia(hing,(x,y+.049,2.81),Z,.635,Dk)
    pill(p,'Top sensor',(.084,-.873,2.638),(.478,.276,.203),.061,Dk,.017)
    pill(p,'Window',(.084,-1.009,2.662),(.392,.083,.035),.039,F,.011,J)
    pill(p,'Scan',(.084,-1.03,2.662),(.287,.021,.018),.01,C,.003,J)
def hide_tree(o,flag):
    for e in [o]+list(o.children_recursive):e.hide_set(flag);e.hide_render=flag
def savefile(name):
    for ar in bpy.context.screen.areas:
        if ar.type=='VIEW_3D':
            a=ar.spaces.active
            a.overlay.show_extras=False;a.overlay.show_floor=False;a.overlay.show_relationship_lines=False
            a.shading.type='SOLID';a.shading.color_type='MATERIAL'; a.shading.show_cavity=True;a.shading.cavity_type='BOTH'
            a.region_3d.view_distance=8 if name=='sherman' else 6.4
            a.region_3d.view_location=(0,0,1 if name=='sherman' else .56)
            a.region_3d.view_rotation=Vector((4,-7,-3) if name=='sherman' else (-4,4,-6)).to_track_quat('-Z','Y')
    for t in bpy.data.objects:
        if '_anchor' in t:del t['_anchor']
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(name+'.blend')),compress=True)
def preview(name,eye,aim,w):
    S.render.engine='CYCLES'; S.cycles.samples=4;S.cycles.use_denoising=False;S.cycles.max_bounces=3; S.cycles.device='CPU'
    S.render.resolution_x=844;S.render.resolution_y=636;S.render.resolution_percentage=100
    S.world=bpy.data.worlds.new('Lightbox');S.world.color=(.22,.26,.31)
    S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'
    cam=bpy.data.cameras.new('Preview')
    cam.type='ORTHO';cam.ortho_scale=w
    S.camera=obj('Preview',cam,eye);S.camera.rotation_euler=(Vector(aim)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    for pos,energy,size,c in [((4,4,7),750,5,(1,.87,.76)),((-4,-5,6),1200,4,(.6,.78,1)),((-6,5,4),215,4,(.65,.84,1))]:
        li=bpy.data.lights.new('Softbox','AREA');li.energy=energy;li.size=size;li.color=c
        l=obj('Softbox',li,pos);l.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    box(None,'Floor',(0,0,-.173 if name.startswith('cabin') else -.061),(60,60,.06),B)
    S.render.filepath=str(ROOT/(name+'.png'));bpy.ops.render.render(write_still=True)
def exterior():
    collection('01   Body'); h=node('Hull');hullbody(h)
    collection('02   Track sets'); running(h)
    collection('03   Rotating assembly');turret(h)
    exchange=matrot(0,0,180)
    for ob in list(S.objects):
        ob.location=exchange@ob.location
        ob.rotation_euler=(exchange@ob.rotation_euler.to_matrix()@exchange.transposed()).to_euler()
    for me in set(o.data for o in S.objects if o.type=='MESH'):me.transform(exchange.to_4x4())
    bpy.context.view_layer.update()
    for name in ['LongGun','HeavyMG']:hide_tree(bpy.data.objects[name],True)
    savefile('sherman')
    if 'preview' in sys.argv: preview('sherman',(-6,8,4.9),(0,.35,1.3),7.15)
    if 'rear' in sys.argv:preview('rear',(6,-8,5.5),(0,.35,1.3),7.15)
if __name__=='__main__' and 'interior' not in sys.argv and 'enemy' not in sys.argv:exterior()
STATIONS={
'Swiftinsignia_0': (0.95465803, 0.78663665, 1.60099995, 0.90441221, 0, 0, -0.42665979) ,
'Castturretringandrevolvingplatform_0': (0, 0, 0, 1, 0, 0, 0) ,
'hatch_0': (0.46000001, -0.42999986, 2.01999998, 1, 0, 0, 0) ,
'hatch_1': (0.46000001, -0.42999986, 2.11999989, 1, 0, 0, 0) ,
'hatch_2': (0.46000001, -0.42999986, 2.11999989, 1, 0, 0, 0) ,
'lamp_0': (0.56, 0.5800001, 1.88, 1, 0, 0, 0) ,
'lamp_1': (-0.44999999, -0.68999988, 1.88, 1, 0, 0, 0) ,
'rack_0': (-1, -0.04, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot0_0': (-1, -0.34, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot0_1': (-1, -0.34, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot0_2': (-1, -0.34, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot1_0': (-1, -0.14, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot1_1': (-1, -0.14, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot1_2': (-1, -0.14, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot2_0': (-1, 0.06, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot2_1': (-1, 0.06, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot2_2': (-1, 0.06, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot3_0': (-1, 0.25999999, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot3_1': (-1, 0.25999999, 0, 0.70710683, 0, 0, 0.70710671) ,
'slot3_2': (-1, 0.25999999, 0, 0.70710683, 0, 0, 0.70710671) ,
'fixed_0': (0, -0.08999991, 1.24000001, 1, 0, 0, 0) ,
'fixed_1': (0.56, 0.87000006, 0.70499992, 1, 0, 0, 0) ,
'fixed_2': (-0.55247998, -1.10611987, 1.44336009, 4e-08, 0, 0, -1) ,
'fixed_3': (0, -1.20499992, 0.9000001, 4e-08, 0, 0, -1) ,
'fixed_4': (0, 0, 0, 1, 0, 0, 0) ,
'breech_0': (0, -0.08999991, 1.24000001, 1, 0, 0, 0) ,
'breech_1': (0.193, -0.11199991, 1.14400005, 1, 0, 0, 0) ,
'breech_2': (0, -0.1099999, 1.24000001, 1, 0, 0, 0) ,
'tools_0': (-0.86000001, -0.62, 0, 0.44721365, 0, 0, 0.89442718) ,
'wrench_0': (-0.77999997, -0.55999994, 0.45000002, 0.44721365, 0, 0, 0.89442718) ,
'gun_0': (0.56, 0.87000006, 1.05974984, 1, 0, 0, 0) ,
'elevate_0': (0.3493, 0.74100006, 1.09200001, 1, 0, 0, 0) ,
'traverse_0': (0.77069998, 0.74100006, 1.09200001, 1, 0, 0, 0) ,
'fire_0': (0.56, 0.77110004, 1.05416, 1, 0, 0, 0) ,
'scope_0': (0.56, 0.82700014, 1.36461985, 1, 0, 0, 0) ,
'channel_0': (-0.06912, -1.09843993, 1.41360009, 4e-08, 0, 0, -1) ,
'power_0': (-0.19295999, -1.09843993, 1.40640008, 4e-08, 0, 0, -1) ,
'mic_0': (-0.34079999, -1.07539988, 1.39488018, 4e-08, 0, 0, -1) ,
'radio_0': (0, -1.20499992, 1.39488018, 4e-08, 0, 0, -1) ,
'observe_0': (0.43000001, -0.96499985, 1.72000015, 4e-08, 0, 0, -1) ,
'chart_0': (-0.20100001, -1.15999985, 1.71500015, 4e-08, 0, 0.03998926, -0.99920017) ,
'mag_0': (1.00729549, -0.38435042, 1.27699995, 0.64222556, 0, 0, -0.76651585) ,
'ammo_0': (0.97295719, -0.54887962, 1.27699995, 0.64222556, 0, 0, -0.76651585) ,
'armory_0': (1.08500004, -0.1929999, 1.46200001, 0.64222556, 0, 0, -0.76651573) ,
'canRack_0': (0.025, -1.08000004, 0.54000008, 4e-08, 0, 0, -1) ,
'canA_0': (0.16500001, -1.08000004, 0.54000008, 4e-08, 0, 0, -1) ,
'canA_1': (0.16500001, -1.08000004, 0.54000008, 4e-08, 0, 0, -1) ,
'canB_0': (-0.115, -1.08000004, 0.54000008, 4e-08, 0, 0, -1) ,
'canB_1': (-0.115, -1.08000004, 0.54000008, 4e-08, 0, 0, -1) ,
'filler_0': (0.433, -0.98399997, 0.73500007, 4e-08, 0, 0, -1) ,
'filler_1': (0.433, -0.98399997, 0.73500007, 4e-08, 0, 0.32876912, -0.94441044) ,
'filler_2': (0.433, -1.02855909, 0.82345051, 4e-08, 0, 0.32876912, -0.94441044) ,
'drive_0': (-0.62480003, 1.57249999, 0, 1, 0, 0, 0) ,
'drive_1': (-0.77745003, 2.33211064, 0.70786536, 0.99638969, -0.08489764, 0, 0) ,
'drive_2': (-0.47215, 2.33211064, 0.70786536, 0.99638969, -0.08489764, 0, 0) ,
'drive_3': (-0.62480003, 2.42307997, 0.69224983, 0.99638969, -0.08489764, 0, 0) ,
'drive_4': (-0.62480003, 2.48839998, 0, 1, 0, 0, 0) ,
'ignition_0': (-0.62480003, 2.36082745, 0.73247164, 0.99638969, -0.08489764, 0, 0) ,
'left_0': (-0.95920998, 2.1589601, 0.18885984, 1, 0, 0, 0) ,
'brake_0': (-0.75472999, 2.08938003, 0.11785984, 1, 0, 0, 0) ,
'right_0': (-0.29039001, 2.1589601, 0.18885984, 1, 0, 0, 0) ,
'forward_0': (-0.49487001, 2.08938003, 0.11785984, 1, 0, 0, 0) ,
'mg_0': (0.62480003, 1.57249999, 0, 1, 0, 0, 0) ,
'mg_1': (0.62480003, 2.23280001, 0.13229984, 1, 0, 0, 0) ,
'mg_2': (0.62480003, 2.23280001, 0.13229984, 1, 0, 0, 0) ,
'mg_3': (0.62480003, 2.23280001, 0, 1, 0, 0, 0) ,
'trigger_0': (0.80088001, 2.12204003, 0.95447981, 1, 0, 0, 0) ,
'belt_0': (0.28542, 2.24699998, 0.13229984, 1, 0, 0, 0) ,
'belt_1': (0.28542, 2.24699998, 0.13229984, 1, 0, 0, 0) ,
'Hulldriversandenginebulkhead_0': (0, 0, 0, 1, 0, 0, 0) ,
}
# Cabin. All dimensions in station-local space, -Y toward the operator.
def dial(p,x,y,z,r=.124,a=1.3):
    cyl(p,'Cup',(x,y,z),r,.067,B,J,36,.009)
    cyl(p,'Dial',(x,y-.035,z),r*.881,.018,L,J,36)
    band(p,'Chrome bezel',(x,y-.042,z),r*.989,r*.105,.026,H,J,36)
    for i in range(21):
        v=pi*(-.254+i*.075)
        box(p,'Tick',(x+r*.723*cos(v),y-.048,z+r*.723*sin(v)),(.018 if i%4==0 else .009,.005,.004),U if i<4 else C,rot=(0,-v,0))
    box(p,'Needle',(x+r*.34*cos(a),y-.055,z+r*.34*sin(a)),(.89*r,.008,.009),O,.001,1,(0,-a,0))
    cyl(p,'Spindle',(x,y-.061,z),r*.119,.019,H,J,12)
def display(p,x,y,z,w,h):
    pill(p,'Screen seal',(x,y,z),(w,h,.049),.038,B,.009,J)
    pill(p,'Glass',(x,y-.027,z),(w-.037,h-.037,.014),.026,L,.005,J)
    for k in range(11):
        height=h*(.19+.22*(1+cos(k*1.217+.7))*.87)
        box(p,'Spectrum',(x+w*(k-5)*.069,y-.036,z-h*.316+.5*height),(w*.038,.003,height),C if k<8 else U)
    box(p,'Scanline',(x,y-.036,z+h*.298),(w*.768,.004,.005),C)
def floorplate(p,x,y,w,l):
    pill(p,'Floor plate',(x,y,.017),(w,l,.035),.072,Dk,.009)
    for i in (-1,1):
        for j in (-1,1):
            bolt(p,(x+i*(w/2-.064),y+j*(l/2-.064),.036),.017,Z,I)
    for i in range(-3,4):
        box(p,'Anti-slip',(x,y+i*.087*l,.037),(.68*w,.042,.014),R,.006,2)
def room(st):
    p=st('Hulldriversandenginebulkhead_0')
    pill(p,'Chassis pan',(0,.594,-.059),(2.832,4.397,.116),.366,B,.021)
    for s in (-1,1):
        box(p,'Kick wall',(s*1.334,.591,.219),(.151,3.62,.459),G,.069,3)
        rail(p,'Service line',[(s*1.234,-1.236,.215),(s*1.234,2.233,.215),(s*1.087,2.487,.215)],.038,I)
        rail(p,'Luminaire',[(s*1.256,-1.254,.384),(s*1.256,2.219,.384)],.015,C)
        for y in (-1,-.26,.59,1.45,2.243):
            box(p,'Bulkhead cleat',(s*1.318,y,.314),(.198,.145,.621),W,.03)
            bolt(p,(s*1.314,y,.63),.031)
    box(p,'Engine wall',(0,-1.39,.447),(2.343,.318,.89),Dk,.136,4)
    for x in (-.745,0,.745):
        pill(p,'Access panel',(x,-1.237,.466),(.704,.696,.066),.094,G,.017,J)
        for i in range(-3,4):
            box(p,'Vent',(x,-1.201,.449+.069*i),(.534,.031,.035),B,.009,2)
    p=st('Castturretringandrevolvingplatform_0')
    cyl(p,'Basket',(0,0,.016),1.229,.041,B,Z,64)
    band(p,'Turntable',(0,0,.06),1.239,.12,.075,I,Z,64,.012)
    band(p,'Index',(0,0,.099),1.192,.025,.008,C,Z,64)
    cyl(p,'Floor disk',(0,0,.047),1.116,.049,Dk,Z,64,.008)
    for i in range(24):
        a=pi*i/12
        box(p,'Traverse tick',(1.15*cos(a),1.15*sin(a),.102),(.048,.037 if i%3==0 else .018,.009),O if i%3==0 else R,rot=(0,0,a))
        if i%6 in [2,3,4]:
            box(p,'Rail',(1.111*cos(a),1.111*sin(a),.208),(.139,.282,.214),G,.029,3,(0,0,a))
    # Four vertical frame ribs and a detachable overhead module.
    for i in [3.71,5.76,2.53,.57]:
        x,y=1.271*cos(i),1.271*sin(i)
        box(p,'Rib',(x,y,1.165),(.106,.103,1.769),G,.023,2,(0,0,i))
        for z in (.714,1.68):
            box(p,'Clasp',(x,y,z),(.128,.138,.1),I,.014,2,(0,0,i))
        box(p,'Workstrip',(x-.055*cos(i),y-.055*sin(i),1.206),(.014,.046,.76),C,.005,2,(0,0,i))
    band(p,'Overhead',(0,0,1.984),1.347,.144,.133,W,Z,56,.023)
    band(p,'Seal',(0,0,1.915),1.331,.062,.034,B,Z,56)
    p=st('hatch_0')
    band(p,'Cupola',Z,.403,.074,.177,Dk,Z,48,.014)
    band(p,'Latch guide',(0,0,.079),.389,.047,.036,I,Z,48,.009)
    for i in range(12):bolt(p,(.362*cos(i*pi/6),.362*sin(i*pi/6),.103),.019,Z,O if i%3==0 else H)
    for j in (-1,1):
        pipe(p,'Slide',(0,.373*j,.069),(.642*j,.373*j,.069),.023,I)
        pipe(p,'Slide',(0,.373*j,.069),(-.642*j,.373*j,.069),.023,I)
        pipe(p,'Crossrail',(-.986,.374*j,.012),(.794,.374*j,.012),.042,G)
        q=st('hatch_'+str(1 if j<0 else 2))
        for m,r,z in [(W,.333,0),(B,.302,-.036),(G,.246,-.048)]:
            poly=[(j*(r*cos(i*pi/24)+.006),r*sin(i*pi/24)) for i in range(-12,13)]
            if j<0:poly.reverse()
            ob=decal(q,'Sliding leaf',(0,0,z),poly,m,Z,.066 if m==W else .021)
            mo=ob.modifiers.new('Safety edge','BEVEL');mo.width=.009;mo.segments=3
        rail(q,'Release',[(j*.118,-.128,-.045),(j*.118,-.128,-.116),(j*.118,.128,-.116),(j*.118,.128,-.045)],.016,O)
        grip(q,.152*j,0,.029,.161)
        q=st('lamp_'+str(1 if j<0 else 0))
        cyl(q,'Ceiling spot',(0,0,.045),.148,.141,W,Z,32,.027)
        band(q,'Gasket',(0,0,-.027),.131,.03,.041,Dk,Z,32)
        cyl(q,'Diffuser',(0,0,-.034),.11,.047,C2 if j<0 else U,Z,28,.018)
        for i in (-1,0,1):
            pipe(q,'Cage',(-.123,i*.055,-.061),(.123,i*.055,-.061),.007,I)
    p=st('Swiftinsignia_0')
    box(p,'Panel mount',(.017,.067,0),(.169,.142,.281),I,.027,3)

    pill(p,'Crew plate',Z,(.411,.277,.057),.088,B,.013,J)
    insignia(p,(0,-.031,0),J,.662)
    for j in (-1,1):bolt(p,(j*.168,-.028,-.065),.013,J)
def drive(st):
    for i in ('drive','mg'):
        p=st(i+'_0')
        cyl(p,'Swivel base',(0,0,.099),.233,.113,B,Z,32,.021)
        cyl(p,'Slide',(0,0,.221),.099,.22,I,Z,22,.015)
        for j in range(3):band(p,'Boot',(0,0,.17+.048*j),.121,.019,.035,R,Z,20,.007)
        pill(p,'Seat pan',(0,0,.329),(.592,.561,.118),.145,W,.031)
        box(p,'Cushion',(0,.029,.419),(.534,.451,.139),R,.064,5)
        for j in range(-2,3):box(p,'Pad',(0,.021+j*.078,.486),(.373,.069,.025),Dk,.012,3)
        for s in (-1,1):
            box(p,'Side bolster',(s*.245,.018,.471),(.096,.452,.134),Y,.043,4)
            box(p,'Seat buckle',(s*.228,-.126,.552),(.064,.107,.057),O,.014)
        box(p,'Back shell',(0,-.219,.529),(.568,.147,.359),G,.064,4,(.207,0,0))
        box(p,'Lumbar pad',(0,-.153,.568),(.503,.121,.271),R,.048,4,(.207,0,0))
        for j in range(-2,3):box(p,'Cooling slot',(j*.074,-.289,.553),(.041,.041,.116),B,.013,2,(.207,0,0))
    p=st('drive_4')
    floorplate(p,0,-.553,1.205,1.492)
    box(p,'Dash support',(0,.066,.565),(1.266,.259,1.106),G,.107,4)
    pill(p,'Driver viewport',(0,-.058,1.008),(.853,.172,.06),.055,B,.015,J)
    pill(p,'Glass',(0,-.088,1.004),(.716,.087,.019),.033,F,.006,J)
    for s in (-1,1):
        box(p,'Strut',(s*.569,-.026,.598),(.106,.206,1.103),W,.032,3)
    p=st('drive_3')
    pill(p,'Instrument binnacle',Z,(1.054,.431,.16),.103,W,.034,J)
    pill(p,'Dashboard',(0,-.077,0),(.927,.369,.061),.089,B,.015,J)
    for s in (-1,1):
        dial(p,s*.233,-.119,.015,.148,1.53+.774*s)
        for j in range(-2,3):
            cyl(p,'Status',(s*.407,-.113,j*.047),.015,.016,U if j<0 else C,J,14)
        for j in (-1,1):bolt(p,(s*.464,-.073,j*.153),.014,J,I)
        q=st('drive_'+str(1 if s<0 else 2))
        box(q,'Pointer strip',(.028*s,-.087,-.084),(.123,.009,.016),C if s<0 else U,.003,1)
        q=st('brake_0' if s<0 else 'forward_0')
        box(q,'Pedal',(0,0,.126),(.193,.089,.237),I,.026,3,(-.35,0,0))
        for j in range(-2,3):box(q,'Rubber',(0,-.041+j*.011,.143+j*.032),(.161,.025,.02),R,.006,2,(-.35,0,0))
        q=st('left_0' if s<0 else 'right_0')
        cyl(q,'Pivot',Z,.093,.132,B,X,26,.017)
        for i in (-1,1):cyl(q,'Cap',(i*.069,0,0),.051,.017,O,X,18)
        pipe(q,'Lever',Z,(0,-.169,.599),.026,I)
        for j in range(5):
            cyl(q,'Bellows',(0,-.012*j,.043*j),.085-j*.009,.042,R,(.275,0,0),18,.006)
        cyl(q,'Handle',(0,-.176,.602),.048,.231,B,(.275,0,0),20,.012)
        for j in range(3):cyl(q,'Grip',(0,-.155-j*.016,.529+j*.055),.05,.029,I,(.275,0,0),16,.006)
        cyl(q,'Release',(0,-.212,.717),.036,.034,O,(.275,0,0),18,.005)
    q=st('ignition_0')
    cyl(q,'Starter',(0,-.074,0),.064,.082,H,J,24,.011)
    cyl(q,'Switch',(0,-.118,0),.048,.019,U,J,22,.006)
    p=st('mg_3')
    floorplate(p,0,-.315,1.249,1.489)
    p=st('mg_2')
    box(p,'Bow mount',(0,.274,.543),(1.262,.287,1.106),G,.102,4)
    pill(p,'Machinegun shield',(0,.131,.937),(.899,.401,.102),.169,Dk,.022,J)
    display(p,.356,.111,.563,.384,.246)
    p=st('mg_1')
    box(p,'Receiver',(0,.017,.984),(.284,.765,.223),Dk,.042,3)
    box(p,'Feed cover',(0,.027,1.098),(.302,.436,.083),W,.028,3)
    for i in range(5):box(p,'Gills',(0,.085-.047*i,1.141),(.216,.022,.009),B,.004,2)
    optic(p,0,-.356,.986,.083)
    rail(p,'Guard',[(-.126,-.181,1.117),(-.126,-.181,1.242),(.126,-.181,1.242),(.126,-.181,1.117)],.016,I)
    p=st('trigger_0')
    rail(p,'Handgrip',[(-.062,0,.138),(.049,0,.101),(.049,0,-.137),(-.05,0,-.161)],.031,B)
    box(p,'Trigger',(0,0,.022),(.049,.041,.096),O,.007)
    p=st('belt_1')
    box(p,'Magazine support',(0,.071,.456),(.384,.302,.827),B,.045,4)
    box(p,'Magazine',(0,.007,.653),(.369,.325,.453),W,.059,4)
    for i in range(-1,2):box(p,'Stamping',(i*.086,-.151,.636),(.053,.024,.262),G,.011)
    p=st('belt_0')
    for i in range(9):
        cyl(p,'Belt cartridge',(-.114+.043*i,-.035,.914+.115*sin(i*.326)),.02,.235,A,J,12,.005)
        cyl(p,'Belt clip',(-.114+.043*i,-.019,.914+.115*sin(i*.326)),.023,.062,B,J,12)
def firecontrol(st):
    p=st('fixed_0')
    cyl(p,'Chamber',(0,.879,.018),.258,.949,I,J,34,.026)
    for i in range(4):cyl(p,'Shroud',(0,.882+i*.117,.018),.29,.063,B,J,30,.012)
    p=st('breech_0')
    pill(p,'Breech barrel',(0,.336,0),(.502,.483,.684),.116,Dk,.041,J)
    pill(p,'Chamber cover',(0,.317,.208),(.527,.113,.557),.054,W,.021,J)
    for i in range(-1,2):box(p,'Vent',(i*.132,.331,.263),(.076,.384,.015),B,.007)
    pill(p,'Aperture',(0,.028,0),(.442,.402,.066),.114,G,.014,J)
    for s in (-1,1):
        cyl(p,'Return rod',(s*.241,.544,-.121),.038,.993,H,J,18,.006)
        cyl(p,'Sleeve',(s*.241,.239,-.121),.067,.429,B,J,22,.009)
        for j in range(3):band(p,'Clamp',(s*.241,.098+j*.144,-.121),.074,.013,.034,O if j==0 else H,J,22)
        for j in (-1,1):bolt(p,(s*.166,-.009,j*.125),.018,J)
    p=st('breech_1')
    rail(p,'Release',[(0,.031,0),(.071,-.033,.032),(.071,-.057,.271)],.019,I)
    cyl(p,'Lever grip',(.071,-.057,.229),.026,.141,O,Z,18,.009)
    p=st('breech_2')
    cyl(p,'Socket',Z,.132,.06,B,J,36,.009)
    band(p,'Closed bolt',(0,-.029,0),.126,.028,.051,T,J,36,.007)
    band(p,'Index',(0,-.049,0),.108,.008,.021,U,J,34)
    cyl(p,'Bolt',(0,-.036,0),.088,.014,K,J,32)
    p=st('fixed_1')
    for s in (-1,1):
        cyl(p,'Pedestal',(s*.302,.082,-.122),.046,1.013,I,Z,20,.008)
        cyl(p,'Stand',(s*.302,.082,.049),.068,.411,B,Z,20,.008)
    p=st('gun_0')
    pill(p,'Gun station',(0,.033,.027),(.947,.532,.192),.106,W,.037,J)
    pill(p,'Trim',(0,-.055,.035),(.853,.451,.047),.093,Dk,.009,J)
    for i in (-1,1):
        q=st('elevate_0' if i<0 else 'traverse_0')
        band(q,'Hand wheel',Z,.189,.041,.042,R,J,36,.009)
        band(q,'Detail',(0,-.022,0),.18,.009,.013,O if i<0 else H,J,36)
        cyl(q,'Boss',(0,.023,0),.067,.139,I,J,26,.013)
        cyl(q,'Center',(0,-.048,0),.036,.024,O if i<0 else C,J,16,.006)
        for j in range(3):
            a=j*2*pi/3+i*.39
            pipe(q,'Spoke',Z,(.173*cos(a),0,.173*sin(a)),.015,H)
        cyl(q,'Crank',(.162*i,-.072,0),.028,.158,B,J,18,.006)
        cyl(q,'Button',(.162*i,-.155,0),.022,.018,O,J,18)
    p=st('fire_0')
    cyl(p,'Safety',(0,-.018,0),.077,.092,I,J,28,.011)
    cyl(p,'Fire',(0,-.069,0),.057,.059,V,J,24,.012)
    p=st('scope_0')
    pill(p,'Rangefinder',(0,.018,.043),(.563,.266,.359),.112,W,.038,J)
    for j in (-1,1):
        cyl(p,'Sight',(j*.136,-.165,.059),.115,.16,B,J,28,.014)
        optic(p,j*.136,-.234,.059,.079,C,F)
    display(p,0,-.162,-.07,.311,.101)
    p=st('fixed_4')
    cyl(p,'Gunner stem',(.653,.264,.234),.067,.341,H,Z,18)
    pill(p,'Post',(.653,.264,.126),(.503,.42,.061),.094,G,.018)
    box(p,'Perch',(.653,.262,.419),(.482,.383,.117),R,.054,4)
    for i in range(-2,3):box(p,'Rib',(.653+i*.077,.262,.472),(.064,.237,.026),Dk,.011)
def stores(st):
    p=st('rack_0')
    pill(p,'Ready rack',(0,0,.162),(.871,.36,.154),.084,G,.026)
    pill(p,'Backing',(0,.131,.584),(.874,.767,.077),.09,Dk,.018,J)
    for s in (-1,1):box(p,'Stanchion',(s*.427,.037,.546),(.054,.185,.78),W,.019)
    for k in range(4):
        q=st('slot%d_0'%k)
        cyl(q,'Shell cup',(0,0,.249),.091,.093,B,Z,20,.014)
        band(q,'Safety',(0,0,.548),.086,.016,.052,O,Z,24)
        box(q,'Carrier',(0,.084,.543),(.076,.078,.139),I,.013)
        for j in (1,2):
            r=st('slot%d_%d'%(k,j))
            cyl(r,'Case',(0,0,.408),.068,.296,A,Z,24,.006)
            profile(r,'Tip',Z,[(.542,.067),(.668,.067),(.715,.06),(.776,.032),(.811,.007)],W if j==1 else Dk,Z,24)
            for i in range(3):cyl(r,'Band',(0,0,.594+i*.043),.069,.022,O if j==1 else C,Z,20)
    p=st('tools_0')
    pill(p,'Cradle',(0,.051,.467),(.503,.809,.117),.117,G,.027,J)
    pill(p,'Tool tray',(0,.003,.534),(.405,.547,.049),.069,B,.012,J)
    box(p,'Tool box',(0,-.056,.254),(.469,.293,.29),W,.051,4)
    box(p,'Latch',(0,-.206,.308),(.117,.027,.122),O,.013)
    p=st('wrench_0')
    box(p,'Shank',(0,0,.169),(.041,.033,.268),H,.012)
    box(p,'Wrench grip',(0,0,.132),(.054,.046,.127),O,.013)
    band(p,'Wrench',(.0,0,.032),.043,.016,.033,H,J,16,.003)
    for s in (-1,1):
        box(p,'Jaw',(s*.042,0,.309),(.028,.037,.081),H,.008,2,(0,s*.263,0))
    box(p,'Crown',(0,0,.272),(.098,.043,.053),I,.012)
    p=st('armory_0')
    for i in (-1,1):
        box(p,'Armory upright',(i*.371,.044,-.498),(.083,.113,1.176),I,.021)
        box(p,'Station foot',(i*.371,.044,-1.138),(.123,.31,.075),G,.019)
    pill(p,'Armory shell',(0,.057,0),(.872,.46,.059),.069,Dk,.013,J)
    insignia(p,(0,.089,0),matrot(-90,180,0),.89)
    for i in (-1,1):
        for j in (-1,1):bolt(p,(i*.351,.088,j*.173),.017,J)

    pill(p,'Arms rack',Z,(1.002,.696,.081),.11,G,.019,J)
    for i in range(-2,3):
        box(p,'Rail',(0,-.051,i*.116),(.854,.046,.047),B,.012)
        for j in (-1,1):
            box(p,'Retention tab',(j*.344,-.089,i*.116),(.06,.069,.065),O if i==2 else H,.012)
    for name in ('ammo_0','mag_0'):
        p=st(name)
        box(p,'Pod',(.0,-.069,0),(.136,.102,.253),G if name.startswith('a') else Dk,.027,3)
        for j in range(3):box(p,'Stamp',(.0,-.119,-.064+j*.043),(.096,.009,.012),I,.003)
        box(p,'Clip',(.0,-.125,.083),(.071,.018,.018),O,.004)
    p=st('canRack_0')
    box(p,'Trellis',(0,.109,-.257),(.303,.14,.469),I,.029)

    box(p,'Cradle',(.0,0,-.005),(.619,.257,.072),I,.027,3)
    box(p,'Shield',(0,.119,.18),(.601,.054,.387),B,.014)
    for j in (-1,1):
        p=st('can'+('A' if j>0 else 'B')+'_0')
        box(p,'Tank',(0,0,.178),(.251,.161,.329),O if j>0 else W,.037,4)
        for s in (-1,1):
            box(p,'Reinforcement',(0,-.083,.179),(.031,.013,.246),G,.005,2,(0,s*.738,0))
        pill(p,'Label',(0,-.094,.186),(.113,.086,.018),.024,B,.006,J,3)
        box(p,'Unit',(0,-.105,.186),(.076,.008,.019),U if j>0 else C,.002)
        grip(p,.037,0,.342,.133,.011)
        p=st('can'+('A' if j>0 else 'B')+'_1')
        cyl(p,'Stopper',(-.069,0,.352),.042,.04,B,Z,14,.006)
        cyl(p,'Seal',(-.069,0,.372),.034,.014,A,Z,12)
    p=st('filler_0')
    rail(p,'Filler neck',[(0,.091,-.318),(0,.091,-.091),(0,.042,.051),(0,.0,.085)],.096,I,24)
    p=st('filler_1')
    cyl(p,'Cap',Z,.117,.087,B,J,24,.013)
    band(p,'Index',(0,-.048,0),.106,.016,.037,O,J,24)
    p=st('filler_2')
    box(p,'Stopper link',(0,.042,-.097),(.057,.174,.028),I,.011)

    box(p,'Handle',(0,-.037,-.093),(.115,.057,.036),H,.013)
def command(st):
    p=st('fixed_3')
    pill(p,'Radio back',(0,.187,.432),(1.71,.732,.075),.136,Dk,.019,J)
    for s in (-1,1):
        for j in range(6):
            box(p,'Heat sink',(s*.522,.235,.173+j*.093),(.47,.043,.049),I,.011)
        for j in (-1,1):
            bolt(p,(s*.796,.228,.432+j*.237),.022,J,H)
    insignia(p,(0,.228,.464),matrot(-90,180,0),.958)
    box(p,'Badge light',(0,.223,.212),(.28,.021,.021),C,.007)
    for i in (-1,1):
        box(p,'Support',(i*.421,-.008,.015),(.147,.307,.168),I,.022)

    box(p,'Rear wall',(0,.106,.321),(1.847,.127,1.126),G,.058,3)
    for x in (-.707,.707):
        box(p,'Trunk',(x,.008,.129),(.308,.224,1.021),B,.069,4)
        for i in range(-2,3):
            box(p,'Louver',(x,-.116,.027+i*.049),(.239,.039,.031),I,.011)
    p=st('radio_0')
    pill(p,'Transceiver',(0,.018,.014),(1.284,.422,.281),.097,W,.037,J)
    pill(p,'Panel',(0,-.113,.011),(1.213,.363,.052),.09,Dk,.019,J)
    display(p,-.317,-.139,.031,.491,.217)
    for j in range(5):
        box(p,'Preset',(-.5+j*.093,-.149,-.111),(.076,.036,.044),U if j==0 else G,.009)
    for i in range(-3,4):
        box(p,'Speaker slot',(.488+i*.022,-.146,.019),(.013,.024,.202),B,.006)
    for j,r in [('channel',.084),('power',.054)]:
        p=st(j+'_0')
        cyl(p,'Knob',(0,-.067,0),r,.103,B,J,26,.011)
        band(p,'Knurling',(0,-.104,0),r*.944,r*.103,.027,H,J,26)
        box(p,'Tick',(0,-.122,r*.46),(.012,.013,.057),C if j=='channel' else U,.004)
        for i in range(11):
            a=i*pi/5.5
            box(p,'Groove',(r*cos(a),-.072,r*sin(a)),(.009,.061,.011),I,.002,1,(0,-a,0))
    p=st('mic_0')
    box(p,'Handset',(0,-.091,0),(.154,.117,.293),B,.052,4)
    for i in range(-3,4):
        box(p,'Grille',(0,-.149,.056+i*.019),(.094,.011,.009),I,.003)
    box(p,'PTT',(-.078,-.097,-.029),(.023,.046,.126),O,.009)
    rail(p,'Cable',[(.0,-.084,-.117),(.0,-.084,-.27),(.046,-.082,-.318),(.216,-.05,-.336),(.257,.022,-.248)],.014,R)
    p=st('fixed_2')
    cyl(p,'Indicator',Z,.021,.138,U,Z,14,.005)
    p=st('observe_0')
    box(p,'Rangefinder mount',(0,.149,0),(.194,.369,.139),G,.027)

    pill(p,'Periscope',(0,.031,.039),(.277,.374,.199),.078,W,.033,J)
    optic(p,0,-.083,.006,.105)
    p=st('chart_0')
    pill(p,'Chart plate',(0,.0,.044),(.456,.237,.046),.043,G,.011,J)
    display(p,0,-.023,.046,.417,.204)
def interior():
    S.name='LT | Cabin'
    from mathutils import Quaternion
    created={}
    def st(key):
        assert key not in created,key
        frame=STATIONS[key]
        p=node('Station_'+key,Z)
        p.location=frame[:3];p.rotation_mode='QUATERNION';p.rotation_quaternion=Quaternion(frame[3:])
        created[key]=p
        return p
    for title,run in [('01   Structure',room),('02   Driver & bow',drive),('03   Main gun',firecontrol),('04   Stores',stores),('05   Command',command)]:
        collection(title); run(st)
    # Keep all baseline station scales while using metre-scale working coordinates.
    scale_map={'Swiftinsignia_0': 0.705, 'lamp_0': 0.53, 'lamp_1': 0.53, 'fixed_1': 0.43, 'fixed_2': 0.48, 'fixed_3': 0.48, 'gun_0': 0.43, 'elevate_0': 0.43, 'traverse_0': 0.43, 'fire_0': 0.43, 'scope_0': 0.43, 'channel_0': 0.48, 'power_0': 0.48, 'mic_0': 0.48, 'radio_0': 0.48, 'mag_0': 0.78, 'ammo_0': 0.78, 'drive_0': 0.71, 'drive_1': 0.71, 'drive_2': 0.71, 'drive_3': 0.71, 'drive_4': 0.71, 'ignition_0': 0.71, 'left_0': 0.71, 'brake_0': 0.71, 'right_0': 0.71, 'forward_0': 0.71, 'mg_0': 0.71, 'mg_1': 0.71, 'mg_2': 0.71, 'mg_3': 0.71, 'trigger_0': 0.71, 'belt_0': 0.71, 'belt_1': 0.71}
    for ob in S.objects:
        if ob.parent and ob.parent.name.startswith('Station_'):
            v=scale_map.get(ob.parent.name[8:],1)
            ob.scale/=v
            ob.location/=v
    for key,v in scale_map.items():created[key].scale=(v,v,v)
    assert len(created)==70, STATIONS.keys()-created.keys()
    bpy.context.view_layer.update()
    for key,o in created.items():
        assert o.children
        if key.startswith('slot') and key.endswith('_2'):hide_tree(o,True)
    savefile('cabin')
    if 'preview' in sys.argv:
        for key,o in created.items():
            if key.startswith(('hatch','lamp')):hide_tree(o,True)
        for ob in S.objects:
            if ob.name.startswith(('Overhead','Seal','Rib','Clasp','Workstrip')) and ob.matrix_world.translation.z>1.3:ob.hide_render=True
        preview('cabin',(4,-4,7),(0,.61,.624),6.65)
if __name__=='__main__' and 'interior' in sys.argv:interior()
# Sentinel | adversary. Reuse Rainbird's wheel hubs and optical fittings on a
# different low, broad wedge body. Body root matches opposition assembly layout.
def enemy():
    global W,O
    S.name='LT | Sentinel'
    O=finish('Oxide | crimson','B52A24',.47,.266,weather='7A5440')
    W=finish('Tungsten | armor','515865',.68,.312,weather='998C80')
    M=finish('Pitch | laminate','212634',.54,.348,weather='5E6069')
    Q=finish('Ferric | carbon','352B31',.76,.233)
    red=finish('Infra | targeting','FF2924',.06,.164,4.68)
    def n(k,pos=Z,p=None):return node('Axis_tank_'+k,pos,p)
    collection('Sentinel | chassis')
    h=n('body');a=n('armor',Z,h);e=n('engine',(0,1.51,1.45),h);mg=n('mg',(.63,-1.85,1.48),h)
    loft(h,'Belly',Z,[(.31,1.76,4.107,.236),(.471,2.09,5.025,.307),(.768,2.105,5.501,.271),(1.175,2.077,5.305,.339)],M,b=.019)
    loft(a,'Belt',Z,[(.864,1.921,5.129,.12),(.994,2.734,5.448,.198),(1.193,2.824,5.559,.227),(1.436,2.59,5.231,.212),(1.575,2.389,4.442,.163,0,.081)],B,b=.029)
    loft(a,'Upper',Z,[(1.211,2.684,5.494,.176),(1.301,2.713,5.557,.176),(1.534,2.43,4.628,.222,0,.134),(1.629,2.289,3.929,.177,0,.173)],W,b=.021)
    # segmented prow with deep lower intake and wing-shaped infrared lamps
    pill(a,'Mouth',(0,-2.678,.873),(1.735,.666,.301),.138,K,.053,J)
    for j in range(-5,6):
        box(a,'Grille',(j*.117,-2.828,.886),(.056,.057,.43),I,.014,2,(0,j*.057,0))
    for j in (-1,1):
        x=j*.676
        box(a,'Chin',(x,-2.712,.751),(.336,.326,.317),M,.061,3)
        band(a,'Loop',(x,-2.888,.739),.09,.041,.086,O,X,20,.008)
        box(a,'Beak',(j*.512,-2.457,1.357),(.976,.961,.231),M,.067,3,(.343,.039*j,0))
        box(a,'Running light',(j*.507,-2.912,1.225),(.671,.086,.101),K,.03,3,(.343,-.093*j,0))
        box(a,'Strip',(j*.507,-2.954,1.223),(.578,.023,.032),red,.009,2,(.343,-.093*j,0))
        for i in range(3):
            box(a,'Vane',(j*(.318+i*.143),-2.519,1.454),(.093,.446,.031),O if i==0 else I,.009,2,(.343,.039*j,.049*j))
        x=j*1.231
        box(a,'Crest',(x,-2.458,1.31),(.652,.916,.458),W,.118,4,(.17,0,0))
        pill(a,'Scowl',(x,-2.871,1.226),(.564,.29,.119),.096,M,.021,J)
        optic(a,x,-2.937,1.236,.115,red,red)
        for s in (-1,1):box(a,'Brow',(x+j*.182,-2.933,1.226+s*.051),(.072,.028,.054),V,.011)
        for i in range(3):
            y=-1.322+1.274*i
            box(a,'Sponson',(x,y,1.301),(.638,1.254,.477),M,.086,4)
            pill(a,'Strake',(j*1.529,y,1.338),(1.095,.276,.124),.077,W,.023,side(j))
            for l in range(5):
                box(a,'Index',(j*1.591,y+(l-2)*.158,1.33),(.029,.069,.142),O if i==1 and l in (2,3) else B,.008,2,(-j*.376,0,0))
            for l in (-1,1):bolt(a,(j*1.593,y+l*.469,1.326),.03,X,H)
        # Engine bay
        box(e,'After body',(j*1.189,2.27,1.251),(.691,1.247,.46),W,.102,4)
        box(e,'Heat shield',(j*.619,2.164,1.55),(1.069,1.171,.291),M,.084,3)
        for i in range(-4,5): box(e,'Radiator fin',(j*.623,2.151+i*.109,1.714),(.838,.061,.088),I,.014,2,(-.31,0,0))
        for i in range(-1,2):
            band(e,'Tailpipe',(j*(.662+i*.249),2.796,1.212),.117,.033,.33,T,J,20,.008)
            cyl(e,'Filter',(j*(.662+i*.249),2.778,1.212),.089,.018,K,J,20)
        box(e,'Stop',(j*1.267,2.893,1.224),(.299,.024,.159),V,.009)
    # Independent bow-gun pivot with a paired barrel module
    cyl(a,'Pan',(.63,-1.925,1.441),.239,.259,Dk,Z,34,.019)
    cyl(mg,'Drive',(.63,-1.957,1.569),.197,.368,B,X,28,.023)
    for s in (-1,1):
        x=.629+s*.077
        cyl(mg,'Barrel',(x,-2.318,1.658),.057,.611,I,J,18,.007)
        for l in range(5):band(mg,'Sleeve',(x,-2.177-l*.06,1.658),.067,.016,.031,M,J,18)
        band(mg,'Flash guard',(x,-2.637,1.658),.063,.022,.166,B,J,20,.007)
        band(mg,'Index',(x,-2.635,1.658),.067,.011,.028,O,J,18)
    collection('Sentinel | drive sets')
    for j in (-1,1):
        p=n('left' if j<0 else 'right',Z,h)
        rig=node('Wheel bank',Z,p);rig.location.x=j*.146
        for i in range(-2,3):
            roadwheel(rig,j,.767*i,.43,.354,False)
        for s in (-1,1):roadwheel(rig,j,s*2.31,.632,.382,True)
        box(p,'Return beam',(j*1.245,0,.766),(.381,4.778,.514),B,.094,3)
        path=[(-2.795,.522),(-2.787,.802),(-2.543,1.049),(2.543,1.049),(2.787,.802),(2.795,.522),(1.803,.052),(-1.803,.052),(-2.795,.522)]
        for u,v in zip(path,path[1:]):
            y,z=u;l,t=v;length=math.dist(u,v);step=round(length/.174);r=(atan2(t-z,l-y),0,0)
            box(p,'Belt',(j*1.265,(y+l)*.5,(z+t)*.5),(.414,length+.011,.078),R,.011,1,r)
            for i in range(step):
                f=(i+.5)/step
                box(p,'Cleat',(j*1.265,y+(l-y)*f,z+(t-z)*f),(.511,length/step-.014,.106),Dk,.014,1,r)
                bolt(p,(j*1.527,y+(l-y)*f,z+(t-z)*f),.023,X,I)
        for i in range(-2,3):
            y=i*.981
            box(p,'Skirt',(j*1.536,y,.986),(.123,.931,.426),W,.054,3,(-j*.071,0,0))
            for s in (-1,1):bolt(p,(j*1.601,y+s*.331,.992),.032,X,H)
            box(p,'Band',(j*1.601,y,.965),(.014,.521,.111),M,.006,1)
    collection('Sentinel | weapon station')
    t=n('turret',(0,0,1.72),h);d=n('mantlet',(0,-1.25,2.08),t);g=n('barrel',(0,-1.25,2.08),d)
    cyl(t,'Race',(0,0,1.682),1.086,.166,B,Z,60,.021)
    band(t,'Safety mark',(0,0,1.703),1.099,.026,.042,O,Z,60)
    loft(t,'Sloped cupola',Z,[(1.737,2.216,2.823,.423,0,.018),(1.846,2.677,3.124,.375,0,.057),(2.043,2.749,3.187,.343,0,.066),(2.466,2.238,2.591,.328,0,.108),(2.504,2.107,2.472,.299,0,.117)],M,b=.021)
    loft(t,'Top plate',Z,[(2.429,2.297,2.64,.259,0,.109),(2.511,2.201,2.564,.241,0,.116),(2.559,1.986,2.328,.207,0,.121)],W,b=.009)
    for s in (-1,1):
        x=s*.881
        box(t,'Brow shield',(x,-1.253,2.139),(.924,.879,.579),W,.118,4,(.221,s*-.071,s*.237))
        box(t,'Infrared socket',(x,-1.659,2.088),(.842,.291,.269),K,.092,3,(.201,-s*.193,s*.171))
        for k in (-1,0,1):
            optic(t,x+s*k*.214,-1.832+k*.039,2.078+.041*k,.081 if k else .101,red,red)
        box(t,'Brow detail',(x,-1.689,2.24),(.763,.165,.061),O,.021,2,(.136,-s*.133,s*.17))
        for k in range(-1,2):
            y=k*.704+.1
            box(t,'Reactive tile',(s*1.328,y,2.135),(.291,.663,.603),I,.054,3,(.084,-s*.233,.0))
            box(t,'Facing',(s*1.445,y,2.119),(.162,.609,.529),W,.051,3,(.084,-s*.233,.0))
            box(t,'Badge',(s*1.529,y,2.107),(.022,.486,.214),M,.009,2,(.084,-s*.233,0))
            for i in (-1,0,1):
                box(t,'Score',(s*1.544,y+i*.112,2.116),(.018,.058,.144),O if k==0 else H,.007,2,(-s*.354,-s*.233,0))
        box(t,'Rear module',(s*.824,1.469,2.157),(.941,.921,.592),W,.078,3)
        for k in range(5):box(t,'Vent',(s*.825,1.927,2.014+.077*k),(.692,.082,.038),K,.013)
        cyl(t,'Hatch seat',(s*.577,.306,2.555),.441,.109,B,Z,36,.018)
        cyl(t,'Hatch',(s*.577,.306,2.635),.369,.078,W,Z,36,.019)
        grip(t,s*.577,.208,2.671,.303,.021,G)
        for k in range(3):
            tip=(s*(1.291+.063*k),1.185+.212*k,2.577)
            pipe(t,'Smoke canister',(tip[0]-.147*s,tip[1]+.155,2.167),tip,.092,M,20)
            pipe(t,'Lock',tip,(tip[0]+.018*s,tip[1]-.021,2.65),.097,I,20)
        cyl(t,'Array',(s*.877,1.165,2.498),.081,.267,I,Z,18,.014)
        pipe(t,'Aerial',(s*.877,1.165,2.59),(s*1.002,1.341,3.317 if s>0 else 2.995),.014,B)
    pill(t,'Sensor',(.0,-.672,2.572),(.757,.344,.227),.073,B,.024)
    for i in range(-1,2):pill(t,'Infra strip',(i*.179,-.844,2.599),(.147,.049,.027),.016,red,.007,J)
    # Armoured recoil carriage
    cyl(d,'Trunnion',(0,-1.358,2.08),.351,.729,B,X,34,.024)
    pill(d,'Cradle',(0,-1.628,2.08),(.829,.69,.481),.153,W,.043,J)
    for s in (-1,1):
        for j in (-1,1):bolt(d,(s*.31,-1.872,2.08+j*.228),.036,J)
    profile(d,'Cone',(0,-1.25,2.08),[(.517,.297),(.664,.308),(.703,.256),(.903,.218)],B,J,36)
    profile(g,'Tube',(0,-1.25,2.08),[(.584,.191),(1.188,.186),(1.299,.162),(3.069,.124),(3.31,.127)],I,J,36)
    for j in range(5):band(g,'Fin',(0,-2.076-.091*j,2.08),.244-j*.008,.049,.061,W if j else O,J,28,.009)
    for y in (-2.843,-3.528):
        pill(g,'Armour',(0,y,2.08),(.392,.357,.618),.091,M,.032,J)
        for s in (-1,1):
            for i in range(-1,2):
                box(g,'Slot',(s*.197,y+i*.134,2.08),(.019,.071,.188),I if i else O,.008,2,(.297,0,0))
    profile(g,'Muzzle',(0,-4.762,2.08),[(-.716,.193),(-.665,.219),(-.157,.234),(-.092,.207),(-.031,.206),(0,.189),(0,.13),(-.031,.117),(-.539,.117),(-.716,.134)],M,J,10,True,False)
    band(g,'Lip',(0,-4.692,2.08),.216,.034,.061,O,J,10)
    for i in (-1,0,1):band(g,'Brake',(0,-4.396+i*.128,2.08),.242,.041,.067,W,J,10)
    h.location=(-2.7,-3.65,0)
    bpy.context.view_layer.update()
    savefile('enemy')
    if 'preview' in sys.argv:
        h.location=Z
        preview('enemy',(6,-8,5),(0,-.49,1.285),8.586)
if __name__=='__main__' and 'enemy' in sys.argv:enemy()
