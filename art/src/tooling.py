"""Author the second modelling pass in Blender. Coordinate inputs follow play space."""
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
        link.box('353935',0,.046*s,0,.315,.018,.064)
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
        p.box(steel,s*1.263,1.488,-1.773,.071,.264,.355,.034,ry=s*pi*.5)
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
    p=d['Cannon']
    p.tube('526439',(0,0,-.93),(0,0,-1.137),.146,20,.129)
    p.rim(olive,(0,0,-2.479),Z,.12,.021,24,7)
    p.tube('1a2226',(0,0,-2.484),(0,0,-2.502),.088,24)
    for x in [-1.995,-2.114]:
        p.tube('e8d799',(0,0,x),(0,0,x-.039),.132,20)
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
            segmentText(d['Hull'],'3046217',s*1.241,1.424,.49,.069,.125,'e5d5a8',s)
    elif key=='opposition':enemy(d,f)
    elif key=='oasis':village(d,f)
    elif key=='cabin':cabin(d)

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
