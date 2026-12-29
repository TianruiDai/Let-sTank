"""Rain Swift crewman • Blender 4.3 • use the six Actions to preview gestures.

blender -b --factory-startup -t 2 --python-exit-code 1 -P art/src/crew.py
Art coordinates are in metres, Y up, +Z forward. Convert to Blender Z up,
-Y forward only when assigning vertex data and bone transforms.
"""
from pathlib import Path
from math import sin,cos,sqrt,pi,tau,radians
from mathutils import Vector as V, Matrix as M, Quaternion as Q, Euler
import bpy

out=Path(__file__).resolve().parents[1]/'generated'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.name="Rain Swift • Signals"
scene.render.fps=18
scene.frame_start=0
scene.frame_end=54
scene.unit_settings.system='METRIC'
scene.view_settings.view_transform='Standard'
# Coordinate conversion for the Blender build.
B=M(((1,0,0),(0,0,-1),(0,1,0)))
def spin(x=0,y=0,z=0):
    return Euler((x,y,z),'XYZ').to_quaternion()
def T(x=0,y=0,z=0):return V((x,y,z))
rgb={}
def linear(c):
    s=c/255
    return s/12.92 if s<.04045 else ((s+.055)/1.055)**2.4
def color(c):
    if c not in rgb:rgb[c]=tuple(linear(c>>i&255) for i in (16,8,0))
    return rgb[c]

# Parts are generated in islands. Named vertex groups keep parts editable.
verts=[]; faces=[]; tint=[]; groups={}; anchors={};parents={};ends={}
def bone(name,at,parent=None,end=None):
    global active
    active=name
    groups[name]=[]
    anchors[name]=V(at)
    parents[name]=parent
    ends[name]=V(end) if end is not None else V(at)+T(0,.07,0)
def select(name):
    global active
    active=name
def vertex(p,c,l=1.):
    groups[active].append(len(verts))
    verts.append(B@V(p));tint.append(tuple(min(1,a*l) for a in color(c))+(1,))
    return len(verts)-1
def link(a,b):
    for i in range(len(a)):
        ids=tuple(dict.fromkeys([a[i-1],a[i],b[i],b[i-1]]))
        if len(ids)>2:faces.append(ids)
def lathe(c,points,n=16,origin=(0,0,0),angles=(0,0,0),squareness=1.,shade=.24):
    # points are (height, horizontal radius, depth radius, front offset).
    rot=spin(*angles);base=V(origin);a=None
    def rounded(t):return (1 if t>0 else -1)*abs(t)**squareness
    for j,(y,rx,rz,z) in enumerate(points):
        l=1+shade*(j/(len(points)-1)-.69)
        if rx==0:
            b=[vertex(base+rot@T(0,y,z),c,l)]*n
        else:
            b=[vertex(base+rot@T(rx*rounded(sin(tau*i/n)),y,z+rz*rounded(cos(tau*i/n))),c,l) for i in range(n)]
        if a:link(a,b)
        a=b
def orb(c,o,d,angles=(0,0,0),n=10,m=6,q=1.):
    w,h,r=d
    pts=[(-h,0,0,0)]
    for i in range(1,m):
        a=pi*i/m
        f=sin(a)**q
        pts.append((h*(-1 if cos(a)>0 else 1)*abs(cos(a))**q,w*f,r*f,0))
    lathe(c,pts+[(h,0,0,0)],n,o,angles,q)
def pad(c,o,d,angles=(0,0,0),q=.32):
    orb(c,o,[a*.5 for a in d],angles,8,5,q)
def rope(c,points,r,n=7,closed=False):
    points=[V(p) for p in points]
    a=None;X=None
    if closed:points=points+[points[0]]
    for i,p in enumerate(points):
        prev=points[i-1] if i else points[-2] if closed else p
        nxt=points[i+1] if i+1<len(points) else points[1] if closed else p
        D=(nxt-prev).normalized()
        if X is None:X=D.orthogonal().normalized()
        Y=D.cross(X).normalized()
        X=Y.cross(D)
        radius=r[i] if type(r) in [tuple,list] else r
        b=[vertex(p+radius*(cos(tau*j/n)*X+sin(tau*j/n)*Y),c) for j in range(n)]
        if a:link(a,b)
        elif not closed:faces.append(tuple(reversed(b)))
        a=b
    if not closed:faces.append(tuple(b))
def thread(c,points,r=.0024):
    # Run the stitches at a fixed fraction of the curve tessellation so
    # each visible segment has a little bit of breathing room.
    for start,end in zip(points[:-1],points[1:]):
        start,end=V(start),V(end)
        rope(c,[start.lerp(end,.13),start.lerp(end,.76)],r,4)
def stud(c,o,r=.012,deep=None):
    orb(c,o,(r,r,deep or r*.69),n=7,m=4)

# Limited sun-bleached palette, soot-dark outlines and burnished brass.
coat=0x839654;trim=0x4b6138;hem=0x687b42;seam=0xc0ca78;drab=0x99844e
saddle=0x914b2b;leather=0x643725;dark=0x40241d;burn=0xb56534;edges=0xcb8851
brass=0xf3ad44;gold=0xffda78;bronze=0xc47632;steel=0x344750
hat=0x894928;hide=0xab6032;jet=0x171a24;ink=0x352022;ivory=0xfff5d6
orange=0xe0841e;sun=0xffbd33;cotton=0xf7d180
skin=0xffb578;rose=0xff956f
glove=0xd37539;palm=0xf0974c

# Boot soles stay planted while the coat moves during a laugh.
bone('Pelvis',(0,.57,0),end=(0,.69,0))
orb(trim,(0,.551,-.008),(.335,.149,.257),n=16,m=8)
for s,t in [(-1,'.R'),(1,'.L')]:
    x=.174*s
    bone('Thigh'+t,(x,.565,0),'Pelvis',(x,.345,.014))
    orb(hem,(x,.445,0),(.159,.218,.186),n=14,m=8,q=.76)
    pad(trim,(x+s*.116,.45,.025),(.102,.144,.24),(0,.44*s,0))
    pad(coat,(x+s*.129,.485,.026),(.109,.075,.243),(0,.44*s,0))
    stud(brass,(x+.166*s,.467,.119),.013)
    bone('Shin'+t,(x,.345,.014),'Thigh'+t,(x,.12,0))
    orb(trim,(x,.325,.018),(.14,.095,.168))
    orb(hem,(x,.295,.023),(.156,.068,.159))
    orb(leather,(x,.224,.018),(.145,.124,.159),q=.61)
    orb(saddle,(x,.254,.021),(.152,.054,.162),q=.55)
    pad(brass,(x+s*.079,.243,.17),(.065,.047,.033),(0,.58*s,0))
    # Folded cuff with a leather keeper and brass tongue.
    pad(leather,(x+s*.08,.244,.187),(.043,.026,.009),(0,.58*s,0))
    pad(gold,(x+s*.083,.244,.192),(.021,.008,.009),(0,.58*s,0))
    bone('Boot'+t,(x,.12,0),'Shin'+t,(x,.083,.255))
    for y,w,h,d,col in [(.047,.308,.09,.476,0x28212a),(.09,.307,.045,.47,0x5f3925)]:
        pad(col,(x,y,.084),(w,h,d),(0,.08*s,0))
    orb(leather,(x,.137,.081),(.15,.088,.228),(0,.08*s,0),14,7,.54)
    orb(0x80472d,(x,.138,.212),(.151,.079,.121),(0,.08*s,0),14,7,.64)
    rope(0x5E3023,[(x+.117*sin(i*pi/12),.126,.23+.096*cos(i*pi/12)) for i in range(-7,8)],.007,5)
    thread(0xc8884c,[(x+.108*sin(i*pi/12),.145,.23+.094*cos(i*pi/12)) for i in range(-7,8)])
    for j in range(3):
        pad(0x251a1d,(x,.027,.289-j*.066),(.315,.034,.03),(0,.08*s,0))
        rope(edges,[(x-.06,.211-.009*j,.139+.027*j),(x,.219-.009*j,.16+.027*j),(x+.06,.211-.009*j,.147+.027*j)],.008,5)

bone('Jacket',(0,.59,0),'Pelvis',(0,1.045,0))
# Barrel torso with a tailored waist and a slightly forward belly.
lathe(coat,[(.505,0,0,0),(.52,.295,.23,0),(.56,.34,.29,0),(.592,.345,.291,0),
            (.62,.326,.29,.01),(.74,.357,.3,.023),(.80,.374,.31,.021),(.886,.373,.311,.017),
            (.97,.338,.285,0),(1.037,.281,.232,0),(1.09,.205,.17,0),(1.101,0,0,0)],26)
orb(orange,(0,1.091,.063),(.212,.157,.198),n=18,m=8)
pad(leather,(0,.806,-.299),(.524,.431,.237),q=.35)
pad(0x898346,(0,.819,-.352),(.505,.381,.196),q=.4)
pad(0xa09b55,(0,.89,-.42),(.536,.191,.107))
rope(cotton,[(-.31,1.006,-.353),(-.28,1.01,-.353),(.28,1.01,-.353),(.31,1.006,-.353)],[.071,.09,.09,.071],14)
for s in [-1,1]:
    pad(leather,(s*.184,.854,-.336),(.059,.426,.217))
    pad(saddle,(s*.184,.87,-.376),(.051,.483,.243))
    pad(brass,(s*.184,.828,-.502),(.062,.062,.023))
    pad(leather,(s*.184,.828,-.516),(.035,.035,.009))
    rope(cotton,[(s*.21,1.031,.164),(s*.195,.956,.262),(s*.179,.866,.302),(s*.163,.734,.298)],.031)
    pad(leather,(s*.176,.847,.307),(.092,.065,.018),(.09,.41*s,.05*s))
    pad(brass,(s*.176,.856,.316),(.087,.05,.019),(.09,.41*s,.05*s))
    pad(drab,(s*.176,.855,.327),(.059,.024,.009),(.09,.41*s,.05*s))
    pad(hem,(s*.093,.834,.321),(.118,.108,.031),(.07,.213*s,.07*s))
    pad(coat,(s*.093,.86,.334),(.13,.056,.029),(.07,.213*s,.07*s))
    stud(brass,(s*.095,.856,.35),.01)
    if s<0:
        # Rain Swift flight insignia.
        pad(leather,(-.092,.918,.315),(.123,.056,.022),(.17,-.21,.1))
        for k in [-1,1]:
            pad(gold,(-.09+.029*k,.921,.329+.004*k),(.058,.014,.014),(.08,-.21,.27*k+.12))
        stud(brass,(-.089,.92,.342),.016)
    pad(trim,(s*.316,.979,.097),(.158,.091,.17),(.18,.18*s,-.3*s))
    pad(drab,(s*.313,1.008,.117),(.137,.043,.154),(.18,.18*s,-.3*s))
    stud(gold,(s*.286,1.03,.164))
    # A contrasting rolled edge on each of the two front pockets.
    thread(0xc8cb75,[(s*(.051+.027*j),.848,.359-.006*j) for j in range(4)],.0027)
    for j in [-1,1]:
        rope(0xB49D65,[(s*(.193+.019*j),.948,.281),(s*(.181+.019*j),.911,.314),
             (s*(.176+.019*j),.87,.325)],.003,5)
    # Canvas seams and an inset buckle strap on the field pack.
    thread(cotton,[(s*.185,.973-.023*i,-.5) for i in range(5)])
    pad(0xb76534,(s*.184,.767,-.491),(.04,.121,.014))
    stud(brass,(s*.184,.74,-.5),.01)
    # Sun disk with embroidered swing wings on the rear flap.
    for j in range(3):
        rope(cotton,[(s*(.032-.006*j),.902-j*.016,-.476),
                     (s*(.062-.007*j),.911-j*.016,-.476),
                     (s*(.102-.014*j),.926-j*.017,-.475)],[.005,.008,.003],5)
    if s==1:
        stud(0x725335,(0,.893,-.475),.034)
        stud(brass,(0,.893,-.493),.026)
        stud(gold,(0,.893,-.506),.018)
    # Blanket spiral is visible on either end of the rolled kit.
    rope(drab,[(s*.311,1.006+(.061-i*.00235)*sin(i*.64),-.353+(.061-i*.00235)*cos(i*.64)) for i in range(19)],.005,5)
    rope(0x695f31,[(s*.263,.691,-.324),(s*.259,.757,-.43),(s*.259,.908,-.47)],.009,5)
# Field belt, pockets, latches and center buckle.
orb(leather,(0,.65,.017),(.368,.107,.317),n=24,m=8,q=.81)
orb(saddle,(0,.657,.02),(.369,.081,.319),n=24,m=7,q=.8)
pad(dark,(0,.648,.338),(.151,.124,.042))
pad(brass,(0,.656,.362),(.14,.12,.036))
pad(saddle,(0,.656,.376),(.102,.077,.021))
pad(gold,(0,.657,.391),(.053,.015,.012))
for s in [-1,1]:
    a=(0,.68*s,0)
    pad(leather,(s*.232,.651,.269),(.191,.198,.118),a)
    pad(saddle,(s*.234,.66,.28),(.178,.183,.107),a)
    pad(burn,(s*.247,.705,.289),(.186,.105,.114),a)
    pad(leather,(s*.284,.671,.34),(.048,.064,.018),a)
    stud(gold,(s*.29,.663,.35),.014)
    # Raised flap edging follows the tangent frame of the leather pouch.
    axis=spin(*a)
    thread(0xe1a365,[T(.247*s,.673,.289)+axis@T(i*.028,.006*abs(i),.058) for i in range(-3,4)])
    rope(0x61311D,[T(.247*s,.658,.289)+axis@T(i*.027,.004*abs(i),.054) for i in range(-3,4)],.004,5)
    for j in range(3):stud(0x462e23,(s*(.081+j*.019),.661,.339-.006*j),.005)
rope(hem,[(0,.725,.328),(0,.805,.331),(0,.858,.329),(0,.943,.31)],.018,6)
for i in range(4):
    stud(bronze,(0,.758+.052*i,.345-.001*i*i),.016)
    stud(gold,(-.003,.762+.052*i,.354-.001*i*i),.008)
# Sewn hem of the field jacket. The centre hangs a little lower at the front.
rope(trim,[(.345*sin(i*pi/16),.559-.005*cos(2*i*pi/16),.293*cos(i*pi/16)) for i in range(32)],.006,5,True)
thread(0xb2b869,[(.347*sin(i*pi/14),.572-.005*cos(2*i*pi/14),.295*cos(i*pi/14)) for i in range(29)],.003)
# Knotted scarf, folds in the tail.
orb(orange,(0,1.012,.062),(.321,.103,.319),n=20,m=8)
orb(sun,(0,1.053,.069),(.319,.091,.321),n=20,m=8)
pad(orange,(.17,.887,.347),(.083,.189,.047),(.04,.21,.46))
pad(sun,(.109,.864,.378),(.094,.208,.046),(.13,.13,.1))
pad(gold,(.115,.796,.394),(.095,.02,.05),(.13,.13,.1))
orb(orange,(.115,.984,.38),(.079,.071,.061))
orb(sun,(.106,.997,.398),(.069,.059,.053))
# Twisted sun-yellow scarf with a raised rolled edge and a stitched tail.
rope(0xf09a24,[(.319*sin(i*pi/22),1.016+.016*sin(i*pi/13),.069+.311*cos(i*pi/22)) for i in range(-14,15)],.009,7)
rope(gold,[(-.272,1.072,.231),(-.227,1.066,.296),(-.163,1.061,.346),(-.083,1.055,.379),(.026,1.047,.388),(.126,1.043,.363)],[.003,.009,.011,.01,.008,.003],6)
rope(orange,[(.148,.976,.424),(.132,.923,.404),(.127,.858,.402),(.138,.799,.392)],.006,5)
rope(gold,[(.069,.969,.431),(.074,.906,.407),(.081,.839,.401),(.08,.805,.392)],.005,5)
thread(orange,[(.067+.02*i,.795+.002*i,.423-.003*i) for i in range(6)],.003)
rope(gold,[(.065,.974,.43),(.08,.99,.45),(.096,1.016,.448),(.117,1.037,.427)],[.002,.008,.009,.002],6)

H=1.45
bone('Head',(0,1.273,0),'Jacket',(0,1.793,0))
# The cap fits just under the headset band, with a recessed stitched rim.
lathe(0x542d22,[(H-.244,0,0,-.064),(H-.198,.218,.237,-.07),
    (H-.067,.357,.347,-.046),(H+.056,.413,.407,-.039),
    (H+.132,.436,.414,-.035),(H+.204,.411,.395,-.032),(H+.236,0,0,-.032)],28)
lathe(hide,[(H+.136,0,0,-.038),(H+.159,.424,.412,-.038),
    (H+.217,.431,.41,-.038),(H+.267,.413,.397,-.038),
    (H+.32,.383,.374,-.035),(H+.403,.313,.306,-.032),
    (H+.466,.228,.213,-.031),(H+.503,.141,.139,-.028),
    (H+.518,.087,.083,-.026),(H+.528,0,0,-.025)],28)
# Broad jaw, a continuous full cheek silhouette, soft under-chin shading.
face_first=len(verts)
lathe(skin,[(H-.338,0,0,.11),(H-.328,.139,.144,.106),(H-.301,.224,.22,.097),
            (H-.263,.294,.258,.088),(H-.206,.348,.294,.079),(H-.163,.375,.317,.073),
            (H-.112,.389,.332,.07),(H-.065,.386,.348,.064),(H+.001,.375,.352,.061),
            (H+.066,.361,.344,.06),(H+.122,.342,.315,.056),(H+.178,.313,.286,.05),
            (H+.234,.27,.25,.044),(H+.275,.216,.194,.046),(H+.321,0,0,.056)],48,shade=.40)
# Warm bounce from the scarf, soft rose on the cheeks, a shallow helmet shadow.
# Baked in vertex colours so these tones continue to work in the tiny portrait.
for i in range(face_first,len(verts)):
    x,y,z=(B.transposed()@verts[i])
    cheek=max(0.,1-((abs(x)-.238)/.135)**2-((y-H+.085)/.092)**2)*min(1,max(0,(z-.182)*9))
    ambient=min(1,max(0,(y-H-.068)/.056))*min(1,max(0,z*2.6))
    tint[i]=tuple(a*(1-.32*ambient)*(1-.67*cheek)+b*.67*cheek for a,b in zip(tint[i],color(0xF27358)))+(1,)
for s in [-1,1]:
    # Headphone shells, slotted metal outer plates, leather helmet seams.
    orb(saddle,(s*.389,H+.006,-.005),(.098,.189,.16))
    orb(steel,(s*.429,H+.009,-.007),(.084,.168,.14),n=16,m=9)
    orb(0x252c36,(s*.478,H+.007,-.012),(.048,.132,.108),q=.65)
    orb(0x53707b,(s*.507,H+.009,-.01),(.034,.091,.077),q=.65)
    orb(brass,(s*.534,H+.014,-.013),(.018,.04,.035),n=12,m=6)
    rope(0x729094,[(s*.505,H+.008+.102*cos(j*pi/10),-.011+.087*sin(j*pi/10)) for j in range(20)],.005,5,True)
    rope(dark,[(s*.552,H-.001,-.025),(s*.552,H+.028,.001)],.0045,5)
    for i in [-1,1]:
        for j in [-1,1]:
            stud(0xbbc5a3,(s*.516,H+.008+.073*i,-.009+.061*j),.009)
        for j in [-1,0,1]:
            rope(0x283843,[(s*.536,H+.003+.017*j,.033*i),(s*.532,H+.009+.017*j,.051*i)],.0048,5)
    rope(dark,[(s*.498,H-.068,-.04),(s*.497,H-.19,-.105),(s*.464,H-.262,-.126),
               (s*.374,H-.293,-.139),(s*.278,H-.241,-.173),(s*.206,H-.205,-.222)],.016)
    # Curved leather channel with a raised center seam.
    curve=[(.126,.303,.314),(.121,.39,.259),(.111,.45,.174),
        (.096,.49,.084),(.09,.51,-.031),(.094,.497,-.142),
        (.099,.46,-.235),(.112,.396,-.319),(.12,.303,-.386),(.128,.179,-.437)]
    rope(leather,[(x*s,H+y,z) for x,y,z in curve],.019)
    rope(bronze,[(x*s,H+y+.016*(y-.16)/.35,z+.041*z) for x,y,z in curve],.006)
    # Padded leather ear flaps, piping and saddle stitching.
    topSeam=[T((x-.018)*s,H+y+.014*(y-.16)/.35,z+.035*z) for x,y,z in curve]
    thread(0xe2a366,[a.lerp(b,j*.25) for a,b in zip(topSeam,topSeam[1:]) for j in range(4)],.0026)
    # The side panel is traced on the actual cap profile so the whole
    # double welt follows the volume, including the back of the skull.
    capArc=[(.179,.43,.416,-.038,.936),(.217,.431,.41,-.038,.87),
        (.267,.413,.397,-.038,.708),(.32,.383,.374,-.035,.558),
        (.361,.349,.341,-.033,.397),(.39,.325,.318,-.032,.218)]
    seam2=[(x*cos(a),y,z*sin(a)+offset) for y,x,z,offset,a in capArc]
    seam2+=[(.313,.403,-.032)]
    seam2+=[(x*cos(a),y,-z*sin(a)+offset) for y,x,z,offset,a in capArc[::-1]]
    rope(0x623323,[(s*x,H+y,z) for x,y,z in seam2],.011,7)
    rope(0xc17a41,[(s*x*1.018,H+y+.005,z*1.017) for x,y,z in seam2],.0048,6)
    orb(0x7b402b,(s*.33,H+.042,.188),(.082,.137,.098),(0,.21*s,.24*s))
    orb(leather,(s*.359,H-.032,.165),(.062,.115,.092),(.03,.24*s,.23*s))
    rope(leather,[(s*.296,H+.238,.265),(s*.414,H+.199,.105),(s*.422,H+.158,-.079),
         (s*.317,H+.14,-.304),(s*.171,H+.133,-.417),(0,H+.126,-.449)],.055,8)
    pad(brass,(s*.402,H+.186,.148),(.041,.103,.082),(0,-.24*s,.17*s))
    pad(leather,(s*.426,H+.185,.149),(.021,.077,.052),(0,-.24*s,.17*s))
    pad(gold,(s*.438,H+.188,.147),(.011,.016,.063),(0,-.24*s,.17*s))
    for j in [-1,1]:
        stud(gold,(s*.196,H+.145+j*.024,-.45),.009)
    # Turned copper bezels, amber edge highlights and curved blue glass.
    o=T(s*.181,H+.266,.321)
    angle=(-.197,.32*s,.115*s)
    front=spin(*angle)
    rows=[(-.083,.147,.11,leather),(-.019,.193,.158,dark),(.031,.193,.158,leather),
          (.047,.186,.149,ink),(.051,.173,.139,brass),(.069,.171,.135,gold),
          (.078,.16,.126,brass),(.077,.151,.12,bronze),(.066,.147,.118,ink),
          (.071,.144,.115,0x152935),(.089,.131,.104,0x133344),
          (.12,.102,.081,0x236683),(.132,.073,.058,0x31677e),(.14,.045,.036,0x416f83),(.144,0,0,0x334354)]
    loop=None
    for k,(z,rx,ry,c) in enumerate(rows):
        ring=[]
        for i in range(36):
            a=tau*i/36
            p=T(rx*cos(a),ry*sin(a),z)
            j=vertex(o+front@p,c)
            if k>=9:
                h=p.y/.116
                a=min(1,max(0,(h+.061)*1.875))
                # Sky, warm low horizon and a cooler lower field.
                top=color(0x46cbd9)
                low=color(0x0b3049)
                glow=max(0.,1-abs((h-.021-.195*p.x)/.087))**2
                tint[j]=tuple(((a*f+(1-a)*b)*(.61+.39*(k-9)/5))*(1-.45*glow)+.37*g*glow for f,b,g in zip(top,low,color(0x91cab9)))+(1,)
            ring.append(j)
        if loop:link(loop,ring)
        loop=ring
    for j in range(12):
        a=(j+.5)*pi/6
        rope(0x91582e,[o+front@T(.173*cos(a),.138*sin(a),.059),
            o+front@T(.168*cos(a),.134*sin(a),.074)],.003,4)
    # Follow the curved glass with three thin overlaid glints. A flat strip
    # would poke through the frame when seen in profile.
    def shine(x,y,rx,ry,angle,col):
        def glass(dx,dy):
            u=x+dx*cos(angle)-dy*sin(angle)
            v=y+dx*sin(angle)+dy*cos(angle)
            t=sqrt((u/.144)**2+(v/.115)**2)
            for idx in range(9,len(rows)-1):
                z0,r0=rows[idx][:2]
                z1,r1=rows[idx+1][:2]
                if t*.144>=r1:
                    return o+front@T(u,v,z0+.0021+((r0-.144*t)/(r0-r1))*(z1-z0))
        last=None
        for step in range(4,-1,-1):
            ring=[vertex(glass(rx*cos(a*tau/16)*step/4,ry*sin(a*tau/16)*step/4),col) for a in range(16)] if step else [vertex(glass(0,0),col)]*16
            if last:link(last,ring)
            last=ring
    shine(-.035,.024,.017,.066,-.62,0xacfff9)
    shine(.01,.046,.007,.048,-.62,0x86e6ef)
    shine(-.073,.049,.011,.014,0,ivory)
    for a in [-2.35,-.78,.78,2.35]:
        stud(gold,o+front@T(.165*cos(a),.133*sin(a),.082),.007)
    # Flush across the cheeks and a cluster of three freckles.
    orb(0xff9969,(s*.243,H-.091,.33),(.068,.033,.019),(.05,s*.68,s*.066),n=14,m=7)
    for x,y,z in [(.206,-.095,.381),(.23,-.084,.366),(.242,-.106,.357)]:
        stud(0xca6544,(s*x,H+y,z),.0075)
pad(leather,(0,H+.267,.406),(.09,.068,.044))
pad(brass,(0,H+.277,.423),(.082,.044,.034))
orb(0xcd6143,(0,H-.064,.413),(.104,.076,.078),n=14,m=8)
orb(0xff8661,(0,H-.052,.43),(.101,.072,.081),n=16,m=9)
orb(0xffc095,(-.029,H-.023,.498),(.031,.012,.01),(.12,-.17,.22))
# Mouth and eyelid controls move back into the head instead of fading faces.
for s,t in [(-1,'.R'),(1,'.L')]:
    x=s*.148
    bone('Brow'+t,(x,H+.073,.376),'Head')
    rope(0x653224,[(s*.074,H+.067,.405),(s*.117,H+.074,.394),
        (s*.162,H+.083,.378),(s*.193,H+.084,.362),(s*.223,H+.074,.344)],[.012,.024,.023,.017,.008])
    bone('Eye'+t,(x,H+.001,.394),'Head')
    orb(ink,(x,H+.001,.392),(.044,.068,.032),(.0,s*.385,0),16,10)
    orb(0x794427,(x+.003,H-.011,.402),(.038,.047,.025),(.0,s*.385,0),16,8)
    orb(0x211a23,(x-.002,H+.012,.4),(.04,.05,.029),(0,s*.385,0),10,6)
    stud(ivory,(x-.013,H+.032,.428+s*.005),.014)
    stud(0xe7a868,(x+.005,H-.039,.416-s*.004),.009)
    stud(0xffd59c,(x+.014,H+.01,.429-s*.006),.006)
    rope(0x251925,[(x-.036,H+.041,.404+s*.016),(x-.022,H+.061,.394+s*.008),(x,H+.068,.393),(x+.016,H+.064,.391-s*.007),(x+.043,H+.031,.394-s*.016)],[.002,.006,.007,.006,.002],5)
    bone('Lid'+t,(x,H+.002,.391),'Head')
    rope(ink,[(s*.086,H-.014,.405),(s*.111,H+.006,.402),(s*.144,H+.014,.395),
              (s*.175,H+.008,.383),(s*.209,H-.013,.365)],[.01,.015,.016,.015,.01])
    bone('Tear'+t,(x,H-.035,.395),'Head')
    orb(0x6bc9e4,(s*.17,H-.106,.37),(.024,.066,.023),(.18,.21*s,-s*.186))
    stud(0xc9f7ff,(s*.174,H-.114,.391),.009)
    stud(0x88dff4,(s*.184,H-.194,.343),.016)
    bone('Stache'+t,(s*.034,H-.1,.421),'Head')
    rope(ink,[(s*.014,H-.109,.417),(s*.069,H-.111,.403),(s*.12,H-.125,.388),
              (s*.17,H-.131,.367),(s*.214,H-.116,.354),(s*.229,H-.095,.341)],
         [.026,.05,.043,.031,.017,.004],10)
    rope(0x5e3323,[(s*.051,H-.082,.428),(s*.094,H-.09,.429),(s*.126,H-.108,.42)],
         [.005,.008,.003],6)
    rope(0x673420,[(s*.043,H-.119,.452),(s*.089,H-.129,.445),(s*.125,H-.142,.426),(s*.162,H-.146,.398),(s*.193,H-.133,.377)],
         [.002,.005,.005,.004,.001],5)
bone('Smile',(0,H-.185,.381),'Head')
rope(ink,[(-.064,H-.178,.376),(-.038,H-.2,.37),(0,H-.21,.365),(.038,H-.2,.37),(.064,H-.178,.376)],.012)
bone('Jaw',(0,H-.186,.371),'Head')
orb(ink,(0,H-.187,.362),(.108,.074,.027),(.49,0,0),14,8,q=.85)
orb(ivory,(0,H-.167,.397),(.092,.025,.018),(.49,0,0),n=12)
orb(0xfd7460,(0,H-.222,.361),(.071,.028,.015),(.53,0,0))
bone('Pout',(0,H-.188,.381),'Head')
rope(ink,[(-.059,H-.211,.36),(-.034,H-.19,.373),(0,H-.184,.381),(.034,H-.19,.373),(.059,H-.211,.36)],.012)
bone('Gasp',(0,H-.192,.373),'Head')
orb(ink,(0,H-.192,.368),(.047,.068,.021),(.51,0,0),12,7)
orb(0xc44d44,(0,H-.221,.368),(.028,.02,.009),(.51,0,0))

# Puff sleeves. Arm joints are independent children of the jacket in order
# to preserve palm width when the stylised reach stretches a sleeve.
for s,t in [(-1,'.R'),(1,'.L')]:
    sh=T(s*.31,.973,.038)
    elbow=T(s*.45,.756,.067)
    hand=T(s*.44,.637,.257)
    def v(a,b,f):return a.lerp(b,f)
    bone('Sleeve'+t,sh,'Jacket',elbow)
    rope(coat,[v(sh,elbow,i) for i in [-.21,-.095,.05,.38,.87,1.06,1.19]],
         [.035,.093,.127,.136,.121,.102,.045],14)
    rope(hem,[v(sh,elbow,i) for i in [.58,.68,.78]],[.13,.139,.125],14)
    # A little raised chevron patch on the arm.
    pad(trim,(s*.473,.884,.083),(.038,.095,.119),(.125,0,s*.42))
    for j in range(2):
        rope(gold,[(s*(.5+j*.012),.866-j*.024,.05),(s*(.488+j*.012),.895-j*.024,.091),(s*(.5+j*.012),.866-j*.024,.13)],.008,5)
    bone('SleeveEnd'+t,elbow,'Jacket',hand)
    rope(hem,[v(elbow,hand,i) for i in [-.27,-.04,.27,.51,.83]],
         [.069,.113,.118,.103,.086],14)
    rope(coat,[v(elbow,hand,i) for i in [.011,.25,.33,.47]],[.115,.124,.126,.107],12)
    rope(leather,[v(elbow,hand,.545),v(elbow,hand,.891)],[.119,.108],14)
    rope(burn,[v(elbow,hand,.614),v(elbow,hand,.77)],[.12,.117],14)
    # Edge cords follow both turns of the leather cuff.
    for k in [.605,.803]:
        a=(hand-elbow).normalized()
        b=T(1,0,0)
        c=a.cross(b).normalized()
        b=c.cross(a)
        rope(edges,[v(elbow,hand,k)+(b*cos(i*pi/9)+c*sin(i*pi/9))*(.119 if k<.7 else .113) for i in range(18)],.004,5,True)
    bone('Glove'+t,hand,'Jacket',hand+T(0,.092,0))
    orb(0xa8562c,hand,(.103,.104,.081),q=.68)
    orb(glove,hand+T(0,.011,.019),(.1,.09,.072),q=.73)
    bone('Fingers'+t,hand+T(0,.063,.028),'Glove'+t,hand+T(0,.18,.03))
    for j in range(4):
        x=s*(.052*(j-1.5));l=[.075,.087,.079,.065][j]
        orb(palm if j==0 else glove,hand+T(x,.06+l*.69,.027),(.03,l,.038),(0,0,-x*1.38),9,6,.76)
    thumb=hand+T(-s*.084,.003,.059)
    bone('Thumb'+t,thumb,'Glove'+t,thumb+T(s*.012,.089,.019))
    orb(palm,thumb+T(s*.006,.022,.016),(.042,.091,.044),(.28,0,-s*.15),10,6,.7)

# Alternative mouth and eyelid shapes rest inside the head. The action
# controls bring them forward, so clearing transforms restores a clean face.
for n in groups:
    if n.split('.')[0] in ('Lid','Tear','Jaw','Pout','Gasp'):
        for idx in groups[n]:verts[idx]+=B@T(0,0,-.145)
mesh=bpy.data.meshes.new("Scout • model")
mesh.from_pydata(verts,[],faces)
mesh.update()
actor=bpy.data.objects.new("Scout • leather, cloth and brass",mesh)
scene.collection.objects.link(actor)
col=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
col.data.foreach_set('color',[f for v in tint for f in v])
for f in mesh.polygons:f.use_smooth=True
mat=bpy.data.materials.new("Workshop • hand-painted field colours")
mat.use_nodes=True
nt=mat.node_tree
p=nt.nodes.get('Principled BSDF')
p.inputs["Roughness"].default_value=.7
p.inputs["Specular IOR Level"].default_value=.18
paint=nt.nodes.new("ShaderNodeVertexColor");paint.layer_name='Paint';paint.location=(-300,310)
nt.links.new(paint.outputs["Color"],p.inputs["Base Color"])
mesh.materials.append(mat)
rig=bpy.data.armatures.new("Scout controls")
puppet=bpy.data.objects.new("Swift",rig)
scene.collection.objects.link(puppet)
puppet.show_in_front=False
rig.display_type='STICK'
bpy.context.view_layer.objects.active=puppet
bpy.ops.object.mode_set(mode='EDIT')
for name,base in anchors.items():
    b=rig.edit_bones.new(name);b.head=B@base;b.tail=B@ends[name]
    if parents[name]:b.parent=rig.edit_bones[parents[name]]
bpy.ops.object.mode_set(mode='OBJECT')
actor.parent=puppet
for name,vs in groups.items():
    vg=actor.vertex_groups.new(name=name)
    if vs:vg.add(vs,1,'REPLACE')
mod=actor.modifiers.new('Posture','ARMATURE');mod.object=puppet
for n in ('Face','Body','Arms','Boots'):
    coll=rig.collections.new(n)
    for b in rig.bones:
        key=b.name.split('.')[0]
        group='Body' if key in ('Jacket','Pelvis','Head') else 'Arms' if key in ('Sleeve','SleeveEnd','Glove','Fingers','Thumb') else 'Boots' if key in ('Thigh','Shin','Boot') else 'Face'
        if n==group:coll.assign(b)
print("Scout geometry",len(mesh.vertices),len(mesh.polygons),len(rig.bones))
def clamp(k):return max(0,min(k,1))
def smooth(a,b,t):
    u=clamp((t-a)/(b-a));return u*u*(3-2*u)
# Rigid leg segments fold about the original joints. Sample the lower
# envelope of their geometry so contact transfers from soles to seat.
leg_names=('Thigh.L','Shin.L','Boot.L')
leg_points={n:[B.transposed()@verts[i]-anchors[n] for i in groups[n]] for n in leg_names}
def folded_leg(s,k):
    return (spin(-1.785*k),spin(1.20*k,-s*.996*k),spin(0,s*2.41*k**1.12)@spin(0,0,-s*1.57*k*k))
def seat_drop(k):
    a,b,c=folded_leg(1,k)
    hip,knee,foot=(anchors[n] for n in leg_names)
    joint=hip+a@(knee-hip)
    ankle=joint+b@(foot-knee)
    contact=min(p.y+min((r@v).y for v in leg_points[n])
                for n,p,r in zip(leg_names,(hip,joint,ankle),(a,b,c)))
    # Leave clearance for the arc swept by the rigid toes between baked keys.
    margin=.00798*smooth(0,.16,k)*(1-smooth(.60,.97,k))
    return min(.4,contact-.002-margin) if k else 0

def pose_at(emote,t):
    def ramp(a,b):return smooth(a,b,t)
    def beat(a,b,c):return ramp(a,b)-ramp(b,c)
    blend=ramp(0,.34)-ramp(2.49,3)
    happy=emote=='happy';angry=emote=='angry';sad=emote=='sad'
    wink=emote=='wink';shock=emote=='shock';salute=emote=='salute'
    nod=beat(.64,.84,1.19)
    laugh=blend*(.5+.5*cos((t-.45)*11))*(1-.75*ramp(1.3,2.4))
    sway=blend*sin(t*5)
    stamp=beat(.39,.72,.94)-beat(1.29,1.59,1.83)
    impact=beat(.84,.973,1.28)+beat(1.68,1.84,2.14)
    leap=beat(.027,.345,.79);shiver=sin(24*t)*blend
    push=beat(.305,.56,.93)+beat(1.53,1.84,2.21)
    thumb=ramp(.162,.553)-ramp(2.398,2.854)
    lift=shift=crouch=bend=lean=turn=pitch=yaw=tilt=0
    if happy:
        crouch=.042*blend-.061*laugh;bend=.143*blend-.244*laugh;lean=.083*sway
        pitch=-.103*laugh;tilt=.1*sway
    elif salute:
        crouch=.019*beat(.18,.29,.57);bend=-.043*blend;pitch=.103*nod-.027*blend
        yaw=.034*blend;lift=-.45*beat(0,.176,.29)
    elif angry:
        crouch=.024*blend+.032*impact;lift=stamp;shift=-stamp*.028
        lean=.069*stamp;bend=.102*blend+.078*impact;tilt=.032*stamp;yaw=.034*shiver
    elif shock:
        crouch=.036*blend+.013*leap;bend=-.107*blend-.104*leap;lift=.79*beat(.1,.26,.65)
        pitch=-.071*blend-.072*leap;yaw=.32*(beat(.65,.971,1.39)-beat(1.29,1.64,2.09));tilt=.079*sin(t*6)*blend
    elif sad:
        seat=ramp(.055,.74)-ramp(2.34,2.985)
        cry=ramp(.54,.91)-ramp(2.02,2.38)
        gasp=beat(.69,.92,1.13)+.78*beat(1.17,1.33,1.57)+beat(1.6,1.84,2.09)
        brace=beat(.34,.64,.90)+ramp(2.02,2.33)-ramp(2.39,2.81)
        rock=sin(t*10.6-.3)*cry
        fold=beat(.135,.476,.80)+beat(2.09,2.46,2.91)
        crouch=seat_drop(seat)
        bend=.09*seat+.11*fold+.054*gasp
        pitch=.14*cry+.124*gasp+.014*shiver
        lean=.039*rock;tilt=.04*rock;yaw=.024*rock
    elif wink:
        crouch=.021*blend-.018*push;turn=.11*blend;lean=-.071*blend
        pitch=.134*beat(.4,.67,1.15)-.043*blend;tilt=-.203*thumb;yaw=-.17*blend
    result={}
    def pose(n,rot=Q(),move=T(),sc=(1,1,1)):
        result[n]=(rot,move,V(sc))
    pose('Pelvis',move=T(shift,-crouch,-.064*seat if sad else 0))
    pose('Jacket',spin(bend,turn,lean),T(0,.023*gasp+.007*cry*sin(t*27) if sad else 0,0))
    pose('Head',spin(pitch,yaw,tilt))
    show=1 if blend>.39 else 0
    smile=show and (happy or wink)
    pose('Smile',move=T(0,0,-.145 if show and not salute else 0))
    pose('Jaw',move=T(0,0,.145*(smile or sad and show)),sc=(1,1+.23*gasp if sad else 1,1))
    pose('Gasp',move=T(0,0,.145*show*shock))
    pose('Pout',move=T(0,0,.145*show*angry))
    for s,suffix in [(-1,'.R'),(1,'.L')]:
        def part(n,*args,**kwargs):pose(n+suffix,*args,**kwargs)
        rising=max(0,s*lift)
        if sad:
            upper,lower,shoe=folded_leg(s,seat)
            part('Thigh',upper)
            part('Shin',upper.inverted()@lower)
            part('Boot',lower.inverted()@shoe)
        else:
            part('Thigh',move=T(-shift*.6,.08*rising,.046*rising+.051*crouch))
            part('Shin',move=T(-shift*.4,.65*crouch+.032*rising,-.016*rising))
            part('Boot',spin(.175*rising),T(0,.35*crouch,-.03*rising-.051*crouch))
        # Eyebrows and moustache tilt separately, with a thin brow/lid pause.
        closed=show and (happy or sad or (wink and s==1) or salute and 1.705<t<1.85)
        brow=.45 if angry else -.51 if sad else .182 if smile else -.1 if shock else 0
        rise=-.035 if angry else .009 if shock else -.012 if sad else 0
        part('Brow',spin(0,0,s*brow*blend),T(0,.018+rise*blend,.006*blend))
        part('Eye',move=T(0,0,-.145*closed-.006*shock*blend),sc=(1+.184*shock*blend,1+(.26*shock-.22*sad-.34*angry)*blend,1))
        part('Lid',move=T(0,0,.145*closed))
        if sad:
            drop=.5+.5*sin(t*12+s)
            part('Tear',move=T((.14+.084*drop)*s*cry,-.115*drop*cry,.145*show+.115*cry),
                 sc=(1+.34*cry,1+.25*cry,1))
        else:part('Tear')
        part('Stache',spin(0,0,s*blend*(.205*smile-.334*sad-.081*angry)),
             T(0,.004*shiver*(angry or happy)+.009*smile,.013*blend))
        sh=anchors['Sleeve'+suffix]
        elbow=anchors['SleeveEnd'+suffix];hand=anchors['Glove'+suffix]
        # Each target specifies elbow, palm, palm roll and curl.
        k=blend;roll=s*2.94;twist=-s*.14;curl=2.22;raise_thumb=0.
        if happy:
            k=ramp(.05+s*.045,.43+s*.045)-ramp(2.45+s*.045,2.94)
            e=T(s*.438,.756+.061*laugh,.196)
            h=T(s*.156,.792+.058*laugh+s*.027,.461)
            roll=s*2.31
        elif salute and s<0:
            k=ramp(.107,.405)-ramp(2.349,2.72)
            arc=beat(.08,.23,.45)+beat(2.32,2.53,2.78)
            e=T(-.593-.13*arc,1.065,.173)
            h=T(-.435-.184*arc,1.363,.357+.047*arc)
            roll=-.736;twist=-.445;curl=0
        elif angry:
            punch=-s*stamp*.068-.097*impact
            e=T(s*.488,.834+punch,.18)
            h=T(s*.362,.995+punch+.028*shiver,.42)
            roll=s*.655;twist=-s*.33
        elif shock:
            e=T(s*.497,.902+.097*leap,.16)
            h=T(s*(.569+.031*leap),1.143+.132*leap+s*.026*shiver,.309)
            roll=s*(2*pi-.23-.143*leap);twist=-s*.15;curl=.08
        elif sad:
            pivot=anchors['Head']
            face=pivot+spin(pitch,yaw,tilt)@(T(.201*s,H-.083+.015*sin(18*t+s),.48)-pivot)
            e=T(.461*s,.746,.128).lerp(T(.378*s,1.115+.012*gasp,.325),cry)
            h=T(.444*s,.625,.144).lerp(face,cry)
            h=h.lerp(T(.568*s,.629,.204),brace)
            h.x+=.08*s*sin(pi*cry)
            e=e.lerp(T(.49*s,.745,.164),brace)
            roll=s*(2.94-2.55*cry-brace);twist=-s*.21;curl=2.22-2.37*cry-1.5*brace
        elif wink and s<0:
            k=thumb
            e=T(-.504,.856,.258)
            h=T(-.457-.054*push,1.01+.077*push,.478+.119*push)
            roll=-4.72;twist=.213;raise_thumb=k
        else:
            e=T(s*.431,.734,.04);h=T(s*.433,.575,.141)
        handpos=hand.lerp(h,k);joint=elbow.lerp(e,k)
        def sleeve(n,a,b,A,C):
            D=b-a;E=C-A
            part(n,D.rotation_difference(E),A-a,(1,E.length/D.length,1))
        sleeve('Sleeve',sh,elbow,sh,joint)
        sleeve('SleeveEnd',elbow,hand,joint,handpos)
        init=s*2.94
        angle=init+k*(roll-init)
        part('Glove',spin(-.18+.21*k,-s*.14+(twist+s*.14)*k,angle),handpos-hand)
        part('Fingers',spin(2.22+(curl-2.22)*k))
        part('Thumb',spin(.27-.45*raise_thumb,0,s*(.701-.27*k+.998*raise_thumb)),T(.022*raise_thumb,0,.016*raise_thumb))
    return result

rest_axes={n:B.transposed()@rig.bones[n].matrix_local.to_3x3() for n in anchors}
puppet.animation_data_create()
for emotion in ('happy','salute','angry','shock','sad','wink'):
    action=bpy.data.actions.new(emotion)
    action.use_fake_user=True
    puppet.animation_data.action=action
    prev={}
    for frame in range(scene.frame_end+1):
        for n,(rot,delta,scale) in pose_at(emotion,frame/scene.render.fps).items():
            axes=rest_axes[n];local=axes.transposed()
            b=puppet.pose.bones[n]
            b.location=local@delta
            b.rotation_mode='QUATERNION'
            r=(local@rot.to_matrix()@axes).to_quaternion()
            if n in prev and r.dot(prev[n])<0:r.negate()
            prev[n]=r
            b.rotation_quaternion=r
            b.scale=scale
            for path in ('location','rotation_quaternion','scale'):
                b.keyframe_insert(path,frame=frame,group=n)
    for curve in action.fcurves:
        for point in curve.keyframe_points:point.interpolation='LINEAR'
puppet.animation_data.action=bpy.data.actions['salute']
scene.frame_set(17)
bpy.context.view_layer.update()
# Keep the default view readable as soon as the source file is opened.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.overlay.show_overlays=False
            v.shading.type='SOLID';v.shading.color_type='VERTEX'
            v.region_3d.view_distance=3.82
            v.region_3d.view_location=(0,0,.973)
            v.region_3d.view_rotation=spin(1.454,0,.23)
            v.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'crew.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'crew.glb'),export_format='GLB',
    export_animations=True,export_animation_mode='ACTIONS',export_frame_range=True,
    export_force_sampling=True,export_frame_step=2,export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_armature=False,export_yup=True,
    export_skins=True,export_vertex_color='ACTIVE',export_cameras=False,export_lights=False)
