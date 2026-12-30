"""Create the two interior liners behind the removable display panels.

Vertices are in the cabin's glTF space, with one sRGB hex paint per quad.
This leaves the sight slits, hatch and passage through the turret bearing open.
"""
import json
from math import cos, sin, pi
from pathlib import Path

fixed, rotating = [], []
walls = {'Hulldriversandenginebulkhead': fixed, 'Castturretringandrevolvingplatform': rotating}


def face(dest, color, *points):
    dest.append([color] + [round(v, 5) for p in points for v in p])


def wall(dest, color, a, b, low, high):
    x, z = a
    u, w = b
    face(dest, color, (x, low, z), (x, high, z), (u, high, w), (u, low, w))


def arc(i, r, h, x=0, z=0):
    a = i*pi/24
    return (x+r*cos(a), h, z+r*sin(a))


for side in (-1, 1):
    x = 1.39*side
    for j in range(8):
        z = -2.76 + .535*j
        wall(fixed, '455666' if j % 2 else '4d6071', (x,z), (x,z+.536), .16, 1.32)
        wall(fixed, '202e3f', (.998*x,z), (.998*x,z+.02), .28, 1.32)
        wall(fixed, '98acb5', (.995*x,z+.02), (.995*x,z+.033), .39, 1.18)
    wall(fixed, '1c2c38', (x,-2.76), (.975*side,-2.76), 1, 1.24)
    wall(fixed, '1c2c38', (0,-2.76), (.32*side,-2.76), 1, 1.24)
    for h in (1.01, 1.17):
        wall(fixed, 'a1b8ba', (.28*side,-2.75), (1.02*side,-2.75), h, h+.023)
wall(fixed, '3c4e5c', (-1.4,-2.76), (1.4,-2.76), -.01, 1.02)
wall(fixed, '293e4e', (-1.4,-2.76), (1.4,-2.76), 1.18, 1.32)
wall(fixed, '374855', (-1.4,1.5), (1.4,1.5), -.01, 1.32)

# A horizontal ring from the turntable to the rectangular hull bounds.
def outside(i):
    a = i*pi/24
    x,z = cos(a),sin(a)
    k = 1.4/max(abs(x),abs(z))
    return (x*k, 1.30, z*k)


for z0,z1 in [(-2.78,-1.4),(1.4,1.52)]:
    face(fixed, '36485b', (-1.4,1.3,z0), (1.4,1.3,z0), (1.4,1.3,z1), (-1.4,1.3,z1))
for i in range(48):
    j = i+1
    face(fixed, '344658', arc(i,1.303,1.3), arc(j,1.303,1.3), outside(j), outside(i))
    for h0,h1,r0,r1,color in [
            (1.29,1.34,1.303,1.34,'20303c'), (1.34,1.39,1.34,1.34,'749099'),
            (1.39,1.775,1.34,1.34,('596c7b' if i//3%2 else '536473')),
            (1.775,1.804,1.34,1.34,'1a2d42'), (1.804,1.825,1.34,1.34,'3a7182'),
            (1.825,1.976,1.34,1.283,'3b4b5b'), (1.976,2.06,1.283,1.283,'243748')]:
        face(rotating, color, arc(i,r0,h0), arc(j,r0,h0), arc(j,r1,h1), arc(i,r1,h1))
    face(rotating, '344454' if i//6%2 else '394b5c', arc(i,1.283,2.06), arc(j,1.283,2.06),
         arc(j,.329,2.06,.46,.43), arc(i,.329,2.06,.46,.43))
    if i%3==0:
        face(rotating, '263848', arc(i,1.337,1.39), arc(i+.09,1.337,1.39),
             arc(i+.09,1.337,1.775), arc(i,1.337,1.775))

path = Path(__file__).with_name('liner.json')
path.write_text(json.dumps(walls,separators=(',', ':')).replace('],[', '],\n[')+'\n', encoding='utf-8')
