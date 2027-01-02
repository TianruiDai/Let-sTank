"""Render the coop plan from the workbench data to SVG (one metre = 7.5 px)."""
from pathlib import Path
import json
import sys
from xml.sax.saxutils import escape

data=json.loads((Path(__file__).resolve().parents[2]/'Unity/Assets/LetsTank/Resources/Maps/bellfoundry-front.json').read_text(encoding='utf-8'))
out=[]
put=out.append
white,dim,gold,mint,red,ink='#eae7da','#bcbdb5','#e1b776','#a7bbae','#e47e63','#121513'
def rect(x,y,w,h,fill,r=0,stroke='none'):
    put(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}"/>')
def label(x,y,value,size,c=white,weight=400,a='start',font='Noto Sans CJK SC'):
    put(f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" text-anchor="{a}" fill="{c}">{escape(str(value))}</text>')
def line(x,y,u,v,color='#4b514a',w=1):
    put(f'<line x1="{x}" x2="{u}" y1="{y}" y2="{v}" stroke-width="{w}" stroke="{color}"/>')
def circle(x,y,r,fill,c='none',w=1):
    put(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{c}" stroke-width="{w}"/>')
def point(x,z):
    return 500+x*7.5,740+z*7.5
def route(road,color,w,dash='none'):
    points=' '.join('%g,%g'%point(q['x'],q['z']) for q in road['points'])
    put(f'<polyline fill="none" points="{points}" stroke="{color}" stroke-width="{w}" stroke-dasharray="{dash}" stroke-linejoin="round" stroke-linecap="round"/>')
put('<svg xmlns="http://www.w3.org/2000/svg" width="1740" height="1180" viewBox="0 0 1740 1180">')
rect(0,0,1740,1180,ink)
label(62,69,"LET'S TANK",37,white,800,'start','DejaVu Sans')
label(337,67,'／    国王大道     ·     四人车组作战图',26,dim,500)
label(1680,66,'BELLFOUNDRY    /    FRONTLINE     03',21,gold,700,'end','DejaVu Sans Mono')
line(60,104,1680,104)
rect(60,141,883,952,'#1c201e',16,'#474b44')
for x in range(-55,56,5):
    u=point(x,0)[0];line(u,152,u,1081,'#343834' if x%20==0 else '#282c2a')
for z in range(-76,45,5):
    v=point(0,z)[1];line(74,v,929,v,'#343834' if (z+76)%20==0 else '#282c2a')
for r in data['roads']:route(r,'#61645d',7.5*r['width']+2.5)
for r in data['roads']:route(r,'#363a36',7.5*r['width'])
size={'house':(6,5),'tower':(3,3),'wall':(3.2,.5),'truck':(2.35,5.6),'sandbags':(3.2,.7),'crate':(1.2,1.2),'gate':(6,.28)}
for o in data['sites']:
    k=o['kind']
    if k not in size: continue
    x,y=point(o['x'],o['z']);w,h=size[k];w*=7.5;h*=7.5
    put(f'<g transform="translate({x} {y}) rotate({-o["angle"]})">')
    if k in ('tower','house'):
        rect(-w/2+2,-h/2+4,w,h,'#10120f',1)
        rect(-w/2,-h/2,w,h,'#69685d' if k=='house' else '#999588',1,'#867f6c')
        line(-w/2+2,-h/2+1,w/2-2,-h/2+1,'#a39d8f',2)
    else:rect(-w/2,-h/2,w,h,red if k=='gate' else '#969086',1)
    put('</g>')
for i,c,w,d in [(0,gold,4,'11 8'),(1,'#a8bad0',3,'7 8'),(2,gold,3,'7 8'),(4,gold,4,'7 6'),(3,mint,5,'none')]:
    route(data['roads'][i],c,w,d)
x,y=point(13.5,-24)
circle(x,y,17,ink,red,2)
for a in [-1,1]:line(x-7,y+7*a,x+7,y-7*a,red,4)
x,y=point(data['goalX'],data['goalZ'])
circle(x,y,data['goalRadius']*7.5,'#354544',gold,3)
circle(x,y,11,gold)
x,y=point(data['spawnX'],data['spawnZ'])
circle(x,y,23,ink,mint,3)
put(f'<path fill="{mint}" d="M{x},{y-14}l11,24 -11,-5 -11,5z"/>')
for name,x,z in [('A',-10.6,-13),('B',29.5,-23.5)]:
    u,v=point(x,z);circle(u,v,26,ink,gold,3);label(u,v+10,name,30,gold,800,'middle')
for name,x,z,col in [('海关',25,-68,gold),('铸钟厂',-1,-45,white),('后街',-42,-14,white),('钟楼巷',-10.6,-6.3,mint),('锅炉房',31,-16,white),('电车总站',-14,30,white),('正街',3,8,white)]:
    u,v=point(x,z);w=25*len(name)+20;rect(u-w/2,v-19,w,38,ink,4);label(u,v+8,name,23,col,700,'middle')
label(112,199,'N',24,mint,700,'middle')
put(f'<path fill="{mint}" d="M112 212l-12 32 12-6 12 6z"/>')
line(715,1036,865,1036,dim,3)
for x in [715,790,865]:line(x,1030,x,1042,dim,3)
label(790,1020,'20 m',20,dim,500,'middle')
label(1004,186,'双闸前线',53,white,800)
label(1006,233,'两站任选先后。通电后，坦克驶入海关金圈。',25,dim)
for i,(id,name,seconds,a,b) in enumerate([
    ('A','钟楼巷','4 秒','在东口或西口停车，留出车侧下车空间。','步兵穿过蓝色窄巷，车组守住步兵的退路。'),
    ('B','锅炉房','6 秒','主炮打穿红叉处的砖墙，从横巷抄近路。','如果要保留炮弹，绕铸钟厂从北面切入。')]):
    top=300+i*182
    circle(1030,top,23,ink,gold,2);label(1030,top+9,id,27,gold,700,'middle')
    label(1073,top+10,name,31,white,700);label(1653,top+9,seconds,25,gold,700,'end')
    label(1007,top+60,a,24,dim);label(1007,top+99,b,24,dim)
line(1006,622,1661,622)
label(1006,680,'四人送电分工',32,white,700)
for n,(role,action) in enumerate([
    ('驾驶员','距电站 22 米内停车，车头朝向来敌。'),
    ('主炮手','破墙或压制敌坦克，送电时留在炮位。'),
    ('机枪手','封住巷口，盯住步兵回车的路线。'),
    ('步　兵','下车站进灯圈，通电后从车侧返回。')]):
    y=739+n*54
    label(1007,y,role,23,mint,700);label(1146,y,action,23,white)
rect(1005,962,667,124,'#292c27',10)
label(1031,1009,'中途离岗或驶离，当前进度会逐渐回落。',23,gold,600)
label(1031,1052,'已通电的站点会保留，重开或复原场景会重置。',22,dim)
label(62,1145,'敌军    4 辆坦克   /   10 名机枪手   /   4 名狙击手   /   14 名步枪手',20,dim)
label(1675,1145,'M   查看地图　　 V   寻找舱盖　　 E   进出车辆',20,dim,500,'end')
put('</svg>')
Path(sys.argv[1]).write_text('\n'.join(out),encoding='utf-8')
