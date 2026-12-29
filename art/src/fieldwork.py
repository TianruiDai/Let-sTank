"""Painted mechanical details for the coastal depot. Author on existing pivots
so the player can still destroy each object or disable individual joints.
"""
from math import pi, cos, sin, atan2, hypot, tau
from tooling import X,Y,Z,pin,brass,cream,steel,leather,dark

ochre='a8713b'
light='f8c276'
sage='797a46'
umber='70452c'
copper='e19551'
sky='88d6cf'
blue='24677b'
red='bd482a'
chalk='f8e2b8'


def armour(d):
    body=d['Axis_tank_body']
    nose=d['Axis_tank_armor']
    turret=d['Axis_tank_turret']
    # The thin inner guide sits just inside the moving shoes. The entire
    # return run stays open so a thrown track can still sag over a wheel.
    track=[(-2.447,.992),(-2.738,.831),(-2.82,.528),(-2.691,.282),
           (-2.047,.097),(2.047,.097),(2.691,.282),(2.82,.528),
           (2.738,.831),(2.447,.992)]
    for s in [-1,1]:
        side=d['Axis_tank_left' if s<0 else 'Axis_tank_right']
        for (z,y),(zz,yy) in zip(track,track[1:]):
            side.box('4e4336',s*1.23,(y+yy)/2,(z+zz)/2,.391,.074,
                     hypot(zz-z,yy-y)+.019,rx=-atan2(yy-y,zz-z))
        for z in (-2.4,2.4):
            side.rim('b8834b',(1.452*s,.578,z),X,.302,.014,16,4)
            pin(side,(1.479*s,.578,z),(s,0,0),.103,.024,umber)
            pin(side,(1.5*s,.578,z),(s,0,0),.066,.031,light)
        for j in range(4):
            z=(j-1.5)*1.037
            side.box('82603f',s*1.455,.668,z,.037,.079,.516,.015)
            for k in (-1,1):
                side.tube('bb8448',(s*1.45,.672,z+k*.266),(s*1.45,.603,z+k*.1),.021,6)
                pin(side,(1.476*s,.323,z+k*.258),(s,0,0),.039,.021,umber)
        # Bent lamp guards and tow shackles support a strong front silhouette.
        x=s*1.229
        body.rim('765638',(x,1.375,2.43),Z,.133,.014,14,4)
        body.strap('826447',[(x-.178,1.19,2.431),(x-.178,1.491,2.463),
                    (x-.122,1.58,2.423),(x+.122,1.58,2.423),
                    (x+.178,1.491,2.463),(x+.178,1.19,2.431)],.017,6)
        nose.rim('654a33',(.78*s,.946,2.808),X,.105,.029,12,5)
        nose.box('835b3e',.784*s,1.104,2.775,.158,.096,.097,.02)
        for y in [1.264,1.416]:
            body.box('b48d5a',s*1.455,y,1.438,.011,.039,.434)
        # Rim light and dark seams separate the turret from the lower hull.
        turret.strap('654632',[(.596*s,.055,1.19),(.993*s,.055,.796),
                     (.993*s,.055,-.722),(.677*s,.055,-1.069)],.021,6)
        turret.tube('855b3e',(.55*s,.63,.893),(.807*s,.616,.679),.034,7)
        turret.tube('d59f60',(.594*s,.644,.856),(.757*s,.636,.722),.021,7)
        for z in [.28,.634]:
            pin(turret,(s*.952,.172,z),(s,0,0),.029,.029,'6a513a')
    # Soft folds on the rolled tarp around the cupola.
    turret.tube('5e653f',(-.661,.729,-.857),(.655,.729,-.857),.11,12)
    for s in [-1,1]:
        turret.tube('664026',(.389*s,.729,-.857),(.479*s,.729,-.857),.117,12)
        turret.box('efbb66',s*.431,.761,-.963,.106,.064,.028,.011)
        turret.rim('aa9d61',(s*.663,.729,-.857),X,.06,.013,11,4)
    turret.strap(umber,[(-.394,.896,-.405),(-.394,1.002,-.405),
                      (-.143,1.002,-.405),(-.143,.896,-.405)],.021)
    turret.rim('8b633e',(.469,.727,.051),Y,.177,.012,14,4)
    pin(turret,(.469,.719,.051),Y,.065,.035,'9d6c43')
    p=d['Axis_tank_mantlet']
    p.rim(umber,(0,0,.194),Z,.248,.017,16,5)
    for s in [-1,1]:
        pin(p,(s*.362,-.107,.204),Z,.041,.026,'9c6a3d')
    p=d['Axis_tank_barrel']
    for j in range(3):
        z=2.73+j*.098
        p.tube('fae6b1',(0,0,z),(0,0,z+.041),.099,12)


def aircraft(d):
    p=d['Axis_plane_body']
    for s in [-1,1]:
        # Wing-tip recognition bands, following the dihedral. Avoid the
        # central marking or any change to the aeroplane's collision size.
        for x,w,col in [(4.257,.055,'603e24'),(4.386,.208,'f1a634'),(4.524,.055,'603e24')]:
            p.box(col,s*x,1.297+.054*x,1.054,w,.018,1.204,rz=.054*s)
        p.tube('5a6246',(s*4.312,1.466,1.627),(s*4.312,1.466,2.188),.015,6)
        p.tube('bf6a29',(s*4.312,1.466,2.096),(s*4.312,1.466,2.254),.019,6)
        p.gem('5b5940',(s*1.035,1.325,1.188),(.214,.092,.492),10,4)
        for i in range(6):
            z=2.201+i*.174
            x=(.513-i*.008)*s
            y=1.456+.162*z
            p.tube('654536',(x,y,z),(x+.102*s,y-.029,z-.05),.072,7,.059)
            p.tube('302926',(x+.102*s,y-.029,z-.05),(x+.118*s,y-.029,z-.057),.039,7)
        # Relief for the cowling and a radiator with shadows painted into its mouth.
        p.box('915524',s*.445,1.878,3.462,.064,.167,.298,.032,rx=-.162)
        for j in range(3):
            p.box('5e3f28',s*.479,1.868+j*.015,3.382+.083*j,.016,.123,.034,rx=-.19)
        p.box('554b34',s*.483,1.772,1.962,.094,.171,.243,.048,rx=-.162)
        p.box('cab169',s*.507,1.772,1.964,.096,.12,.208,.047,rx=-.162)
        p.tube(umber,(s*.508,1.798,1.968),(s*.5,1.845,2.141),.061,8)
        # Struts and outer wheel details belong to the retracting gear.
        g=d['Axis_plane_gear']
        g.rim('9b7a52',(s*1.285,.342,1.72),X,.154,.016,14,5)
        g.tube('81432d',(s*.864,.879,1.494),(s*.959,.709,1.562),.075,8)
        for j in range(4):
            a=tau*j/4
            pin(g,(s*1.286,.342+.104*cos(a),1.72+.104*sin(a)),(s,0,0),.017,.025,light)
    p.tube(ochre,(0,1.388,2.316),(0,1.46,2.747),.174,12,.152)
    p.tube('373326',(0,1.46,2.749),(0,1.464,2.767),.121,12)
    for i in [-1,0,1]:
        p.box('807353',i*.061,1.466,2.777,.016,.18,.01,rx=-.162)


def patrol(d):
    for role in ['rifle','sniper','gunner']:
        base='Axis_'+role+'_'
        body=d[base+'body']
        head=d[base+'head']
        tone={'rifle':'ce592c','sniper':'778149','gunner':'608290'}[role]
        for s in [-1,1]:
            # Folded cuff, kneecap and toe guard follow their parent pivots.
            key=base+('left' if s<0 else 'right')
            boot=d[key+'Boot']
            boot.box('473125',.018*s,-.215,.237,.127,.029,.047,.011,ry=.138*s)
            boot.box('693827',s*.099,-.079,0,.024,.066,.122,.014)
            pin(boot,(s*.107,-.077,.03),(s,0,0),.018,.008,light)
            d[key].box('7b6740',.019*s,-.208,.148+(.047 if s<0 else -.059),.158,.095,.042,.017)
            if role!='sniper':
                # Two-tone diagonal field stripes on the helmet.
                for i in [-1,1]:
                    head.box('c99960',s*.335,.379,-.08+i*.043,.026,.055,.023,rx=.27)
            # The upper roll and hanging flap are one part with the coat.
            body.box('463223',s*.131,.807,-.396,.036,.124,.051,.009)
            body.box(tone,s*.134,.722,-.288,.068,.087,.038,.01)
        if role!='sniper':
            for j in [-1,1]:
                head.tube('896239',(j*.155,.476,-.304),(j*.113,.616,-.186),.015,6)
        body.box('ae8255',0,.957,-.418,.163,.109,.014,.014)
        body.box('e2c68c',0,.957,-.427,.134,.081,.009,.012)
        body.box(tone,0,.957,-.435,.086,.023,.01,rz=-.409)
        # Arm patch in the squad colour on the outside of the uniform.
        if role=='rifle':
            body.box('976336',-.362,1.007,.008,.029,.117,.124,.008)
            body.box(tone,-.379,1.007,.008,.016,.085,.099)
            for k in [-1,1]:body.box(cream,-.391,.995,k*.019,.009,.016,.049,rx=k*.481)
        if role=='gunner':
            head.strap('474c41',[(.365,.205,.051),(.383,.091,.244),(.259,.056,.301)],.012,6)
            head.box('383833',.237,.056,.297,.082,.051,.044,.011,ry=.342)
        if role=='sniper':
            for j in [-1,1]:
                head.tube('6a7043',(.247*j,.448,-.18),(.241*j,.648,-.162),.018,6)
                for k in range(2):
                    head.gem('918751' if k else '7b7c3a',(.245*j,.6-.06*k,-.179+.052*k),(.048,.063,.019),6,3)


def detailing(key,d):
    if key=='opposition':
        armour(d)
        aircraft(d)
        patrol(d)
    else:
        settlement(d)

def agave(p,x,y,z,k):
    # Contrasting faceted leaves rise from a five-band clay planter.
    p.tube('954126',(x,y,z),(x,y+.39*k,z),.132*k,10,.215*k)
    for h,r,col in [(.13,.172,'b56035'),(.235,.192,'ffb766'),(.33,.213,'186879'),(.382,.232,'ce7443')]:
        p.tube(col,(x,y+h*k,z),(x,y+(h+.044)*k,z),r*k,10)
    p.tube('613618',(x,y+.417*k,z),(x,y+.428*k,z),.183*k,10)
    for i in range(11):
        a=tau*i/11
        h=k*(.79+.19*cos(3*a))
        r=k*(.178+.127*sin(a*4))
        u,v=cos(a),sin(a)
        points=[(x+u*.053*k,y+.409*k,z+v*.053*k),
                (x+r*u*.61+v*.065*k,y+h*.73,z+r*v*.61-u*.065*k),
                (x+r*u*.37,y+h*.7,z+r*v*.37),
                (x+r*u*.61-v*.065*k,y+h*.73,z+r*v*.61+u*.065*k),
                (x+u*r,y+h,z+v*r)]
        p.solid(['4d7940','689043','89a74e','a0a644'][i%4],points,
                [(0,1,2),(0,2,3),(2,1,4),(3,2,4),(0,3,1),(1,3,4)])


def settlement(d):
    p=d['house']
    # Turquoise ceramic tile frieze along the roof. Stylised ochre diamonds
    # are readable across the main street without adding any external maps.
    for s in [-1,1]:
        p.box('236981',0,3.745,2.292*s,5.412,.117,.023)
        p.box('26828a',2.913*s,3.745,0,.024,.117,4.079)
        for j in range(-7,8):
            p.box('f9db89',j*.348,3.744,s*2.314,.074,.074,.018,rz=.785)
            if abs(j)<6:
                p.box('f9df9d',2.927*s,3.744,j*.334,.017,.074,.074,rx=.785)
        # Rubbed plaster exposes the thicker bricks on the corners.
        for k in [-1,1]:
            for j,w in enumerate([.31,.212,.268,.391]):
                p.box(['d5905d','e3af73','f1c381'][j%3],s*(2.923-w/2),.766+.18*j,k*2.294,w,.165,.046)
                p.box(['d5905d','e3af73','f1c381'][j%3],s*2.922,.766+.18*j,k*(2.3-w/2),.047,.165,w)
        x=s*.888
        for j in range(6):
            p.box('185974',x,.358+j*.226,2.468,.127,.152,.018)
            p.box(sky,x,.358+j*.226,2.484,.073,.073,.021,rz=pi/4)
        # Shade on the underside of the sill and the awning runner.
        p.box('c3834a',s*1.84,1.069,2.369,.931,.066,.191)
        p.box('85372a',s*1.84,2.376,2.929,1.471,.028,.047)
        p.box('bf754c',s*1.84,2.779,2.34,1.581,.089,.114)
        p.box('235977',s*.317,1.399,2.433,.409,.036,.032,.004)
        # A narrow wrought-iron trellis over each ground floor window.
        for j in [-1,0,1]:
            p.box('443c33',s*1.84+j*.249,1.47,2.49,.026,.538,.027)
            p.tube('997343',(s*1.84+j*.249,1.724,2.49),(s*1.84+j*.249,1.823,2.49),.041,5,.004)
        for j in [1.365,1.642]:p.box('443c33',s*1.84,j,2.493,.895,.028,.027)
    agave(p,-1.376,.012,2.558,1.02)
    agave(p,1.337,.012,2.56,.819)
    # Hanging copper-and-turquoise ornament over the threshold.
    p.box(blue,0,2.989,2.368,.325,.325,.17,.018,rz=pi/4)
    p.rim('ecb063',(0,2.986,2.46),Z,.143,.021,12,4)
    for i in range(4):
        a=pi*i/2
        p.box('ffd881',.077*cos(a),2.986+.077*sin(a),2.465,.058,.058,.013,rz=pi/4)
    pin(p,(0,2.989,2.462),Z,.036,.018,sky)
    p=d['crate']
    # Shipping tag tied with hemp, secured by a brass eyelet.
    p.box('885128',.258,.353,.59,.288,.203,.042,.008,rz=-.095)
    p.box('ebcd8b',.258,.353,.618,.259,.178,.018,.012,rz=-.095)
    p.box('a03a20',.311,.363,.63,.072,.071,.01,rz=.679)
    for i in range(3):
        p.box('694022',.197,.322+i*.036,.629,.086,.012,.009,rz=-.095)
    pin(p,(.252,.418,.63),Z,.019,.014,umber)
    p.strap('89613a',[(.252,.418,.645),(.353,.53,.628),(.486,.611,.616)],.009,5)
    for s in [-1,1]:
        # Chamfered metal corners and tapered sapwood streaks.
        p.box('554438',s*.498,.978,.601,.069,.151,.021,.014)
        p.box('554438',s*.498,.195,.601,.069,.142,.021,.014)
        for j in range(3):
            p.box('895022',s*.322,1.18,-.312+.292*j,.039,.019,.108,ry=.28)
        for y,z in [(.844,.12),(.37,-.065),(.99,-.297)]:
            p.box('884629',.569*s,y,z,.013,.019,.182,rx=.04)
        p.box('4c4437',s*.554,1.17,0,.079,.063,.585)
    p=d['drum']
    # Worn fuel drums retain the flame placard, with a riveted rolled lip,
    # two scuffed shipping stripes and a retaining chain running to the cap.
    for y in [.064,1.052]:
        p.rim('665143',(0,y,0),Y,.378,.012,24,4)
    for i in range(4):
        a=(i+.5)*pi/2
        x,z=sin(a),cos(a)
        for height,width,col in [(.48,.081,'c0542e'),(.699,.136,'a03823'),(.233,.116,'8d3a22')]:
            p.box(col,x*.375,height,z*.375,width,.022,.012,ry=a)
        for j in [-1,0,1]:
            aa=a+j*.169
            for y in [.269,.851]:
                p.box('6a3522',sin(aa)*.38,y,cos(aa)*.38,.027,.065,.014,rx=.013,ry=aa,rz=-.354)
    p.strap('624333',[(-.179,1.132,.157),(-.213,1.131,.245),(-.243,1.112,.281)],.009)
    # The embossed serial strip on top stays below the two raised caps.
    p.box('872816',.079,1.116,.127,.198,.011,.084,ry=-.37)
    for i in range(5):
        p.box('e99350',.028+i*.024,1.126,.109+i*.009,.012,.01,.047,ry=-.37)
    p=d['tower']
    # Battered field telescope and pennant give the tower a distant silhouette.
    p.tube(dark,(-.728,4.671,.962),(-.728,5.954,.962),.031,7)
    p.tube('605237',(-.728,5.913,.753),(-.728,6.041,1.542),.074,10,.122)
    p.tube('c18d54',(-.728,6.036,1.513),(-.728,6.05,1.586),.133,12)
    p.tube(blue,(-.728,6.052,1.583),(-.728,6.054,1.598),.102,12)
    p.tube('4e4534',(-1.241,6.352,.907),(-1.241,8.24,.907),.028,6)
    p.solid('c3502b',[(-1.237,8.163,.907),(-1.237,7.688,.907),(-.67,8.009,1.039),(-.152,7.902,.911),(-.663,7.777,1.042)],
            [(0,1,2),(1,4,2),(2,4,3),(0,2,1),(1,2,4),(2,3,4)])
    p=d['tent']
    for s in [-1,1]:
        # Olive drab fly with stout guy patches, folded side flaps and loose ties.
        for z in [-1.489,-.481,.481,1.489]:
            p.box('756536',1.102*s,2.034,z,2.607,.031,.048,rz=-s*.522)
        for z in [-1.69,0,1.69]:
            p.box('785b31',2.109*s,1.332,z,.142,.112,.202)
            pin(p,(2.16*s,1.332,z),(s,0,0),.035,.034,steel)
        p.strap('573f26',[(s*.844,.475,1.949),(s*.483,.321,2.005),(s*.085,.411,2.023)],.014)
    p=d['cache']
    # Crossed webbing holds the top layer of the ammunition locker.
    for s in [-1,1]:
        p.box('643827',-.395,.958,.365*s,1.11,.028,.075,ry=.39*s)
        p.box('f5b559',-.487,.977,s*.326,.158,.025,.124,ry=.39*s)
    p=d['wall']
    for x,y in [(-.67,.934),(.958,1.246)]:
        p.strap('a56a3c',[(x,y,.251),(x+.097,y-.08,.252),(x+.201,y-.104,.252)],.01,4)
    p=d['sandbags']
    for x in [-.776,.019,.822]:
        p.box('9d7746',x,.997,0,.061,.029,.46)
        p.box('a79050',x,.914,.286,.048,.174,.04)
