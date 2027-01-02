"""Rebuild the shell-damaged streetscape for the PC and Unity clients.

blender -b --factory-startup --python-exit-code 1 -P tools/bellfoundry/front_ruins.py -- --blend /tmp/FrontRuins.blend

Requires Blender 4.3 with numpy, scipy and Pillow. Each prop is a single mesh,
in metres, centred at the foot. In Blender -Y is the street side. The GLB
shares a single textured material, FBX uses FrontAtlas x linear vertex colour.
"""
import argparse
import math
from math import cos, sin, pi, tau
from pathlib import Path
import random
import re
import sys
import uuid

import bpy
from mathutils import Matrix, Vector
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "Unity/Assets/LetsTank"
FRONT = ASSETS / "Resources/Bellfoundry/Front"
ATLAS = FRONT / "FrontAtlas.png"
GLB = ROOT / "demo/rainbird07/Build/overlay/src/FrontRuins.glb"
R = random.Random(45091)
u = R.uniform
Z = Vector((0, 0, 1))


def make_atlas():
    """Masonry and scorched plaster on the left, battered stone / timber on the right."""
    n = 2048
    rng = np.random.default_rng(7742)
    gen = random.Random(13633)
    def noise(f, g=None):
        a = rng.standard_normal((n // (g or f), n // f), dtype=np.float32)
        return np.asarray(Image.fromarray(a).resize((n,n), Image.Resampling.BICUBIC))

    z, x = np.mgrid[0:n,0:n].astype(np.float32)
    fine = noise(1)
    flake = noise(2)
    grain = noise(4)
    chip = noise(9)
    smoke = noise(128)
    wet = noise(23, 180)*.59 + smoke*.81 + noise(4, 86)*.25
    warp = noise(36)*.55 + grain*.24 + fine*.25
    row = (z + warp) / 18
    col = (x + warp*.6 + np.floor(row)*24)/48
    slot = np.minimum(np.abs(row - np.round(row))*18, np.abs(col - np.round(col))*48)
    tone = rng.uniform(-26, 15, size=(130, 140)).astype(np.float32)[np.floor(row).astype(int), np.floor(col).astype(int)]
    rough = 7*fine + 5*flake + 6*grain + 4*chip
    wall = 184 + rough + tone
    mortar = np.clip((2.5-slot+.45*grain+.24*flake)/1.35, 0, 1)
    cast = np.clip((1-mortar)*(.82 + .28*flake),0,1)
    wall += 26*mortar + 38*np.gradient(cast, axis=0)
    plaster = noise(256)*.7 + noise(48)*.5 + .3*chip + .15*flake
    wall = wall + np.clip(plaster*6-1,0,1)*(209+rough-wall)
    wall -= np.clip(1-np.abs(plaster-.2)*13,0,1)*28
    wall = np.where(x<1320, wall, 190+rough+noise(35)*12+noise(3,48)*6)
    wall += 8*smoke - 44*np.clip(wet-.15,0,1.9) - 15*np.maximum(0,noise(3,115))
    # The plinth collects rain splash and powder.
    wall -= 55*np.exp(-(n-z)/100)*np.clip(1+chip*.3,0,2)
    damage = Image.new("L",(n,n))
    brush = ImageDraw.Draw(damage)
    def crack(a,b,angle,length,width):
        for _ in range(length):
            d = angle + gen.gauss(0,.61)
            l = gen.uniform(4,16)
            c,e = a+cos(d)*l,b+sin(d)*l
            brush.line((a,b,c,e),fill=gen.randint(135,244),width=width)
            if width>1 and gen.random()<.14:
                crack(c,e,angle+gen.choice([-1,1]),gen.randint(3,10),width-1)
            a,b = c,e
    for _ in range(45):
        crack(gen.randrange(n),gen.randrange(n),gen.uniform(.65,2.5),gen.randrange(4,27),gen.randint(1,3))
    for _ in range(47):
        a,b = gen.randrange(n),gen.randrange(n)
        for _ in range(gen.randrange(2,12)):
            c,d = gen.gauss(a,37),gen.gauss(b,17)
            radius = min(13,gen.expovariate(.29)+1.5)
            brush.polygon([(c+cos(t)*radius*gen.uniform(.75,1.4),
                            d+sin(t)*radius*gen.uniform(.7,1.5)) for t in np.arange(0,tau,.68)],gen.randint(147,248))
    stamp = np.asarray(damage,dtype=np.float32)
    wall -= .55*stamp + .27*gaussian_filter(stamp,4) + .36*np.gradient(stamp,axis=0)
    Image.fromarray(np.clip(wall,23,250).astype(np.uint8)).save(ATLAS)


def tint(hexcode, scale=1):
    """Colour factors before multiplication by the weathering atlas."""
    return tuple(min(1., ((v/255 + .055)/1.055)**2.4 * scale)
                 for v in bytes.fromhex(hexcode))


def dim(col, mul):
    return tuple(min(1., x*mul) for x in col)


STONE = tint("bbb6a9")
LIME = tint("d5cbbc")
BRICK = tint("967060")
IRON = tint("565050")
WOOD = tint("785c49")
CHAR = tint("3c3937")
BLACK = tint("191a1b")


class Mesh:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.uv, self.colours = [], [], [], []
        self.basis = Matrix.Identity(4)
        self.shift = u(-.34,.34)

    def face(self, points, col, brick=False, bias=1):
        # Project in local wall space so mortar lines meet at every window jamb.
        points = list(map(Vector,points))
        n = (points[1]-points[0]).cross(points[2]-points[0])
        if n.length < 1.e-7:
            return
        n.normalize()
        axis = max(range(3),key=lambda i:abs(n[i]))
        origin = len(self.points)
        self.faces.append(list(range(origin,origin+len(points))))
        base = self.basis.to_3x3() @ n
        shade = (1 + min(0,base.z)*.62 + max(0,base.z)*.06)*bias
        for p in points:
            world = self.basis @ p
            self.points.append(world)
            ink = dim(col, shade*(.53+.47*min(1,max(0,world.z)/1.35)))
            if brick and self.name in ("ruin_a", "ruin_b", "ruin_c", "ruin_d"):
                # Smoke darkens the timber line and the upper courses on the leeward side.
                soot = .38 * math.exp(-((world.z-3.21)/.62)**2)
                soot += .46*min(1, max(0, world.z-3.4)*.45)*(.5+.5*cos(2.8*p.x+self.shift*10))
                ink = dim(ink,1-soot)
            self.colours.append((*ink,1))
            if brick:
                s,t = (p.x if axis != 0 else p.y), p.z
                self.uv.append(((s+3.5+self.shift)*.09, .008+t*.09))
            else:
                s,t = (p.y if axis == 0 else p.x), (p.y if axis == 2 else p.z)
                self.uv.append((.824+s*.037, .35+t*.048))

    def block(self, centre, size, col, brick=False, rotation=None):
        from mathutils import Euler
        dims = Vector(size)*.5
        matrix = Euler(rotation).to_matrix() if rotation else Matrix.Identity(3)
        points = [Vector(centre)+matrix@Vector((a*dims.x,b*dims.y,c*dims.z))
                  for c in (-1,1) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            self.face([points[i] for i in face],col,brick)

    def shaft(self, a, b, r, col, tip=None, sides=4, rough=0, cap=True):
        # Square joists, tapered trunks and finely drawn hanging wires.
        a,b = Vector(a),Vector(b)
        length = b-a
        if length.length<.002:
            return
        along = length.normalized()
        v = along.cross(Z if abs(along.z)<.95 else Vector((1,0,0))).normalized()
        w = along.cross(v)
        if tip is None:
            tip = r
        rays = [cos(t)*v+sin(t)*w for t in [tau*(i+.5)/sides for i in range(sides)]]
        bottom = [a+r*x for x in rays]
        top = [b+(tip*x + rough*r*u(-1,1)*along) for x in rays]
        for i in range(sides):
            self.face([bottom[i-1],bottom[i],top[i],top[i-1]],col,bias=u(.86,1.04))
        if cap:
            self.face(bottom[::-1],col)
            self.face(top,dim(col,1.3))

    def chip(self, p, r, col):
        x,y,z = p
        k = u(0,tau)
        ring = [Vector((x+r*u(.65,1.24)*cos(k+i*1.57),y+r*u(.57,1.05)*sin(k+i*1.57),z+u(-.18,.24)*r))
                for i in range(4)]
        top = (x+u(-.45,.45)*r,y+u(-.45,.45)*r,z+.68*r)
        bot = (x,y,z-.72*r)
        for i in range(4):
            self.face([ring[i-1],ring[i],top],col)
            self.face([ring[i],ring[i-1],bot],col,bias=.7)

    def object(self, material):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.points, [], self.faces)
        data.update()
        data.materials.append(material)
        uv = data.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv",np.array(self.uv,dtype=np.float32).ravel())
        colour = data.color_attributes.new(name="Scorch",type="FLOAT_COLOR",domain="CORNER")
        colour.data.foreach_set("color",np.array(self.colours,dtype=np.float32).ravel())
        data.color_attributes.active_color = colour
        data.color_attributes.render_color_index = 0
        obj = bpy.data.objects.new(self.name,data)
        bpy.context.collection.objects.link(obj)
        print(self.name,len(data.loop_triangles),"triangles")
        return obj


# Heights at corners and mid-walls, clockwise from the left street corner.
PROFILES = [
    [9.16, 6.5, 3.8, 4.8, 5.25, 3.6, 7.6, 6.8],
    [5.2, 8.8, 7.36, 4.5, 6.4, 7.2, 4.25, 3.45],
    [5.6, 3.65, 4.6, 3.83, 6.8, 5.97, 3.85, 4.8],
    [6.4, 7.6, 10.2, 8.6, 6.25, 4.75, 6.33, 4.1],
]


def facade(m, index, side):
    # A recessed street level remains opaque. Above it, jagged wall sections
    # wrap around open window apertures, with no facade card across the skyline.
    count = 2 if side%2 or index==1 else 3
    span = 4.37 if side%2 else 6.
    y = -3 if side%2 else -2.5
    m.basis = Matrix.Rotation(side*pi/2,4,"Z") @ Matrix.Translation((0,y,0))
    m.shift = u(-.3,.3)
    knots = PROFILES[index]*2
    begin,mid,end = knots[side*2:side*2+3]
    grid = np.linspace(-span/2,span/2,int(span*4.75))
    heights = np.interp(grid,[-span/2,0,span/2],[begin,mid,end])
    for i in range(1,len(grid)-1):
        heights[i] += u(-.53,.44) + .33*sin(i*1.4+index)
    heights = np.maximum(heights,3.26)
    wall = tint(["998a7d","b4a89a","82766b","927569"][index])
    stone = dim(STONE,u(.45,.78))
    lintel = dim(LIME,u(.54,.74))

    def roof(x):
        return float(np.interp(x,grid,heights))

    def masonry(a, b, floor, head):
        if floor >= max(heights):
            return
        # Split only the broken edges into short vertical slices.
        cut = [a]+[v for v in grid if a<v<b]+[b]
        if all(roof(t)>head+.001 for t in cut):
            cut = [a,b]
        for i, (l,r) in enumerate(zip(cut,cut[1:])):
            lz,rz = roof(l),roof(r)
            if max(lz,rz)<=floor:
                continue
            if min(lz,rz)<floor:
                crossing = l+(r-l)*(floor-lz)/(rz-lz)
                if lz<floor:
                    l,lz = crossing,floor
                else:
                    r,rz = crossing,floor
            lh,rh = min(head,lz),min(head,rz)
            if r-l<.001:
                continue
            contour = [(l,floor),(r,floor)]
            if rh>floor:
                contour.append((r,rh))
            if lh>floor:
                contour.append((l,lh))
            front = [(x,0,z) for x,z in contour]
            back = [(x,.32,z) for x,z in contour]
            m.face(front,wall,True)
            m.face(back[::-1],dim(wall,.5),True)
            m.face([(l,0,lh),(r,0,rh),(r,.32,rh),(l,.32,lh)],stone)
            m.face([(l,0,floor),(l,.32,floor),(r,.32,floor),(r,0,floor)],stone)
            if i==0 and lh>floor:
                m.face([(l,0,floor),(l,0,lh),(l,.32,lh),(l,.32,floor)],stone)
            if i==len(cut)-2 and rh>floor:
                m.face([(r,0,rh),(r,0,floor),(r,.32,floor),(r,.32,rh)],stone)

    def broken_sash(x, base, top, width, doors):
        h = top-base
        if doors:
            for s in [-1,1]:
                m.block((x+s*width*.233,.23,base+h*.43),(width*.449,.04,h*.86),dim(WOOD,.45))
                for z in (.2,.61):
                    m.block((x+s*width*.233,.2,base+h*z),(width*.37,.026,h*.32),dim(CHAR,.58))
            m.block((x,.16,top-.32),(width,.07,.067),WOOD)
        else:
            # Charred frame fragments, with crosspieces missing at different heights.
            if R.random()<.71:
                m.block((x,.12,top-h*.32),(width,.041,.05),CHAR)
            for f in R.choice([[-.24,.24],[0],[-.24],[.24],[]]):
                m.shaft((x+width*f,.14,top),(x+width*f+u(-.064,.064),.12,top-h*u(.36,.94)),.03,CHAR,rough=1.4)
        if R.random()<.33 or index==2:
            for i in range(R.randint(1,3)):
                z = base + h*u(.16,.85)
                m.block((x,-.052,z),(width+.23,.058,u(.085,.16)),dim(WOOD,u(.56,.92)),
                        rotation=(0,u(-.32,.32),0))

    def dress_opening(x, width, floor, head, doors, bay):
        """Ground-floor joinery shares the wall mesh and will breach with it."""
        # Set the stiles *inside* the reveal. The soot-black backing remains
        # behind these and the boarded opening keeps its original collision.
        h = head-floor
        paint = tint(["77604e", "657671", "5b5148", "796756"][index])
        for sign in (-1,1):
            m.block((x+sign*(width/2-.026),.14,floor+h/2),(.057,.091,h),paint)
        m.block((x,.139,head-.038),(width-.038,.104,.076),dim(paint,.76))
        if doors:
            m.block((x,.057,.044),(width+.076,.45,.089),dim(stone,.83))
            m.block((x,-.119,.085),(width-.012,.081,.013),dim(lintel,.82))
            # Stopped cover strip, paired escutcheons and a returned pull.
            m.block((x,.184,floor+.428*h),(.047,.063,.856*h),paint)
            for sign in (-1,1):
                mid=x+sign*width*.233
                m.block((mid,.189,.429*h),(width*.431,.055,.057),paint)
                m.block((mid,.197,.142),(width*.44,.048,.128),dim(IRON,.7))
            hand=x+width*.068
            m.block((hand,.153,1.04),(.064,.052,.275),dim(IRON,1.25))
            for z in (.953,1.127):
                m.block((hand,.105,z),(.032,.083,.032),IRON)
            m.block((hand,.065,1.04),(.029,.028,.205),tint("bc9865"))
            # A stone weather hood sheds water clear of the transom.
            m.block((x,-.036,head+.17),(width+.33,.204,.073),stone)
            m.block((x,-.085,head+.216),(width+.39,.16,.046),lintel)
            for sign in (-1,1):
                m.block((x+sign*(width*.5+.081),-.044,head-.014),
                        (.099,.081,.252),dim(stone,.85),rotation=(-.21,0,0))
        else:
            # Water drips from a projecting, sloping sill. Sash remnants
            # and a few dull panes stay attached to the surviving frame.
            m.block((x,-.069,floor-.027),(width+.225,.18,.047),lintel,
                    rotation=(.084,0,0))
            m.block((x,.147,floor+.036),(width-.034,.081,.079),dim(paint,.84))
            if index in (1,3):
                m.block((x,.161,floor+.5*h),(.047,.055,h),paint)
            if (side+index+bay)%3:
                sign=1 if (side+bay)%2 else -1
                a=x+sign*(width/2-.04)
                b=a-sign*width*.39
                c=dim(tint("627579"),.54 if sign<0 else .74)
                glass=[(a,.188,head-.047),(b,.188,head-.047),
                       (b,.188,head-.18),(a-sign*width*.12,.188,head-.34),
                       (a,.188,head-.59)]
                m.face(glass if sign>0 else glass[::-1],c)

    def downpipe(x):
        # A weathered socket pipe sits under the broken cornice. Isolate its
        # colour variations from the random sequence shaping other ruins.
        state=R.getstate()
        rust=tint("705341")
        m.shaft((x,-.125,.284),(x,-.125,2.993),.058,IRON,sides=8)
        m.shaft((x,-.125,.31),(x,-.236,.143),.058,rust,sides=8)
        for z in (.4,1.73,2.83):
            m.block((x,-.049,z),(.158,.122,.056),dim(IRON,.67))
            m.shaft((x,-.125,z-.036),(x,-.125,z+.038),.077,rust,sides=8)
        R.setstate(state)

    pitch = span/count
    apertures = []
    for j in range(count):
        x = (j+.5-count/2)*pitch
        width = [1.03,1.56,1.14,.9][index]
        apertures.append((x,width))
    edge = -span/2
    for j,(x,width) in enumerate(apertures):
        a,b = x-width/2,x+width/2
        masonry(edge,a,0,12)
        edge = b
        doors = side in (0,2) and j==(index+side)%count
        floor = .025 if doors else [.76,.57,.94,.81][index]
        head = [2.49,2.66,2.29,2.56][index]
        if not doors:
            masonry(a,b,0,floor)
            m.block((x,.056,floor-.05),(width+.19,.31,.108),stone)
        m.block((x,.286,(head+floor)/2),(width,.048,head-floor),BLACK)
        broken_sash(x,floor,head,width,doors)
        dress_opening(x,width,floor,head,doors,j)
        m.block((x,.062,head+.082),(width+.27,.22,.158),lintel)
        if index in (1,3):
            for s in [-1,1]:
                m.block((x+s*(width*.5+.059),.045,(head+floor)/2),(.109,.145,head-floor),stone)
        if index==3:
            m.block((x,-.048,head+.10),(.18,.085,.30),lintel)
        for level in [1,2,3]:
            floor = 3.04*level + [.7,.48,.75,.62][index]
            masonry(a,b,head,floor)
            if max(roof(a),roof(b),roof(x))<=floor:
                break
            head = floor + [1.78,2.04,1.29,1.92][index]
            if min(roof(a),roof(b),roof(x))>floor:
                m.block((x,.045,floor-.055),(width+.16,.30,.113),stone)
            if min(roof(a),roof(b),roof(x))>head:
                m.block((x,.042,head+.069),(width+.18,.235,.138),lintel)
                if R.random()<.47:
                    m.shaft((x+.15,.056,head),(x+u(-.39,.19),.02,head-u(.46,1.6)),.045,CHAR,rough=2)
    masonry(edge,span*.5,0,12)

    if side in (0,2):
        downpipe((1 if (index+side//2)%2 else -1)*(span/2-.28))
    # Stone skirting stops at the threshold. Swept stone caps and darker
    # footings keep the lower wall readable against wet paving.
    door_x,door_width=apertures[(index+side)%count]
    runs=[(-span/2, span/2)] if side%2 else [
        (-span/2,door_x-door_width/2),(door_x+door_width/2,span/2)]
    for left,right in runs:
        mid=(left+right)/2
        m.block((mid,.002,.115),(right-left,.092,.23),dim(stone,.67))
        m.block((mid,-.024,.251),(right-left,.097,.053),dim(stone,.93))

    # Broken courses, cornice and vertical stubs make a readable rim against mist.
    m.block((0,.03,2.978),(span,.22,.12),stone)
    if index in (1,3):
        m.block((0,.03,3.082),(span,.14,.062),lintel)
    for f in [-1,1]:
        m.block((f*(span*.5-.123),.042,.87),(.24,.15,1.74),stone)
    for a,b in zip(grid,grid[1:]):
        x = (a+b)*.5
        height = roof(x)
        # Avoid a detached brick at the edge of a window opening.
        if any(abs(x-c)<w*.5 for c,w in apertures) and height%3.04>.42:
            continue
        if R.random()<.76:
            m.block((x,.14,height),(.234,u(.2,.37),u(.10,.23)),
                    dim(R.choice([BRICK,STONE,CHAR]),u(.55,.98)),rotation=(0,u(-.63,.63),u(-.23,.24)))
        if R.random()<.21:
            m.shaft((x,.12,height-.25),(x+u(-.3,.4),.15,height+u(.23,.64)),.026,IRON,cap=False)


def house(index):
    m = Mesh("ruin_"+"abcd"[index])
    for side in range(4):
        facade(m,index,side)
    m.basis = Matrix.Identity(4)
    m.block((0,0,2.91),(5.61,4.57,.26),dim(CHAR,.52))
    # A partial floor remains socketed in the standing corner.
    high = np.argmax(PROFILES[index][::2])
    sx = [-1,1,1,-1][high]
    sy = [-1,-1,1,1][high]
    for i in range(8):
        x = (i-3.5)*.72
        end = (x+u(-.23,.23),sy*u(-1.84,.2),u(3.02,3.61))
        m.shaft((x,sy*2.31,3.23),end,u(.092,.146),R.choice([CHAR,WOOD]),rough=1.1)
    if index!=2:
        m.shaft((sx*2.78,sy*2.28,6.11),(sx*1.02,-sy*.32,4.43),.17,CHAR,rough=1)
        for i in range(5):
            y = sy*(2.03-i*.39)
            m.shaft((sx*2.81,y,6.03),(-sx*u(-1.16,1.35),y+u(-.47,.36),u(4.62,6.12)),
                    u(.083,.124),dim(WOOD,u(.4,.73)),rough=1.75)
    for i in range(43):
        x,y = u(-2.57,2.57),u(-2.13,2.13)
        height,r=3.09+u(0,.27),u(.14,.54)
        m.chip((x,y,min(height,3.027+.72*r)),r,dim(R.choice([STONE,BRICK,CHAR]),u(.35,.86)))
    if index==1:
        # A shell of an attic truss.
        for dy in [-1.95,-1.22]:
            m.shaft((-2.63,dy,4.68),(.18,dy,8.62),.134,CHAR,rough=1)
            m.shaft((.18,dy,8.62),(2.71,dy,6.49),.115,WOOD)
            m.shaft((-.76,dy,6.94),(1.89,dy,6.94),.075,CHAR)
    if index in (0,3):
        x,y = sx*2.32,sy*1.32
        h = [9.46,0,0,10.4][index]
        m.block((x,y,(h+3)/2),(.58,.81,h-3),dim(BRICK,.56),True)
        m.block((x,y,h),(.73,.95,.18),dim(STONE,.56))
        m.block((x,y,h+.091),(.39,.59,.01),BLACK)
    return m


def spire():
    m = Mesh("ruin_spire")
    slate, plaster = tint("504e50"),tint("8b8880")
    m.block((0,0,5.72),(6.72,6.72,11.44),plaster)
    for j in range(4):
        m.basis = Matrix.Rotation(j*pi/2,4,"Z")
        m.block((0,-3.29,8.04),(5.65,.23,4.8),dim(STONE,.63))
        for side in [-1,1]:
            x = 2.87*side
            m.block((x,-2.87,8.13),(1.11,1.11,16.26),plaster)
            m.block((x,-3.56,4.99),(.84,.65,9.98),dim(STONE,.51))
            m.block((x,-3.51,11.9),(.46,.39,4.1),plaster)
            for h in (4.45,8.55,10.03,14.05):
                m.block((x,-3.5,h),(.99,.79,.22),STONE)
            if j in (0,2):
                top = 17.85+u(-1,1)
                m.shaft((x,-2.87,16.24),(x,-2.87,top),.68,slate,tip=.052,rough=.32)
        m.block((0,-2.89,15.68),(5.61,.86,1.28),dim(plaster,.81))
        for c in [-1.16,1.16]:
            # Open lancets through the belfry.
            for s in [-1,1]:
                m.shaft((c+s*1.07,-2.92,13.57),(c,-2.92,15.27),.344,plaster)
                m.shaft((c+s*1.07,-3.21,13.64),(c,-3.21,15.34),.144,STONE)
        m.block((0,-2.95,13.12),(.53,.84,3.87),plaster)
        m.block((0,-3.36,13.23),(.21,.17,3.95),STONE)
        m.shaft((0,-3.34,8.6),(0,-3.51,8.6),1.91,STONE,sides=16)
        m.shaft((0,-3.5,8.6),(0,-3.54,8.6),1.69,CHAR,sides=16)
        for a in np.arange(0,tau-.01,pi/6):
            m.shaft((1.32*sin(a),-3.6,8.6+1.32*cos(a)),(1.58*sin(a),-3.6,8.6+1.58*cos(a)),.058,LIME)
        for x,z in ((.41,.9),(-1.1,.57)):
            m.shaft((0,-3.61,8.6),(x,-3.61,8.6+z),.088,LIME)
    m.basis = Matrix.Identity(4)
    for z in [5.28,11.46,16.15]:
        m.block((0,0,z),(7.12,7.12,.34),dim(STONE,.7))
    # The missing western face exposes a snapped crown and a leaning finial.
    ring = [(3.43*cos(t),3.43*sin(t),16.21) for t in np.arange(0,tau-.01,pi/4)]
    tip = (1.17,-.32,24.74)
    for i,p in enumerate(ring):
        if i in (2,4,5,6):
            q = Vector(p).lerp(Vector(tip),u(.27,.68))
            m.shaft(p,q,.146,slate,tip=.091,rough=2)
        else:
            m.shaft(p,tip,.164,slate,tip=.042)
        if i in (0,1,7):
            m.face([ring[i-1],p,tip],slate)
        if i==6:
            m.shaft((-.7,-1.4,18.56),tip,.172,CHAR)
    m.shaft(tip,(1.56,-.37,26.34),.092,IRON,tip=.039)
    return m


def stack():
    m = Mesh("ruin_stack")
    m.block((0,0,1.58),(2.99,2.99,3.16),dim(BRICK,.74),True)
    m.block((0,0,3.11),(3,3,.27),STONE)
    m.shaft((0,0,3.23),(0,0,7.17),1.44,dim(BRICK,.63),tip=.92,sides=14)
    for z,r in [(3.8,1.43),(5.5,1.21),(6.85,1.03)]:
        m.shaft((0,0,z),(0,0,z+.135),r,CHAR,sides=14)
    rim = [u(7.52,8.48) for _ in range(14)]
    for j in range(14):
        a,b = tau*(j-1)/14,tau*j/14
        p,q = (.92*cos(a),.92*sin(a),7.16),(.92*cos(b),.92*sin(b),7.16)
        t,v = (.85*cos(a),.85*sin(a),rim[j-1]),(.85*cos(b),.85*sin(b),rim[j])
        m.face([p,q,v,t],dim(BRICK,.6),True)
        m.face([t,v,q,p],CHAR)
    m.shaft((0,0,7.17),(0,0,7.19),.92,BLACK,sides=14)
    return m


def tree(oak):
    m = Mesh("dead_oak" if oak else "dead_ash")
    bark = tint("363331")
    h = 6.32 if oak else 4.28
    r = .263 if oak else .176
    cur = Vector((0,0,-.09))
    # Torn root flares lie flat in the mud and disappear below the street.
    roots = random.Random(54 if oak else 149)
    m.shaft((0,0,-.083),(-.024,.018,.33),r*1.74,bark,tip=r*.9,sides=8)
    for i in range(6):
        a = tau*i/6 + roots.uniform(-.16,.24)
        length = roots.uniform(1.6,3.8)*r
        base = Vector((.14*cos(a),.14*sin(a),roots.uniform(.03,.12)))
        p = Vector((length*cos(a),length*sin(a),-.025))
        m.shaft(base,p,r*roots.uniform(.35,.68),bark,tip=.022,sides=5)
    def branch(p,vector,radius,level):
        q = p + vector
        m.shaft(p,q,radius,dim(bark,u(.81,1.12)),tip=radius*.61,
                sides=5 if level>1 else 3,rough=.55,cap=not level)
        if level and vector.length>.16:
            v = vector*u(.55,.76)
            v.x+=u(-.24,.24);v.y+=u(-.26,.26);v.z+=u(-.17,.32)
            branch(q,v,radius*.67,level-1)
            if R.random()<.77:
                a = u(-1.7,1.7)
                cross = Vector((cos(a)*v.x-sin(a)*v.y,sin(a)*v.x+cos(a)*v.y,u(-.27,.53)))
                branch(q,cross*.72,radius*.45,level-1)
    for j in range(9):
        pt = cur+Vector((u(-.24,.18),u(-.12,.17),h/9))
        m.shaft(cur,pt,r,bark,tip=r*.83,sides=7,rough=.3)
        if j>=2:
            a = j*2.43 + u(-.44,.44)
            d = u(.51,1.1) if j%3 else u(.25,.47)
            branch(cur,Vector((d*cos(a),d*sin(a),u(.19,.94))),r*.72,
                   R.randint(2,4) if oak else R.randint(1,3))
        cur = pt
        r *= .83
    for _ in range(4):
        end = cur+Vector((u(-.12,.13),u(-.12,.13),u(.18,.68)))
        m.shaft(cur,end,.046,WOOD,tip=.009,sides=3)
    return m


def heap():
    m = Mesh("wreck_heap")
    for i in range(108):
        x,y = u(-1.3,1.3),u(-.55,.55)
        t = (1-abs(x)*.69)*(1-abs(y)*1.4)
        r = u(.062,.21)+.14*t
        m.chip((x,y,.06+t*u(.16,.57)),r,dim(R.choice([BRICK,STONE,IRON,CHAR]),u(.47,.93)))
    for _ in range(15):
        x = u(-.75,.75)
        m.block((x,u(-.3,.3),u(.26,.62)),(u(.44,1.64),u(.09,.18),.079),
                dim(R.choice([WOOD,CHAR]),u(.67,1.13)),rotation=(u(-.4,.5),u(-.44,.43),u(-.34,.59)))
    return m


def crater():
    m = Mesh("shell_crater")
    mud = tint("645448")
    prev = []
    wave = [u(.87,1.09) for _ in range(21)]
    for r,h,c in [(0,.012,BLACK),(.55,.024,CHAR),(1.07,.26,mud),(1.34,.14,mud),(1.69,-.034,mud)]:
        ring = []
        for j,k in enumerate(wave):
            a = j*tau/len(wave)
            ring.append((cos(a)*r*k,sin(a)*r*k,h*(u(.52,1.55) if h>.05 else 1)))
        if prev:
            for j in range(len(wave)):
                m.face([prev[j-1],ring[j-1],ring[j]],dim(c,u(.82,1.04)))
                if r>.55:
                    m.face([prev[j-1],ring[j],prev[j]],dim(c,u(.77,1.03)))
        prev = ring
    for _ in range(60):
        a,r = u(0,tau),u(.89,1.79)
        m.chip((r*cos(a),r*sin(a),max(.03,.22-.36*abs(r-1.05))),
               u(.042,.175),dim(R.choice([mud,STONE,CHAR]),u(.42,.85)))
    return m


def wire():
    m = Mesh("barbed_wire")
    rust = tint("51443f")
    for x in [-1.38,0,1.38]:
        m.shaft((x,.03,0),(x+.037,-.08,1.17),.056,rust)
        m.shaft((x,-.27,0),(x,.28,.89),.033,rust)
    for z in (.34,.72,1.04):
        for side in [-1,1]:
            start = (-1.5,0,z)
            for i in range(1,25):
                end = (i/8-1.5,side*.01*(-1)**i,z-.072*abs(sin(i*pi/12)))
                m.shaft(start,end,.013,IRON,sides=3,cap=False)
                if side==1 and i%2==1:
                    a = Vector(end)
                    d = Vector((.04,u(-.05,.05),.06))
                    m.shaft(a-d,a+d,.011,rust,sides=3,cap=False)
                start = end
    prev = None
    for i in range(111):
        a = i*tau/10
        p = (-1.5+3*i/110,.31*cos(a),.48+.315*sin(a))
        if prev:
            m.shaft(prev,p,.014,IRON,sides=3,cap=False)
        prev = p
    return m


def wall():
    m = Mesh("broken_wall")
    m.block((0,0,.62),(3.2,.49,1.24),dim(BRICK,.75),True)
    for j in range(6):
        x=(j-2.5)*.532
        m.block((x,0,.098),(.526,.536,.196),dim(STONE,.36+.07*(j%3)))
    # The damaged ends still retain patches of lime facing and corner quoin.
    for side in (-1,1):
        for j in range(4 if side<0 else 3):
            width=.41 if j%2 else .25
            m.block((side*(1.602-width*.5),0,.324+.257*j),
                    (width,.511,.25),dim(STONE,.545 if j%2 else .49))
    for i in range(12):
        x = (i-5.5)*.266
        for j in range(round(1.5+.67*abs(i-5)+u(-1,1))):
            m.block((x,0,1.29+j*.122),(.263,.476,.12),dim(BRICK,u(.45,.86)),
                    rotation=(u(-.056,.06),u(-.065,.07),u(-.044,.045)))
    return m


def metadata(path):
    """Keep existing GUIDs, including any authored Unity import overrides."""
    meta = Path(str(path)+".meta")
    if meta.exists():
        return
    if path.is_dir():
        template = ASSETS / "Resources/Maps.meta"
    elif path.suffix==".png":
        template = ASSETS / "Art/Bellfoundry/Textures/brick_albedo.png.meta"
    else:
        template = ASSETS / "Art/Bellfoundry/Models/Street/gas_lamp.fbx.meta"
    text = template.read_text(encoding="utf-8")
    text = re.sub(r"guid: [a-f0-9]{32}","guid: "+uuid.uuid4().hex,text,count=1)
    if path.suffix==".fbx":
        text = re.sub(r"  externalObjects:.*?  materials:","  externalObjects: {}\n  materials:",text,flags=re.S)
        text = text.replace("materialImportMode: 2","materialImportMode: 0")
    meta.write_text(text,encoding="utf-8")


def material():
    mat = bpy.data.materials.new("FrontMasonry")
    mat.use_nodes = True
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(ATLAS))
    tex.image.pack()
    tex.location = (-750,260)
    pbr = nodes.get("Principled BSDF")
    pbr.inputs["Roughness"].default_value = .92
    mat.node_tree.links.new(tex.outputs["Color"],pbr.inputs["Base Color"])
    return mat


def build(args):
    FRONT.mkdir(exist_ok=True,parents=True)
    metadata(FRONT.parent)
    metadata(FRONT)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    make_atlas()
    metadata(ATLAS)
    mat = material()
    models = [house(i) for i in range(4)] + [spire(),stack(),tree(True),tree(False),heap(),crater(),wire(),wall()]
    objects = [m.object(mat) for m in models]
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(GLB),export_format="GLB",export_yup=True,
                              export_animations=False,export_vertex_color="ACTIVE")
    for obj in objects:
        path = FRONT / (obj.name+".fbx")
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.fbx(filepath=str(path),use_selection=True,apply_unit_scale=True,
                                 apply_scale_options="FBX_SCALE_ALL",bake_space_transform=True,
                                 axis_forward="-Z",axis_up="Y",mesh_smooth_type="FACE",
                                 use_triangles=True,colors_type="LINEAR",bake_anim=False,path_mode="STRIP")
        metadata(path)
        print("BOUNDS",obj.name,[round(v,2) for v in obj.dimensions])

    # The portable blend is arranged as a parts catalogue. Both game formats
    # were written before moving the parts away from their individual origins.
    nodes = mat.node_tree.nodes
    mix = nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1.
    mix.location = (-390,160)
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Scorch"
    attr.location = (-750,-120)
    links = mat.node_tree.links
    links.new(nodes.get("Image Texture").outputs[0],mix.inputs[1])
    links.new(attr.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],nodes.get("Principled BSDF").inputs["Base Color"])
    for ob, xy in zip(objects,[(-11,0),(-3.7,0),(3.7,0),(11,0),(0,10),(-12,8),
                              (-13,-6),(12,-7),(-7,-6),(-2,-6),(3,-6),(7,-6)]):
        ob.location.xy = xy
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend),compress=True)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--blend",type=Path,default=Path("/tmp/FrontRuins.blend"))
    build(parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []))
