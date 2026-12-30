"""LET'S TANK  /  O R B I T  /  Art review 01.
Blender 4.3+. In a fresh process: blender -b --factory-startup -P build_crew.py
The skinned hard surface shells are all generated directly from editable Python
profiles, grouped in independently swappable, one-bone weighted mesh objects.
Coordinates are metres, +Z up, character forward -Y, neutral grip A stance.
"""
import bpy as b, math, random, sys, os, mathutils
from math import sin,cos,pi,tau,sqrt,radians
from mathutils import Vector as V, Matrix as M, Quaternion as Q
from collections import defaultdict
HERE=os.path.dirname(os.path.abspath(__file__))
I=M.Identity(3)
PATROL=False
X,Y,Z=[V(v) for v in [(1,0,0),(0,1,0),(0,0,1)]]
F=-Y
def frame(z,u=None):
    z=V(z).normalized()
    if u==None: u= X if abs(z.x)<0.89 else Y
    y=z.cross(u).normalized(); x=y.cross(z)
    return M([x,y,z]).transposed()
def axis(a,t): return M.Rotation(t,3,a)
def srgb(h):
    def lin(s): return s/12.92 if s<.04045 else ((s+.055)/1.055)**2.4
    return tuple(lin(int(h[i:i+2],16)/255) for i in (0,2,4))+(1.,)
def mat(name,h,m=.0,r=.35,em=0,wear=0):
    mat=b.data.materials.new('ORB / '+name)
    mat.use_nodes=True
    mat.diffuse_color=srgb(h); mat.metallic=m;mat.roughness=r
    nt=mat.node_tree; n=nt.nodes.get('Principled BSDF'); node=nt.nodes.new; link=nt.links.new
    n.inputs['Base Color'].default_value=srgb(h)
    n.inputs['Roughness'].default_value=r
    n.inputs['Metallic'].default_value=m
    n.inputs['Coat Weight'].default_value=.24 if wear else .10
    n.inputs['Coat Roughness'].default_value=.23
    if em:
        n.inputs['Emission Color'].default_value=srgb(h)
        n.inputs['Emission Strength'].default_value=em
    if wear:
        tc=node('ShaderNodeTexCoord'); tc.location=(-1150,15)
        grain=node('ShaderNodeTexNoise'); grain.location=(-885,15)
        grain.inputs['Scale'].default_value=105
        grain.inputs['Detail'].default_value=3.4
        link(tc.outputs['Object'],grain.inputs['Vector'])
        # Biscuit enamel, infrequent, tiny worn freckles in the paint
        ramp=node('ShaderNodeValToRGB'); ramp.location=(-560,30)
        ramp.color_ramp.elements[0].position=.675
        ramp.color_ramp.elements[0].color=srgb(h)
        ramp.color_ramp.elements[1].position=.745
        ramp.color_ramp.elements[1].color=srgb('675f58' if wear==1 else '272b2e')
        link(grain.outputs['Fac'],ramp.inputs['Fac'])
        link(ramp.outputs['Color'],n.inputs['Base Color'])
        bump=node('ShaderNodeBump'); bump.location=(-240,-250)
        bump.inputs['Distance'].default_value=.00015
        bump.inputs['Strength'].default_value=.11
        link(grain.outputs['Fac'],bump.inputs['Height']); link(bump.outputs['Normal'],n.inputs['Normal'])
    return mat
def palette(accent='EA742E',trim='D3AF78'):
    global white,snow,gray,black,seal,gun,ti,zinc,brass,oran,visor,glass,cyan,bright,led,warm,rubber,ink,red
    white=mat('Chalk enamel','dfe5e3',.24,.325,wear=1)
    snow=mat('Pearl ceramic','f2f4ef',.16,.27,wear=1)
    gray=mat('Fog ceramic','aebbbf',.41,.40,wear=1)
    seal=mat('Silicone gaskets','12191e',.05,.54)
    black=mat('Blued steel','283441',.69,.32,wear=2)
    gun=mat('Parkerised alloy','485867',.71,.34,wear=2)
    ti=mat('Titanium','87949e',.85,.24)
    zinc=mat('Bead blasted aluminium','b6c2c5',.84,.27)
    brass=mat('Bronze shims',trim,.66,.31)
    oran=mat('Safety lacquer',accent,.20,.30,wear=1)
    visor=mat('Kasumi glass','102633',.38,.19)
    glass=mat('Lens tint','0a4f73',.58,.165)
    cyan=mat('Ice guide','16cafb',.14,.195,2.)
    bright=mat('Plasma aperture','7afaff',.12,.165,5.0)
    led=mat('Emitter white','dcffff',.08,.17,8.)
    warm=mat('Amber guide','ff920d',.18,.205,3.1)
    rubber=mat('Outsole','20272a',.07,.61)
    ink=mat('Stencilled slate','314450',.24,.42)
    red=mat('Tail beacon','ff6534',.12,.23,1.9)
class Geo:
    def __init__(self):
        self.v=[]; self.f=[]; self.m=[];self.mi=[]; self.sm=[];self.norm=[]
    def shell(self,rings,ma,smooth=True,close=True,loop=False):
        start=len(self.v); N=len(rings[0])
        for ring in rings: self.v.extend(ring)
        if ma not in self.m:self.m.append(ma)
        k=self.m.index(ma)
        def face(row,s):
            self.f.append(row);self.mi.append(k);self.sm.append(s)
        if close and not loop: face(tuple(reversed(range(start,start+N))),False)
        for l in range(len(rings)-1+loop):
            u=start+l*N; v=start+((l+1)%len(rings))*N
            for j in range(N):
                jj=(j+1)%N
                face((u+j,u+jj,v+jj,v+j),smooth)
        if close and not loop:
            u=start+(len(rings)-1)*N
            face(tuple(range(u,u+N)),False)
    def bake(self,name,bone,rig,col):
        if not self.v:return
        me=b.data.meshes.new(name)
        me.from_pydata(self.v,[],self.f)
        for m in self.m:me.materials.append(m)
        me.polygons.foreach_set('material_index',self.mi)
        me.polygons.foreach_set('use_smooth',self.sm)
        me.update()
        obj=b.data.objects.new(name,me)
        col.objects.link(obj)
        if rig is None:return obj
        group=obj.vertex_groups.new(name=bone)
        group.add(list(range(len(self.v))),1.,'REPLACE')
        obj.parent=rig
        mod=obj.modifiers.new('ORB • Rigid binding','ARMATURE')
        mod.object=rig; mod.use_deform_preserve_volume=False
        obj['swap_group']=bone
        obj['surface']='paint + direct tint'
        return obj
def rr(x,y,r,n=5):
    r=min(r,x*.9999,y*.9999)
    for i,(a,h) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(n+1):
            t=(i+j/n)*pi*.5
            yield a*(x-r)+r*cos(t),h*(y-r)+r*sin(t)
def profile(c,rows,m,A=I,n=5):
    if PATROL:n=max(1,n//2)
    c=V(c)
    G.shell([[c+A@V((u+h,v+w,z)) for u,v in rr(x,y,r,n)] for z,x,y,r,h,w in [(*row,*([0]*(6-len(row)))) for row in rows]],m)
def panel(c,d,r,be,m,A=I,n=4,steps=3):
    x,y,z=[v*.5 for v in d]
    if PATROL:
        if min(d)<.015:
            c=V(c)
            G.shell([[c+A@V((x*i,y*j,h)) for i,j in [(1,1),(-1,1),(-1,-1),(1,-1)]] for h in (-z,z)],m,False)
            return
        steps=1 if max(d)<.106 else min(steps,2)

    be=min(be,r*.94,x*.88,y*.88,z*.93)
    rows=[]
    for side in (-1,1):
        for j in range(steps+1):
            t=(steps-j if side==-1 else j)/steps*pi*.5
            e=be*(1-cos(t)); h=z-be+be*sin(t)
            rows.append((side*h,x-e,y-e,r-e))
    profile(c,rows,m,A,n)
def box(c,d,m,be=.003,A=I):
    panel(c,d,be,be*.945,m,A,n=2,steps=2)
def lathe(c,rv,m,a=Z,n=24,loop=False,smooth=True):
    if PATROL:
        r=max(v[1] for v in rv)
        n=min(n,6 if r<.012 else 9 if r<.03 else 14 if r<.09 else 20 if r<.14 else 32)
        if loop and len(rv)==8 and r<.146:
            rmin=min(v[1] for v in rv);h=max(v[0] for v in rv)
            rv=[(-h,rmin),(-h,r),(h,r),(h,rmin)]
    A=frame(a); c=V(c)
    circle=[A@V((cos(t*tau/n),sin(t*tau/n),0)) for t in range(n)]
    G.shell([[c+A.col[2]*h+r*v for v in circle] for h,r in rv],m,smooth,not loop,loop)
def cyl(c,r,h,m,a=Z,be=0,n=24):
    be=min(be,h*.43,r*.43) if not PATROL or r>.05 else 0
    if be>0: rv=[(-h*.5,r-be),(-h*.5+.293*be,r-.293*be),(-h*.5+be,r),(h*.5-be,r),(h*.5-.293*be,r-.293*be),(h*.5,r-be)]
    else: rv=[(-h*.5,r),(h*.5,r)]
    lathe(c,rv,m,a,n)
def rim(c,r,w,h,m,a=Z,n=32,be=.001):
    b=min(be,h*.35,w*.33);d=h*.5;l=r-w
    lathe(c,[(-d,l+b),(-d,r-b),(-d+b,r),(d-b,r),(d,r-b),(d,l+b),(d-b,l),(-d+b,l)],m,a,n,True)
def tube(p,q,r,m,be=0,n=16):
    q=V(q);p=V(p)
    cyl((p+q)*.5,r,(q-p).length,m,q-p,be,n)
def ell(c,d,m,A=I,n=20,bands=10):
    if PATROL:n=min(12,n);bands=min(6,bands)
    c=V(c)
    rot=[V((cos(t*tau/n)*d[0],sin(t*tau/n)*d[1],0)) for t in range(n)]
    G.shell([[c+A@(v*cos(k)+Z*d[2]*sin(k)) for v in rot] for k in [-pi*.5+.0001+(pi-.0002)*j/bands for j in range(bands+1)]],m)
def bolt(c,r,d=Z,m=None,sz=10):
    if m is None:m=ti
    c=V(c); d=V(d).normalized()
    cyl(c,r,r*.54,m,d,n=sz)
    lathe(c+d*r*.285,[(-r*.12,r*.53),(r*.12,r*.43)],seal,d,6,smooth=False)
def rotor(c,d,r,phase=0,light=False):
    c=V(c); d=V(d); A=frame(d)
    def at(t):return c+d*t*r
    cyl(c,r,.58*r,black,d,.09*r,24)
    cyl(at(.24),r*.86,r*.22,ti,d,r*.04,24)
    rim(at(.355),r*.71,r*.1,r*.12,gun,d,24)
    cyl(at(.36),r*.61,r*.09,seal,d,n=24)
    cyl(at(.396),r*.485,r*.13,brass if light else gun,d,.04*r,12)
    cyl(at(.468),r*.32,r*.07,black,d,n=12)
    if light:cyl(at(.51),r*.205,r*.055,warm,d,n=16)
    else: bolt(at(.51),r*.235,d)
    for j in range(4):
        t=j*pi*.5+phase
        bolt(at(.366)+A@V((cos(t),sin(t),0))*r*.773,r*.07,d,black,8)
def start_bone(name,p,q,parent,collection=None):
    global G
    G=Geo()
    sections[name]=(G,collection or '02 • Body')
    bones[name]=(V(p),V(q),parent)
def module(name,bone,category):
    global G
    G=Geo(); extras[name]=(G,bone,category)
CAM=frame(F); SIDE=frame(X)
H=V((0,0,1.425))
def pip(p,d,r,glow,accent=False):
    p=V(p);d=V(d)
    cyl(p,r,.45*r,black,d,r*.1,20)
    cyl(p+d*r*.24,r*.88,.18*r,brass if accent else ti,d,r*.06,20)
    cyl(p+d*r*.33,r*.73,.2*r,glass,d,r*.05,20)
    cyl(p+d*r*.432,r*.53,r*.095,glow,d,r*.04,20)
    cyl(p+d*r*.484,r*.27,r*.058,led if glow==cyan else glow,d,n=16)
def tag(c,A,w=.039,m=None):
    if m is None:m=ink
    for x,y,l,h in [(-.31,.0,.097,.85),(-.018,.0,.097,.85),(-.16,.42,.34,.101),(-.16,-.42,.34,.101),(.31,.42,.365,.101)]:
        box(V(c)+A@V((x*w,y*w,0)),(l*w,h*w,w*.051),m,w*.015,A)
    box(V(c)+A@V((.332*w,-.014*w,0)),(.109*w,.896*w,.053*w),m,w*.012,A@axis(Z,-.26))
def orb_head(role='crew'):
    battle=role!='crew'
    start_bone('Head',(0,0,1.27),(0,0,1.64),'Jacket','01 • Helmet')
    # An extruded pressure vessel with a stepped rear access door.
    profile(H,[(-.325,.306,.219,.126),(-.316,.34,.25,.14),(-.294,.377,.286,.151),(-.243,.424,.327,.177),(-.17,.45,.347,.194),(-.111,.46,.356,.199),(-.084,.459,.355,.198),(-.078,.456,.352,.197)],white,CAM,9)
    profile(H,[(-.09,.45,.347,.192),(.308,.405,.313,.164)],seal,CAM,7)
    profile(H,[(-.069,.456,.352,.197),(-.061,.461,.357,.199),(.06,.461,.357,.199),(.128,.458,.355,.196),(.194,.446,.35,.189),(.253,.423,.331,.178),(.309,.393,.308,.163),(.351,.361,.286,.153),(.374,.333,.269,.144),(.38,.317,.25,.135)],white,CAM,10)
    module('Seal • visor surround','Head','01 • Helmet')
    E=H+Z*.023
    panel(E+F*.363,(.692,.527,.06),.141,.021,gray,CAM,n=10)
    panel(E+F*.381,(.660,.501,.044),.133,.018,seal,CAM,n=10)
    panel(E+F*.4,(.632,.479,.021),.127,.009,gun,CAM,n=10)
    panel(E+F*.406,(.617,.464,.019),.12,.009,visor,CAM,n=12)
    for s in (-1,1):
        for j in [-1,1]:
            p=E+V((s*.270,-.414,j*.176))
            bolt(p,.008,F,zinc)
            bolt(E+V((s*.303,-.396,j*.187)),.0095,F,gun)
            for k in range(3):
                box(E+V((s*(.145+.012*k),-.416,j*.211)),(.006,.0015,.009 if k!=1 else .014),ti,.0006)
        pip(E+V((s*.207,-.422,-.135)),F,.043,cyan)
        p=E+V((s*.232,-.416,.043))
        panel(p,(.062,.047,.01),.015,.004,black,CAM,n=3)
        for i in range(4): box(p+Z*(i-1.5)*.008+F*.006,(.045,.003,.003),ti,.0005)
    pip(E+V((.212,-.422,.143)),F,.04,cyan)
    for i in range(3):box(E+V((-.241+i*.017,-.418,.144)),(.009,.009,.026),warm if i==0 else cyan,.002,axis(Y,.24))
    # Compound concentric convex opto-electronics module
    module('Iris • nested optical train','Head','01 • Helmet')
    e=E+F*.416
    cyl(e,.199,.033,seal,F,.008,64)
    cyl(e+F*.014,.188,.028,gun,F,.007,64)
    rim(e+F*.028,.179,.009,.013,ti,F,64)
    rim(e+F*.03,.166,.022,.026,black,F,64)
    rim(e+F*.044,.155,.003,.006,cyan,F,64)
    cyl(e+F*.034,.145,.021,visor,F,.006,64)
    for i in range(36):
        t=tau*i/36; a=X*cos(t)+Z*sin(t)
        if i%6==0:bolt(e+F*.035+a*.173,.005,F,brass)
        h=.009 if i%3==0 else .004
        box(e+F*.043+a*(.160+h*.45),(h,.0028,.003 if i%3==0 else .0018),zinc if i%3==0 else ti,.0005,axis(Y,-t))
    rim(e+F*.044,.14,.007,.007,glass,F,64)
    rim(e+F*.048,.131,.0035,.006,ti,F,64)
    rim(e+F*.048,.122,.006,.006,cyan,F,64)
    rim(e+F*.044,.112,.016,.009,glass,F,64)
    for r,h,ma in [(.102,.051,cyan),(.094,.055,visor),(.086,.058,glass),(.078,.062,bright),(.069,.066,led)]:
        lathe(e,[(h-.015,r+.004),(h-.002,r),(h+.001,r-.006)],ma,F,56)
    # Communication rotary joint pods, cheeks & the acoustic baffle.
    for s in (-1,1):
        module('Comm '+('• Left' if s>0 else '• Right'),'Head','01 • Helmet')
        D=X*s; A=frame(D); p=H+X*s*.438+Y*.005+Z*.007
        panel(p,(.357,.412,.064),.125,.022,gray,A,n=6)
        panel(p+D*.027,(.333,.379,.067),.116,.021,black,A,n=6)
        cyl(p+D*.068,.149,.111,gun,D,.01,40)
        cyl(p+D*.119,.137,.124,seal,D,.013,40)
        for i in range(20):
            t=tau*i/20
            a=axis(X,t)
            box(p+D*.089+a@Z*.151,(.067,.014,.012),ti,.003,a)
        lathe(p,[(.106,.156),(.114,.165),(.127,.166),(.178,.153),(.195,.137),(.201,.116)],white,D,48)
        cyl(p+D*.202,.111,.018,ti,D,.005,40)
        rim(p+D*.214,.099,.011,.016,black,D,40)
        rim(p+D*.214,.085,.019,.015,brass,D,40)
        pip(p+D*.215,D,.067,warm,True)
        for i in range(5):
            t=tau*i/5+.12
            bolt(p+D*.21+V((0,.103*cos(t),.103*sin(t))),.0075,D,gun)
        # Collar, outer interrupter and safety band
        for dy in [-1,1]:
            box(p+D*.147+Y*dy*.155,(.043,.021,.054),gray,.006)
            box(p+D*.147+Y*dy*.165,(.028,.004,.013),oran,.002)

        a=V((s*.66,-.61,-.43)).normalized()
        rotor(H+V((s*.36,-.258,-.225)),a,.061,phase=.3)
        for j in range(3):
            a=V((s*.3,-.55,-.79)).normalized()
            bolt(H+V((s*(.173+j*.042),-.278,-.285)),.008,a)
    module('Chin • voice compressor','Head','01 • Helmet')
    p=H+V((0,-.33,-.267))
    A=axis(X,-.48)@CAM
    panel(p,(.307,.1,.081),.043,.015,gray,A)
    panel(p+A@Z*.037,(.277,.08,.026),.031,.011,black,A)
    for i in range(11):
        u=p+A@V(((i-5)*.019,0,.052))
        box(u,(.009,.046,.007),zinc if i not in (4,5,6) else cyan,.003,A)
    module('Drive • dorsal bridge','Head','01 • Helmet')
    panel(H+Y*.319,(.512,.335,.066),.106,.03,gun,CAM,n=6)
    panel(H+Y*.34,(.481,.306,.044),.095,.014,gray,CAM,n=6)
    for s in [-1,1]:
        panel(H+Y*.358+X*.118*s,(.174,.239,.032),.054,.014,black,CAM)
        for i in range(8):
            box(H+Y*.374+X*.118*s+Z*(i-3.5)*.024,(.135,.014,.01),gun,.003,axis(X,.31))
        for j in [-1,1]:bolt(H+Y*.359+X*.19*s+Z*.115*j,.011,Y,zinc)
        box(H+Y*.279+X*.287*s+Z*.016,(.051,.065,.153),gray,.014)
        box(H+Y*.317+X*.287*s+Z*.016,(.017,.014,.083),red,.006)
    panel(H+Z*.347+Y*.04,(.236,.255,.034),.07,.012,gray)
    for i in [-1,1]:
        box(H+Z*.364+Y*.046+X*i*.061,(.016,.164,.008),gun,.003)
    module('Aerial • pair','Head','01 • Helmet')
    for s in [-1,1]:
        d=V((s*.34,.158,1)).normalized()
        p=H+V((s*.24,-.017,.338))
        cyl(p,.05,.063,gun,d,.005,24);cyl(p+d*.033,.039,.018,brass,d,.004,22)
        cyl(p+d*.047,.027,.022,black,d,.003,20)
        length=.158 if s<0 else .178
        tube(p,p+d*length,.012,ti,.002,14)
        for j in range(3):cyl(p+d*(.06+.009*j),.016,.005,black,d,n=16)
        cyl(p+d*length,.018,.047,gun,d,.006,16)
        cyl(p+d*(length+.013),.0187,.007,oran,d,n=16)
        cyl(p+d*(length+.023),.012,.006,warm if s>0 else cyan,d,n=16)
    if battle:
        module('Visor • tactical','Head','01 • Helmet')
        # Aspect-specific silhouettes. A low armoured sun visor, two trapezoidal plates.
        h=.215 if role=='sniper' else .24
        for s in [-1,1]:
            A=axis(Y,-.26*s)
            box(E+F*.442+X*s*.193+Z*h,(.352,.198,.049),black,.020,A)
            box(E+F*.444+X*s*.192+Z*(h+.027),(.348,.185,.032),gray,.014,A)
            box(E+F*.542+X*s*.236+Z*(h+.01),(.139,.009,.018),oran,.004,A)
        if role=='sniper':
            p=H+F*.474+Z*.025
            rim(p+F*.062,.166,.015,.16,black,F,48)
            rim(p+F*.141,.171,.016,.023,ti,F,48)
            rim(p+F*.156,.168,.017,.013,oran,F,48)
            rim(p+F*.131,.15,.007,.018,cyan,F,48)
        if role=='gunner':
            for j in range(3):
                box(H+Z*.35+Y*.037+X*(j-1)*.108,(.083,.412,.104),black,.03)
                box(H+Z*.391+Y*.035+X*(j-1)*.108,(.075,.387,.03),gray,.014)
def torso():
    start_bone('Pelvis',(0,0,.57),(0,0,.59),None)
    cyl((0,0,.592),.097,.41,gun,X,.028)
    panel((0,0,.585),(.296,.271,.178),.078,.041,seal)
    panel((0,-.05,.586),(.266,.233,.133),.067,.027,white)
    box((0,-.164,.58),(.147,.021,.049),gray,.009)
    tag((-.032,-.175,.58),CAM,.035)
    for j in range(3):box((.015+j*.014,-.175,.58),(.009,.002,.021),oran if j==0 else gun,.0009,axis(Y,.27))
    for s in [-1,1]:
        cyl((s*.139,0,.573),.106,.039,black,X,.007)
        cyl((s*.126,0,.573),.108,.01,brass,X,n=20)
    start_bone('Jacket',(0,0,.59),(0,0,1.05),'Pelvis')
    cyl((0,0,.70),.121,.215,black,Z,.013,32)
    for i in range(4):cyl((0,0,.647+i*.023),.138,.013,gun if i!=2 else brass,Z,.003,32)
    profile((0,0,.83),[(-.117,.149,.106,.066),(-.096,.184,.142,.082),(-.075,.196,.162,.086),(.096,.249,.177,.093),(.125,.231,.152,.085),(.146,.171,.12,.067)],gun,n=6)
    panel((0,-.055,.851),(.441,.296,.242),.1,.039,white)
    panel((0,-.194,.854),(.293,.158,.055),.044,.014,gray,CAM)
    panel((0,-.213,.855),(.265,.137,.028),.036,.012,black,CAM)
    for i in range(6):
        box((-.043+i*.027,-.229,.863),(.016,.007,.028),cyan if i<4 else gun,.003)
    box((.021,-.229,.831),(.15,.007,.008),ti,.002)
    pip((-.087,-.231,.855),F,.028,warm)
    for s in [-1,1]:
        bolt((s*.119,-.22,.795),.009,F)
        box((s*.177,-.145,.919),(.046,.038,.019),oran,.006)
        box((s*.19,.171,.84),(.072,.072,.159),ti,.012)
    cyl((0,0,.996),.151,.104,black,Z,.009,32)
    for i in range(3):
        cyl((0,0,1.002+i*.029),.17-i*.005,.017,ti if i==1 else gun,Z,.004,32)
    cyl((0,0,1.069),.129,.132,seal,Z,.01)
    panel((0,.179,.857),(.305,.156,.29),.049,.023,black)
    panel((0,.247,.853),(.275,.099,.264),.045,.032,white)
    for i in range(5):
        box((0,.296,.821+i*.023),(.19,.012,.013),gun,.005)
    for s in [-1,1]:box((s*.10,.288,.775),(.026,.013,.023),red,.005)
def leg(s):
    side='.R' if s==-1 else '.L'
    p=V((s*.174,0,.565)); q=V((s*.201,-.041,.345)); r=V((s*.191,0,.136)); D=X*s
    start_bone('Thigh'+side,p,q,'Pelvis','04 • Locomotion')
    ell(p,(.095,.092,.098),black,n=18)
    rotor(p+D*.071,D,.077)
    A=frame(p-q)
    tube(p,q,.056,ti,.004)
    panel(p.lerp(q,.53),(.129,.141,.134),.036,.017,black,A)
    for sg in [-1,1]:
        tube(p.lerp(q,.17)+Y*.043+X*sg*.040,p.lerp(q,.89)+Y*.053+X*sg*.040,.018,brass,.003,12)
        tube(p.lerp(q,.26)+Y*.043+X*sg*.040,p.lerp(q,.72)+Y*.053+X*sg*.040,.023,gun,.003,12)
    panel(p.lerp(q,.54)+F*.057,(.119,.052,.13),.022,.015,gray,A,n=3)
    start_bone('Shin'+side,q,r,'Thigh'+side,'04 • Locomotion')
    ell(q,(.093,.091,.093),seal,n=18)
    tube(q,r,.077,gun,.006)
    A=frame(q-r); c=q.lerp(r,.44)
    profile(c,[(-.113,.081,.08,.036,0,.003),(-.097,.096,.095,.049),(-.013,.104,.111,.051),(.064,.121,.121,.05),(.089,.116,.114,.045),(.095,.108,.096,.046)],white,A)
    panel(c+A@V((0,-.095,.029)),(.163,.119,.084),.038,.014,gray,A@CAM,n=4)
    panel(c+A@V((0,-.121,.031)),(.137,.106,.043),.031,.011,black,A@CAM,n=4)
    for i in range(3):box(c+A@V((0,-.143,.009+i*.024)),(.092,.013,.012),gun if i else oran,.003,A)
    rotor(q+D*.084,D,.079,phase=.3,light=False)
    box(c+A@V((s*.101,.015,-.028)),(.024,.085,.08),gray,.009,A)
    for i in [-1,1]:
        bolt(c+A@V((s*.116,.015+i*.025,-.024)),.0085,D,gun)
    start_bone('Boot'+side,r,r+F*.22,'Shin'+side,'04 • Locomotion')
    c=V((s*.196,-.046,0));A=axis(Z,.13*s)
    panel(c+Z*.035,(.278,.394,.068),.091,.016,rubber,A,n=5)
    panel(c+Z*.063,(.276,.39,.039),.087,.011,gun,A)
    profile(c,[(.073,.131,.185,.083),(.089,.131,.178,.078),(.151,.11,.115,.063,0,.019),(.177,.087,.080,.055,0,.033)],black,A)
    profile(c,[(.067,.131,.107,.055,0,-.085),(.08,.133,.105,.056,0,-.089),(.112,.125,.099,.059,0,-.083),(.143,.103,.079,.043,0,-.071),(.148,.089,.068,.041,0,-.066)],white,A)
    panel(c+A@V((0,.109,.107)),(.226,.136,.087),.047,.017,gray,A)
    for j in [-1,1]:
        box(c+A@V((.079*j,-.187,.08)),(.022,.011,.023),oran,.003,A)
        bolt(c+A@V((s*.130,.032*j-.038,.047)),.008,A@D)
    for j in range(6):
        box(c+A@V((0,-.146+j*.058,.014)),(.26 if j not in (0,5) else .207,.035,.028),rubber,.005,A)
    rotor(r+D*.081,D,.067)
def joint_segment(p,q,d,s,last=0,thumb=False):
    p=V(p);q=V(q);a=q-p;l=a.length; A=frame(a, X if abs(a.normalized().x)<.82 else Z)
    width=d; c=p.lerp(q,.55)
    B=A@Y
    ax=A@Y
    if abs(ax.z)<.2:ax=A@X
    cyl(p,d*.49,d*.97,seal,ax,n=12)
    cyl(p,d*.312,d*1.02,ti,ax,n=12)
    cyl(p,d*.185,d*1.065,black,ax,n=8)
    panel(c,(d*.94,d*.903,l*(.91 if last else .84)),d*.28,d*.103,gun if not last else black,A,n=2,steps=2)
    sign=1 if (A@X).x*s>0 else -1
    panel(c+A@X*sign*d*.42,(d*.26,d*.8,l*.63),d*.11,d*.09,gray if not last else ti,A,n=2,steps=2)
    box(c-A@X*sign*d*.45,(d*.22,d*.68,l*.58),rubber,d*.085,A)
    if last:ell(q,(d*.405,d*.362,d*.39),rubber,A,n=10,bands=5)
def bridge(s):
    side='.R' if s<0 else '.L';D=X*s
    p=V((s*.31,-.038,.973)); q=V((s*.45,-.067,.756)); r=V((s*.44,-.257,.637))
    category='03 • Manipulators'
    start_bone('Sleeve'+side,p,q,'Jacket',category)
    cyl(p-D*.06,.082,.183,gun,D,.007)
    rotor(p+D*.014,D,.107,.31,True)
    ell(p,(.089,.088,.089),black,n=20)
    d=(q-p).normalized(); A=frame(d)
    tube(p,q,.055,black,.003)
    # shoulder shell with directional painted notch
    cap=p+D*.081+Z*.019
    B=frame(D)
    lathe(cap,[(-.058,.101),(-.046,.116),(-.008,.106),(.002,.095),(.008,.082)],white,D,32)
    cyl(cap+D*.007,.076,.017,gray,D,.005)
    cyl(cap+D*.014,.064,.016,black,D,.005)
    pip(cap+D*.022,D,.043,warm,True)
    cyl(p.lerp(q,.58),.058,.102,ti,d,.005)
    for j in range(4):cyl(p.lerp(q,.39+j*.13),.064,.009,black,d,n=18)
    for j in [-1,1]:
        tube(p.lerp(q,.24)+A@Y*j*.055,p.lerp(q,.88)+A@Y*j*.057,.014,brass,.002,12)
    start_bone('SleeveEnd'+side,q,r,'Jacket',category)
    d=(r-q).normalized(); A=frame(d); c=q.lerp(r,.53)
    ell(q,(.078,.084,.078),seal,n=18)
    rotor(q+D*.059,D,.066)
    tube(q,r,.059,black,.003)
    profile(c,[(-.091,.072,.061,.032),(-.077,.089,.074,.042),(-.042,.094,.078,.042),(.057,.071,.064,.033),(.068,.061,.054,.03)],white,A)
    panel(c+A@X*s*.08,(.071,.101,.023),.021,.007,gray,A@frame(D))
    for i in range(3):
        box(c+A@V((s*(.085-i*.002),0,-.026+.018*i)),(.016,.043,.009),gun if i<2 else oran,.002,A)
    cyl(r-d*.044,.066,.024,gun,d,.004);cyl(r-d*.026,.063,.012,brass,d,.002)
    cyl(r-d*.01,.053,.026,black,d,.003)
    start_bone('Glove'+side,r,r+Z*.091,'Jacket',category)
    ell(r,(.057,.058,.049),seal,n=16)
    panel(r+Z*.046,(.152,.08,.093),.032,.016,black,n=3)
    panel(r+Z*.044+Y*.037,(.131,.026,.071),.012,.009,white,n=3)
    for i in range(3):
        box(r+Z*.047+Y*.051+X*(i-1)*.024,(.016,.005,.033),oran if i==1 else gun,.002)
    start_bone('Fingers'+side,r+Z*.063+F*.028,r+Z*.18+F*.03,'Glove'+side,category)
    for j in range(4):
        t=r+Z*.07+F*.026+X*s*(j-1.5)*.035
        for i in range(2):
            q=t+axis(X,(-.16 if i==0 else .43))@Z*(.056 if i==0 else .051)*(1-.137*(j==3))
            joint_segment(t,q,.033,s,i==1)
            t=q
    t=r-D*.061+F*.039+Z*.016
    start_bone('Thumb'+side,t,t+Z*.09,'Glove'+side,category)
    joint_segment(t,t+D*.014+Z*.03+F*.042,.039,s,False,True)
    t=t+D*.014+Z*.03+F*.042
    joint_segment(t,t+D*.036+Z*.009+F*.016,.038,s,True,True)
def reset(asset=None,rate=18,end=54):
    global sections,bones,extras,cols,scene
    b.ops.wm.read_factory_settings(use_empty=True)
    b.context.preferences.filepaths.save_version=0
    scene=b.context.scene;scene.render.fps=rate
    scene.frame_start=0; scene.frame_end=end
    scene.unit_settings.system='METRIC';scene.name="ORBIT • "+(asset or 'Patrol')
    sections={};bones={};extras={};cols={}
    if asset:
        ref=os.path.join(HERE,'..','baseline',asset+'.glb')
        b.ops.import_scene.gltf(filepath=os.path.abspath(ref),bone_heuristic='BLENDER')
        for o in list(b.data.objects):
            if o.type=='ARMATURE':
                o.display_type='WIRE';o.hide_render=True;o.data.display_type='STICK'
                for bone in o.pose.bones:bone.custom_shape=None
                for track in list(o.animation_data.nla_tracks):
                    clip=track.strips[0].action
                    clip.name=track.name
                    clip.use_fake_user=True
                    if track.name in ('salute','Gauntlet_R','Gauntlet_L'):o.animation_data.action=clip
                    o.animation_data.nla_tracks.remove(track)
            elif asset!='opposition':b.data.objects.remove(o,do_unlink=True)
        b.ops.outliner.orphans_purge(do_recursive=True)
    palette()
def col(name):
    if name not in cols:
        c=b.data.collections.new(name);scene.collection.children.link(c);cols[name]=c
    return cols[name]
def finish(asset,center=(0,0,.952),dist=3.8,angle=(math.radians(80),0,.43)):
    scene.frame_set(0)
    b.context.view_layer.update()
    for screen in b.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.overlay.show_overlays=False;v.shading.type='SOLID';v.shading.color_type='MATERIAL'
                v.shading.show_cavity=True;v.shading.cavity_type='WORLD'
                v.clip_start=.001
                v.region_3d.view_distance=dist
                v.region_3d.view_location=center
                v.region_3d.view_rotation=mathutils.Euler(angle,'XYZ').to_quaternion()
                v.region_3d.view_perspective='ORTHO'
    b.ops.object.select_all(action='DESELECT')
    # All geometry has physical paint, with a vertex tint backup for lightweight importers.
    for me in b.data.meshes:
        if not me.users or not len(me.vertices):continue
        import numpy as np
        mats=np.array([m.diffuse_color[:] for m in me.materials],dtype=np.float32)
        if not len(mats):continue
        vid=np.zeros(len(me.loops),dtype=np.int32);mi=np.zeros(len(me.polygons),dtype=np.int32)
        lc=np.zeros(len(me.polygons),dtype=np.int32)
        me.loops.foreach_get('vertex_index',vid);me.polygons.foreach_get('material_index',mi);me.polygons.foreach_get('loop_total',lc)
        cv=me.color_attributes.new(name='OrbTint',type='BYTE_COLOR',domain='POINT')
        colors=np.ones((len(me.vertices),4),dtype=np.float32);colors[vid]=mats[mi.repeat(lc)]
        cv.data.foreach_set('color',colors.ravel())
        me.color_attributes.active_color=cv
        me.update()
    print('TRIANGLES',sum(len(me.loop_triangles) for me in b.data.meshes if me.users))
    b.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,asset+'.blend'),compress=True)
def build_crew():
    reset('crew')
    rig=b.data.objects['Swift']
    # The rigid fingertips need a smaller knuckle sweep than the cloth mitten.
    for a in b.data.actions:
        for f in a.fcurves:
            if 'Fingers.' in f.data_path and 'rotation_quaternion' in f.data_path and f.array_index < 2:
                for k in f.keyframe_points:
                    if f.array_index==0:k.co.y=cos(math.acos(max(-1,min(1,k.co.y)))*.30)
                    else:k.co.y=sin(math.asin(max(-1,min(1,k.co.y)))*.30)
                f.update()
    orb_head()
    torso()
    for s in [-1,1]:leg(s);bridge(s)
    for name,(g,t) in sections.items():g.bake('ORB • '+name,name,rig,col(t))
    for name,(g,bn,t) in extras.items():g.bake(name,bn,rig,col(t))
    scene['Source']='Original autonomous tank crew. Stock rig Swift and six embedded gesture clips retained.'
    scene['Note']='The original facial bones stay available for future LED expressions. Head optics use the Head joint.'
    finish('crew')
if __name__=='__main__' and '--crew' in sys.argv:build_crew()
def build_hands():
    global G
    reset('hands',20,150)
    for s in (-1,1):
        side='_R' if s>0 else '_L'
        rig=b.data.objects['Gauntlet'+side]
        rig.animation_data.action=b.data.actions['Gauntlet'+side]
        D=X*s; P=V((0,-.013,0));A=frame(D)
        C=col('01 • Gauntlet'+side)
        G=Geo()
        # Carbon flexure pad, thumb carriage, precision screws and metacarpal cap
        panel(P,(.103,.142,.055),.026,.014,seal,A)
        panel(P+D*.019,(.103,.135,.035),.026,.009,gun,A)
        panel(P+D*.034,(.085,.117,.025),.023,.009,white,A)
        panel(P+D*.046,(.048,.077,.007),.013,.003,gray,A)
        panel(P+D*.049,(.043,.072,.008),.012,.003,black,A)
        for i in range(4):box(P+D*.054+Z*(.011*i-.017),(.004,.028,.006),cyan if i!=0 else ti,.001)
        for j in [-1,1]:
            for k in [-1,1]:
                bolt(P+D*.046+Y*j*.029+Z*k*.045,.0045,D,gun)
            panel(P-D*.026+Y*.002+Z*j*.032,(.075,.056,.014),.014,.005,rubber,A)
            for k in range(5):
                box(P-D*.034+Y*(k-2)*.011+Z*j*.032,(.002,.005,.039),black,.0008)
        for k in range(4):
            ell(V((0,.023,.053-.035*k)),(.023,.024,.016),black,n=12,bands=6)
            box((s*.022,.022,.053-.035*k),(.016,.026,.027),ti,.005)
        G.bake('Glove'+side,'Wrist'+side,rig,C)
        G=Geo()
        p=V((0,-.066,-.01))
        cyl(p,.055,.046,seal,Y,.005,28)
        rim(p,.059,.012,.028,gun,Y,32)
        rim(p+Y*.006,.06,.006,.007,brass,Y,32)
        rim(p-Y*.006,.06,.007,.003,ti,Y,32)
        rotor(p+D*.054,D,.025,.2,True)
        G.bake('Strap'+side,'Wrist'+side,rig,C)
        for digit in ('Thumb','Index','Middle','Ring','Little'):
            for k in [1,2,3]:
                name=digit+str(k)+side
                bone=rig.data.bones[name]
                p=bone.head_local; q=bone.tail_local if k!=3 else p.lerp(bone.tail_local,.923)
                G=Geo()
                width=.031 if digit!='Thumb' else .034
                if digit=='Little':width=.027
                joint_segment(p,q,width,s,k==3,digit=='Thumb')
                G.bake('Digit • '+name,name,rig,C)
        G=Geo()
        cyl(F*.071,.048,.146,seal,F,.006,24)
        for k in range(5):rim(F*(.014*k+.016),.056+k*.002,.015,.009,black if k not in (1,3) else ti,F,28)
        panel(F*.229,(.137,.127,.295),.063,.03,black,CAM)
        profile((0,0,0),[(.057,.063,.058,.045),(.063,.074,.071,.054),(.086,.078,.073,.055),(.191,.084,.079,.057),(.21,.081,.076,.054)],white,CAM)
        profile((0,0,0),[(.215,.081,.077,.053),(.228,.088,.082,.057),(.325,.093,.087,.059),(.344,.084,.079,.056)],gray,CAM)
        panel(F*.355,(.165,.158,.102),.061,.016,gun,CAM)
        cyl(F*.375,.087,.044,black,F,.007,32)
        rim(F*.365,.089,.012,.011,brass,F,32)
        cyl(F*.4,.071,.031,gun,F,.006,32)
        panel(F*.155+D*.08,(.1,.069,.024),.021,.009,gray,A)
        panel(F*.155+D*.09,(.086,.058,.011),.018,.004,gun,A)
        for i in range(5): box(F*(.155+(i-2)*.013)+D*.096,(.005,.006,.039),oran if i==3 else ti,.001,axis(X,.27*s))
        for j in [-1,1]:
            box(F*.147+Z*.076*j,(.078,.09,.012),gray,.005)
            for k in [-1,1]:bolt(F*(.147+k*.031)+Z*.084*j,.005,Z*j)
        panel(F*.274+Z*.084,(.089,.104,.012),.02,.005,black)
        panel(F*.274+Z*.091,(.081,.097,.008),.018,.003,white)
        p=F*.279+Z*.095
        pip(p+F*.009,Z,.021,cyan)
        for i in [-1,0,1]:box(p+F*.026+X*i*.011,(.005,.018,.003),oran if i==1 else gun,.001)
        tag(F*.305+Z*.095,I,.023)
        rotor(F*.287+D*.087,D,.045,.3,True)
        sleeve=G.bake('Sleeve'+side,None,None,C)
        sleeve.location=V((s*.138,-.067,-.01))
    for i,kind in enumerate('Free Loose Open Point Flat Shell Grip Pistol Pull Long LongPull Support Drive Button Press Free'.split()):
        scene.timeline_markers.new(kind,frame=i*10)
    finish('hands',(0,-.16,0),1.27,(.60,0,2.85))
if __name__=='__main__' and '--hands' in sys.argv:build_hands()
def role_colors(role):
    global white,gray,black,seal,gun,ti,zinc,brass,oran,visor,glass,cyan,bright,led,warm
    white=mat(role+' • hard case',{'rifle':'576471','sniper':'434e5a','gunner':'6a5553'}[role],.39,.37,wear=2)
    gray=mat(role+' • guards',{'rifle':'8d9ea7','sniper':'627886','gunner':'a87f67'}[role],.41,.45,wear=2)
    oran=mat('Patrol • hazard','eb3b1e',.31,.35)
    cyan=mat('Patrol • pulse','ff251b',.12,.18,2.2)
    bright=mat('Patrol • hot','ff3217',.13,.19,3.7)
    led=mat('Patrol • eye','ff784d',.10,.17,4.)
    glass=mat('Patrol • lens','731520',.4,.19)
    visor=mat('Patrol • visor','150f1d',.39,.225)
    warm=mat('Patrol • beacon','ff4213',.13,.23,2.8)
def weapon(role):
    global G
    heavy=role=='gunner';optic=role=='sniper'
    p=V((-.453,-.304,.73))
    G=Geo();g=G
    # Offset wrist carriage, rails and replaceable power cell
    panel(p+Y*.029,(.178,.288,.175),.048,.023,black)
    panel(p+F*.051,(.19,.265,.174),.045,.019,white)
    box(p+Z*.086,(.098,.259,.026),gun,.007)
    box(p-Z*.098,(.138,.168,.057),black,.009)
    for s in [-1,1]:
        panel(p+X*s*.096,(.164,.103,.022),.021,.006,gun,frame(X*s))
        for j in range(4):
            box(p+X*s*.109+F*(.058+.026*j),(.014,.011,.067),oran if j==1 else black,.003,axis(X,-.21))
        bolt(p+X*s*.11+Y*.026,.011,X*s,ti)
    if heavy:
        cyl(p+F*.20,.116,.175,gun,F,.013)
        for j in range(5):
            t=tau*j/5
            a=(X*cos(t)+Z*sin(t))*.076
            tube(p+a+F*.201,p+a+F*.603,.033,black,.003)
            rim(p+a+F*.592,.035,.009,.054,ti,F,16)
            cyl(p+a+F*.577,.028,.013,red,F,n=12)
        for j in [.318,.523]:
            cyl(p+F*j,.123,.048,gun,F,.005)
            rim(p+F*j,.125,.01,.017,oran,F,28)
        cyl(p+V((-.075,-.061,-.145)),.124,.155,black,X,.009)
        rotor(p+V((-.146,-.061,-.145)),-X,.092)
        for s in [-1,1]:
            q=V((s*.35,0,.997))
            panel(q,(.32,.36,.18),.078,.034,white)
            panel(q+Z*.076,(.294,.321,.079),.066,.027,gun)
            for i in range(3):box(q+F*.181+X*(i-1)*.057,(.028,.006,.074),oran,.003,axis(Y,-.39))
    else:
        l=.81 if optic else .41
        cyl(p+F*.206,.071,.099,black,F,.006)
        cyl(p+F*.237,.073,.018,oran,F,.003)
        tube(p+F*.215,p+F*l,.037 if optic else .046,gun,.005)
        cyl(p+F*.289,.057,.071,black,F,.006)
        if optic:
            for j in [.357,.414,.471]:cyl(p+F*j,.045,.026,ti,F,.004)
            panel(p+Z*.095,(.087,.134,.073),.011,.005,gun)
            cyl(p+Z*.148+F*.1,.062,.273,black,F,.007)
            rim(p+Z*.148+F*.221,.071,.015,.062,gray,F)
        else:
            panel(p+Z*.103+F*.115,(.091,.107,.036),.023,.008,black)
            box(p+Z*.13+F*.119,(.031,.019,.034),ti,.006)
            pip(p+Z*.13+F*.13,F,.015,red)
        rim(p+F*l,.065,.02,.166,black,F)
        rim(p+F*(l+.048),.066,.018,.023,oran,F)
        rim(p+F*(l+.086),.065,.021,.018,ti,F)
        cyl(p+F*(l+.013),.043,.008,red,F,n=20)
        for j in range(3):
            box(p+F*(l-.056+.021*j)+Z*.064,(.033,.01,.006),ti,.002)
    L=None
    if optic:
        G=Geo();L=G
        pip(p+Z*.148+F*.255,F,.055,cyan)
    return g,L
def build_patrol():
    global G,sections,bones,extras
    global PATROL
    PATROL=True
    reset('opposition')
    keep=('Axis_rifle_','Axis_gunner_','Axis_sniper_')
    for o in list(b.data.objects):
        if not o.name.startswith(keep): b.data.objects.remove(o,do_unlink=True)
    b.context.view_layer.update()
    assert len(b.data.objects)==40,[(o.name,o.type) for o in b.data.objects]
    for role in ['rifle','sniper','gunner']:
        sect=col('Patrol • '+role)
        prefix='Axis_'+role+'_'
        sections={};bones={};extras={}
        role_colors(role);orb_head(role);torso()
        for s in (-1,1):leg(s);bridge(s)
        root=b.data.objects[prefix+'body']
        parts=defaultdict(list)
        for name,(g,typ) in sections.items():
            side='left' if name.endswith('.R') else 'right'
            ext='L1' if side=='left' else '1'
            key=name.split('.')[0]
            target={'Head':'head','Jacket':'body','Pelvis':'body','Thigh':side,'Shin':side+'Boot','Boot':side+'Boot','Sleeve':'upper'+ext,'SleeveEnd':'lower'+ext,'Glove':'lower'+ext,'Thumb':'lower'+ext,'Fingers':'lower'+ext}[key]
            if key in ('Fingers','Thumb','Glove'):
                pivot=bones['Glove'+name[-2:]][0]
                A=axis(Y,math.pi)@axis(X,-.19)
                if key=='Fingers':
                    q=bones[name][0];g.v=[q+axis(X,.76)@(v-q) for v in g.v]
                g.v=[pivot+A@(v-pivot) for v in g.v]
            parts[target].append(g)
        for _,(g,_,_) in extras.items():parts['head'].append(g)
        for s in [-1,1]:
            G=Geo()
            q=V((s*.45,-.067,.756))
            rotor(q+X*s*.076,X*s,.058,.24,True)
            parts['elbow'+('L1' if s<0 else '1')].append(G)
        g,l=weapon(role);parts['rifle'].append(g)
        if l:parts['lens'].append(l)
        for key,glist in parts.items():
            dst=b.data.objects[prefix+key];combined=Geo()
            # Transform the new world-space sculpture back into the original
            # rigid pivot frames. Local translations and rotations are untouched.
            W=dst.matrix_world.inverted()@root.matrix_world@M.Diagonal((.923,.964,.945,1.))
            for g in glist:
                offset=len(combined.v)
                combined.v.extend(W@v for v in g.v)
                combined.f.extend(tuple(j+offset for j in k) for k in g.f)
                combined.sm.extend(g.sm)
                lookup=[]
                for m in g.m:
                    if m not in combined.m:combined.m.append(m)
                    lookup.append(combined.m.index(m))
                combined.mi.extend(lookup[k] for k in g.mi)
            shell=combined.bake('Patrol • '+role+' • '+key,None,None,sect)
            dst.data=shell.data
            b.data.objects.remove(shell,do_unlink=True)
            for c in list(dst.users_collection):c.objects.unlink(dst)
            sect.objects.link(dst)
    b.ops.outliner.orphans_purge(do_recursive=True)
    finish('infantry',(2.44,-3.79,.91),6.9,(1.362,0,.183))
if __name__=='__main__' and '--infantry' in sys.argv:build_patrol()
