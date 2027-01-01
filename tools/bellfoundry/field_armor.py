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
class Part:
    def __init__(self,enemy):
        self.enemy=enemy
        self.vertices=[];self.idx=[];self.rng=random.Random(1944)
        self.paint='555854' if enemy else '545741'
        self.plate='474b48' if enemy else '424636'
    def face(self,pts,material):
        n=unit(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])))
        j=len(self.vertices)
        f=self.rng.uniform(.85,1.09)*(.88+n[1]*.136)
        for p in pts:
            a=self.rng.uniform(.81,1.11)*f
            c=tuple(min(1,t*a) for t in rgb(material))
            self.vertices.append((p,n,c))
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
            for z in [2.36,2.63]:
                self.pipe((.47*t,.91,z),(.47*t,1.54,z),.111,iron,12)
            self.pipe((.47*t,1.54,2.63),(.47*t,1.54,2.81),.106,matte,12)
            self.pin((.47*t,1.54,2.815),(0,0,.014),.081,slot)
        # Bow applique, spare track rack and rolled canvas.
        self.box((0,1.395,-2.472),(1.68,.083,.53),b,.6)
        for j in range(7):
            x=(j-3)*.16-.293
            self.box((x,1.433,-2.523),(.151,.089,.416),steel,.605)
            for z in [-.132,.022,.131]:
                self.box((x,1.48+z*.608,-2.553+z*.805),(.14,.047,.041),iron,.605)
        for i in range(18):self.pin((-1.105+i*.128,1.23,-2.665),(0,0,-.05),.019)
        self.box((0,1.038,2.74),(1.879,.065,.251),b)
        self.pipe((-.813,1.229,2.731),(.813,1.229,2.731),.149,canvas,17)
        for t in [-1,1]:
            for x in [.32,.704]:self.pipe((x*t,1.229,2.731),((x+.046)*t,1.229,2.731),.156,steel,16)
            self.rail([(.847*t,1.088,2.85),(.847*t,1.42,2.85),(.847*t,1.42,2.58)],.022)
        self.pipe((0,1.613,-.2),(0,1.735,-.2),1.055,matte,36)
    def turret(self):
        m=self.paint;b=self.plate;e=self.enemy
        w=1.335 if e else 1.114
        self.pipe((0,-.014,0),(0,.132,0),.991,steel,32)
        self.loft([(0,.067,.1,w-.033,1.289,.399),(0,.174,.1,w,1.33,.357),
                   (0,.813,.145,w-.19,1.113,.351),(0,.854,.145,w-.227,1.093,.365)],m)
        self.loft([(0,.264,1.43,.921,.318,.114),(0,.633,1.41,.939,.34,.122),
                   (0,.743,1.41,.921,.31,.12)],b)
        self.box((0,.758,1.432),(1.851,.041,.63),m)
        for s in [-1,1]:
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
        for i in range(7):self.box(((i-3)*.16,.379,-1.187),(.151,.566,.196),b,.31)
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
        else:
            pr=old[k]['primitives'][0];attrs=pr['attributes']
            p=get(attrs['POSITION']);normal=get(attrs['NORMAL'])
            col=[]
            for v in get(attrs['COLOR_0']):
                a=.017+.161*(sum(v[:3])/(3*65535))**.72
                col.append((a,a*.99,a*.87) if not enemy else (a*.92,a*.99,a))
            indices=[b[0] for b in get(pr['indices'])]
        prim=dict(attributes=dict(POSITION=add(p,position=True),NORMAL=add(normal),COLOR_0=add(col)),indices=add(indices,'SCALAR'),material=0)
        meshmap[k]=n['mesh']=len(j['meshes'])
        j['meshes'].append(dict(name=title,primitives=[prim]))
    j['materials']=[dict(name='Worn steel',pbrMetallicRoughness=dict(metallicFactor=.23,roughnessFactor=.68))]
    save(target/('FieldEnemy.glb.gz' if enemy else 'FieldTank.glb.gz'),j,buf)

if __name__=='__main__':
    build(False);build(True)
