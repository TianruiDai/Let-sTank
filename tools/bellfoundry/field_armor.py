"""Build two field conversions with independent pivot meshes. Python 3, no dependencies.
All surfaces are authored in metres in the original rig's local Y-up frame.
Retain compatible animated running gear and weapon mounts from the project's own packs.
"""
from pathlib import Path
import gzip,math,random,struct,json
from math import sin,cos,pi
repo=Path(__file__).resolve().parents[2]
target=repo/'demo/rainbird07/Build/overlay/src'
source=repo/'art/runtime/rainbird07'
def vadd(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,v):return tuple(x*v for x in a)
def unit(a):return mul(a,1/math.hypot(*a))
def cross(a,b):
    x,y,z=a;u,v,w=b
    return (y*w-z*v,z*u-x*w,x*v-y*u)
def rgb(h):return tuple((c/255)**2.2 for c in bytes.fromhex(h))
rubber='252628';steel='43433f';matte='2c302d';canvas='605c48';iron='655844';bolt='898674';slot='161a19';glass='526365'
# Surface response travels with the rigid part, including damaged/rotated ones.
# Packed byte channels: metal, roughness, exposed edges, packed earth.
weld='686952'
painted=(26,173,25,0)
surfaces={slot:(4,233,0,0),rubber:(1,225,0,0),canvas:(0,241,0,0),
          glass:(25,52,0,0),iron:(104,184,51,0),steel:(137,152,56,0),
          weld:(75,159,106,0),bolt:(151,151,95,0)}

def stock_surface(title,p,n,original):
    x,y,z=p
    gear=title.startswith(('Suspension','Axis_tank_left','Axis_tank_right'))
    if gear or title=='Link':
        # Packed earth in wheel recesses; only the grouser tips scrub clean.
        rise=1-min(1,max(0,y/.94)) if gear else .61
        contact=not gear and y>.043
        earth=0 if contact else rise*(.34+.27*abs(n[0]))
        tint=tuple(a*(1-earth)+b*earth for a,b in zip(original,rgb('63523d')))
        return (rgb('787360'),burnish_mask) if contact else (tint,(61,195,32,int(earth*255)))
    tip={'Cannon':2.5,'LongGun':2.98,'BowGun':.807,'HeavyMG':.807,'Axis_tank_barrel':3.512}.get(title)
    if tip:
        d=tip-abs(z)
        # The recessed bore stays black. Ash fans back from the brake.
        bore=x*n[0]+y*n[1]<-.91*math.hypot(x,y)
        if bore and d<.25:return rgb('0d0f10'),(11,235,0,0)
        heat=max(0,1-d/.42)
        tint=mul(original,.93-.56*heat)
        if d<.012 and abs(n[2])>.85:return rgb('716e62'),burnish_mask
        return tint,(148,round(129+heat*61),37,0)
    return original,painted

burnish_mask=(153,149,112,0)

class Part:
    def __init__(self,enemy):
        self.enemy=enemy
        self.vertices=[];self.finish=[];self.idx=[];self.rng=random.Random(1944)
        self.paint='555854' if enemy else '545741'
        self.plate='474b48' if enemy else '424636'
    def face(self,pts,material):
        n=unit(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])))
        j=len(self.vertices)
        f=self.rng.uniform(.975,1.025)*(.88+n[1]*.136)
        for p in pts:
            a=self.rng.uniform(.97,1.03)*f
            c=tuple(min(1,t*a) for t in rgb(material))
            self.vertices.append((p,n,c))
            self.finish.append(surfaces.get(material,painted))
        for i in range(2,len(pts)):self.idx.extend([j,j+i-1,j+i])
    def loft(self,levels,material):
        rings=[]
        for x,y,z,w,d,t in levels:
            rings.append([(x+i,y,z+j) for i,j in [(-w+t,-d),(w-t,-d),(w,-d+t),(w,d-t),(w-t,d),(-w+t,d),(-w,d-t),(-w,-d+t)]])
        self.face(rings[0],material);self.face(rings[-1][::-1],material)
        for a,b in zip(rings,rings[1:]):
            for i in range(8):self.face([a[i-1],b[i-1],b[i],a[i]],material)
    def box(self,p,size,m,rx=0,ry=0,rz=0):
        w,h,d=[j*.5 for j in size]
        def place(x,y,z):
            z,y=z*cos(rx)-y*sin(rx),y*cos(rx)+z*sin(rx)
            x,z=x*cos(ry)+z*sin(ry),z*cos(ry)-x*sin(ry)
            x,y=x*cos(rz)-y*sin(rz),y*cos(rz)+x*sin(rz)
            return vadd(p,(x,y,z))
        a=[place(x,-h,z) for x,z in [(-w,-d),(w,-d),(w,d),(-w,d)]]
        b=[place(x,h,z) for x,z in [(-w,-d),(w,-d),(w,d),(-w,d)]]
        self.face(a,m);self.face(b[::-1],m)
        for i in range(4):self.face([a[i-1],b[i-1],b[i],a[i]],m)
    def pipe(self,a,b,r,m,n=10,r2=None):
        k=unit(sub(b,a));i=unit(cross(k,(0,1,0) if abs(k[1])<.98 else (0,0,1)));j=cross(k,i)
        def ring(p,d):return [vadd(p,vadd(mul(i,cos(u*2*pi/n)*d),mul(j,sin(u*2*pi/n)*d))) for u in range(n)]
        l=ring(a,r);u=ring(b,r2 or r)
        self.face(l[::-1],m);self.face(u,m)
        for z in range(n):self.face([l[z-1],l[z],u[z],u[z-1]],m)
    def pin(self,p,v,r=.023,m=bolt):self.pipe(p,vadd(p,v),r,m,6)
    def rail(self,points,r=.015,m=steel):
        for a,b in zip(points,points[1:]):self.pipe(a,b,r,m,7)
    def hatch(self,x,y,z,r):
        for w,h,c in [(1,.045,matte),(.92,.061,self.plate),(.88,.08,self.paint)]:
            self.pipe((x,y,z),(x,y+h,z),w*r,c,24)
        self.rail([(x+i,y+.071+h,z+.082) for i,h in [(-.079,0),(-.065,.051),(.065,.051),(.079,0)]])
        for sign in (-1,1):
            self.box((x+.15*sign,y+.066,z+r*.72),(.087,.063,.145),steel)
    def eye(self,x,y,z,r,thick,material):
        # Closed forged eye with an actual hole, torus axis Z.
        def point(i,j):
            u=2*pi*i/16;v=2*pi*j/6
            a=r+thick*cos(v)
            return (x+a*cos(u),y+a*sin(u),z+thick*sin(v))
        for i in range(16):
            for j in range(6):
                self.face([point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)],material)

    def turret_casting(self):
        # Curved shoulders on a circular race with clearance under the bustle.
        # A shallow superellipse holds the cheeks forward of the trunnions.
        rings=[]
        for y,rx,rz,z in [(.065,.961,1.10,.094),(.123,1.069,1.19,.098),
                          (.235,1.121,1.24,.108),(.478,1.096,1.218,.115),
                          (.704,1.01,1.144,.134),(.81,.934,1.085,.14),
                          (.854,.86,1.034,.148)]:
            def arch(d):return math.copysign(abs(d)**.81,d)
            rings.append([(rx*arch(cos(a*pi/20)),y,z+rz*arch(sin(a*pi/20))) for a in range(40)])
        self.face(rings[0],self.plate);self.face(rings[-1][::-1],self.paint)
        # Blend only around the foundry curves, never across the roof lip.
        def normal(row,i):
            ring=rings[row]
            along=sub(ring[(i+1)%40],ring[i-1])
            up=sub(rings[min(row+1,6)][i],rings[max(row-1,0)][i])
            return unit(cross(up,along))
        for row,(a,b) in enumerate(zip(rings,rings[1:])):
            for i in range(len(a)):
                self.face([a[i-1],b[i-1],b[i],a[i]],self.paint)
                for k,(r,j) in enumerate([(row,i-1),(row+1,i-1),(row+1,i),(row,i)]):
                    p,_,c=self.vertices[k-4]
                    self.vertices[k-4]=(p,normal(r,j),c)
        # Offset casting seam and two load-bearing ears.
        self.rail(rings[2]+[rings[2][0]],.011,self.plate)
        for t in (-1,1):
            self.box((t*.674,.747,-.548),(.174,.091,.21),self.plate)
            self.eye(t*.674,.817,-.548,.074,.025,self.paint)
            # Hinged grab rail, attached through the armour at both ends.
            self.rail([(t*.909,.58,-.325),(t*1.125,.58,-.325),
                       (t*1.145,.58,-.27),(t*1.145,.58,.444),
                       (t*1.121,.58,.49),(t*.929,.58,.49)],.021,steel)
            for z in [-.325,.49]:
                self.pin((t*1.024,.58,z),(t*.062,0,0),.039,self.plate)

    def flank(self,t,w):
        # Reinforced rails. Panzer spaced plates hang from the outriggers;
        # a short repair section exposes the wheels at the right rear.
        if self.enemy:
            self.box((t*(w+.118),1.265,0),(.058,.059,5.22),steel)
            for i in range(5):
                z=(i-2)*1.03
                if t==1 and i==4:continue
                h=.458 if i in (0,4) else .626
                x=t*(w+.126)
                self.box((x,1.274-h/2,z),(.038,h,1.016),self.plate if i==3 else self.paint)
                self.box((x+t*.021,1.274-h,z),(.012,.024,1.008),iron)
                for k in [-1,1]:
                    self.box((x+t*.027,1.238,z+k*.371),(.036,.133,.082),steel)
                    self.pin((x+t*.041,1.213,z+k*.371),(t*.02,0,0),.022)
            return
        # Welded applique with a chamfered lower edge above the bogies.
        for z,span in [(-1.531,1.053),(-.271,1.187),(.871,.875)]:
            x=t*(w-.033)
            self.box((x,1.423,z),(.069,.363,span),self.plate,rz=t*.447)
            self.pipe((t*(w-.106),1.587,z-span/2),(t*(w-.106),1.587,z+span/2),.015,weld,6)
        # Faded field recognition stencil lies on the sloping middle plate.
        def stencil(u,v):
            return (t*(w-.033+.036*cos(.447)-v*sin(.447)),
                    1.423+.036*sin(.447)+v*cos(.447),-.271+u)
        def rim(j,r):
            return stencil(r*sin(j*pi/5),r*cos(j*pi/5))
        for i in range(10):
            f=[stencil(0,0),rim(i,.147 if i%2==0 else .061),rim(i+1,.061 if i%2==0 else .147)]
            self.face(f if t<0 else f[::-1],'a09f83')
        for z in (-.719,-.62,.081):
            self.box((t*(w-.033+.036*cos(.447)),1.423+.036*sin(.447),z),
                     (.003,.09,.039),'8f9076',rz=t*.447)
        # Long tow hawser held away from the running gear by three closed cleats.
        self.rail([(t*(w+.125),1.172,z) for z in (-2.35,-1.95,-.53,.12,.89,1.89,2.35)],.026,iron)
        for z in [-2.25,-.53,.89,2.25]:
            self.box((t*(w+.108),1.172,z),(.099,.103,.082),steel)
            self.pin((t*(w+.149),1.172,z),(t*.023,0,0),.024)

    def hull(self):
        e=self.enemy;m=self.paint;b=self.plate
        w=1.55 if e else 1.391
        self.loft([(0,.342,0,.73,2.22,.11),(0,.967,0,.98,2.74,.115),(0,1.22,0,1.05,2.63,.059)],b)
        self.loft([(0,1.11,.014,w,2.697,.087),(0,1.261,.02,w,2.69,.079),(0,1.631,.163,w-.18,2.29,.107)],m)
        for t in [-1,1]:
            self.box((t*(w-.197),1.197,0),(.535,.072,5.56),b)
            for i in range(5):
                z=-2.23+1.114*i
                self.box((t*(w+.067),1.129,z),(.041,.186,1.1),self.plate if i%2 else m)
                for n in [-1,1]:
                    self.pin((t*(w+.08),1.15,z+.439*n),(t*.025,0,0))
                self.box((t*(w-.09),1.36,z),(.062,.25,.075),steel,rz=-t*-.62)
            self.flank(t,w)
            # Towing points sit on the transmission casting, clear of the shoes.
            for end in (-1,1):
                z=end*2.655
                self.box((.658*t,.897,z),(.212,.198,.255),b)
                self.box((.658*t,.88,z+end*.139),(.134,.117,.066),steel)
                self.eye(.658*t,.796,z+end*.161,.107,.033,iron)
                self.pipe((.545*t,.89,z+end*.161),(.771*t,.89,z+end*.161),.036,bolt)
            if e and t==-1:
                # Twin bow barrels occupy this station on the Panzer.
                self.loft([(-.63,1.476,-2.014,.24,.331,.052),
                           (-.63,1.72,-2.086,.212,.24,.037)],b)
                self.box((-.63,1.641,-2.322),(.363,.204,.057),steel)
            else:
                self.hatch(.6*t,1.626,-1.59,.342)
                self.box((.6*t,1.736,-1.77),(.211,.09,.085),b)
                self.box((.6*t,1.749,-1.819),(.17,.041,.015),glass)
            for i in range(3):
                self.pipe((t*.84,.65+i*.142,-2.49),(t*.84,.65+i*.142,-2.69),.052,iron)
            self.box((t*1.024,1.382,-2.462),(.213,.21,.171),b)
            self.pipe((t*1.024,1.4,-2.533),(t*1.024,1.4,-2.578),.086,steel,16)
            self.box((t*1.024,1.41,-2.58),(.136,.022,.014),'b0aa87')
            self.rail([(t*1.024+i,y,-2.613) for i,y in [(-.14,1.3),(-.136,1.49),(-.076,1.543),(.076,1.543),(.136,1.49),(.14,1.3)]])
            self.box((t*.715,1.64,1.819),(.581,.042,1.033),slot)
            for i in range(13):self.box((t*.715,1.679,1.354+i*.075),(.56,.036,.055),b,.13)
            for sign in (-1,1):
                self.box((t*.715+sign*.298,1.676,1.819),(.032,.061,1.065),b)
                self.pin((t*.715+sign*.298,1.692,2.27),(0,.031,0),.017)
            if e:continue  # The separate engine pivot already owns its exhausts.
            for z in [2.36,2.63]:
                self.pipe((.47*t,.91,z),(.47*t,1.54,z),.111,iron,12)
            self.pipe((.47*t,1.54,2.63),(.47*t,1.54,2.81),.106,matte,12)
            self.pin((.47*t,1.54,2.815),(0,0,.014),.081,slot)
        # The bow gun's animated mesh starts 230 mm forward of its pivot.
        # Seat both variants on a spherical sleeve and a bolted glacis collar.
        if not e:
            for z,l,r,r2,c in [(-2.372,.169,.258,.229,b),(-2.541,.047,.234,.232,m),
                              (-2.588,.029,.191,.183,slot),(-2.61,.072,.172,.149,steel),
                              (-2.682,.054,.149,.111,b)]:
                self.pipe((.54,1.399,z),(.54,1.399,z-l),r,c,28,r2)
            for j in range(10):
                a=j*pi/5
                self.pin((.54+.209*cos(a),1.399+.209*sin(a),-2.584),(0,0,-.027),.017)
        # Deck service lids, hinge pins and latch bars.
        self.loft([(0,1.622,1.941,.367,.415,.046),(0,1.659,1.941,.367,.415,.046),
                   (0,1.671,1.941,.349,.397,.043)],b)
        for t in [-1,1]:
            self.pipe((.27*t,1.678,1.604),(.27*t,1.678,1.788),.026,steel)
            self.pin((.298*t,1.662,2.264),(0,.029,0),.031)
        self.rail([(-.097,1.661,2.15),(-.092,1.714,2.15),(.092,1.714,2.15),(.097,1.661,2.15)],.016,iron)
        # Bow applique, spare track rack and rolled canvas.
        self.box((0,1.395,-2.472),(1.68,.083,.53),b,.6)
        for j in range(7):
            x=(j-3)*.16+(.293 if e else -.293)
            self.box((x,1.433,-2.523),(.151,.089,.416),steel,.605)
            for z in [-.132,.022,.131]:
                self.box((x,1.48+z*.608,-2.553+z*.805),(.14,.047,.041),iron,.605)
        for i in range(18):self.pin((-1.105+i*.128,1.23,-2.665),(0,0,-.05),.019)
        self.pipe((0,1.613,-.2),(0,1.735,-.2),1.055,matte,36)
        if e:return
        self.box((0,1.038,2.74),(1.879,.065,.251),b)
        self.pipe((-.813,1.229,2.731),(.813,1.229,2.731),.149,canvas,17)
        for t in [-1,1]:
            for x in [.32,.704]:self.pipe((x*t,1.229,2.731),((x+.046)*t,1.229,2.731),.156,steel,16)
            self.rail([(.847*t,1.088,2.85),(.847*t,1.42,2.85),(.847*t,1.42,2.58)],.022)
    def turret(self):
        m=self.paint;b=self.plate;e=self.enemy
        w=1.335 if e else 1.114
        self.pipe((0,-.014,0),(0,.132,0),.991,steel,32)
        if not e:
            self.turret_casting()
        else:
            self.loft([(0,.067,.1,w-.033,1.289,.399),(0,.174,.1,w,1.33,.357),
                   (0,.813,.145,w-.19,1.113,.351),(0,.854,.145,w-.227,1.093,.365)],m)
        self.loft([(0,.264,1.43,.921,.318,.114),(0,.633,1.41,.939,.34,.122),
                   (0,.743,1.41,.921,.31,.12)],b)
        self.box((0,.758,1.432),(1.851,.041,.63),m)
        # A folded tarp retained by the rear rack, squeezed beneath each strap.
        if e:
            # Latches, reinforcement ribs and a low folded rail on the enemy bin.
            self.rail([(-.52,.769,1.285),(-.52,.887,1.285),(.52,.887,1.285),(.52,.769,1.285)],.024,steel)
            for x in [-.453,0,.453]:
                self.box((x,.532,1.759),(.132,.143,.057),steel)
                self.box((x,.554,1.794),(.087,.056,.029),bolt)
        for i in range(0 if e else 2):
            z=1.29+i*.268
            self.pipe((-.857,.917,z),(.857,.917,z),.137,canvas,18)
            for t in [-1,1]:
                self.pipe((t*.856,.917,z),(t*.864,.917,z),.102,iron,16)
                self.pipe((t*.862,.917,z),(t*.871,.917,z),.07,canvas,16)
                x=.565*t
                self.pipe((x-.034,.917,z),(x+.034,.917,z),.145,steel,18)
                self.box((x, .927,z+.126),(.068,.19,.051),steel)
        for s in [-1,1]:
            if not e:
                self.box((s*.565,.674,1.746),(.068,.333,.055),steel)
                self.box((s*.565,.658,1.78),(.123,.084,.025),bolt)
                self.box((s*.565,.658,1.798),(.078,.049,.019),iron)
                continue
            for i in [-.473,0,.473]:
                self.box(((w-.071)*s,.456,i+.14),(.055,.585,.446),b,rz=.287*s)
                for j in [-1,1]:
                    self.pin(((w-.044)*s,.48,i+.14+j*.16),(.019*s,0,0),.022)
            self.rail([(s*(w+x),y,z) for x,y,z in [(-.192,.774,-.49),(-.188,.85,-.49),(-.188,.85,.43),(-.192,.774,.43)]])
            for x in [.32,.758]:
                self.box((s*x,.52,1.756),(.056,.506,.04),steel)
                self.box((s*x,.79,1.432),(.056,.04,.659),steel)
            for i in range(3):
                x=s*(w+.074);z=-.468-i*.122
                self.pipe((x-s*.14,.31,z),(x,.585,z-.107),.064,steel)
                self.pipe((x,.585,z-.107),(x+s*.009,.602,z-.113),.047,slot)
        self.hatch(-.454,.851,.14,.307)
        self.pipe((.39,.846,.31),(.39,1.052,.31),.402,b,16)
        for i in range(12):
            a=pi*i/6
            self.box((.39+.393*sin(a),.974,.31+.393*cos(a)),(.156,.061,.035),slot,ry=a)
        self.hatch(.39,1.043,.31,.425)
        self.box((-.445,.939,-.337),(.271,.182,.195),b)
        self.box((-.445,.977,-.438),(.212,.074,.032),glass)
        self.pipe((-.71,.827,.762),(-.71,1.07,.762),.057,steel)
        self.pipe((-.71,1.07,.762),(-.744,2.209,.953),.012,matte,8,.005)
        # A recessed trunnion bed carries the moving mantlet. Keep cheeks
        # outside the sight line and the full elevation/recoil envelope.
        for side in (-1,1):
            x=side*(.605 if e else .546)
            self.box((x,.398,-.98),(.248,.56,.47),b,.22,ry=-side*.15)
            self.pipe((x,.395,-1.13),(x,.395,-1.244),.116,m,16,.096)
            self.pin((x,.395,-1.241),(0,0,-.036),.054,steel)
            for y in (.213,.575):
                self.pin((x,y,-1.14),(0,0,-.142),.027)
        for j in range(8):
            a=pi*j/4
            self.pin((.39+.366*cos(a),1.103,.31+.366*sin(a)),(0,.036,0),.021)
        # Ribbed aerial spring instead of a plain rod emerging from the roof.
        for j in range(4):
            self.pin((-.71,.92+.032*j,.762),(0,.014,0),.064,iron)
        self.rail([(-.64,.923,-.432),(-.614,1.085,-.432),(-.284,1.085,-.432),
                   (-.254,.923,-.432)],.017,steel)
    def mesh(self):
        p,n,c=zip(*self.vertices)
        if self.enemy:
            def flip(pts):return [(-x,y,-z) for x,y,z in pts]
            p=flip(p);n=flip(n)
        return p,n,c,self.idx

def read(name):
    data=gzip.open(source/(name+'.glb.gz')).read()
    size=struct.unpack_from('<I',data,12)[0]
    return json.loads(data[20:20+size]),data[28+size:]
def save(path,j,b):
    j['buffers']=[dict(byteLength=len(b))]
    j['asset']['generator']='Lets Tank - Field armor'
    s=json.dumps(j,separators=(',',':')).encode()
    s+=b' '*(-len(s)%4)
    path.write_bytes(gzip.compress(struct.pack('<4s4I',b'glTF',2,28+len(b)+len(s),len(s),0x4e4f534a)+s+struct.pack('<I4s',len(b),b'BIN\0')+b,mtime=0))

def build(enemy):
    name='opposition' if enemy else 'sherman'
    j,raw=read(name)
    if enemy:
        j['nodes']=j['nodes'][:9]
        j['nodes'][8].pop('translation',None)
        j['scenes'][0]['nodes']=[8]
    old=j['meshes'];acc=j['accessors'];views=j['bufferViews']
    j['meshes']=[];j['accessors']=[];j['bufferViews']=[];buf=bytearray()
    meshmap={}
    def add(values,kind='VEC3',position=False):
        index=kind=='SCALAR';count=len(values)
        out=dict(componentType=5125 if index else 5126,count=count,type=kind,bufferView=len(j['bufferViews']))
        if position:
            out['min']=list(map(min,zip(*values)));out['max']=list(map(max,zip(*values)))
        start=len(buf)
        for v in values:buf.extend(struct.pack('<I',v) if index else struct.pack('<fff',*v))
        j['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(buf)-start,target=34963 if index else 34962))
        j['accessors'].append(out)
        return len(j['accessors'])-1
    def packed_finish(values):
        offset=len(buf)
        for row in values:buf.extend(row)
        j['accessors'].append(dict(bufferView=len(j['bufferViews']),componentType=5121,
                                   type='VEC4',normalized=True,count=len(values)))
        j['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(buf)-offset,target=34962))
        return len(j['accessors'])-1
    def get(i):
        rec=acc[i];view=views[rec['bufferView']]
        typ={5126:'f',5123:'H',5125:'I',5121:'B'}[rec['componentType']]
        width={'VEC4':4,'VEC3':3,'SCALAR':1}[rec['type']]
        fmt='<'+typ*width
        start=view.get('byteOffset',0)+rec.get('byteOffset',0)
        step=view.get('byteStride',struct.calcsize(fmt))
        return [struct.unpack_from(fmt,raw,start+i*step) for i in range(rec['count'])]
    for n in j['nodes']:
        k=n['mesh']
        if k in meshmap:
            n['mesh']=meshmap[k];continue
        title=n['name']
        if title in ['Hull','Turret','Axis_tank_armor','Axis_tank_turret']:
            model=Part(enemy)
            if title in ['Hull','Axis_tank_armor']:model.hull()
            else:model.turret()
            p,normal,col,indices=model.mesh()
            finish=model.finish
        else:
            pr=old[k]['primitives'][0];attrs=pr['attributes']
            p=get(attrs['POSITION']);normal=get(attrs['NORMAL'])
            if title=='Axis_tank_barrel':
                # Keep the elevation pivot and muzzle at their gameplay offsets.
                p=[(.71*x,.71*y,z) for x,y,z in p]
                normal=[unit((x/.71,y/.71,z)) for x,y,z in normal]
            col=[]
            for v in get(attrs['COLOR_0']):
                a=.017+.161*(sum(v[:3])/(3*65535))**.72
                col.append((a,a*.99,a*.87) if not enemy else (a*.92,a*.99,a))
            col,finish=zip(*(stock_surface(title,a,b,c) for a,b,c in zip(p,normal,col)))
            indices=[b[0] for b in get(pr['indices'])]
        prim=dict(attributes=dict(POSITION=add(p,position=True),NORMAL=add(normal),COLOR_0=add(col),_ARMOUR=packed_finish(finish)),indices=add(indices,'SCALAR'),material=0)
        meshmap[k]=n['mesh']=len(j['meshes'])
        j['meshes'].append(dict(name=title,primitives=[prim]))
    j['materials']=[dict(name='Worn steel',pbrMetallicRoughness=dict(metallicFactor=.23,roughnessFactor=.68))]
    save(target/('FieldEnemy.glb.gz' if enemy else 'FieldTank.glb.gz'),j,buf)

if __name__=='__main__':
    build(False);build(True)
