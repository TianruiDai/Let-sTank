"""Author mechanical detailing in Blender. Coordinate inputs follow play space."""
from math import pi,cos,sin,tau,atan2
from mathutils import Matrix,Vector
import numpy as np
from random import Random
dark='24292a';green='697f44';olive='455836';gold='db9e50';brass='ffc16a';sand='ddaf66';steel='75786a';cream='ffedca';leather='77412c'
X=(1,0,0);Y=(0,1,0);Z=(0,0,1)
def translation(x=0,y=0,z=0):return Matrix.Translation((x,y,z))
def pin(p,at,axis,r=.018,h=.014,c=steel):
    p.tube(c,at,Vector(at)+Vector(axis)*h,r,6)
def bolts(p,x,y,z,radius,r,count,c=steel):
    for j in range(count):pin(p,(x+radius*cos(tau*j/count),y+radius*sin(tau*j/count),z),Z,r,r*.65,c)
def segmentText(p,text,x,y,z,w,h,col,side=1):
    # Raised seven-segment stencil plates, readable even at low resolution.
    digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
    for j,ch in enumerate(text):
        a=z-side*w*1.48*(j-.5*(len(text)-1))
        for k,(du,dv) in enumerate([(0,1),(1,.5),(1,-.5),(0,-1),(-1,-.5),(-1,.5),(0,0)]):
            if 'abcdefg'[k] not in digits[int(ch)]:continue
            u,v=du*.5*w,dv*.5*h
            p.box(col,x,y+v,a-u*side,.009,h*.088 if not du else h*.42,w*.91 if not du else w*.19)
def tracks(d,mat,parents,Part):
    main=d['Hull']
    faces=np.concatenate(main.V);colors=np.concatenate(main.C)
    mid=faces.mean(axis=1)
    # Welded lower hull stays on the chassis. Wheel trucks and return rollers
    # on each side are separate logical modules, including their own fasteners.
    truck=(np.abs(mid[:,0])>.91)&(mid[:,1]<1.134)
    main.V=[faces[~truck]];main.C=[colors[~truck]]
    for s in [-1,1]:
        name='Suspension'+('R' if s>0 else 'L')
        part=d[name]=Part(name);parents[name]='Hull'
        mask=truck&(mid[:,0]*s>0)
        part.tris(faces[mask],colors[mask])
        for a in [-1.36,0,1.36]:
            for dz in [-.346,.346]:
                z=a+dz
                part.rim('96a264',(s*1.345,.361,z),X,.219,.013,18,4)
                for j in range(6):
                    b=j*tau/6
                    pin(part,(s*1.352,.361+.133*cos(b),z+.133*sin(b)),(s,0,0),.017,.023,'c1af7c')
                pin(part,(s*1.411,.361,z),(s,0,0),.045,.022,'af9156')
            for j in range(4):
                part.box('899459',s*1.425,.613+j*.044,a,.023,.017,.156)
            for j in [-1,1]:
                part.tube(olive,(s*1.385,.86,a+.227*j),(s*1.385,.545,a+.108*j),.029,6)
        for z in [-2.26,2.26]:
            for i in range(12):
                a=tau*i/12
                part.box(olive,1.314*s,.777+.309*cos(a),z+.309*sin(a),.096,.048,.069,rx=a)
            pin(part,(s*1.433,.777,z),(s,0,0),.075,.025,'596046')
    link=d['Link']=Part('Link');parents['Link']='Hull'
    link.box('454849',0,0,0,.45,.086,.124,.013)
    for s in [-1,1]:
        link.box('827762',s*.194,.004,0,.047,.104,.132,.006)
        # Chevron shoe, raised grouser, and a short, visible connecting pin.
        link.box('343839',s*.078,.044,.006,.173,.023,.067,ry=s*.354)
        link.box('666354',s*.078,.057,.006,.17,.008,.023,ry=s*.354)
        link.box('a8946f',s*.222,.005,.015,.012,.041,.047)
    # Links use the same pitch and centre line as the gameplay breakaway belt.
    mat['Link']=translation(-1.115,1.10,0)
def chassis(p):
    # Glacis seams, guards around the running lamps, blackout lens and tow shackles.
    for side in [-1,1]:
        s=side
        x=.98*s
        p.strap(olive,[(x-.156,1.33,-2.61),(x-.148,1.573,-2.632),(x-.098,1.647,-2.545),(x+.108,1.647,-2.545),(x+.15,1.569,-2.632),(x+.157,1.33,-2.61)],.017)
        p.rim('a29964',(x,1.425,-2.615),Z,.101,.009,16,5)
        p.tube('fff2ba',(x,1.43,-2.615),(x,1.43,-2.626),.079,14,.069)
        p.strap(olive,[(s*.737,1.702,-1.837),(s*.79,1.952,-1.852),(s*.58,1.952,-1.852),(s*.56,1.702,-1.837)],.018)
        p.box('92a55d',s*.625,1.81,-1.354,.269,.057,.082,.013)
        p.tube('c9aa6d',(s*.41,1.746,-1.526),(s*.41,1.823,-1.526),.031,7)
        p.rim('473a2e',(.775*s,.621,-2.89),X,.111,.028,14,6)
        for j in range(8):
            p.box('576939',1.44*s,1.168,-2.53+j*.72,.024,.064,.101)
            pin(p,(1.454*s,1.169,-2.53+j*.72),(s,0,0),.015,.012,'b2ab84')
        p.box(olive,1.258*s,1.49,1.973,.159,.404,.78,.042)
        p.box(green,1.337*s,1.485,1.973,.037,.326,.717,.012)
        for k in [-1,1]:
            p.box(leather,1.36*s,1.48,1.974+k*.219,.028,.4,.054)
            p.box(gold,1.378*s,1.48,1.974+k*.219,.014,.081,.068)
        # Shovel and pick strapped to the sponson.
        p.tube('a66b38',(s*1.261,1.487,-1.844),(s*1.261,1.487,-.314),.035,10)
        p.box(steel,s*1.282,1.488,-1.773,.355,.24,.065,.059,ry=s*pi*.5)
        p.tube('5d5b4d',(s*1.304,1.487,-1.809),(s*1.304,1.487,-1.532),.042,8,.036)
        p.strap(steel,[(s*1.261,1.487,-.315),(s*1.261,1.566,-.234),(s*1.261,1.406,-.234),(s*1.261,1.487,-.315)],.018,6)
        p.tube('aa6130',(s*1.261,1.558,-.234),(s*1.261,1.414,-.234),.025,8)
        for z in [-1.42,-.53]:
            p.box(dark,s*1.302,1.491,z,.056,.152,.064)
            p.box('bda575',s*1.332,1.49,z,.013,.059,.058)
        p.box('c9aa62',s*1.422,1.177,-2.58,.05,.085,.218)
    # Paired spare links and clamp on the nose.
    for i in range(7):
        x=(i-3)*.166
        p.box(dark,x,.93,-2.841,.155,.319,.055,.012,rx=.34)
        p.box('4a5049',x,.945,-2.885,.112,.267,.045,.017,rx=.34)
        p.box(steel,x,.928,-2.907,.137,.034,.032)
    for x in [-.658,.658]:
        p.box(olive,x,.923,-2.875,.058,.432,.069,.014,rx=.24)
        for j in [-1,1]:pin(p,(x,.947+.12*j,-2.904+j*.022),(0,0,-1),.031,.031)
    for j in range(6):
        p.box('717d43',0,.542+j*.07,2.676,.762,.038,.08,rx=.38)
def turret(p):
    # Cast bustle with a luggage rail, cotton rolls, buckles and a smoke tube.
    p.rim(olive,(0,.137,0),Y,.925,.041,32,6)
    for s in [-1,1]:
        p.strap('555d36',[(.79*s,.56,.764),(.901*s,.504,1.409),(.877*s,.179,1.443),(.543*s,.179,1.214)],.026)
        for k in [-1,1]:
            p.tube(steel,(s*.971,.375+.11*k,-.45),(s*1.02,.416+.11*k,-.505),.037,8)
        p.strap('9ba15e',[(s*.796,.678,.691),(s*.933,.805,.616),(s*.915,.814,.297),(s*.875,.681,.251)],.021)
        p.box('657943',s*.716,.516,.961,.304,.514,.589,.049)
        for z in [.839,1.118]:p.box('b89359',s*.879,.513,z,.032,.491,.053)
    for y in [.257,.602]:
        p.tube('837151',(-.773,y,1.403),(.773,y,1.403),.148,12)
        for x in [-.576,.035,.576]:
            p.tube(leather,(x-.038,y,1.404),(x+.038,y,1.404),.153,12)
    for y in [.141,.404,.683]:
        p.tube(olive,(-.91,y,1.576),(.91,y,1.576),.023,7)
    for i in range(7):p.tube(olive,((i-3)*.279,.13,1.573),((i-3)*.279,.699,1.573),.017,7)
    for i in range(9):
        a=tau*i/9
        pin(p,(-.428+cos(a)*.29,.954,.053+sin(a)*.29),Y,.02,.019,'b1ac6d')
    for k in range(5):
        p.tube('71775a',(-.546,.855+.038*k,.9),(-.546,.873+.038*k,.9),.048,9)
    p.tube(dark,(-.356,1.227,-.397),(-.356,1.227,-.277),.044,10)
    p.box(olive,-.356,1.326,.704,.15,.052,.411,.011)
    p.box(steel,-.352,1.378,.619,.024,.109,.024)
    for j in range(6):
        p.tube('42443a',(-.356,1.227,.27-.063*j),(-.356,1.227,.288-.063*j),.04,10)
def sherman(d,f,par,Part):
    tracks(d,f,par,Part)
    chassis(d['Hull']);turret(d['Turret'])
    p=d['Mantlet']
    for s in [-1,1]:
        p.box('738944',.393*s,0,-.475,.201,.415,.102,.058)
        for y in [-.126,.126]:pin(p,(s*.399,y,-.541),(0,0,-1),.027,.019,'b5ac6f')
    castSteel(d)
    for k in range(8):
        z=-.151-k*.071;d['BowGun'].tube('505449',(0,0,z),(0,0,z-.038),.045,10)
    for k in range(7):
        z=-.265-k*.061;d['HeavyMG'].rim('59625c',(0,0,z),Z,.072,.006,12,4)
    for s in [-1,1]:d['LongGun'].box('6c7874',s*.166,0,-2.711,.017,.096,.34,.008)
def enrich(key,d,f,parents,Part):
    if key=='sherman':
        sherman(d,f,parents,Part)
        d['Hull'].star((-.118,1.426,-2.411),(0,.717,-.7),.225)
        for s in [-1,1]:
            p=d['Turret']
            p.star((s*1.046,.445,.096),(s,.104,0),.237)
            segmentText(d['Hull'],'3046217',s*1.252,1.424,.49,.069,.125,'e5d5a8',s)
    elif key=='opposition':enemy(d,f)
    elif key=='oasis':village(d,f)
    elif key=='cabin':
        cabin(d)
        stationHardware(d)

def enemy(d,f):
    f['Axis_plane_body']=translation(0,0,-4.8)
    f['Axis_tank_body']=translation(-2.7,0,3.65)
    for i,role in enumerate(['rifle','sniper','gunner']):
        base='Axis_'+role+'_'
        f[base+'body']=translation(1.06+1.38*i,0,3.7)
        p=d[base+'body'];head=d[base+'head']
        # Rolled blanket and leather catches. Cartridge pouches sit on the belt.
        tint=['90603b','696843','6d4831'][i]
        p.tube(tint,(-.26,1.01,-.295),(.26,1.01,-.295),.097,12)
        for s in [-1,1]:
            p.tube('4a301b',(s*.119,1.01,-.295),(s*.152,1.01,-.295),.103,12)
            p.rim('ae9053',(s*.261,1.01,-.295),X,.058,.008,12,4)
            p.box('784324',.251*s,.724,.195,.107,.128,.078,.013,ry=.389*s)
            p.box('a97137',.26*s,.755,.218,.111,.065,.056,.011,ry=.39*s)
            pin(p,(.265*s,.737,.246),Z,.011,.009,brass)
            head.tube('503726',(.294*s,.226,.009),(.34*s,.226,.009),.079,12,.069)
            pin(head,(.338*s,.226,.009),(s,0,0),.034,.011,gold)
            # Distinctive bandana / observer's cloth / dusty orange markings.
            p.box(['b77240','656241','b4792e'][i],s*.234,1.074,.147,.075,.041,.049,.005,rz=s*.118)
        if role=='sniper':
            head.strap(dark,[(.353,.224,0),(.365,.123,.11),(.292,.106,.261),(.192,.103,.289)],.011,6)
            head.box(steel,.184,.103,.289,.075,.034,.032,.009)
        if role=='gunner':
            for j in range(5):
                p.tube(gold,(-.206+.041*j,.739,.287),(-.206+.041*j,.819,.287),.015,7,.011)
    p=d['Axis_tank_turret']
    for s in [-1,1]:
        p.box('a17846',s*.943,.335,-.596,.065,.295,.572,.023)
        segmentText(p,'214',s*.977,.34,-.596,.112,.191,cream,s)
        for z in [-.834,-.354]:
            for y in [.226,.443]:pin(p,(s*.974,y,z),(s,0,0),.015,.012,'725a45')
        # Rear bustle, latch, roof handholds and spare link pins.
        p.box('a87a43',s*.468,.325,-1.324,.766,.362,.323,.035)
        p.box('deaf6b',s*.468,.513,-1.326,.804,.05,.353,.016)
        p.box('563b23',s*.468,.412,-1.504,.087,.181,.048)
        pin(p,(s*.468,.367,-1.527),(0,0,-1),.026,.012,gold)
        p.strap('836842',[(s*.717,.517,-.763),(s*.717,.762,-.719),(s*.717,.762,-.255),(s*.717,.523,-.228)],.021)
    b=d['Axis_tank_barrel']
    for z,r in [(.565,.175),(1.61,.119),(1.856,.111),(3.118,.092),(3.212,.14)]:
        b.rim('84653d',(0,0,z),Z,r,.012,16,5)
    b.rim('40392d',(0,0,3.512),Z,.091,.012,16,5)
    p=d['Axis_plane_body']
    for s in [-1,1]:
        p.gem('d43528' if s>0 else '8ac980',(s*4.94,1.487,.76),(.104,.064,.183),9,5)
        for j in range(4):
            x=1.355+j*.858;y=1.306+.054*x
            p.box('7a6f50',s*x,y,.996,.016,.016,1.28-.091*j,rz=s*.055)
            for z in [.503,.85,1.203]:pin(p,(s*x,y+.006,z),Y,.021,.012,'d5b682')
        for x,z in [(1.63,1.422),(2.054,1.36)]:
            p.gem('b99256',(s*x,1.281+.054*x,z),(.123,.084,.316),10,4)
            p.tube('3b3832',(s*x,1.244+.054*x,z+.2),(s*x,1.244+.054*x,z+.634),.034,8)
        p.box('614731',s*.34,2.28,.183,.026,.056,.775,rx=-.162)
    p.tube(dark,(0,2.056,-.691),(0,2.788,-.963),.028,8,.018)
    p.strap('4f4635',[(0,2.765,-.951),(0,2.328,-3.958),(0,1.728,-4.005)],.009,5)
    q=d['Axis_plane_prop']
    for i in range(3):
        angle=pi+i*tau/3
        for r,col,w in [(1.47,'ffd049',.115),(1.38,'3c3937',.044)]:
            q.box(col,sin(angle)*r,cos(angle)*r,0,.164,w,.094,.012,rz=-angle)

def village(d,f):
    for name,x,z in [('house',-4.0,-3),('tower',1.4,-3),('tent',6,-3),('sandbags',-5.2,2),('wall',-.97,2),('cache',2.72,2),('crate',5,2),('drum',6.75,2)]:
        f[name]=translation(x,0,z)
    p=d['house']
    # Two canvas awnings wrap over a cedar spar. Individual curved scallops.
    for w in [-1.84,1.84]:
        for i in range(-3,4):
            col='c75933' if i%2 else 'ffdf9e'
            x=w+.21*i
            p.box(col,x,2.616,2.559,.21,.036,.791,rx=.285)
            p.box(col,x,2.458,2.939,.21,.131,.039)
            p.gem(col,(x,2.395,2.936),(.105,.059,.023),10,4)
        for s in [-1,1]:
            x=w+.643*s
            p.strap('764426',[(x,2.115,2.196),(x,2.46,2.901),(x,2.688,2.191)],.028,6)
            pin(p,(x,2.493,2.961),Z,.023,.022,gold)
    # Wrought bracket, fluted lamp, hammered base and finial.
    p.strap(dark,[(.953,2.215,2.149),(.953,2.298,2.526),(.953,2.134,2.526)],.024)
    p.tube('ffc555',(.953,1.83,2.526),(.953,2.036,2.526),.083,6,.128)
    p.tube('5a4231',(.953,2.033,2.526),(.953,2.158,2.526),.148,6,.023)
    p.tube('624932',(.953,1.743,2.526),(.953,1.83,2.526),.025,6,.095)
    for i in range(6):
        x,z=sin(i*tau/6),cos(i*tau/6)
        p.tube('664536',(.953+x*.081,1.824,2.526+z*.081),(.953+x*.128,2.052,2.526+z*.128),.012,5)
    p=d['crate']
    for s in [-1,1]:
        p.box('504b3e',s*.491,1.203,0,.078,.026,1.114)
        for j in [-1,1]:
            pin(p,(s*.491,1.216,j*.432),Y,.024,.011,'857963')
            x=.6*j
            p.strap('523629',[(x,.758,s*.213),(x+.068*j,.681,s*.177),(x+.068*j,.681,0)],.024)
            pin(p,(x,.758,s*.213),(j,0,0),.045,.018,'af9361')
    p.box('493c31',0,1.097,.61,.147,.184,.032,.015)
    p.box('a8844f',0,1.121,.637,.096,.091,.026,.01)
    pin(p,(0,1.095,.651),Z,.018,.009,'4e433c')
    p=d['drum']
    for x,z,r in [(-.167,.113,.064),(.181,-.112,.048)]:
        p.tube(dark,(x,1.104,z),(x,1.127,z),r,8)
        p.rim('af8a5c',(x,1.126,z),Y,r,.008,12,5)
        p.box('b59a7c',x,1.13,z,r*1.2,.013,.018,ry=-.43)
    p.rim('ff693a',(0,1.111,0),Y,.337,.008,20,4)
    for i in [-1,1]:p.tube('982f20',(i*.267,.05,-.267),(i*.267,1.067,-.267),.009,5)
    p=d['tower']
    p.tube('4f412c',(-1.241,.1,.907),(-1.241,7.194,.907),.028,7)
    p.strap('675241',[(-1.241,6.067,.907),(-1.468,6.042,.007),(-1.251,5.971,-.906)],.013)
    for y in [4.69,4.936,5.182]:
        p.box('534838',.616,y,1.197,.647,.212,.052)
    p.box('e6ba75',.616,4.936,1.232,.608,.546,.046,.02)
    p.box('b2391d',.616,4.936,1.265,.337,.071,.032)
    p.box('b2391d',.616,4.936,1.268,.067,.328,.031)
    p=d['tent']
    for x in [-.981,.981]:
        p.strap('664131',[(x,1.558,1.712),(x,1.613,1.979),(x,1.211,1.922)],.016)
        p.tube('393f38',(x,.998,1.922),(x,1.29,1.922),.099,8,.077)
        p.tube('efb557',(x,1.063,1.922),(x,1.244,1.922),.104,8,.089)
        pin(p,(x,1.268,1.922),Y,.122,.041,steel)
    p=d['wall']
    rng=Random(652)
    for x,y in [(-.672,.931),(-.449,.864),(.961,1.234),(-1.3,.499)]:
        r=rng.uniform(.035,.065)
        p.gem('996138',(x,y,.245),(r,r*.8,.012),7,3)
        p.gem('653824',(x,y,.253),(r*.54,r*.45,.009),7,3)
    p=d['sandbags']
    for x in [-.764,.024,.801]:
        for j in range(4):
            p.box('856232',x+.026,.836+j*.034,.315,.043,.011,.009,rz=.27)
    p=d['cache']
    for x in [-.807,.016]:
        for y in [.239,.706]:
            p.box('393a33',x,y,.753,.111,.155,.033,.018)
            pin(p,(x,y,.765),Z,.034,.021,gold)

def cabin(d):
    def on(key):return d['Station_'+key]
    p=on('drive_3')
    for x in [-.215,.215]:
        p.rim('ac833e',(x,0,.119),Z,.145,.007,36,6)
        p.rim('e9ba69',(x,0,.092),Z,.159,.005,36,5)
        bolts(p,x,0,.114,.143,.0068,8,'35332a')
        for s in [-1,1]:
            for j in [-1,1]:
                pin(p,(x+.143*s,.138*j,.029),Z,.016,.016,'9d9d86')
    for name in ['elevate','traverse']:
        p=on(name+'_0')
        p.rim('967041',(0,0,.044),Z,.04,.006,16,6)
        pin(p,(0,0,.041),Z,.023,.016,'c9924d')
        for j in range(4):
            p.rim('60361e',(.182,0,.081+.018*j),Z,.039,.0035,12,4)
        pin(p,(.182,0,.155),Z,.019,.006,steel)
        for a in [pi/2,pi/2+tau/3,pi/2-tau/3]:
            p.box('928669',.158*cos(a),.158*sin(a),.014,.067,.042,.019,.008,rz=a)
            pin(p,(.154*cos(a),.154*sin(a),.023),Z,.011,.007,dark)
    p=on('breech_0')
    p.rim('eda751',(0,0,.003),Z,.105,.0045,36,6)
    p.rim('9f967a',(0,0,.005),Z,.126,.004,32,5)
    for j in [-1,1]:
        for k in range(3):
            p.box('364337',j*.25,-.053+.046*k,-.184,.018,.019,.134)
        p.tube('798276',(j*.217,-.088,-.356),(j*.217,-.088,-.94),.027,10)
        for z in [-.391,-.575,-.895]:
            p.tube(gold,(j*.217,-.088,z),(j*.217,-.088,z-.033),.036,10)
    for i in range(4):
        for variant in [1,2]:
            p=on('slot%d_%d'%(i,variant))
            for y in [.015,.058,.352]:
                p.rim('c38a42',(0,y,0),Y,.064,.002,16,4)
    p=on('radio_0')
    p.rim('977946',(-.659,0,.239),Z,.208,.009,32,6)
    bolts(p,-.659,0,.239,.205,.009,8,'3b392c')
    for x,y,r in [(.144,.039,.153),(.402,.024,.099)]:
        for j in range(17):
            a=tau*(.375*j/8-.125)
            p.box('f4d682' if j%4==0 else 'b9bb9a',x+r*cos(a),y+r*sin(a),.204,.025 if j%4==0 else .014,.007,.012,rz=a)
    for name,r in [('channel',.124),('power',.077)]:
        p=on(name+'_0')
        for i in range(12):
            a=i*tau/12
            p.box('b18c51' if i%3==0 else '4f4d42',r*cos(a),r*sin(a),.052,.009,.013,.059,rz=a)
        p.rim('97825e',(0,0,.101),Z,r*.813,.003,18,4)
    p=on('mic_0')
    for x in [-.087,.087]:
        for y in [-.041,.13]:pin(p,(x,y,.095),Z,.007,.009,brass)
    p.box('aa7947',0,-.117,.078,.14,.045,.009,.008)
    for j in [-1,0,1]:p.box('443526',j*.031,-.116,.084,.012,.024,.006)

# A turned section in each local gun frame. The profile runs inwards from
# the trunnions to the lip and returns through the actual open bore.
def barrelProfile(p,profile,n=24):
    pts=[];faces=[]
    for k,(r,z,col) in enumerate(profile):
        pts.extend((r*cos(j*tau/n),r*sin(j*tau/n),z) for j in range(n))
        if k==0:continue
        faces=[]
        for j in range(n):
            a=(k-1)*n+j;b=(k-1)*n+(j+1)%n
            faces.append((a,a+n,b+n,b))
        p.solid(col,pts,faces)

def castSteel(d):
    # Replace the flat cap with concentric sleeves, a steel wear band and a bore.
    gun=d['Cannon'];gun.V=[];gun.C=[]
    barrelProfile(gun,[
        (.13,-.59,None),(.13,-.86,olive),(.15,-.89,'89995b'),(.15,-.949,'77854b'),
        (.138,-.965,'454c30'),(.138,-1.042,'4a5b36'),(.126,-1.07,'798648'),
        (.115,-1.942,'677f40'),(.115,-1.978,'556533'),(.115,-2.012,'f7e8b4'),
        (.114,-2.069,'677f40'),(.114,-2.103,'f7e8b4'),(.11,-2.344,'617644'),
        (.127,-2.378,'94a063'),(.127,-2.451,'40502d'),(.14,-2.464,'aaa270'),
        (.14,-2.486,'6f7352'),(.133,-2.498,'a7a684'),(.097,-2.498,'626658'),
        (.087,-2.488,'2d3235'),(.087,-2.38,'272928'),(.086,-2.035,'141917')])
    gun.tube('151a19',(0,0,-2.01),(0,0,-2.036),.088,20)
    p=d['Mantlet']
    # Dust boot and stamped steel clamp around the elevating 75 mm tube.
    for i in range(5):
        z=-.597-.049*i
        p.tube('918059' if i%2==0 else '78613f',(0,0,z),(0,0,z-.049),.209-.011*i,16,.184-.01*i)
    p.tube('414c39',(0,0,-.825),(0,0,-.863),.163,16)
    for s in (-1,1):
        p.tube('869253',(s*.487,0,-.277),(s*.53,0,-.277),.229,12,.189)
        pin(p,(s*.524,0,-.277),(s,0,0),.085,.022,'636650')
        for j in range(4):
            a=tau*j/4
            pin(p,(s*.528,sin(a)*.146,-.277+.146*cos(a)),(s,0,0),.023,.016,'b7ae7b')
    p=d['Hull']
    # A sheet-metal lip running over each track, with tabs, stamped corner
    # suppressors and a stowed tow cable, separated from the moving shoes.
    for s in (-1,1):
        for z in (-2.722,2.722):
            p.box('525e35',s*1.181,1.102,z,.537,.189,.12,.027,rx=.31*(1 if z<0 else -1))
            p.box('726f42',s*1.181,1.044,z*1.025,.526,.037,.039)
            for x in (.966,1.386):
                pin(p,(s*x,1.156,z*1.017),(0,0,1 if z>0 else -1),.021,.029,'cfb775')
        for j in range(7):
            z=-2.16+j*.72
            p.box('83904e',s*1.417,1.207,z,.045,.015,.639,.005)
            p.box('37452a',s*1.442,1.144,z,.012,.016,.618)
        # Side appliqué with a rolled weld and a fabric tool sling.
        p.box('495d34',s*1.227,1.408,.478,.954,.355,.031,.044,ry=s*pi/2)
        p.box('6c8248',s*1.237,1.414,.478,.916,.308,.017,.039,ry=s*pi/2)
        for z in (.083,.873):
            for y in (1.313,1.523):
                pin(p,(s*1.24,y,z),(s,0,0),.016,.014,'c7b896')
        # Deep amber side lamps with splash protection and split headlamp grille.
        p.box('3e4833',s*1.351,1.299,-2.48,.123,.18,.167,.026)
        p.tube('a86e33',(s*1.344,1.314,-2.571),(s*1.344,1.314,-2.601),.057,8)
        p.tube('f7be5a',(s*1.344,1.314,-2.595),(s*1.344,1.314,-2.613),.041,8,.033)
        for i in range(-1,2):p.box('636949',s*.98,1.43+.046*i,-2.634,.188-.033*abs(i),.009,.018)
        p.box('797847',s*.98,1.427,-2.641,.013,.185,.015)
        # Engine access covers, can retaining bail, exhaust and blackout tail lamps.
        for j in range(5):
            p.box('444831',s*.829,1.096+j*.04,2.714,.426,.025,.052,rx=.431)
        for j in (-1,1):
            p.tube('5b6040',(s*.938+j*.126,1.722,1.748),(s*.938,1.899,1.76),.014,5)
            p.tube('5b6040',(s*.938+j*.126,2.006,1.748),(s*.938,1.899,1.76),.014,5)
        p.box('484735',s*1.125,1.419,2.649,.132,.234,.152,.022)
        p.tube('b83a24',(s*1.128,1.465,2.717),(s*1.128,1.465,2.75),.053,10,.039)
        p.box('d39952',s*1.125,1.357,2.733,.088,.035,.018)
        # Tow cable hangs from the side rail and remains clear of both fenders.
        q=[(s*1.314,1.331,-1.885),(s*1.334,1.275,-1.486),
           (s*1.342,1.258,-1.116),(s*1.327,1.294,-.543),
           (s*1.313,1.33,-.286)]
        p.strap('544933',q,.026,7)
        for z in (-1.891,-.283):p.rim('928362',(s*1.32,1.338,z),X,.06,.012,11,4)
        for z in (-1.373,-.633):p.box('ba9158',s*1.338,1.278,z,.058,.078,.064)
        # Distinctive late-war supports on the vertical volute spring bogies.
        t=d['SuspensionR' if s>0 else 'SuspensionL']
        for z in (-1.36,0,1.36):
            t.box('353d2a',s*1.421,.705,z,.299,.252,.017,.039,ry=s*pi/2)
            for j in range(4):
                t.box('a0a962',s*1.435,.614+.05*j,z,.018,.024,.21)
            for dz in (-.237,.237):
                t.box('6a7c43',s*1.409,.634,z+dz,.048,.456,.096,.021,rx=-dz*1.576)
                pin(t,(s*1.431,.501,z+1.19*dz),(s,0,0),.051,.023,'838c57')
                pin(t,(s*1.451,.501,z+1.19*dz),(s,0,0),.024,.01,'c1ac72')
    stowage(d['Turret'])

def stowage(p):
    # Wrapped canvas and leather lashing, paired pockets over the bustle.
    for s in [-1,1]:
        x=s*.926
        for j in range(2):
            z=.843+j*.277
            p.box('534327',s*.891,.516,z,.232,.371,.118,.036,ry=s*pi/2)
            p.box('927447',x,.535,z,.214,.313,.101,.043,ry=s*pi/2)
            p.box('c4a568',s*.948,.626,z,.221,.129,.095,.038,ry=s*pi/2)
            p.box('63422d',s*.995,.551,z,.024,.203,.054,.009)
            p.box('d6a354',s*1.009,.53,z,.021,.077,.078,.007)
            p.box('704721',s*1.021,.53,z,.009,.046,.046)
            p.tube('c29f67',(s*.886,.301,z-.112),(s*.886,.301,z+.135),.072,8)
        for y in (.257,.602):
            p.tube('654a30',(s*.754,y,1.403),(s*.804,y,1.403),.153,10,.127)
            p.tube('b38d4b',(s*.802,y,1.403),(s*.809,y,1.403),.098,10)
            pin(p,(s*.808,y,1.403),(s,0,0),.054,.008,'604b33')
        # Armoured pistol port cover and its swing stop.
        p.box('3b4729',s*.918,.429,-.404,.309,.352,.105,.044,ry=s*(pi/2+.309))
        p.box('788847',s*.949,.428,-.417,.269,.288,.092,.045,ry=s*(pi/2+.309))
        p.box('2f3629',s*.999,.449,-.424,.181,.047,.032,.011,ry=s*(pi/2+.309))
        p.box('9da55f',s*.997,.498,-.429,.231,.043,.064,.011,ry=s*(pi/2+.309))
        p.tube('3e492c',(s*.981,.303,-.517),(s*1.046,.303,-.317),.026,8)
        # Port and starboard roof rails bound the top-plane silhouette.
        p.strap('8e9c59',[(s*.627,.765,-.538),(s*.738,.917,-.464),(s*.816,.917,-.269),(s*.814,.723,-.175)],.024)
    # Raised cupola sight and commander's headset stowage strap.
    p.box('454c32',-.421,1.013,.051,.335,.149,.182,.041)
    p.box('63753f',-.421,1.084,.051,.38,.05,.226,.016)
    p.box('223439',-.421,1.022,-.045,.254,.073,.027,.014)
    p.box('528f95',-.421,1.036,-.06,.173,.021,.007)
    p.strap('597039',[(-.5,.963,.236),(-.5,1.03,.255),(-.347,1.03,.255),(-.347,.963,.236)],.014)
    p.box('495632',-.498,1.219,.757,.221,.215,.258,.019)
    p.box('75794c',-.5,1.327,.757,.24,.044,.274,.013)
    for j in range(7):
        z=.685-.059*j
        p.box('644828',-.457,1.194,z,.069,.052,.045)
        p.tube('cb9a53',(-.467,1.213,z),(-.341,1.213,z),.017,6,.013)

def stationHardware(d):
    # The dials, legends and indicators are illuminated in game. The printed
    # scale and brass features underneath remain readable in the standalone asset.
    on=lambda key:d['Station_'+key]
    blue='46595b';alloy='9eada1';smoke='263232';linen='ecdfb1'
    p=on('drive_3')
    p.box('728049',0,.207,.099,.928,.032,.172,.012)
    p.box('adac75',0,.222,.168,.895,.009,.027)
    for s in [-1,1]:
        x=.215*s
        p.tube('242e2a',(x,0,.1218),(x,0,.12257),.129,32)
        for j in range(31):
            a=(.75-.05*j)*pi
            # Short ticks alternate with the major divisions. Faces sit below
            # each live gauge overlay, so the gameplay needle remains unobstructed.
            p.box('ff7848' if j<4 else linen,x+.112*cos(a),.112*sin(a),.1231,.017 if j%5==0 else .008,.004,.0005,rz=a)
        p.box('b8bfa6',x,-.047,.123,.071,.013,.0004)
        p.box(smoke,x,-.056,.1231,.067,.007,.0004)
        for i in range(6):
            p.box('899967',s*.573,-.109+i*.028,.063,.158,.007,.029,rx=.3)
        for j in [-1,1]:
            p.box('394728',s*.573+.104*j,-.058,.049,.009,.193,.019)
            pin(p,(s*.573+.104*j,-.137,.059),Z,.009,.005,alloy)
        # Brass bezel and leather face around the two hand controls.
        grip=on(('left' if s<0 else 'right')+'_0')
        grip.tube('9d7043',(0,.874,0),(0,.887,0),.078,12)
        grip.tube('91623a',(0,.689,0),(0,.704,0),.082,12)
        grip.tube('b9af7e',(0,.63,0),(0,.645,0),.07,12)
        grip.box('653021',0,.787,.074,.036,.157,.012,.011)
        for j in range(6):grip.box('e5a564',0,.727+.024*j,.082,.022,.006,.005,rz=-.35)
        for j in (-1,1):
            grip.tube(steel,(j*.064,.118,0),(j*.076,.118,0),.032,8)
        # Raised stitching around the edges of the seat cushions.
        pad=on('drive_0' if s<0 else 'mg_0')
        for k in [-1,1]:
            for j in range(12):
                pad.box('e7b46b',-.209+j*.038,.566,k*.172,.021,.004,.005)
            for j in range(9):
                pad.box('e7b46b',k*.231,.566,-.144+j*.036,.005,.004,.021)

    p=on('radio_0')
    # Rolled carrying handle, wear marks, screened side vents and isolation mounts.
    for s in [-1,1]:
        p.strap('5c653a',[(s*.573,.255,-.069),(s*.573,.341,-.06),(s*.365,.344,-.059),(s*.365,.251,-.073)],.019,7)
        for j in range(5):
            p.box('383f29',s*.996,-.115+j*.061,0,.01,.026,.239)
            p.box('839353',s*1.008,-.092+j*.061,-.005,.033,.011,.234)
        for k in [-1,1]:
            p.box('3c432f',s*.938,k*.227,.184,.086,.072,.036,.013)
            pin(p,(s*.939,k*.227,.202),Z,.018,.015,'b3a873')
            p.box('636f46',s*.949,k*.28,0,.079,.027,.303)
    p.box('9a945a',0,.255,.183,1.735,.012,.035)
    p.box('4f5d38',0,-.261,.183,1.744,.021,.036)
    # Two-tone bronze trim leaves the LCD channel and button targets clear.
    for j in [-1,1]:
        p.box('c0a159',-.207,.037+j*.085,.235,.358,.011,.021)
        p.box('867043',-.207+j*.183,.037,.235,.01,.18,.021)
        p.box('826f3e',-.659+j*.203,0,.246,.018,.138,.015,.006)
        for k in [-1,1]:
            pin(p,(-.207+j*.181,.037+k*.083,.242),Z,.006,.006,linen)
    p.box('26403a',-.207,.037,.2334,.333,.142,.0004)
    for i in range(19):
        p.box('fed682' if i%3==0 else 'b6ba84',-.356+.0165*i,.065,.234,.005,.059 if i%3==0 else .029,.0003)
    p.box('9f9a61',-.207,.021,.234,.307,.004,.0003)
    p.box('e5572c',-.184,.039,.2344,.008,.124,.0003)
    p.box('b59954',-.651,-.005,.273,.04,.097,.022,.013)
    pin(p,(-.651,-.004,.28),Z,.035,.015,olive)
    pin(p,(-.651,-.004,.294),Z,.021,.006,brass)
    # Lower speaker rib and cloth cable relief support the mouthpiece body.
    mic=on('mic_0')
    mic.tube('575d50',(0,-.166,0),(0,-.222,0),.049,9,.032)
    for j in range(4):
        mic.tube('292d2e',(0,-.184-.015*j,0),(0,-.192-.015*j,0),.049-.004*j,10)
    for j in [-1,1]:mic.box('96957b',j*.108,.021,.079,.008,.205,.021,.003)

    # Distinct pressure plate, indexing marks, breech-status bezel, and two
    # roller strips below the opening. Keep the 87 mm bore clearance.
    p=on('breech_0')
    for j in range(16):
        a=tau*j/16
        p.box('dbb767' if j%4==0 else '616a61',.117*cos(a),.117*sin(a),.003,.012,.009,.011,rz=a)
    for s in [-1,1]:
        p.box('303d3b',s*.212,.013,-.045,.031,.165,.028,.013)
        p.box('a1a696',s*.213,.018,-.026,.011,.113,.012,.004)
        for j in range(4):
            p.box('455252',s*.158,-.137-.033*j,-.038,.028,.017,.011,.004,rz=s*.367)
        p.box('1b2929',s*.182,.163,-.159,.112,.112,.179,.031)
        p.box('667365',s*.182,.163,-.063,.089,.092,.028,.022)
        pin(p,(s*.182,.163,-.048),Z,.032,.012,'293339')
        pin(p,(s*.182,.163,-.034),Z,.023,.013,'a7a78f')
        p.box('666a55',s*.182,.163,-.019,.032,.006,.004,rz=s*.712)
        p.box('414c42',s*.223,.102,-.291,.047,.145,.114,.012)
        p.tube('67735b',(s*.246,.096,-.271),(s*.284,.096,-.271),.052,10,.042)
        pin(p,(s*.282,.096,-.271),(s,0,0),.027,.023,'a09a73')
        # Feed pipes take the shape of the recoil cylinders under the mounting yoke.
        p.strap('7d7450',[(s*.247,-.08,-.201),(s*.276,-.096,-.256),
                            (s*.263,-.141,-.457),(s*.207,-.13,-.507),(s*.207,-.08,-.507)],.013)
    p.rim('a78249',(-.173,.021,.009),Z,.026,.004,16,5)
    p.box('d3bf7e',0,.206,-.036,.181,.004,.009)
    # Retaining pin, return coil and grip cap follow the original handle pivot.
    p=on('breech_1')
    p.rim('ad894a',(0,0,.015),Z,.032,.005,12,5)
    for j in range(4):p.tube('48544d',(0,.053+.021*j,0),(0,.063+.021*j,0),.022,8)
    p.tube('873f20',(0,.262,0),(0,.281,0),.032,10,.026)
    pin(p,(0,.28,0),Y,.016,.006,'ddaf6d')
    p=on('breech_2')
    for s in [-1,1]:
        for k in [-1,1]:
            p.box('344747',s*.091,k*.067,.029,.029,.026,.011,.007)
            pin(p,(s*.091,k*.067,.035),Z,.008,.005,'c1ac6d')
        p.box('d7ab5d',0,s*.094,.022,.134,.007,.008,.003)
    p.rim('8a683c',(0,0,.053),Z,.063,.003,16,5)
    # Two brackets and pawls along the sight yoke.
    p=on('scope_0')
    for j in range(8):
        a=j*tau/8
        p.box('566157',.326*cos(a),.326*sin(a),.134,.055,.043,.102,.01,rz=a)
        pin(p,(.323*cos(a),.323*sin(a),.184),Z,.013,.008,'b9ad83')
    p=on('fire_0')
    p.rim('be8d50',(0,0,.043),Z,.089,.008,16,5)
    p.tube('d4572b',(0,0,.11),(0,0,.118),.063,12,.058)
    p=on('mg_1')
    for s in [-1,1]:
        for j in range(6):p.box('626e63',s*.136,1.161,-.135+j*.069,.011,.034,.03,.005)
        p.box('b2a671',s*.108,1.106,.385,.009,.118,.006,.003)
    p=on('trigger_0')
    for j in range(5):
        p.box('d89952',0,-.057-j*.038,.074,.04,.006,.008,rz=.26)

    # Raised webbing, equipment latches, and the pinned loops stay on the
    # storage fixtures. Mobile objects keep the same pickup and drop transforms.
    p=on('tools_0')
    p.box('813a25',0,.394,.05,.396,.067,.203,.008)
    for s in [-1,1]:
        p.box('542d1c',s*.172,.344,.181,.066,.063,.039,.009)
        p.box('c29a59',s*.172,.351,.202,.045,.04,.019,.006)
        pin(p,(s*.172,.35,.211),Z,.009,.006,smoke)
        for j in range(4):
            p.box('bb5433',s*.112,.867-j*.017,.029,.093,.007,.012)
    for j in range(5):p.box('673a26',-.106,.49+j*.021,.084,.041,.008,.009,rz=-.27)
    p.box('344843',.11,.73,.045,.051,.102,.034,.009)
    for i in [-1,1]:p.box('9eaa94',.11+i*.013,.73,.067,.012,.064,.022,.004)
    p.tube('c38836',(.11,.686,.073),(.11,.773,.073),.009,7)
    pin(p,(.11,.769,.068),Z,.014,.015,alloy)

    p=on('rack_0')
    for s in [-1,1]:
        p.box('405331',s*.387,.514,.011,.044,.552,.046,.008)
        for j in range(3):pin(p,(s*.388,.344+j*.204,.035),Z,.012,.009,'9ca388')
        p.box('c7974d',s*.367,.871,-.03,.056,.028,.027,.005)
        p.box('244347',s*.29,.14,.148,.061,.069,.021,.006)
        pin(p,(s*.29,.14,.159),Z,.015,.012,alloy)
    for i in range(4):
        p=on('slot%d_0'%i)
        for s in [-1,1]:
            for y in [.364,.615]:
                p.box('876039',s*.075,y,.019,.017,.03,.059,.005)
                p.box('c49552',s*.078,y,.071,.024,.023,.012,.005)
    for name in ['canA','canB']:
        p=on(name+'_0')
        for s in [-1,1]:
            p.box('445129',s*.096,.147,.072,.014,.206,.008,.003)
            for y in (.042,.239):pin(p,(s*.096,y,.075),Z,.006,.006,'a8aa68')
        p.box('c79d50',0,.037,.073,.08,.008,.004)

    # These etched legends are part of the physical asset. In game the
    # electronic legends cover the same metal plate one millimetre in front.
    def stamp(p,x,y,z,caption,h,tint=linen):
        strokes={
          '0':'abcdef','3':'abgcd','5':'afgcd','6':'afgcde','7':'abc',
          'B':'fegcdab','C':'afed','L':'fed','P':'fabge','H':'fgebc','E':'afged',
          'R':'fagebh','T':'ai','X':'jk','+':'gi','-':'g',
          'M':'femnbc',' ':'',
        }
        lines={'a':(-.33,.5,.33,.5),'b':(.33,.5,.33,0),'c':(.33,0,.33,-.5),
               'd':(.33,-.5,-.33,-.5),'e':(-.33,-.5,-.33,0),'f':(-.33,0,-.33,.5),
               'g':(-.33,0,.33,0),'h':(0,0,.33,-.5),'i':(0,.5,0,-.5),
               'j':(-.33,.5,.33,-.5),'k':(-.33,-.5,.33,.5),'l':(-.33,.5,0,-.5),
               'm':(-.33,.5,0,.045),'n':(0,.045,.33,.5)}
        for i,ch in enumerate(caption):
            cx=x+h*(i-(len(caption)-1)*.5)*1.048
            for mark in strokes[ch]:
                u,v,a,b=lines[mark]
                p.box(tint,cx+h*(u+a)/2,y+h*(v+b)/2,z,
                      h*(((a-u)**2+(b-v)**2)**.5+.068),h*.122,.00052,rz=atan2(b-v,a-u))
    radio=on('radio_0')
    stamp(radio,-.205,.171,.22,'BC-603',.041)
    stamp(radio,-.207,-.135,.215,'RX + TX',.037,'adbc95')
    stamp(radio,.144,-.157,.215,'CH',.039)
    stamp(radio,.402,-.157,.215,'P',.037)
    p=on('gun_0')
    stamp(p,0,.293,.19,'75 MM',.048)
    stamp(p,0,.171,.191,'HE',.049,brass)
    for s in [-1,1]:
        stamp(p,s*.49,-.246,.194,'-  +',.051)
        wheel=on(('elevate' if s<0 else 'traverse')+'_0')
        wheel.rim('826242',(0,0,.019),Z,.188,.008,28,5)
        for i in range(3):
            a=tau*(i+.75)/3
            wheel.box('9c7653',.188*cos(a),.188*sin(a),.012,.048,.054,.036,.009,rz=a)
            pin(wheel,(.188*cos(a),.188*sin(a),.03),Z,.009,.005,'513b21')
    # The live reticle is a separate, emissive set of meshes. A recessed glass
    # element gives the offline display its own tint and interior silhouette.
    p=on('scope_0')
    p.tube('194349',(0,0,.116),(0,0,.129),.276,28)
    p.rim('3f7771',(0,0,.131),Z,.233,.006,24,4)
    for i in range(12):
        a=i*tau/12
        p.box('b6bc98',.211*cos(a),.211*sin(a),.131,.025,.006,.002,rz=a)
    for s in [-1,1]:
        p.box('bed19b',s*.107,0,.134,.158,.006,.003)
    p.box('bed19b',0,-.107,.134,.006,.158,.003)
    p.box('9fc4ba',-.125,.138,.134,.105,.014,.002,rz=.74)
