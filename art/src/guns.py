"""Rain Swift armoury. Run from the checkout with Blender 4.3:
blender -b --factory-startup -t 2 --python-exit-code 1 -P art/src/guns.py
The .blend keeps every casting and screw. GLB groups faces by animation
pivot and bakes a linear colour layer for ten draw calls total.
"""
from pathlib import Path
from math import sin, cos, pi, atan2, hypot
import bpy, bmesh
from mathutils import Vector, Matrix

out=Path(__file__).resolve().parents[1]/'generated'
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
coal=mat('Enamel / charcoal','131C24')
blue=mat('Blued receiver','324551')
iron=mat('Field steel','536773')
bright=mat('Ground edges','90A8AA',.3)
ash=mat('Dark Parkerized','23323D')
satin=mat('Satin nickel','BAC7CA',.35,.32)
chrome=mat('Polished corner','EEF1E6',.3,.35)
gray=mat('Machined flats','8295A0')
black=mat('Bore','080F17',.75,0)
gold=mat('Ochre brass','D99439',.38,.3)
flash=mat('Sanded brass','FFDE83',.34,.2)
red=mat('Signal vermilion','FF4B28',.51,.1)
aqua=mat('Lime phosphor','AAFFD9',.55,.05)
nut=mat('Oiled walnut','9D4E2F',.67,0)
wood=mat('Sawn cherry','BB6839',.58,0)
honey=mat('Sapwood vein','E99951',.58,0)
deep=mat('End grain','592D22',.73,0)
hide=mat('Tan leather','874330',.9,0)
seam=mat('Linen thread','ECB775',.83,0)
rubber=mat('Graphite rubber','222733',.88,0)
slate=mat('Rubber rib','404956',.83,0)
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
        b.width=r*.001;b.segments=rounds;b.harden_normals=True;b.angle_limit=.3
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
def lathe(tag,m,x,y,z,rings,axis=2,k=12,phase=0):
    pos=(x,y,z);a,b,c=pos[axis],pos[(axis+1)%3],pos[(axis+2)%3]
    def ring(r):return [(b+r*cos(2*pi*i/k+phase),c+r*sin(2*pi*i/k+phase)) for i in range(k)]
    return loft(tag,m,axis,[(a+u,ring(r)) for u,r in rings])
def disk(m,x,y,z,r,d,axis=2,k=12,tag='Boss'):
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
def medallion(s,x,y,z,r):
    disk(deep,x*s,y,z,r+.95,1.1,0,14,'Lanyard bezel')
    disk(gold,(x+.7)*s,y,z,r,1.0,0,14,'Coin')
    disk(ash,(x+1.2)*s,y,z,.80*r,1,0,14,'Coin field')
    pts=[]
    for j in range(10):
        a=j*pi/5;R=r*(.39 if j%2 else .77)
        pts.append((z+R*sin(a),y+R*cos(a)))
    profile('Rain Swift star',flash,s*(x+2),.55,pts)
def muzzle(y,z,r,frame=iron):
    disk(frame,0,y,z+3,r,6,2,20,'Crown')
    disk(bright,0,y,z+.4,r*.78,1.3,2,20,'Chamfer')
    disk(black,0,y,z-.45,r*.605,1.1,2,20,'Bore')
def trigger(front,bottom,rear,frame=blue,w=16):
    profile('Bow',frame,0,w,[(front-6,-5),(front-3,bottom+8),(front+1,bottom+1),(front+8,bottom-2),(rear,bottom-2),(rear,bottom+4),(front+11,bottom+4),(front+4,bottom+9),(front+1,-5)],1.3)
    z=(front+rear)*.5-4
    profile('Curved trigger',iron if frame!=iron else blue,0,11,[(z-1,-6),(z+3,-16),(z+2,-23),(z-3,-29),(z-9,-32),(z-4,-34),(z+5,-29),(z+11,-20),(z+10,-6)],1.1)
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
            medallion(s,27,-56,10,10)
            screw(s,27,-97,19,3.4,satin)
        else:
            block('Walnut scale',deep,16*s,-63,11,10,91,43,4,-.235,2)
            block('Palm swell',wood,18*s,-63,11,8,86,39,3,-.235,2)
            for j in range(-3,4):
                for a in (-.47,.47):
                    stripe('Checkering',nut,22*s,-63+7.3*j,11-1.72*j,1.9,30,a-.235)
            for offset in (-32,32):
                z=11-.235*offset;y=-63+offset
                profile('Diamond inlay',deep,22*s,.65,[(z+3,y-11),(z+8,y),(z-3,y+11),(z-8,y)])
                screw(s,22.8,y,z,3.2)
            disk(gold,22.4*s,-63,11,12.2,.85,0,18,"Cat pendant")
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
# Visual language shared by the crew's kit: milled flutes, winged ochre inlay,
# rolled leather edging. The grip, sight line and moving datums remain fixed.
bronze=mat('Oxidised brass','805334',.62,.15)
brown=mat('Bridle edge','552D20',.8,.025)
tan=mat('Saddle leather','AE6133',.73,.02)
teal=mat('Annealed inset','126571',.38,.21)
pearl=mat('Old ivory','FFE9B5',.56,.07)

def wings(s,x,y,z,scale):
    # A three feather wing and a kite-shaped brass stud. Kept out of the sight picture.
    for hand in (-1,1):
        for i in range(3):
            def p(a,b):return (z+scale*hand*a,y+scale*b)
            a=6-i*.7;b=5.3-i*3.7;w=14-i*2.4
            profile('Cut feather',flash if i==0 else gold,s*x,.57,
                [p(a,b-1.4),p(a+.7,b+.7),p(a+w,b+2.4),p(a+w-3,b-.4)])
    profile('Kite badge',gold,s*x,.76,[(z+scale*a,y+scale*b) for a,b in [(0,6),(5,1),(0,-6),(-5,1)]])
    profile('Kite inset',teal,s*(x+.44),.41,[(z+scale*a,y+scale*b) for a,b in [(0,3),(2.1,1),(0,-3),(-2.1,1)]])

def rear(y,z,dark,light,width):
    # Rearward surfaces are the most visible part of each sidearm in play.
    for hand in (-1,1):
        x=hand*width
        block('Extracted bevel',light,x,y,z,1.3,17,1.4)
        for j in range(3):block('Rear flute',dark,x-hand*1.9,y-5+j*5,z+.4,3.2,1,1.5)
    block('Service notch',dark,0,y-8,z+.1,14,1.5,1.2)

def bridle(s,x,y,z):
    # Folded buckle on a bridle strap.
    for k in (-1,1):
        stripe('Buckle rim',gold,s*x,y+10*k,z,3,26,0,2.5)
        stripe('Buckle rim',gold,s*x,y,z+11*k,19,3,0,2.5)
    stripe('Buckle tongue',flash,s*(x+.5),y+4,z,13,2.8,0,2.7)
    stripe('Bridle keeper',brown,s*x,y-19,z,5,21,0,3)

def handguard(z):
    # Woven wrap with an overlapping diagonal seam and a folded edge.
    for j in range(6):
        zz=z+j*10.5
        block('Canvas wrap',hide if j%2 else tan,0,-1,zz,51,48,11.1,4,.075)
        for s in (-1,1):
            stripe('Raised welt',brown,s*25.5,-.5,zz+4,37,1.25,.075,1)
            if j<5:stripe('Lacing',seam,s*26,-4+4*(j%2),zz+4,2.4,13,.66 if j%2 else -.66,1.4)
    for zz in [z-4,z+57]:
        block('Leather trim',deep,0,-1,zz,52,49,4,3,.075)


def service():
    model('M1911',335,-137);section('frame')
    profile('Frame',blue,0,34,[(-141,10),(-141,-5),(-127,-8),(-25,-11),(-7,-21),(29,-22),(39,-8),(52,-5),(56,1),(35,3),(27,10)],2,2)
    block('Slide rails',iron,0,8,-49,35,4,177,1)
    grip(False);trigger(-67,-42,-15);hammer(23,49)
    lathe('Barrel',iron,0,24,-126,[(-65,10),(-2,10),(3,13),(50,13)],k=16)
    muzzle(24,-194,10.5)
    for s in (-1,1):
        block('Slide catch',ash,18*s,3,-26,5,8,45,2)
        stripe('Catch thumb pad',gray,21*s,4,-22,4,24)
        screw(s,17.5,2,-45,3.5)
        disk(ash,18*s,0,23,7,3,0)
        block('Thumb safety',iron,s*20,-1,16,4,6,23,1,-.1)
        for j in range(3):stripe('Safety knurl',ash,s*22.2,-2+j*1.5,16,1,18,-.1)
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
        wings(s,19.07,22.7,-58,.69)
        for i in range(4):
            stripe('Forward serration',ash,s*18.44,21,-172+i*6,13,3,.22,1)
            stripe('Rolled groove',iron,s*18.96,21,-170+i*6,13,1,.22,.47)
    rear(22,39,coal,iron,12)
    block('Chamber index',iron,4,39.21,-63,15,1,2)
    block('Loaded indicator',gold,4,39.48,-57,8,.91,3)
    sight(44,18,-174)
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
    lathe('Breech',ash,0,28,-49,[(-34,17),(18,17),(23,14)],k=14)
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
        profile('Inset',blue,d*23.71,.68,[(-191,19),(-179,27),(-122,27),(-111,19)])
        wings(d,24.22,22.98,-151,.68)
        line('Nickel shoulder',gray,d*21.68,.56,[(-176,-4),(-104,-4),(-97,1)],1.6)
        for i in range(3):
            stripe('Forward nick',ash,d*23.4,23,-227+i*5,11,2.9,-.26,1)
        stripe('Lock relief',iron,d*21.73,-5,-84,2,19,0,1.03)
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
    for x in [-14,14]:
        block('Sight cap',blue,x,49,43,9,3,2)
        for j in [-2,0,2]:block('Anti-glare',iron,x,54+j,41.65,6,.8,.83)
    block('Nickel ejection scallop',bright,2,49.48,-43,20,.9,31,.43)
    block('Chamber marker',gold,2,50.04,-51,13,.85,3)
    mag(True)

def thompson():
    model('Thompson',47,115);section('body')
    profile('Walnut buttstock',nut,0,46,[(38,0),(139,0),(162,-11),(194,-17),(292,-18),(312,-23),(312,-131),(302,-137),(289,-136),(205,-90),(165,-67),(126,-50),(54,-30)],4,2)
    block('Heel plate',ash,0,-78,313,50,117,12,4,-.045,2)
    block('Grip cap',deep,0,-117,27,44,14,55,3,-.275)
    profile('Pistol grip',wood,0,42,[(-20,-5),(37,-5),(32,-26),(29,-40),(33,-63),(45,-87),(53,-107),(2,-122),(-9,-103),(-13,-59),(-16,-23)],5,2)
    trigger(-74,-42,-11,ash,18)
    for s in (-1,1):
        for i,(m,profilepts) in enumerate([
            (wood,[(68,-13),(132,-20),(189,-36),(233,-42),(299,-41)]),
            (deep,[(102,-28),(134,-31),(169,-41),(223,-52),(274,-54),(305,-62)]),
            (wood,[(181,-53),(217,-67),(281,-71),(296,-82)]),
            (deep,[(235,-88),(279,-100),(294,-116)])]):
            line('Stock grain',m,s*23,.78,profilepts,2.6)
        for j in range(7):
            stripe('Grip groove',nut,21*s,-50-j*7,8+1.75*j,3,29,-.24)
        screw(s,21,-33,5,3.3)
        screw(s,21,-101,14,3.3)
        medallion(s,23,-78,265,13)
        screw(s,23,-29,123,3.8)
        # Leather keeper on the wrist of the solid stock, plus narrow sapwood veins.
        profile('Stock keeper',brown,s*23.9,3.24,[(187,-18),(207,-21),(201,-86),(180,-76)])
        profile('Keeper inset',hide,s*25.58,1.3,[(190,-18),(204,-20),(198,-84),(183,-77)])
        bridle(s,27,-42,194)
        line('Figure',honey,s*23.35,.48,[(217,-33),(254,-29),(294,-33)],1.8)
        line('Figure',hide,s*23.35,.49,[(252,-113),(276,-116),(294,-126)],1.4)
    block('Keeper cap',brown,0,-18,197,48,5,21,1)
    block('Keeper turn',brown,0,-81,191,49,6,22,1,-.46)
    block('Rear swivel',blue,0,-74,185,25,8,30,2,-.5)
    block('Rear swivel eye',ash,0,-82,180,33,10,5,2,-.5)
    block('Receiver bed',coal,0,21,-38,53,46,369,3)
    block('Receiver',blue,0,37,-38,55,41,367,3.6,0,2)
    block('Cover',iron,0,57,-39,47,5,361,1.5)
    block('Bolt race',ash,0,59,-44,37,3,192,1)
    block('Ejection port',coal,9,58,-162,29,6,53,1.5)
    block('Ejection lip',iron,10,60,-152,25,3,30,1)
    block('Sill',ash,0,1,-31,42,26,314,3)
    for s in (-1,1):
        stripe('Wear',gray,s*26.99,54,-42,1.9,324,.001,1.1)
        stripe('Lower ledge',iron,s*25,5,-34,5,304,0,3)
        for z in (-191,-122,69,117):screw(s,27,31,z,3.5,gray)
        for z in (-39,6):
            disk(ash,s*27,9,z,9,5,0);disk(iron,s*30,9,z,5,4,0)
            block('Selector',ash,s*33,5,z+7,4,7,20,1.7,.67)
            disk(gold,s*31,15,z+7,2,2,0)
        for i in range(5):stripe('Notch',ash,s*27.6,31,-142-i*8,14,3.5)
        if s>0:wings(s,28.64,34,92,.96)
        else:
            for j in range(4):stripe('Cooling vent',ash,s*27.79,34,78+9*j,14,5,.177,.8)
        stripe('Bronze pin line',bronze,s*27.61,19,87,2.2,93,0,.79)
        for k in [-103,-91,-79,-67]:
            stripe('Cooling slot',coal,s*27.5,21,k,5,7,0,1.7)
    # A flush inspection cover on the left face bears the unit badge.
    block('Port access plate',ash,-28,34,-28,3,25,117,1)
    block('Port inset',iron,-29.4,34,-28,1.6,21,101,.66)
    wings(-1,30.61,35,-28,1.14)
    for z in [-67,11]:screw(-1,30.3,34,z,3.2)
    block('Bolt slot',coal,27.6,35,-34,3,18,146,1.5)
    block('Bolt edge',gray,28,30,-29,3,2,123)
    lathe('Charging handle',iron,27,35,-43,[(0,7),(15,7),(18,11),(31,11),(33,9)],0)
    disk(blue,55,35,-43,11.5,9,0);disk(gray,61,35,-43,6,3,0)
    # Pocketed rear aperture, bright front blade and interrupted cooling fins.
    block('Sight base',coal,0,63,101,49,9,61,1.8)
    for s in (-1,1):
        profile('Sight ear',ash,s*20,7,[(75,66),(116,66),(114,85),(96,85),(75,73)],1)
        block('Sight notch',coal,s*12,73,105,12,15,12,2)
        disk(flash,s*11,77,111.4,2.5,2)
        screw(s,23,73,99,3)
    lathe('Barrel',blue,0,30,-367,[(-157,17),(-98,17),(-86,15),(96,15),(112,19),(148,19)],k=16)
    lathe('Barrel shoulder',iron,0,30,-234,[(-19,19),(-14,23),(8,23),(12,26)],k=14)
    for j in range(18):disk(blue,0,30,-254-7*j,21-j*.18,3.3,2,12,'Cooling fin')
    profile('Foregrip',wood,0,55,[(-424,18),(-392,21),(-237,18),(-218,11),(-218,-19),(-247,-24),(-398,-24),(-421,-19)],6,2)
    for s in (-1,1):
        stripe('Finger recess',nut,27.5*s,3,-321,9,134,0,.8)
        stripe('Finger ledge',honey,27.8*s,8,-321,2,127)
        line('Foregrip grain',nut,s*27.55,.75,[(-399,-12),(-343,-7),(-294,-8),(-262,-13),(-227,-12)],2)
        screw(s,27.5,-5,-245,3.6)
    block('Front band',ash,0,-1,-388,59,46,17,5)
    block('Front swivel',iron,0,-26,-388,23,12,8,2)
    block('Front swivel eye',blue,0,-32,-389,35,8,5,1)
    lathe('Compensator',ash,0,30,-494,[(-37,21),(-34,23),(-26,23),(-24,20),(20,20),(21,22),(29,22),(34,17)],k=16)
    disk(gray,0,30,-521,22,3,2,16)
    for i in range(4):
        for s in (-1,1):
            stripe('Compensator vent',black,19*s,34,-516+i*7,12,4,0,2)
    muzzle(30,-534,18,iron)
    block('Front ramp',ash,0,53,-480,13,24,16,2)
    block('Blade',coal,0,67,-480,7,22,9,1)
    disk(flash,0,77,-475,2.7,2)
    disk(ash,0,31,146,16,8)
    disk(iron,0,31,151,10,3)
    block('End cap slot',coal,0,31,154,11,3,1)
    for x in (-16,16):
        block('Drawer guide',blue,x,59,-34,2.8,4,134)
        for j in range(5):block('Knurled rear sight',iron,x,75+j*2,116,5,1,1)
    for j in (-1,1):block('Breech edge',gray,j*19,32,145,3,32,2.4,.65)
    section('magazine')
    block('Stick magazine',blue,0,-97,-164,43,204,58,3.8)
    block('Magazine floor',ash,0,-199,-164,49,13,64,3)
    block('Floor flange',iron,0,-196,-164,49,3,64,1)
    for s in (-1,1):
        for z in (-178,-151):
            block('Pressed bead',iron,22*s,-102,z,4,166,6,2)
        for j in range(6):
            disk(coal,22*s,-40-27*j,-164,3.5,2,0,10,'Witness hole')
            if j<3:disk(gold,23*s,-40-27*j,-164,2.1,1,0,10)

def scope():
    for z in (-136,23):
        block('Scope foot',ash,0,55,z,40,49,29,3)
        block('Thumb clamp',iron,0,53,z,44,15,18,3)
        for s in (-1,1):screw(s,22,53,z,4)
    lathe('Scope tube',blue,0,91,-34,[(-217,29),(-213,31),(-148,31),(-123,17),(98,17),(115,26),(136,26),(150,32),(179,32)],k=18)
    for z in (-136,23):
        disk(ash,0,91,z,23,27,2,16)
        disk(iron,0,91,z+9,24,3,2,16)
        disk(iron,0,91,z-9,24,3,2,16)
        for s in (-1,1):
            block('Clamp ear',ash,22*s,91,z,8,13,16,2)
            screw(s,26,91,z,3)
    block('Turret block',ash,0,91,-54,42,44,44,6)
    for axis in (0,1):
        lathe('Dial',blue,0,91,-54,[(19,16),(23,20),(29,20),(31,17),(38,17),(40,14)],axis,14)
        disk(gray,0 if axis else 27,118 if axis else 91,-54,20.4,3,axis,14)
        for j in range(12):
            a=j*pi/6
            x,y=(19*cos(a),26) if axis else (26,19*cos(a))
            disk(iron,x,y+91,-54+19*sin(a),2,7,axis,6,'Dial tooth')
    disk(gold,0,91,-233,31.6,4,2,18,'Objective bezel')
    disk(ash,0,91,-250,33,8,2,20)
    disk(black,0,91,-255,28,3,2,20)
    disk(mat('Objective glass','245060'),0,91,-257,24,1,2,20)
    disk(ash,0,91,115,35,46,2,18)
    for j in range(4):disk(iron,0,91,102+7*j,36,2,2,18,'Focus ring')
    lathe('Eye cup',coal,0,91,142,[(-12,34),(-8,36),(4,37),(7,34)],k=22)
    for z,r,m in [(148,33,gold),(150,31,black),(152,29,mat('Glass blue','1E495A')),(153,25,mat('Glass jade','2D818C'))]:
        disk(m,0,91,z,r,2,2,20,'Lens')
    disk(mat('Lens glint','83D4BE'),-9,101,154,9,1.8,2,14)
    disk(mat('Lens highlight','CBFFDE'),-15,105,155,3.7,1.2)
    disk(ash,0,91,84,29,8,2,16)
    disk(gray,0,91,89,30,4,2,16)
    # Visible in first-person hip fire, concentric index track and zeroing witness.
    for s in (-1,1):disk(iron,0,91,93+s*1.7,35.8,1.7,2,18,'Bezel')
    for j in range(16):
        a=j*pi/8
        # Tangential rectangular mark aligned to the optical sleeve.
        o=block('Index mark',gold if j%4==0 else bright,35.3*cos(a),91+35.3*sin(a),136,1.7,3,8 if j%4==0 else 4)
        o.rotation_euler.y=-a
    for j in [-1,1]:
        disk(bright,0,91,-230+j*7,31.7,2.2,2,18,'Sunshade bevel')
        wings(j,17.6,91,-99,.92)
    disk(gold,0,132,-54,10.2,2.6,1,12,'Dial collar')
    disk(ash,0,133.5,-54,7,1.6,1,12,'Adjustment')
    block('Witness mark',flash,0,134.56,-54,1.7,.8,11)

def scout():
    model('Scout',-345,210);section('body')
    profile('Rifle stock',nut,0,45,[(324,1),(140,4),(101,0),(69,-11),(27,6),(-107,10),(-592,13),(-592,-18),(-168,-27),(-86,-24),(-19,-15),(33,-43),(104,-65),(285,-123),(318,-124)],4,2)
    block('Buttplate',ash,0,-61,326,47,129,14,3,-.03)
    block('Cheek rest',hide,0,-10,222,56,45,184,10,0,2)
    block('Cheek pad',wood,0,1,214,58,28,177,9,0,2)
    for s in (-1,1):
        line('Wood vein',wood,22.5*s,.8,[(42,-25),(94,-39),(189,-47),(235,-60),(311,-67)],4)
        line('Wood vein',deep,22.5*s,.8,[(90,-48),(153,-57),(198,-66),(277,-81),(312,-96)],2)
        line('Wood vein',wood,22.5*s,.8,[(182,-80),(234,-97),(301,-109)],3)
        medallion(s,22.8,-58,226,18.5)
        for j in range(14):stripe('Linen stitch',seam,s*28.2,-19,142+12*j,1.3,6,.47,1)
        for z in (153,291):
            stripe('Cheek strap',deep,s*24,-39 if z<200 else -68,z,75 if z<200 else 111,17,-.025,5)
            block('Fold',hide,s*28,-23,z,7,28,16,2)
            screw(s,31,-22,z,3.2,gold)
    # Repeating bands over a tapered long wooden hand guard.
    block('Fore stock',wood,0,10,-350,46,23,451,7,0,2)
    lathe('Barrel',ash,0,18,-633,[(-112,13),(-58,14),(-47,12),(52,12),(67,15)],k=16)
    disk(iron,0,18,-706,15,44,2,16,'Nose cap')
    muzzle(18,-752,16,blue)
    block('Front block',ash,0,36,-710,21,27,28,3)
    block('Front blade',coal,0,51,-710,7,16,12,1)
    for z,w in [(-587,29),(-424,17),(-245,18),(-119,26)]:
        block('Barrel band',blue,0,1,z,53,57,w,6)
        block('Band lip',iron,0,10,z,55,24,w*.47,4)
        for s in (-1,1):screw(s,27,3,z,3.8,bright)
    for s in (-1,1):
        line('Grain ribbon',deep,s*22.6,1,[(-567,-8),(-449,-5),(-354,-9),(-302,-7),(-204,-9),(-150,-11)],2)
        line('Grain ribbon',honey,s*22.6,1,[(-537,-13),(-410,-11),(-342,-15),(-237,-14),(-113,-19)],2.2)
        for z in (85,-213,-493):screw(s,22.8,-9,z,3,gold)
        for z in (-304,-335,-366):stripe('Grasp band',deep,s*23,-9,z,29,7,.16,1.1)
        line('Oil stain',deep,s*22.8,.42,[(-408,4),(-338,4),(-292,6)],2)
        line('Sapwood',honey,s*23.3,.65,[(-560,13),(-485,11),(-448,12)],2)
        bridle(s,28.46,-58,290)
    handguard(-402)
    trigger(-74,-43,-10)
    profile('Guard return',blue,0,16,[(-21,-38),(-15,-41),(-8,-39),(-2,-28),(-3,-15),(6,-21),(7,-32),(-5,-45),(-20,-45)],1.4)
    block('Magazine well',blue,0,-29,-122,41,12,88,3)
    block('Receiver bed',ash,0,12,-64,44,23,192,4)
    disk(blue,0,25,-158,18,108,2,16)
    disk(iron,0,25,-100,19,15,2,16)
    disk(blue,0,25,-6,19,62,2,16)
    for s in (-1,1):
        stripe('Stock key',gray,s*22.1,14,-96,3,109)
        screw(s,22,-.2,-28,4.2)
    scope()
    section('bolt',25)
    lathe('Bolt body',gray,0,0,-56,[(-84,13),(-82,14),(60,14),(64,18),(100,18),(104,14)],k=16)
    disk(bright,0,0,16,19,8,2,16,'Bolt collar')
    disk(ash,0,0,43,18,13)
    disk(iron,0,0,51,12,5)
    disk(gold,0,0,54,4,2)
    lathe('Bent handle',iron,34,0,8,[(-23,8),(-6,10),(20,8),(26,10)],0)
    block('Lever',gray,57,-20,15,16,54,16,5,-.33)
    lathe('Palm knob',blue,61,-47,23,[(-16,9),(-10,15),(-3,18),(4,18),(12,13),(17,8)],0)
    disk(gray,77,-47,23,9,4,0)
    disk(black,79,-47,23,4,2,0)

    disk(ash,0,0,28,18.59,7,2,16,'Rear sleeve')
    disk(gold,0,0,29,18.83,2.1,2,16,'Bolt witness')
    for j in range(6):
        a=pi*j/3
        disk(bright,15*cos(a),15*sin(a),49.14,2.1,1.72,2,7,'Bolt tooth')
    for j in range(3):disk(ash,57+4*j,-47,23,18.32,1.7,0,14,'Bolt knob rib')

def sweet_shop():
    """Enamel inlays in part space. The slide, magazine and bolt remain independent."""
    global root,joint,group
    paper=mat('Milk glass','FFF5DD',.31,.08)
    ink=mat('Blueberry ink','322445',.49,.04)
    blush=mat('Peach blush','FF637F',.36,.08)
    amber=mat('Apricot','FFB951',.36,.14)
    sugar=mat('Lemon icing','FFF397',.31,.12)
    colors={'M1911':('Strawberry cat','FF6592','973759','FFC9DC'),
            'Eagle':('Moon rabbit','AD80FE','583998','EDCFFF'),
            'Thompson':('Mint bear','38CDB3','196675','BEF4DB'),
            'Scout':('Snow fox','62B7FF','344A95','D5F4FF')}
    def enamel(side,x,y,z,size):
        # A single drawing can be laid onto a side panel or the rear plate.
        def stamp(m,uv,layer):
            pts=[(u*size,v*size+y) for u,v in uv]
            if side:
                profile('Enamel / '+name,m,(x+.19*layer)*side,.24,[(u+z,v) for u,v in pts])
            else:
                loft('Enamel / '+name,m,2,[(z+.19*layer+d,pts) for d in (-.12,.12)])
        return stamp
    def oval(u,v,a,b,k=14):
        return [(u+a*cos(2*pi*i/k),v+b*sin(2*pi*i/k)) for i in range(k)]
    def sparkle(u,v,r):
        return [(u+dx*r,v+dy*r) for dx,dy in [(0,1),(.24,.26),(.85,0),(.24,-.26),(0,-1),(-.24,-.26),(-.85,0),(-.24,.26)]]
    def charm(side,x,y,z,size):
        stamp=enamel(side,x,y,z,size)
        face=amber if kind=='Thompson' else paper
        for sign in (-1,1):
            for layer,m,f in [(0,ink,1),(1,face,.84),(2,blush,.52)]:
                if kind=='Thompson':
                    ear=oval(.64*sign,.51,.35*f,.35*f)
                elif kind=='Eagle':
                    ear=[(sign*(u+.41+.18*(v-.84)),v) for u,v in oval(0,.84,.275*f,.68*f)]
                else:
                    tip=1.30 if kind=='Scout' else 1.03
                    ear=[(sign*(.58+f*(u-.58)),.54+f*(v-.54)) for u,v in [(.10,.43),(.81,tip),(.91,.90),(.90,.02)]]
                stamp(m,ear,layer)
        stamp(ink,oval(0,0,1,.81,20),3)
        stamp(face,oval(0,0,.91,.72,20),4)
        if kind=='Scout':
            stamp(tint,[(-.79,.35),(-.47,.55),(0,.71),(.47,.55),(.79,.35),(.31,.29),(0,.07),(-.31,.29)],5)
        if kind=='Thompson':stamp(paper,oval(0,-.20,.36,.27),5)
        for sign in (-1,1):
            stamp(ink,oval(.388*sign,.024,.103,.155,10),6)
            stamp(paper,oval(.388*sign-.024,.077,.044,.048,7),7)
            stamp(blush,oval(.61*sign,-.19,.135,.075,9),6)
            if kind=='M1911':
                for v in (-.10,-.25):stamp(ink,[(sign*u,v+w) for u,w in [(.79,0),(1.1,.052),(1.1,.112),(.79,.055)]],6)
            stamp(ink,[(sign*u,v) for u,v in [(0,-.16),(.097,-.221),(.20,-.16),(.19,-.253),(.098,-.304),(0,-.24)]],7)
        stamp(ink,oval(0,-.117,.09,.065,8),7)
        stamp(sugar,sparkle(-.61,.49,.182),8)
    for root,parts in shapes.items():
        group=root.users_collection[0];kind=root.name
        name,base,dark,pink=colors[kind]
        tint=mat(name+' / enamel',base,.32,.1)
        edge=mat(name+' / piping',dark,.41,.17)
        milk=mat(name+' / sherbet',pink,.39,.08)
        palette={coal:ink,blue:tint,iron:milk,bright:paper,ash:edge,satin:tint,gray:amber,
            chrome:paper,nut:tint,wood:milk,honey:paper,deep:edge,hide:paper,seam:amber,
            rubber:edge,slate:milk,brown:edge,tan:milk,teal:edge,bronze:amber,gold:amber,flash:sugar}
        for joint,pieces in parts.items():
            for obj in pieces:
                if any(t in obj.name.lower() for t in ('sight','notch','bore','lens','glass','blade','aperture')):continue
                slots=obj.data.materials
                slots[0]=palette.get(slots[0],slots[0])
            part=joint.name.split('_')[-1]
            # Each charm is below the sight line. The muzzle and optics stay clear.
            panel={('M1911','frame'):(23.1,-63,11,13),('M1911','slide'):(18.93,22,-131,8.4),
                ('Eagle','frame'):(24,19,-94,10),('Eagle','slide'):(25.72,21,-37,8.6),
                ('Thompson','body'):(28.55,35,-103,13),('Thompson','magazine'):(24.1,-142,-164,18),
                ('Scout','body'):(23.24,-2,-501,11)}.get((kind,part))
            if not panel:continue
            for s in (-1,1):
                if part=='magazine':
                    disk(edge,23*s,-142,-164,19.2,2.65,0,18,'Honey label')
                    charm(s,24.55,-142,-164,18)
                elif kind=='Thompson':
                    disk(edge,28.8*s,35,-103,14.25,3.3,0,18,'Mint label')
                    charm(s,30.69,35,-103,13)
                else:charm(s,*panel)
                x,y,z,r=panel
                if kind=='Thompson' and part=='body':charm(s,23.77,-55,246,24)
                if kind=='Eagle' and part=='frame':charm(s,29.56,-56,10,13)
                if kind=='Scout':
                    charm(s,29.2,-2,217,13)
                    charm(s,23.68,-75,265,18)
                if kind!='Thompson' and not (part=='frame' and kind=='M1911'):
                    for j in (-1,1):
                        stamp=enamel(s,x+.1,y,z+j*1.72*r,r)
                        stamp(edge,sparkle(0,0,.51),2)
                        stamp(sugar,sparkle(0,0,.386),3)
                if kind=='Thompson' and part=='magazine':
                    for i,m in enumerate((milk,amber,paper)):
                        stripe('Honey stripe',m,s*24.1,-171-i*7,-164,5.5,48,0,.69)
                if kind=='Scout':
                    for i in range(3):
                        stripe('Winter scarf',paper if i==1 else edge,s*22.97,-3,-451+i*12,25,8,.32,.81)
            if part=='frame':
                y,z=(23,59) if kind=='M1911' else (25,67)
                disk(amber,0,y,z,8.4,2,2,16,'Hammer charm')
                charm(0,0,y,z+1.15,7.9)
            elif part=='body' and kind=='Thompson':charm(0,0,32,147.2,15)
            elif kind=='Scout':
                for s in (-1,1):
                    for m,f,z in ((edge,1,134),(milk,.8,140),(blush,.52,142)):
                        pts=[(s*(24+f*(u-24)),119+f*(v-119)) for u,v in [(10,121),(34,139),(36,138),(34,106),(28,108)]]
                        loft('Fox ears',m,2,[(z-6 if f==1 else z-1,pts),(z+5 if f==1 else z+1,pts)])
                    enamel(0,0,91,150,1)(sugar,sparkle(s*34,0,3.2),1)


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
    cam.type='ORTHO';cam.ortho_scale=1.34
    scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=False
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
def export_runtime():
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    bpy.ops.object.select_all(action='DESELECT')
    for root,parts in shapes.items():
        root.select_set(True)
        m=mat(root.name+' finish','FFFFFF',.41 if root.name=='Eagle' else .54,.23 if root.name=='Eagle' else .14)
        for joint,pieces in parts.items():
            v=[];f=[];cs=[]
            for obj in pieces:
                evaluated=obj.evaluated_get(dg)
                geo=evaluated.to_mesh()
                start=len(v)
                v.extend(obj.matrix_local@a.co for a in geo.vertices)
                f.extend(tuple(start+i for i in p.vertices) for p in geo.polygons)
                cs.extend([tuple(obj.data.materials[0].diffuse_color)]*len(geo.vertices))
                evaluated.to_mesh_clear()
            name=joint.name
            joint.name='Source_'+name
            mesh=bpy.data.meshes.new(name)
            mesh.from_pydata(v,[],f);mesh.materials.append(m)
            mesh.shade_smooth()
            mesh.set_sharp_from_angle(angle=.95)
            col=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
            for i,c in enumerate(cs):col.data[i].color=c
            mesh.color_attributes.active_color=col
            obj=bpy.data.objects.new(name,mesh)
            root.users_collection[0].objects.link(obj)
            obj.parent=root;obj.location=joint.location;obj.select_set(True)
            smooth=obj.modifiers.new('Face weights','WEIGHTED_NORMAL')
            smooth.keep_sharp=True
            smooth.weight=41
    bpy.ops.export_scene.gltf(filepath=str(out/'guns.glb'),export_format='GLB',export_yup=True,
                             use_selection=True,export_vertex_color='ACTIVE',export_texcoords=False,
                             export_animations=False,export_apply=True,export_cameras=False,export_lights=False,
                             export_attributes=False)
bpy.context.preferences.filepaths.save_version=0
service();eagle();thompson();scout();sweet_shop();gallery()
print('Armoury pieces:',sum(len(v) for p in shapes.values() for v in p.values()))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'guns.blend'),compress=True)
export_runtime()
