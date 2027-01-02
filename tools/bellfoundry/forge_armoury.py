"""Forge | original in-game props for the Let’s Tank first-person rig.
Build the editable masters and the runtime library in .lets-tank/forge.
Run blender -b --factory-startup --python-exit-code 1 -P tools/bellfoundry/forge_armoury.py
Coordinates refer to fictional art pivots. The geometry is for rendering only.
The Blender export helper and two sidearm silhouettes derive from our Rain Swift kit.
"""
from pathlib import Path
from math import sin, cos, pi, atan2, hypot
import bpy, bmesh
from mathutils import Vector, Matrix

out=Path(__file__).resolve().parents[2]/'.lets-tank'/'forge'
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.length_unit='MILLIMETERS'
# Artist coordinates match the runtime, expressed as thousandths of its units.
def xyz(p):return Vector((p[0],-p[2],p[1]))*.001
def linear(c):
    c/=255
    return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
paints={}
def mat(tag,hexcode,rough=.49,metal=.2):
    m=bpy.data.materials.new(tag)
    m.diffuse_color=(*(linear(int(hexcode[i:i+2],16)) for i in (0,2,4)),1)
    m.roughness=rough;m.metallic=metal
    paints[tag]=m
    return m
coal=mat('Carbon','24282B')
blue=mat('Oxide','384045')
iron=mat('Tool steel','535B5F')
bright=mat('Cut edge','828888')
ash=mat('Satin phosphate','2E3335')
satin=mat('Dark nickel','636969')
chrome=mat('Polished corner','9F9F96')
gray=mat('Machined flats','64696B')
black=mat('Occlusion','0C0E11')
gold=mat('Aged brass','BC8A4F')
flash=mat('Sight inserts','D3E4BC')
red=mat('Indicator','EA5228')
aqua=mat('Bead','BBE690')
nut=mat('Frame','393830')
wood=mat('Grip','555248')
deep=mat('Trim','252626')
rubber=mat('Graphite rubber','202223')
slate=mat('Rubber rib','333739')
sand=mat('Sand anodising','88755C')
dust=mat('Raised edges','AD9774')
earth=mat('Low edges','51473B')
ink=mat('Laser marking','B4B6AA')
glass=mat('Coated optic','174458')
shapes={}
def empty(name,at,parent=None):
    e=bpy.data.objects.new(name,None);e.empty_display_size=.011
    group.objects.link(e);e.parent=parent;e.location=xyz(at)
    return e
def model(name,y,z):
    global group,root
    group=bpy.data.collections.new(name)
    scene.collection.children.link(group)
    root=empty(name,(0,y,z));shapes[root]={}
def section(name,y=0):
    global joint
    joint=empty(root.name+'_'+name,(0,y,0),root);shapes[root][joint]=[]
def solid(tag,m,v,faces,r=0,rounds=1,rx=0):
    mesh=bpy.data.meshes.new(tag)
    center=sum((Vector(a) for a in v),Vector())/len(v)
    R=Matrix.Rotation(rx,3,'X')
    mesh.from_pydata([xyz(R@(Vector(a)-center)) for a in v],[],faces)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(mesh);bm.free()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=.84)
    obj=bpy.data.objects.new(tag,mesh)
    obj.parent=joint;obj.location=xyz(center)
    group.objects.link(obj);mesh.materials.append(m)
    if r>0:
        b=obj.modifiers.new('Rolled edge','BEVEL')
        b.width=r*.001;b.segments=max(2,rounds);b.harden_normals=True;b.angle_limit=.3
        b.use_clamp_overlap=True
    shapes[root][joint].append(obj)
    return obj
def loft(tag,m,axis,rings,r=0,n=1,rx=0):
    v=[];faces=[];k=len(rings[0][1])
    for x,ring in rings:
        for u,vv in ring:v.append(((x,u,vv),(vv,x,u),(u,vv,x))[axis])
    for i in range(len(rings)-1):
        for j in range(k):
            a=i*k+j;b=i*k+(j+1)%k
            faces.append((a,b,b+k,a+k))
    faces.extend([list(range(k)),list(range(len(v)-k,len(v)))])
    return solid(tag,m,v,faces,r,n,rx)
def profile(tag,m,x,w,zy,r=0,n=1):
    return loft(tag,m,0,[(x+s*w/2,[(y,z) for z,y in zy]) for s in (-1,1)],r,n)
def block(tag,m,x,y,z,w,h,d,r=0,rx=0,n=1):
    return loft(tag,m,0,[(x+s*w/2,[(y+t*h/2,z+u*d/2) for t,u in ((-1,-1),(1,-1),(1,1),(-1,1))]) for s in (-1,1)],r,n,rx)
def lathe(tag,m,x,y,z,rings,axis=2,k=24,phase=0):
    pos=(x,y,z);a,b,c=pos[axis],pos[(axis+1)%3],pos[(axis+2)%3]
    def ring(r):return [(b+r*cos(2*pi*i/k+phase),c+r*sin(2*pi*i/k+phase)) for i in range(k)]
    return loft(tag,m,axis,[(a+u,ring(r)) for u,r in rings])
def disk(m,x,y,z,r,d,axis=2,k=24,tag='Boss'):
    return lathe(tag,m,x,y,z,[(-d/2,r),(d/2,r)],axis,k)
def screw(s,x,y,z,r=4,metal=bright):
    disk(coal,s*x,y,z,r+1,1.8,0,12,'Washer')
    disk(metal,s*(x+1),y,z,r,1.1,0,12,'Stud')
    block('Slot',ash,s*(x+1.6),y,z,.46,r*.41,r*1.52,0,.56)
def stripe(tag,m,x,y,z,h,d,ang=0,w=.63):
    return block(tag,m,x,y,z,w,h,d,0,ang)
def line(tag,m,x,width,zy,r):
    for (z,y),(Z,Y) in zip(zy,zy[1:]):
        stripe(tag,m,x,(y+Y)/2,(z+Z)/2,r,hypot(Y-y,Z-z)+.16,-atan2(Y-y,Z-z),width)
def muzzle(y,z,r,frame=iron):
    disk(frame,0,y,z+3,r,6,2,20,'Crown')
    disk(iron,0,y,z+.4,r*.78,1.3,2,32,'Chamfer')
    disk(black,0,y,z-.45,r*.605,1.1,2,20,'Bore')
def trigger(front,bottom,rear,frame=blue,w=16):
    profile('Bow',frame,0,w,[(front-6,-5),(front-3,bottom+8),(front+1,bottom+1),(front+8,bottom-2),(rear,bottom-2),(rear,bottom+4),(front+11,bottom+4),(front+4,bottom+9),(front+1,-5)],1.3)
    z=(front+rear)*.5-4
    profile('Curved trigger',iron if frame!=iron else blue,0,11,[(z-1,-6),(z+3,-16),(z+2,-23),(z-3,-29),(z-9,-32),(z-4,-34),(z+5,-29),(z+11,-20),(z+10,-6)],1.1)
# High-contact parts get a burnished band where the rib meets its seat.
# Keep rear sight slots free at every angle of the existing view rig.
def dovetail(y,z,width,half,offset,r):
    for side in (-1,1):
        x=side*offset
        tube('Bead ferrule',bright,x,y,z+.24,r+.59,r-.15,.78,n=20)
        for j in range(3):
            block('Rear face serration',ash,x,y-4.3-1.46*j,z+.36,width,.62,.85,.14)
        block('Dovetail shoe',iron,side*half,y-8,z-6,3.9,3.4,10.3,.63)
        disk(ash,side*half,y-8,z-.75,1.2,.64,2,8)
def sight(y,rear,front,hvy=False):
    for s in (-1,1):
        block('Rear sight',coal,s*(12 if hvy else 10),y-3,rear,13 if hvy else 11,14,15,1.5)
        disk(flash,s*(11 if hvy else 9),y,rear+7.65,2.35,.85)
    block('Sight blade',ash,0,y-3,front,7,14,10,1.1)
    disk(red if hvy else aqua,0,y,front+5.2,2.65,.95,2,12,'Front bead')
def grip(heavy):
    w=40 if heavy else 34
    block('Grip frame',rubber if heavy else ash,0,-54,9,w,125 if heavy else 115,54 if heavy else 48,7,-.225,2)
    block('Grip safety',iron,0,-28,33,w-9,32,10,2,-.36)
    for i in range(7):
        stripe('Backstrap rib',slate if heavy else iron,0,-44-i*9,(34 if heavy else 31)+i*2.1,2.8,4,0,22)
    for s in (-1,1):
        if heavy:
            block('Palm swell',rubber,20*s,-65,12,10,106,55,4,-.225,2)
            block('Inset panel',slate,23*s,-65,12,6,91,45,2,-.225)
            for j in range(-5,6):
                stripe('Moulded grip',rubber,26*s,-66+7*j,12-1.6*j,3.9,38,-.225,1.3)
            for j in range(5):
                for i in range(4):
                    stripe('Grip stipple',coal,26.1*s,-76+j*6,-2+7*i,2.4,3.5,.52,1.2)
            screw(s,27,-97,19,3.4,satin)
        else:
            block('Walnut scale',deep,16*s,-63,11,10,91,43,4,-.235,2)
            block('Palm swell',leather,18*s,-63,11,8,86,39,3,-.235,2)
            for j in range(-3,4):
                for a in (-.47,.47):
                    stripe('Checkering',nut,22*s,-63+7.3*j,11-1.72*j,1.9,30,a-.235)
            for offset in (-32,32):
                z=11-.235*offset;y=-63+offset
                profile('Diamond inlay',deep,22*s,.65,[(z+3,y-11),(z+8,y),(z-3,y+11),(z-8,y)])
                screw(s,22.8,y,z,3.2)
            for j in range(9):
                stripe('Palm rib',deep,22.5*s,-82+j*5,15-1.2*j,1.5,27,-.18,.7)
        disk(ash,s*(w/2),-9,-20,5,3,0)
        disk(gray,s*(w/2+1.5),-9,-20,3,2,0)
def mag(heavy):
    section('magazine')
    block('Magazine shell',iron,0,-70,13,31 if heavy else 24,107 if heavy else 85,40 if heavy else 34,2,-.225)
    for s in (-1,1):
        for i in range(6):
            disk(coal,s*(15.5 if heavy else 12),-38-12*i,5+2.75*i,2.2,.7,0,8,'Witness hole')
    block('Bumper',coal,0,-125 if heavy else -113,25,47 if heavy else 39,12,57 if heavy else 47,3,-.225)
    block('Shoe',gray if heavy else iron,0,-130 if heavy else -116,26,44 if heavy else 39,3,55 if heavy else 46,1,-.225)
def hammer(y,z):
    block('Hammer spur',iron,0,y-13,z-7,14,31,14,2,.5)
    disk(coal,0,y,z,10,15,0,14,'Hammer')
    disk(gray,0,y,z,7,16,0)
    disk(black,0,y,z,4,17,0)
    for j in range(-2,3):block('Hammer tooth',gray,0,y+j*2.6,z+10-.5*j*j,15,1.2,1.4)
def rear(y,z,dark,light,width):
    # Rearward surfaces are the most visible part of each sidearm in play.
    for hand in (-1,1):
        x=hand*width
        block('Extracted bevel',light,x,y,z,1.3,17,1.4)
        for j in range(3):block('Rear flute',dark,x-hand*1.9,y-5+j*5,z+.4,3.2,1,1.5)
    block('Service notch',dark,0,y-8,z+.1,14,1.5,1.2)

# Thin recessed strokes and moulded edge breaks remain legible during inspection.
def serial(side,x,y,z,h,label):
    c=bpy.data.curves.new('Proof stamp','FONT')
    c.body=label;c.align_x='CENTER';c.align_y='CENTER';c.size=h*.001;c.resolution_u=3
    ref=bpy.data.objects.new('Proof stamp',c)
    group.objects.link(ref)
    bpy.context.view_layer.update()
    geo=bpy.data.meshes.new_from_object(ref.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ref,do_unlink=True)
    # Text is on the exposed receiver flat. +Z runs toward the shoulder.
    for v in geo.vertices:
        v.co=xyz((side*x,y+1000*v.co.y,z-side*1000*v.co.x))
    o=bpy.data.objects.new('Proof stamp',geo)
    group.objects.link(o);o.parent=joint;geo.materials.append(ink)
    shapes[root][joint].append(o)
def cap(x,y,z,r):
    disk(black,x,y,z,r+.57,.76,1,24,'Cap bed')
    disk(iron,x,y+.52,z,r,.71,1,24,'Cap')
    disk(coal,x,y+.91,z,.57*r,.16,1,6,'Socket')
# Trim for the studio props. All details are cosmetic; none act as colliders.
moss=mat('Ceramic olive','6C6851')
leather=mat('Walnut oil','75422A')
straw=mat('Webbing edge','A99A77')
strap=mat('Webbing','797254')
tape=mat('Ochre paint','C9954F')
matte=mat('Magnesium','464745')
def cable(tag,m,points,width,n=8):
    v=[];faces=[];pts=list(map(Vector,points))
    p=Vector((0.,1.,0.))
    for j,c in enumerate(pts):
        tang=(pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        b=tang.cross(p).normalized()
        p=b.cross(tang).normalized()
        for k in range(n):
            a=k*(2*pi/n)
            v.append(c+(p*cos(a)+b*sin(a))*width)
            if j:
                u=(j-1)*n+k;u1=(j-1)*n+(k+1)%n
                faces.append((u,u+n,u1+n,u1))
    return solid(tag,m,v,faces)
def torch():
    # Offset prop, rubber pressure pad and a soft cord with a little sag.
    for z in [-426,-398]:
        block('Lamp shoe',ash,-30,22,z,14,21,14,2.6)
        tube('Split ring',blue,-46,23,z,15,11.6,11,n=28)
        block('Clamp',iron,-40,10,z,13,9,10,1.4)
        screw(-1,46,10,z,2.7,coal)
    lathe('Lantern',matte,-46,23,-419,[(-77,17),(-74,17.8),(-58,17.8),(-54,15),(-47,12.3),(28,12.3),(30,13),(34,13),(36,11),(42,11)],k=36)
    for j in range(8):
        tube('Heat rib',ash,-46,23,-486+3.6*j,18.3 if j<3 else 16.3-j*.28,11,1.9,n=28)
    for j in range(28):
        a=j*pi/14
        disk(coal,-46+12.27*cos(a),23+12.27*sin(a),-444,.75,17,2,7)
    tube('Front bezel',ash,-46,23,-497,18.4,14.3,6,n=32)
    disk(glass,-46,23,-497,14.5,1)
    disk(rubber,-46,23,-376,9.3,3)
    lathe('Plug',coal,-46,23,-375,[(-1,5),(4,5),(5,3),(10,3)])
    cable('Control lead',rubber,[(-46,23,-366),(-45,24,-360),(-42,27,-356),(-38,32,-352),(-31,37,-350),(-24,41,-350),(-17,47,-349),(-11,49,-347),(-9,49,-344)],2.1)
    block('Pressure pad',rubber,0,49.4,-329,21,5,48,2)
    for i in range(8):
        block('Pressure ridge',slate,0,52,-345+4.5*i,16,2,2.1,.75)
    for s in (-1,1):
        profile('Fore end sill',earth,24.8*s,.94,[(-435,3),(-424,9),(-238,9),(-226,3)],.23)
        for j in range(5):
            stripe('Lower groove',iron,25.41*s,5.7,-405+34*j,1.35,19,.0,.36)
        for y in (13,35):screw(s,24.5,y,-235,2.45,matte)
    # Flip-up ears remain clear of the reflex axis.
    block('Front bracket',ash,0,49,-420,35,8,33,1.7)
    for s in (-1,1):
        block('Folding ear',coal,s*13,54,-423,6,13,26,1.9,.13)
        screw(s,16,54,-421,4,iron)
def opticTrim():
    for s in (-1,1):
        profile('Shade',matte,24.9*s,3.4,[(-82,97),(-80,103),(-32,103),(-28,100),(-33,93),(-70,93)],1)
        block('Shade return',matte,s*15.5,103.2,-55,22,3.6,53,1.3)
        stripe('Witness',tape,26.73*s,98.6,-38,3.6,7.4,-.32,.3)
        for j in range(3):stripe('Shade relief',coal,26.81*s,98.4,-54-j*7,4.5,2,.31,.65)
        block('Bridge clamp',moss,s*26.3,54,-44,5.2,12,53,1.8)
        for i in range(3):stripe('Index band',ash,29.3*s,54,-40-4*i,7.3,1.24,.25,.73)
        for z in (-63,-26):screw(s,28.7,54,z,3.8,ash)
        stripe('Collimator seam',iron,25.88*s,82,-35,20,.71)
        block('Rear rail guide',ash,s*23.5,74,-27,4,20,4,.84)
    block('Hood rib',matte,0,103,-55,21,3.6,53,1.2)
    block('Lens gasket',coal,0,96,-27,39,1.3,3,.5)
    block('Hinge',ash,0,58,-8,39,6,7,1.4)
    for x in (-9,9):
        disk(black,x,58,-4.5,3,1.45)
        disk(bright,x,58,-3.74,2.2,.5)
        block('Face notch',ash,x,58,-3.39,3,1,.35)
    # Turned lock ring on the left flank, restrained by a wire tether.
    disk(ash,-26.9,79,-65,10,4.1,0,32)
    tube('Cap recess',iron,-29,79,-65,9.8,7.4,1.8,0,32)
    disk(coal,-30,79,-65,7.6,1.7,0,28)
    for j in range(20):
        a=j*pi/10
        disk(gray if j%5==0 else blue,-29,79+9.36*cos(a),-65+9.36*sin(a),.87,2.8,0,7)
    stripe('Driver slot',black,-30.91,79,-65,1.91,11,.42,.39)
    stripe('Witness dab',tape,-30.12,87.3,-65,3.73,1.71,0,.35)
    cable('Retaining loop',rubber,[(-29,70,-65),(-33,65,-70),(-34.6,55,-66),(-33,51,-58),(-29,54,-49)],1.14)
    block('Rear shade gasket',ash,0,99.1,-27,35,4.1,3.2,.61)
    for side in (-1,1):
        block('Folded hood edge',matte,side*22.5,81.8,-25.4,5.7,33,2.3,.85)
        for y in (70,94):
            disk(iron,side*23,y,-23.86,1.82,.9,2,12)
            disk(black,side*23,y,-23.38,.83,.56,2,6)
    # Dented sunshade fascia facing the observer.
    for i in range(8):
        block('Anti-glare ridge',coal,0,105.1,-39-i*4.45,31,.9,2.1,.35)
    for s in (-1,1):
        block('Rear latch',ash,22*s,42,82,17,11,28,2.1)
        for i in range(5):
            block('Latch scallop',matte,s*29.8,42,73+4.5*i,3.3,9.9,1.8,.6)
        disk(iron,s*18,37,101,4.4,3.2)
        disk(black,s*18,37,103,2,.9,2,6)
        stripe('Receiver panel',matte,25.8*s,21,41,13,83,0,1.35)
        profile('Fence',ash,s*26.8,2,[(1,13),(12,18),(75,18),(79,14),(74,11),(15,11)],.5)
        for j in range(5):stripe('Press flutes',blue,27.1*s,23,32+6*j,7,2,.21,1.7)
        for z in [6,70]:
            screw(s,26.7,23,z,4.1,iron)
            disk(black,s*28.34,23,z,2.1,.67,0,6)
        disk(red,27.6*s,6,-13,2,1,0,16)
        for j in range(3):stripe('Auto dot',ink,s*27.54,6,13+3.27*j,2.8,1.35,.17,.63)
        line('Receiver seam',ash,s*25.62,.92,[(-21,35),(-17,32),(89,32)],.97)
        # One engraved side plate and a stamped inventory panel.
        block('Serial bed',coal,s*26.1,38,-35,1.2,9,60,.43)
        serial(s,26.84,38,-36,5.4,'N7  /  08631')
        block('Rack ID',strap,s*27,-11,-168,1.8,15,33,.93)
        for j in range(11):
            stripe('Inventory',coal,s*28.09,-10.6,-181+2.64*j,10 if j!=4 else 7,.8+.4*(j%3),0,.39)
        disk(ash,s*25.4,0,-100,9.8,6,0)
        disk(iron,s*28.49,0,-100,7.3,1.63,0)
        for j in range(-2,3):stripe('Release rib',coal,29.5*s,2.15*j,-100,.9,9.76,0,.68)
        block('Well lip',rubber,s*23.7,-21,-166,8,5,84,1.52)
        for z in (-188,-157):
            block('Sill',coal,26.4*s,33,z,3,7.2,18,1.5,-.16)
def rangerMagazine():
    profile('Magazine shell',matte,0,42,[(-199,4),(-133,4),(-133,-97),(-151,-188),(-159,-195),(-210,-186),(-216,-181),(-199,-88)],3,3)
    for s in (-1,1):
        profile('Scalloped recess',coal,s*21,2.5,[(-195,-31),(-138,-31),(-138,-95),(-153,-177),(-211,-169),(-195,-86)],1.1)
        for i in range(3):
            z=-192+i*24
            line('Stamping rib',matte,s*22.6,2.7,[(z,-34),(z,-88),(z-15,-164)],4.8)
        for j in range(9):
            y=-40-j*15;z=-167-max(0,-y-88)*.19
            stripe('Raised check',blue,22.38*s,y,z,3.15,48,.0 if j<4 else -.14,2.48)
        block('Indicator bezel',slate,s*23.21,-66,-157,3,69,15,1.21)
        block('Sight strip',black,s*24.9,-66,-157,1,61,10,.5)
        for j in range(7):
            stripe('Brass indicator',gold if j<4 else iron,s*25.41,-43-7.75*j,-157,4.43,6.13,.14,.56)
        for i in range(4):
            stripe('Numbering',ink,s*24.09,-42-i*15,-181,1.35,5+i%2*3,0,.5)
    for j,dy in enumerate([-126,-135,-145]):
        block('Fabric tape',strap if j!=1 else moss,0,dy,-175+(dy+135)*.19,50.5,13,66,4.2,-.185+.021*j)
        for s in [-1,1]:stripe('Binding seam',straw,s*25.3,dy+4,-175+(dy+135)*.19,1,52,-.185,.64)
    for s in [-1,1]:
        stripe('Recognition stripe',tape,25.75*s,-136,-188,19,7.2,-.21,.76)
        stripe('Recognition stripe',tape,25.75*s,-138,-179,19,3,-.21,.76)
    block('Reinforced heel',rubber,0,-184,-184,48,14,70,3.2,-.16)
def scoutKit():
    # Padded textured grip on the ocular and folded feet under the handguard.
    for s in (-1,1):
        block('Foot cradle',coal,s*25,-4,-486,13,18,44,3)
        disk(ash,s*31,-6,-479,15,15,0)
        screw(s,38.56,-6,-479,5)
        lathe('Folded leg',ash,s*31,-7,-488,[(-156,9),(-147,10),(-142,7),(-32,7),(-21,11),(5,11)],k=16)
        for j in range(7):
            disk(iron,s*31,-7,-595+9*j,7.85,1.87,2,20)
        lathe('Boot',rubber,s*31,-7,-637,[(-19,14),(-16,15),(-7,15),(1,11),(6,9)])
        for j in range(6):stripe('Guide',iron,24.42*s,-3,-330-18*j,2,12,-.12,1)
        for z in (-106,-9):screw(s,24.4,36,z,3.8,matte)
    for j in range(48):
        a=j*2*pi/48
        disk(straw if j%8==0 else ash,36*cos(a),91+36*sin(a),141,1.85,13,2,8)
        disk(ink if j%6==0 else iron,29*cos(a),91+29*sin(a),156,.95 if j%6==0 else .47,1.3,2,7)
    for j in range(4):tube('Lens rebate',coal,0,91,157+1.51*j,35-.4*j,28+1.05*j,1.45,n=40)
    # Rubber eyecup with an open return, broken witness marks and a hinge on the crown.
    tube('Rolled rubber lip',rubber,0,91,161,37.94,33.2,6.4,n=56)
    tube('Return bead',slate,0,91,164.1,37.1,34.6,1.22,n=56)
    tube('Retaining collar',blue,0,91,155,37.36,34.66,6.1,n=48)
    for side in (-1,1):
        block('Hinge foot',ash,side*8,127,145,7.1,6,17,1.5)
        disk(iron,side*10.8,130,149,3.8,7,0,16)
        disk(black,side*14.5,130,149,1.9,.9,0,6)
    disk(blue,0,130,149,3.45,18,0,24)
    block('Ocular witness',tape,0,126.4,164.77,3.42,2.45,.54)
    block('Zoom tab',matte,-35,99,112,18,13,23,3)
    screw(-1,44,99,112,4.15,ash)
    for j in range(7):
        stripe('Finger rib',iron,-44.1,99,104+2.8*j,9,.72,.15,.75)
    for z in [-391,-370]:
        block('Stock tie',moss,0,12,z,53,51,18,8,0,3)
        for j in [-6,6]:block('Woven hem',strap,0,12,z+j,54,52,2,1)
def sideKit(heavy):
    y=15 if heavy else -15;z=-146 if heavy else -95
    if heavy:
        for s in [-1,1]:
            block('Side web',iron,s*21,-4,-165,3,10,46,1.3)
            for j in range(4):stripe('Pocket',ash,s*23,-4,-178+j*9,6,3.7,-.22,.94)
            screw(s,21.5,-3,-108,4.5,ash)
        for j in range(6):
            block('Trigger guard check',coal,0,-23-j*3,-86,16,1.71,2.6,.36,-.11)
        return
    block('Lower shoe',ash,0,-11,z,32,7,62,2.1)
    lathe('Compact lamp',coal,0,-26,z,[(-43,12),(-41,14),(-24,14),(-21,12),(17,12),(19,10)])
    for j in range(6):tube('Lamp detail',iron if j==2 else ash,0,-26,z-40+2.6*j,14.55,12,1.43,n=24)
    disk(glass,0,-26,z-43,10.7,.84)
    for s in (-1,1):
        block('Lamp clamp',blue,s*14,-16,-102,9,17,39,2)
        screw(s,18.8,-14,-108,3.9,iron)
        block('Switch',rubber,s*13,-24,-77,7,12,21,1.6)
        for j in range(4):stripe('Rib',iron,s*16.54,-24,-83+j*4,8,1,-.13,.7)
def occlude(mesh,cs):
    # Soft contact shade, local to each animated part. No texture lookups or
    # light probes at runtime. Avoid shadows from a different slide position.
    from mathutils.bvhtree import BVHTree
    mesh.update()
    tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
    dirs=[]
    for j in range(28):
        h=(j+.5)/14-1
        a=j*2.3999632;r=(1-h*h)**.5
        dirs.append(Vector((r*cos(a),r*sin(a),h)))
    for i,v in enumerate(mesh.vertices):
        n=v.normal
        if n.length<.3:continue
        p=v.co+.00018*n
        w=0;blocker=0
        for ray in dirs:
            k=ray.dot(n)
            if k<.16:continue
            w+=k
            d=tree.ray_cast(p,ray,.026)[3]
            if d is not None:blocker+=k*(1-d/.026)
        ao=1.-.735*min(1,blocker/max(w,.01))
        r,g,b,a=cs[i];cs[i]=(r*ao,g*ao,b*ao,a)

def service():
    model('M1911',335,-137);section('frame')
    profile('Frame',blue,0,34,[(-141,10),(-141,-5),(-127,-8),(-25,-11),(-7,-21),(29,-22),(39,-8),(52,-5),(56,1),(35,3),(27,10)],2,2)
    block('Slide rails',iron,0,8,-49,35,4,177,1)
    grip(False);trigger(-67,-42,-15);hammer(23,49)
    lathe('Barrel',iron,0,24,-126,[(-65,10),(-2,10),(3,13),(50,13)],k=28)
    muzzle(24,-194,10.5)
    for s in (-1,1):
        block('Slide catch',ash,18*s,3,-26,5,8,45,2)
        stripe('Catch thumb pad',gray,21*s,4,-22,4,24)
        screw(s,17.5,2,-45,3.5)
        disk(ash,18*s,0,23,7,3,0)
        block('Thumb safety',iron,s*20,-1,16,4,6,23,1,-.1)
        for j in range(3):stripe('Safety knurl',ash,s*22.2,-2+j*1.5,16,1,18,-.1)
    sideKit(False)
    section('slide')
    P=[(-18,10),(-18,28),(-16,33),(-11,37),(11,37),(16,33),(18,28),(18,10)]
    loft('Radiused slide',blue,2,[(-187,P),(37,P)],1.1)
    block('Upper flats',iron,0,36,-74,22,4,218,1.5)
    block('Chamber cut',coal,4,34,-60,22,11,40,2)
    block('Chamber hood',bright,4,34,-61,20,10,35,2)
    block('Rear plate',ash,0,22,37,29,24,4,2)
    disk(iron,0,23,39,7,2);disk(coal,0,23,40,4,2)
    disk(ash,0,11,-187,6,4)
    for s in (-1,1):
        stripe('Top glint',gray,s*17.8,29,-79,1.6,195)
        for i in range(8):stripe('Slide serration',coal,s*18.3,21,31-i*4.7,18,2.4,.185,1.4)
        block('Proof mark',gold,s*18.2,22,-104,1,6,9,.4)
        line('Index',ash,s*18.3,1,[(-176,14),(-117,14),(-111,18)],2)
        # Blue-on-blue scallop and contrasting lip above the slide flat.
        profile('Slide scallop',ash,s*18.41,.86,[(-99,18),(-90,27),(-16,27),(-23,18)])
        stripe('Cut lip',iron,18.94*s,18,-58,1.4,68)
        serial(s,19.11,22.4,-58,5.2,'L T    /    07')
        for j in range(10):
            stripe('Heel serration',gray,18.24*s,22,32-j*4.74,17,.76,.185,1.6)
        for i in range(4):
            stripe('Forward serration',ash,s*18.44,21,-172+i*6,13,3,.22,1)
            stripe('Rolled groove',iron,s*18.96,21,-170+i*6,13,1,.22,.47)
    rear(22,39,coal,iron,12)
    block('Chamber index',iron,4,39.21,-63,15,1,2)
    block('Loaded indicator',gold,4,39.48,-57,8,.91,3)
    sight(44,18,-174)
    dovetail(44,25.5,8,14,9,2.35)
    for j in range(9):
        block('Anti glare',ash,0,38.15,-98-j*6,13,.47,1.25)
    cap(0,38.4,-22,3.2)
    for x in (-10,10):
        for i in range(4):block('Rear flute',iron,x,38.2+2*i,25.7,7,.68,.63)
    mag(False)
def eagle():
    model('Eagle',335,285);section('frame')
    profile('Lower chassis',satin,0,43,[(-198,7),(-181,-10),(-98,-12),(-72,-8),(-30,-12),(3,-17),(31,-15),(61,-5),(61,2),(31,8)],2.7,2)
    P=[(-23,9),(-23,31),(-12,48),(12,48),(23,31),(23,9),(14,0),(-14,0)]
    loft('Barrel housing',satin,2,[(-235,P),(-68,P)],1.4)
    muzzle(28,-238,16.8,ash)
    disk(iron,0,7,-235,6,3);disk(ash,0,7,-237,3.8,2)
    block('Rib',iron,0,49,-149,21,3,148)
    for i in range(10):block('Rail section',chrome,0,51,-82-i*14,22,3,10,.85)
    block('Blade',rubber,0,55,-221,8,15,10,1.3)
    disk(red,0,59,-215,2.9,1.5)
    lathe('Breech',ash,0,28,-49,[(-34,17),(18,17),(23,14)],k=24)
    grip(True);trigger(-81,-49,-18,iron,21);hammer(25,57)
    for d in (-1,1):
        stripe('Edge',chrome,d*23,30,-149,2,161)
        stripe('Legend',iron,d*23.2,22,-151,4,117)
        for j in range(5):
            stripe('Cooling groove',ash,d*23,10,-171+j*13,10,7,.17,1.5)
        block('Lock lever',slate,d*22,1,-32,5,10,43,1.7)
        block('Thumb latch',blue,d*25,1,-29,4,8,24,1.2)
        screw(d,21,-.3,36,4.7)
        # Cut silver banding and a recessed crest on the forward housing.
        profile('Inset',ash,d*23.71,.68,[(-191,19),(-179,27),(-122,27),(-111,19)])
        serial(d,24.34,22.25,-151,5.1,'V E K T O R    /    04')
        line('Nickel shoulder',gray,d*21.68,.56,[(-176,-4),(-104,-4),(-97,1)],1.6)
        for i in range(3):
            stripe('Forward nick',ash,d*23.4,23,-227+i*5,11,2.9,-.26,1)
        stripe('Lock relief',iron,d*21.73,-5,-84,2,19,0,1.03)
    sideKit(True)
    section('slide')
    P=[(-24,10),(-24,33),(-13,48),(13,48),(24,33),(24,10)]
    loft('Slide',gray,2,[(-68,P),(48,P)],1.5)
    block('Ejection recess',rubber,2,43,-44,30,12,46,1.8)
    block('Hood',chrome,2,44,-44,26,11,40,1.4)
    block('Rear sight base',slate,0,48,26,40,8,34,1.2)
    block('Back plate',ash,0,26,48,27,26,5,1.6)
    disk(iron,0,26,52,9,4);disk(satin,0,26,55,4,2)
    for s in (-1,1):
        block('Slide flat',satin,s*23,22,-10,3,22,109,1)
        for j in range(7):stripe('Serration',rubber,s*25,22,38-j*6,21,3,-.24,2)
        disk(rubber,s*26,35,27,8,4,0)
        block('Safety',ash,s*29,34,22,5,10,25,2,-.24)
        disk(red,s*28,32,6,2.45,3,0)
        block('Rear notch',rubber,s*12,56,35,14,16,13,1.5)
        disk(flash,s*11,59,42,2.65,1.5)
        stripe('Machined lip',chrome,s*24.74,13,-31,1.43,56)
        profile('Slide pocket',iron,s*24.8,.82,[(-60,18),(-53,26),(-15,26),(-21,18)])
        stripe('Slide inlay',bright,s*25.34,22,-37,1.47,32)
        block('Stop index',gold,s*31.86,33,24,1,3,10,0,-.24)
    rear(26,50.59,coal,iron,11)
    dovetail(59,41.5,10,17.3,11,2.65)
    for x in [-14,14]:
        block('Sight cap',blue,x,49,43,9,3,2)
        for j in [-2,0,2]:block('Anti-glare',iron,x,54+j,41.65,6,.8,.83)
    block('Nickel ejection scallop',bright,2,49.48,-43,20,.9,31,.43)
    block('Chamber marker',gold,2,50.04,-51,13,.85,3)
    for j in range(2):
        cap(-8+j*16,50.4,3,2.9)
    for j in range(7):
        block('Ribbed heel',ash,0,12+2.43*j,51,17,.66,1)
    mag(True)

def tube(tag,m,x,y,z,outer,inner,depth,axis=2,n=32):
    # A recessed bore and a rolled lip in a single annular mesh.
    v=[];f=[];pos=(x,y,z)
    rings=[(-depth*.5,outer*.95),(-depth*.42,outer),(depth*.42,outer),(depth*.5,outer*.965),
           (depth*.5,inner*1.04),(depth*.43,inner),(-depth*.5,inner)]
    for d,r in rings:
        for j in range(n):
            a=j*2*pi/n;q=[0,0,0];q[axis]=d;q[(axis+1)%3]=cos(a)*r;q[(axis+2)%3]=sin(a)*r
            v.append(tuple(q[k]+pos[k] for k in range(3)))
    for i in range(len(rings)):
        for j in range(n):
            u=i*n;t=(i+1)%len(rings)*n;k=(j+1)%n
            f.append((u+j,u+k,t+k,t+j))
    return solid(tag,m,v,f)
def rail(z,n,y,w=24):
    block('Rail foot',ash,0,y-3,z+5.5*(n-1),w-5,6,11*n,1)
    P=[(-w/2,-.4),(-w/2+3,2.4),(w/2-3,2.4),(w/2,-.4),(w/2-2,-3),(-w/2+2,-3)]
    for i in range(n):
        a=z+11*i
        loft('Rail notch',blue,2,[(u,[(x,h+y) for x,h in P]) for u in (a-3.4,a+3.4)],.38)
def cage(z1,z2,y,tone,number):
    # Independent rail bridges. The long openings reveal a dark inner sleeve.
    lathe('Barrel liner',ash,0,y,z1,[(0,12),(12,13),(23,11),(z2-z1-7,11),(z2-z1,13)],k=32)
    for s in (-1,1):
        for dy in (-14,14):
            block('Skeleton rail',tone,21*s,y+dy,.5*(z1+z2),7,13,z2-z1,2.2)
        for i in range(number+1):
            z=z1+6+i*(z2-z1-12)/number
            block('Window bridge',tone,s*21,y,z,7,20,11,1.8,.16)
            if i in (0,number):screw(s,24,y,z,3.12,ash)
        for i in range(number):
            z=z1+6+(i+.5)*(z2-z1-12)/number
            stripe('Witness rim',iron,24.3*s,y+8,z,.7,17,0,.48)
        for k in (0,1):
            block('Fore end side',blue,s*14,y+(-19 if k==0 else 19),.5*(z1+z2),7,7,z2-z1,1.1)
    block('Lower cover',slate,0,y-23,(z1+z2)*.5,40,10,z2-z1,3.2)
    for i in range(number*2):
        block('Recessed grip',ash,0,y-28,z1+8+i*(z2-z1-16)/(2*number-1),36,2.5,6.7,.9)
    block('Top cover',blue,0,y+18,(z1+z2)*.5,31,5,z2-z1,1.2)
def muzzle_sleeve(z,y):
    lathe('Shroud',ash,0,y,z,[(0,16),(1,18),(7,18),(10,16.7),(53,16.7),(56,18),(62,18),(64,15)],k=32)
    for j in range(6):
        tube('Ring',iron if j in (1,4) else coal,0,y,z+12+j*7,17.52,16,1.8)
    tube('Opening',coal,0,y,z-2,16.7,9,7)
    disk(black,0,y,z-.43,10,1)
    for s in (-1,1):
        for j in range(5):stripe('Shroud insert',black,16.7*s,y,z+13+j*7,7,4,.12,.68)
def stock(v):
    lathe('Buffer sleeve',blue,0,v,116,[(-34,15),(-23,18),(-17,18),(-16,14),(186,14)],k=28)
    # Stitched cheek pad; short double straps hug the fixed stock.
    block('Cheek rest',leather,0,v+14,229,49,18,120,7,0,3)
    for side in (-1,1):
        for j in range(15):
            block('Waxed thread',straw,24.46*side,v+14,186+6*j,1,1.15,3.61)
        for z in (179,271):
            block('Webbing return',strap,side*24.73,v-9,z,3.46,49,14,1.43)
            block('Keeper',moss,side*25,v-21,z,6,7,17,1.68)
            screw(side,28,v-21,z,2.23,bright)
    for z in (179,271):
        block('Tension strap',strap,0,v+20,z,52,10,14,4,0,2)
        for j in (-5,5):block('Bound edge',straw,0,v+24.9,z+j,43,1,1)
    tube('Stock collar',iron,0,v,106,20,15,12)
    for j in range(3):tube('Collar inset',coal,0,v,104+2.45*j,20.3,19.3,1.2)
    profile('Stock rail',slate,0,40,[(139,v+13),(306,v+12),(320,v+3),(315,v-106),(284,v-100),(184,v-52),(180,v-36),(139,v-27)],4,3)
    block('Butt pad',rubber,0,v-47,317,46,122,18,5,.04)
    block('Cheek piece',ash,0,v+4,221,47,27,151,7,0,3)
    for s in (-1,1):
        profile('Inset',coal,s*20,2,[(196,v-28),(296,v-28),(296,v-82),(201,v-43)],1)
        profile('Inset web',blue,s*21,2,[(212,v-32),(288,v-32),(288,v-71),(215,v-42)],.8)
        for i in range(3):stripe('Cheek groove',coal,24*s,v+1+3*i,215,1.35,108)
        tube('Swivel',iron,s*22,v-31,167,9,4.8,6,axis=0)
        for i in range(12):stripe('Pad ridges',ash,23.2*s,v-93+i*8,317,2,11)
        for z in (194,281):screw(s,23.8,v+4,z,3.1,iron)
    block('Adjustment paddle',coal,0,v-57,229,24,9,75,2.2,-.35)
def reflex():
    block('Optic saddle',coal,0,53,-45,48,16,68,2.8)
    block('Optic body',blue,0,59,-45,53,10,66,2.6)
    for s in (-1,1):
        block('Sight arch',ash,s*22.9,80,-47,5.7,39,37,2)
        block('Sight lip',iron,s*23.7,80,-27.6,4.1,35,2,.72)
        block('Sight rail',coal,s*19.9,80,-42,1.4,32,22,.61)
        block('Roll guard',ash,s*21,98,-47,9.1,8,37,3.1)
        screw(s,26.1,67,-36,4.4,iron)
        for j in (0,1):
            disk(black,s*26.4,75+j*11,-53,4.52,2,0,24)
            disk(iron,s*27.7,75+j*11,-53,3.8,1,0,24)
            block('Brightness',ink,s*28.3,75+j*11,-53,.42,.75,4.35)
        block('Brightness',ink,s*28.3,86,-53,.42,4.35,.75)
        for j in range(4):
            block('Grip flats',iron,s*17,56,-10,1.3,1,3.8).location.x+=s*.002*j
    block('Arch top',ash,0,100.4,-47,41,5.1,37,2)
    block('Arch chamfer',iron,0,100.7,-28.3,40,3.36,1.2,.46)
    block('Saddle lip',slate,0,61,-11.2,43,3.7,2,.53)
    block('Battery recess',coal,0,54,-10.5,22,9,3.5,1.2)
    for i in (-1,1):disk(iron,7*i,55,-8.7,1.45,.71)
    # Clear viewing aperture. The eye-space reticle is rendered separately.
def thompson():
    model('Thompson',47,115);section('body')
    grip(True);trigger(-79,-41,-12,ash,18);stock(19)
    # An asymmetric receiver with recessed internal surfaces on both sides.
    profile('Lower chassis',blue,0,45,[(-220,7),(-208,-20),(-132,-20),(-121,-7),(-28,-9),(17,-14),(71,-10),(93,6),(93,17),(-220,19)],2.5,2)
    block('Top spine',blue,0,39,-63,51,12,311,3)
    block('Rear housing',blue,0,25,28,50,32,126,4)
    block('Front housing',blue,0,24,-196,50,29,48,3)
    block('Inside well',black,0,25,-105,33,20,148,3)
    block('Floor of action',coal,0,13,-105,50,6,153,1)
    block('Lower rail',ash,0,7,-107,51,4.2,161,1)
    for s in (-1,1):
        for z,h in [(-120,33),(-42,20)]:
            block('Recess stop',iron,s*24,24,z,5,17,h,1.32)
        for v in (16,32):
            stripe('Rail lip',iron,25*s,v,-79,1.56,177,0,1.5)
        for j in range(3):screw(s,24.65,23,21+j*24,3.75,ash)
        for z in (-207,-123,-26,63):screw(s,22.6,0,z,2.71,iron)
        block('Selector inset',ash,24*s,2,3,6,16,49,3)
        disk(iron,28*s,2,0,6,4,0);disk(black,30.2*s,2,0,3,1,0,6)
        stripe('Thumb lever',ash,31*s,1,12,6,21,.12,4.6)
        for j in range(5):stripe('Knurl',iron,33.2*s,1,6+j*3.5,6,1,.12,1)
        serial(s,25.77,38,-136,6.5,'RANGER   /   LT')
        serial(s,25.3,24,47,5.3,'07   418')
        block('Magazine skirt',slate,s*24,-12,-166,6,21,84,2.1)
        for j in (-1,1):screw(s,27.1,-11,-166+25*j,2.78,iron)
    block('Rear cap',ash,0,24,95,49,38,15,4.3)
    block('Receiver latch',coal,0,41,75,60,9,16,2)
    for s in (-1,1):
        for j in range(6):block('Latch rib',iron,28*s,39+j*1.1,75,7,.61,12)
    cage(-442,-221,21,moss,7)
    rail(-432,45,46)
    lathe('Barrel',blue,0,27,-467,[(-8,14),(0,16),(9,12),(35,12)],k=28)
    muzzle_sleeve(-531,30);reflex()
    # A folded backup sight underneath the optic axis.
    block('Folding saddle',coal,0,49,39,31,9,38,1.5)
    block('Leaf',iron,0,56,44,27,6,22,1)
    for s in (-1,1):
        screw(s,15.4,53,42,3.7,ash)
        block('Sight catch',ash,s*11,57,42,5,7,28,1.5)
    opticTrim();torch()
    section('bolt')
    lathe('Sliding core',iron,0,24,-107,[(-61,8),(-58,10.1),(24,10.1),(40,9)],k=24)
    for s in (-1,1):
        block('Bolt flat',iron,18*s,24,-132,7,13,70,1.7)
        for j in range(4):stripe('Stamp',ash,21.45*s,24,-135+j*5,8,1.3,.28,.94)
    disk(ash,31,24,-91,4.6,29,0)
    lathe('Pull tab',iron,43,24,-91,[(-1,5),(1,7),(9,7),(12,5.2)],0,24)
    for j in range(4):disk(ash,46+2*j,24,-91,7.38,.82,0,24)
    section('magazine')
    rangerMagazine()
    block('Heel pad',coal,0,-194,-186,48,14,70,2.9,-.16)
    block('Magazine flange',rubber,0,-188,-185,49,4,71,1,-.16)
    disk(gold,0,1,-162,7,42)
    lathe('Dummy load',gold,0,1,-184,[(-13,2),(-6,6),(0,7)],k=24)
def scout():
    model('Scout',-345,210);section('body')
    grip(True);trigger(-79,-43,-12,ash,18);stock(7)
    profile('Chassis',sand,0,46,[(-583,12),(-196,18),(-43,12),(62,12),(99,6),(101,-13),(37,-21),(-71,-9),(-91,-28),(-162,-28),(-194,-9),(-532,-11),(-574,-6)],3.3,3)
    cage(-554,-213,15,slate,10)
    rail(-528,25,39)
    for s in (-1,1):
        for z in (-542,-435,-269,-145,-33,79):screw(s,23,-1,z,3.35,ash)
        serial(s,23.4,-16,-124,6.7,'L O N G    /   9')
        for i in range(4):stripe('Magazine pad',ash,20*s,-46,-148+i*16,26,6,0,3)
    block('Magazine',coal,0,-41,-124,39,41,76,3)
    block('Floor plate',rubber,0,-63,-124,43,6,78,1.8)
    lathe('Barrel',iron,0,18,-625,[(-83,12),(-79,13),(-68,13),(-60,11),(70,14),(84,16)],k=32)
    muzzle_sleeve(-748,18)
    tube('Rear sleeve',blue,0,25,-28,20,15.1,99)
    tube('Fore sleeve',ash,0,25,-174,20,14.1,89)
    for s in (-1,1):
        block('Bridge',blue,s*17,37,-112,7,10,108,2)
        for j in range(4):stripe('Rail cuts',ash,s*21,37,-137+11*j,6,4,.3,1.8)
    rail(-198,19,47)
    for z in (-130,13):
        block('Optics rear foot',coal,0,58,z,39,20,27,2)
        for s in (-1,1):
            block('Shoe',blue,s*19,55,z,9,11,29,2)
            screw(s,23.45,56,z,4.1)
        tube('Scope clamp',ash,0,91,z,24,16,26)
        for s in (-1,1):
            block('Clamp tab',blue,24*s,91,z,14,12,22,2)
            for k in (-6,6):cap(25*s,97,k+z,3.35)
    lathe('Scope',blue,0,91,-34,[(-220,32),(-210,34),(-161,34),(-156,32),(-119,17.1),(92,17.1),(115,27),(159,28),(176,32)],k=48)
    for j in [0,1,2,5,6]:tube('Lens sunshade',ash,0,91,-247+j*5,34.8,31,3)
    for z in (70,90,120,136):
        tube('Clamp',ash,0,91,z,33,24,8)
    tube('Zoom collar',coal,0,91,111,34.2,26,28)
    for j in range(64):
        a=j*pi/32
        disk(iron if j%4==0 else blue,34*cos(a),91+34*sin(a),110,1.26,23,2,8)
    lathe('Eye cup',coal,0,91,141,[(-11,34),(-8,36),(8,37),(12,34)],k=48)
    for r,z,m in [(34,153,ash),(32,154,iron),(30,155,black),(27,156,glass)]:
        disk(m,0,91,z,r,2,2,52,'Ocular')
    for j in range(28):
        a=j*pi/14
        disk(gray,31.65*cos(a),91+31.65*sin(a),155.2,.74,.4,2,8)
    block('Optic drum',ash,0,91,-59,44,45,47,5.5)
    for i in (0,1):
        for k in (19,23,28,36):
            disk(iron if k==23 else coal,k if i==0 else 0,91+(k if i else 0),-59,19,6,i,32)
        disk(slate,30 if not i else 0,121 if i else 91,-59,20,11,i,32)
        for j in range(36):
            a=j*pi/18;x=20*cos(a)
            disk(gray if j%9==0 else blue,31 if not i else x,91+(31 if i else x),-59+20*sin(a),1.45,10,i,8)
    scoutKit()
    section('bolt',25)
    lathe('Bolt',iron,0,0,-56,[(-84,12),(-81,14),(60,14),(64,18),(100,18),(104,14)],k=32)
    for z in (13,19,43):tube('Bushing',ash,0,0,z,19,12,4)
    disk(black,0,0,49,14,3);disk(iron,0,0,51,11,3);disk(red,0,0,54,3,3)
    lathe('Handle',iron,34,0,8,[(-23,8),(-6,10),(20,8),(26,10)],0)
    block('Lever',gray,57,-20,15,16,54,16,5,-.33)
    lathe('Palm knob',blue,61,-47,23,[(-16,9),(-10,15),(-3,18),(4,18),(12,13),(17,8)],0,32)
    for j in range(5):tube('Knurl',ash,56+3*j,-47,23,18.4,16,1.6,axis=0)
    disk(coal,77,-47,23,9,4,0);disk(iron,79,-47,23,4,2,0)
def gallery():
    env=bpy.data.collections.new('Armoury | Studio')
    scene.collection.children.link(env)
    def track(name,asset,position):
        obj=bpy.data.objects.new(name,asset)
        env.objects.link(obj);obj.location=position
        obj.rotation_euler=(Vector((0,.01,-.02))-obj.location).to_track_quat('-Z','Y').to_euler()
        return obj
    scene.world=bpy.data.worlds.new('Field studio')
    scene.world.color=(.065,.106,.117)
    for name,p,w,c in [('Large softbox',(-1.0,.65,1.6),54,(1,.87,.72)),('Fill',(-1.45,-.8,.23),25,(.67,.87,1)),('Rim',(.68,.22,1.2),59,(1,.66,.35))]:
        l=bpy.data.lights.new(name,'AREA');l.energy=w;l.size=1.1;l.color=c
        track(name,l,p)
    cam=bpy.data.cameras.new('Armoury')
    scene.camera=track('Armoury',cam,(-3.0,-.76,.79))
    cam.type='ORTHO';cam.ortho_scale=1.4
    scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=False
    scene.render.resolution_percentage=100
    scene.render.resolution_x=1400;scene.render.resolution_y=1120
    scene.view_settings.view_transform='AgX'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.overlay.show_overlays=False;v.clip_start=.001
            v.shading.color_type='MATERIAL';v.shading.light='STUDIO'
            v.shading.show_cavity=True;v.shading.cavity_type='BOTH'
            v.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
            v.region_3d.view_distance=1.06
            v.region_3d.view_perspective='ORTHO'
# One scalar on the existing batch retains the Blender material class through
# vertex AO, where classifying by the final shade aliases wood and bare steel.
treatment={mat:i for i,family in enumerate((
    (), (rubber,slate), (leather,wood,nut), (straw,strap), (glass,),
    (gold,), (bright,chrome,satin,gray), (moss,tape,matte,sand,dust,earth,red,ink)
)) for mat in family}
def export_runtime():
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    bpy.ops.object.select_all(action='DESELECT')
    for root,parts in shapes.items():
        root.select_set(True)
        m=mat(root.name+' finish','FFFFFF',.41 if root.name=='Eagle' else .54,.23 if root.name=='Eagle' else .14)
        for joint,pieces in parts.items():
            v=[];f=[];cs=[];kinds=[]
            for obj in pieces:
                evaluated=obj.evaluated_get(dg)
                geo=evaluated.to_mesh()
                start=len(v)
                v.extend(obj.matrix_local@a.co for a in geo.vertices)
                f.extend(tuple(start+i for i in p.vertices) for p in geo.polygons)
                cs.extend([tuple(obj.data.materials[0].diffuse_color)]*len(geo.vertices))
                kinds.extend([float(treatment.get(obj.data.materials[0],0))]*len(geo.vertices))
                evaluated.to_mesh_clear()
            name=joint.name
            joint.name='Source_'+name
            mesh=bpy.data.meshes.new(name)
            mesh.from_pydata(v,[],f);mesh.materials.append(m)
            mesh.shade_smooth()
            mesh.set_sharp_from_angle(angle=.84)
            col=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
            occlude(mesh,cs)
            for i,c in enumerate(cs):col.data[i].color=c
            mesh.color_attributes.active_color=col
            ids=mesh.attributes.new(name='_treatment',type='FLOAT',domain='POINT')
            ids.data.foreach_set('value',kinds)
            obj=bpy.data.objects.new(name,mesh)
            root.users_collection[0].objects.link(obj)
            obj.parent=root;obj.location=joint.location;obj.select_set(True)
            smooth=obj.modifiers.new('Face weights','WEIGHTED_NORMAL')
            smooth.keep_sharp=True
            smooth.weight=41
    bpy.ops.export_scene.gltf(filepath=str(out/'guns.glb'),export_format='GLB',export_yup=True,
                             use_selection=True,export_vertex_color='ACTIVE',export_texcoords=False,
                             export_animations=False,export_apply=True,export_cameras=False,export_lights=False,
                             export_attributes=True)
bpy.context.preferences.filepaths.save_version=0
service();eagle();thompson();scout();gallery()
print('Editable pieces:',sum(len(v) for p in shapes.values() for v in p.values()))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'guns.blend'),compress=True)
export_runtime()
import gzip
(out/'guns.glb.gz').write_bytes(gzip.compress((out/'guns.glb').read_bytes(),compresslevel=9,mtime=0))
