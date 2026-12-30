"""Create the shared cockpit and turret liners behind the removable displays.

Vertices are in cabin glTF metres (+Y up, -Z forward). A panel's local depth
increases into the cabin. The sight ports, hatch and bearing stay open. The
browser and Unity each batch these coloured quads into two static meshes.
"""
import json
from math import cos, sin, pi
from pathlib import Path

fixed, rotating = [], []
walls = {'Hulldriversandenginebulkhead': fixed, 'Castturretringandrevolvingplatform': rotating}

# Enamel, dark gaskets, bare edges and just two luminous paints.
WHITE, PEARL, EDGE = 'e5e2d5', 'c7cdd0', '899ba6'
SLATE, NAVY, BLACK = '476176', '22374b', '10202f'
ORANGE, CYAN, AMBER = 'e57c35', '5addff', 'ff9832'


def face(dest, color, *points):
    dest.append([color] + [round(v, 5) for p in points for v in p])


class Panel:
    """Local work plane for one vertical bay or overhead panel."""
    def __init__(self, dest, origin, horizontal, vertical, normal):
        self.mesh = dest
        self.axes = tuple(zip(origin, horizontal, vertical, normal))

    def point(self, x, y, depth):
        return tuple(o + u*x + v*y + n*depth for o, u, v, n in self.axes)

    def strip(self, paint, x, y, w, h, depth):
        face(self.mesh, paint, self.point(x-w/2, y-h/2, depth), self.point(x+w/2, y-h/2, depth),
             self.point(x+w/2, y+h/2, depth), self.point(x-w/2, y+h/2, depth))

    def plate(self, paint, x, y, w, h, depth, corner=.016, bevel=0, edge=EDGE):
        """Eight edges with clipped corners. Optional solid, sloping skirt."""
        a, b = w/2, h/2
        assert 0 < corner < min(a, b)

        def outline(r, d):
            u, v, c = a+r, b+r, corner+r*.55
            return [self.point(x+i, y+j, d) for i, j in (
                (-u+c,-v), (u-c,-v), (u,-v+c), (u,v-c),
                (u-c,v), (-u+c,v), (-u,v-c), (-u,-v+c))]

        top = outline(0, depth)
        for indices in [(0,1,2,7), (7,2,3,6), (6,3,4,5)]:
            face(self.mesh, paint, *(top[i] for i in indices))
        if bevel:
            bottom = outline(bevel, 0)
            for i in range(8):
                face(self.mesh, edge, bottom[i-1], bottom[i], top[i], top[i-1])

    def bolt(self, x, y, d):
        self.plate(SLATE, x, y, .019, .019, d, .006)
        self.strip(BLACK, x, y, .012, .0035, d+.001)

    def vent(self, x, y, d):
        self.plate(SLATE, x, y, .218, .083, d, .012)
        for i in range(7):
            u = x+(i-3)*.027
            self.strip(BLACK, u, y, .016, .06, d+.001)
            self.strip(EDGE, u+.008, y, .003, .056, d+.002)

    def lamp(self, x, y, d):
        self.plate(NAVY, x, y, .31, .052, d, .014)
        self.plate(BLACK, x, y, .265, .034, d+.002, .009)
        self.strip(CYAN, x, y, .24, .014, d+.003)
        for s in (-1, 1):
            self.strip(EDGE, x+s*.14, y, .006, .024, d+.003)


# Outer hull and the two forward workstations. Mirror everything around the
# centre divider, including the seals so they never cover the viewing ports.
for side in (-1, 1):
    p = Panel(fixed, (0,0,-2.76), (side,0,0), (0,1,0), (0,0,1))
    p.strip(NAVY, .7, .46, 1.4, .94, 0)
    p.strip(NAVY, .7, 1.2815, 1.4, .077, 0)
    p.strip(NAVY, .085, 1.0865, .17, .313, 0)
    p.strip(NAVY, 1.264, 1.0865, .272, .313, 0)

    # Sloping lips emphasize the thickness of the laminated glass.
    for y, s in [(.93,-1), (1.243,1)]:
        face(fixed, SLATE if s > 0 else EDGE, p.point(.17,y,0), p.point(1.128,y,0),
             p.point(1.151,y+.021*s,.037), p.point(.147,y+.021*s,.037))
        p.strip(BLACK, .649, y+.029*s, 1.004, .016, .037)
        p.strip(PEARL, .649, y+.042*s, 1.004, .01, .037)
    for x, s in [(.17,-1), (1.128,1)]:
        face(fixed, SLATE, p.point(x,.93,0), p.point(x,1.243,0),
             p.point(x+s*.023,1.264,.037), p.point(x+s*.023,.909,.037))
        p.strip(BLACK, x+s*.031, 1.0865, .016, .355, .037)
        p.strip(PEARL, x+s*.045, 1.0865, .012, .363, .037)

    p.plate(WHITE, 1.263, 1.083, .138, .356, .046, .024, .018)
    p.plate(NAVY, 1.263, 1.083, .07, .255, .048)
    for i in range(5):
        p.strip(BLACK, 1.263, 1.032+i*.03, .052, .019, .049)
    p.strip(AMBER, 1.263, 1.188, .043, .009, .049)
    p.plate(WHITE, .068, 1.083, .077, .352, .043, .016, .014)
    for h in (.948, 1.218):
        p.bolt(.068, h, .045)
    p.strip(SLATE, .068, 1.085, .024, .168, .045)
    p.strip(CYAN, .068, 1.085, .009, .129, .046)
    p.plate(PEARL, .651, .735, 1.236, .263, .032, .046, .024)
    p.plate(NAVY, .651, .738, 1.157, .189, .034, .033)
    p.vent(1.047, .738, .036)
    p.lamp(.65, .79, .036)
    p.plate(SLATE, .68, .31, 1.23, .44, .026, .06, .02, BLACK)

    # Recessed kick plates and removable upper access covers. Keep the side
    # rails clear of the seats, cartridges and moving central floor.
    p = Panel(fixed, (1.39*side,0,-2.76), (0,0,1), (0,1,0), (-side,0,0))
    p.strip(BLACK, 2.14, .655, 4.28, 1.33, 0)
    p.strip(SLATE, 2.13, .126, 4.26, .048, .009)
    for i in range(6):
        u = .355+i*.71
        p.plate(NAVY, u, .57, .653, .737, .021, .05, .019, SLATE)
        p.plate(SLATE, u, .616, .553, .494, .023, .041)
        p.plate(NAVY, u, .616, .525, .466, .025, .035)
        p.plate(PEARL if i in (0, 1, 4) else EDGE, u, 1.129, .652, .259, .035, .036, .023, SLATE)
        for s in (-1, 1):
            p.bolt(u+s*.272, 1.202, .037)
        if i in (0, 3, 5):
            p.vent(u, 1.116, .037)
        else:
            p.plate(NAVY, u, 1.073, .175, .063, .037, .012)
            p.strip(EDGE, u, 1.078, .131, .026, .039)
            p.strip(ORANGE, u+.036, 1.078, .043, .026, .04)
        p.strip(EDGE, u, .958, .666, .01, .015)
        if i in (1, 4):
            p.lamp(u, .791, .028)

    # Overhead consoles stop short of the turret turntable.
    p = Panel(fixed, (0,1.30,0), (side,0,0), (0,0,1), (0,-1,0))
    p.plate(PEARL, .65, -2.105, .975, 1.183, .028, .081, .027, SLATE)
    p.plate(SLATE, .65, -2.102, .797, .885, .031, .06)
    p.plate(NAVY, .65, -2.102, .761, .849, .033, .054)
    p.plate(BLACK, .65, -2.595, .593, .07, .036, .016)
    p.strip(CYAN, .65, -2.595, .495, .013, .038)
    p.vent(.65, -2.42, .035)
    for s in (-1, 1):
        p.bolt(.65+s*.408, -2.612, .031)
        p.bolt(.65+s*.408, -1.597, .031)
    p.plate(EDGE, 1.275, -2.065, .141, 1.233, .041, .03, .023, SLATE)
    p.strip(NAVY, 1.275, -2.065, .072, 1.084, .044)
    p.strip(AMBER, 1.275, -2.456, .016, .174, .045)

rear = Panel(fixed, (0,0,1.5), (1,0,0), (0,1,0), (0,0,-1))
rear.strip(BLACK, 0, .655, 2.8, 1.33, 0)
# Seal the narrow gaps around the existing hull floor without touching its
# collision, tread plates or rotating centre deck.
face(fixed, NAVY, (-1.39,-.01,-2.76), (1.39,-.01,-2.76),
     (1.39,-.01,1.5), (-1.39,-.01,1.5))
for i in range(-2, 3):
    rear.plate(NAVY, i*.55, .713, .498, 1.046, .028, .057, .022, SLATE)
    rear.strip(EDGE, i*.55, 1.169, .367, .016, .03)
    if abs(i) == 2:
        rear.vent(i*.55, 1.072, .031)

# A horizontal ring from the bearing to the rectangular hull bounds.
def arc(i, r, h, x=0, z=0):
    a = i*pi/24
    return (x+r*cos(a), h, z+r*sin(a))


def outside(i):
    a = i*pi/24
    x,z = cos(a),sin(a)
    k = 1.4/max(abs(x),abs(z))
    return (x*k, 1.30, z*k)


for z0,z1 in [(-2.78,-1.4),(1.4,1.52)]:
    face(fixed, NAVY, (-1.4,1.3,z0), (1.4,1.3,z0), (1.4,1.3,z1), (-1.4,1.3,z1))
for i in range(48):
    j = i+1
    face(fixed, SLATE, arc(i,1.303,1.3), arc(j,1.303,1.3), outside(j), outside(i))
    for h0,h1,r0,r1,color in [
            (1.29,1.34,1.303,1.34,NAVY), (1.34,1.38,1.34,1.34,EDGE),
            (1.38,1.393,1.34,1.326,BLACK), (1.393,1.772,1.326,1.34,NAVY),
            (1.772,1.787,1.34,1.32,EDGE), (1.787,1.827,1.32,1.32,BLACK),
            (1.827,1.976,1.32,1.283,SLATE), (1.976,2.06,1.283,1.283,NAVY)]:
        face(rotating, color, arc(i,r0,h0), arc(j,r0,h0), arc(j,r1,h1), arc(i,r1,h1))
    # Radial ceiling facets converge at the offset escape hatch.
    face(rotating, '546a7b' if i//4%2 else '485c71',
         arc(i,1.283,2.06), arc(j,1.283,2.06), arc(j,.438,2.06,.46,.43), arc(i,.438,2.06,.46,.43))
    for r0,r1,h0,h1,paint in [
            (.438,.421,2.06,2.032,BLACK), (.421,.365,2.032,2.032,PEARL),
            (.365,.353,2.032,2.04,EDGE), (.353,.329,2.04,2.04,NAVY)]:
        face(rotating, paint, arc(i,r0,h0,.46,.43), arc(j,r0,h0,.46,.43),
             arc(j,r1,h1,.46,.43), arc(i,r1,h1,.46,.43))
    if i%4 in (1,2):
        face(rotating, CYAN if i//4 in (1,4,7,10) else SLATE,
             arc(i,1.315,1.802), arc(j,1.315,1.802), arc(j,1.315,1.812), arc(i,1.315,1.812))


def stencil(p):
    """Two stencilled digits on the service door match the Rainbird 07 shell."""
    for x in (-.177, -.106):
        p.strip(NAVY, x, 1.636, .057, .016, .027)
        p.strip(NAVY, x+.021, 1.578, .015, .094, .027)
    p.strip(NAVY, -.198, 1.578, .015, .094, .027)
    p.strip(NAVY, -.177, 1.52, .057, .016, .027)
    p.strip(ORANGE, -.247, 1.578, .017, .132, .027)


# The turret rotates independently. Flat chord panels sit just in front of
# the curved shell. The roof lamps don't protrude into the hatch opening.
for i in range(12):
    a = i*pi/6
    c, s = cos(a), sin(a)
    p = Panel(rotating, (c*1.277,0,s*1.277), (-s,0,c), (0,1,0), (-c,0,-s))
    p.plate(WHITE if i%3 else PEARL, 0, 1.58, .618, .308, .022, .045, .025, EDGE)
    for u in (-.249,.249):
        p.bolt(u, 1.69, .024)
    p.plate(SLATE, 0, 1.864, .603, .083, .011, .015, .01, NAVY)
    if i in (1,4,7,10):
        p.vent(.115, 1.565, .024)
        p.strip(ORANGE, -.252, 1.565, .019, .098, .024)
        p.strip(EDGE, -.214, 1.565, .012, .098, .024)
    elif i in (2,8):
        stencil(p)
        p.plate(NAVY, .149, 1.567, .157, .065, .024, .013)
        p.strip(EDGE, .149, 1.567, .112, .023, .026)
        p.strip(ORANGE, .179, 1.567, .038, .023, .028)
    else:
        p.plate(NAVY, 0, 1.506, .186, .06, .024, .014)
        p.strip(EDGE, 0, 1.506, .145, .022, .026)
        p.strip(AMBER, .041, 1.506, .031, .008, .028)
    if i in (0,3,6,9):
        p.lamp(0, 1.864, .013)

roof = Panel(rotating, (0,2.06,0), (1,0,0), (0,0,1), (0,-1,0))
for x, z in [(-.578,.502), (.017,-.729)]:
    roof.plate(PEARL, x, z, .487, .19, .034, .043, .026, NAVY)
    roof.plate(SLATE, x, z, .401, .118, .036, .026)
    roof.lamp(x, z, .038)

path = Path(__file__).with_name('liner.json')
path.write_text(json.dumps(walls,separators=(',', ':')).replace('],[', '],\n[')+'\n', encoding='utf-8')
