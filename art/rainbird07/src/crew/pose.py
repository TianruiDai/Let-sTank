"""Independent art-only hero still, posed from the local crew.blend and guns.blend masters."""
import bpy as b, os, sys, math, mathutils
from mathutils import Vector as V, Matrix as M
HERE=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,HERE)
import build_crew as geo
from build_crew import X,Y,Z,F,I,axis,H,frame
b.ops.wm.open_mainfile(filepath=os.path.join(HERE,'crew.blend'))
scene=b.context.scene
def trans(p):
    return M.Translation(V(p))
def mat(p,q,R=I):return trans(q)@R.to_4x4()@trans(-V(p))
def beam(p,q,start,end):
    d=V(q)-V(p); da=V(end)-V(start)
    return mat(p,start,d.rotation_difference(da).to_matrix()@M.Scale(da.length/d.length,3,d.normalized()))
def trs(o,m):
    o.modifiers.clear()
    o.parent=None
    o.matrix_world=M.Identity(4)
    o.data.transform(m)
    o.data.update()
p01=V((0,0,.57));p02=V((.005,.014,.516))
yaw=-.135
T={'Pelvis':mat(p01,p02,axis(Z,-.11)),'Jacket':mat(p01,p02,axis(Z,yaw)@axis(Y,-.043)@axis(X,-.052))}
T['Head']=mat(H,T['Jacket']@H+V((.018,.002,.046)),axis(Z,-.146)@axis(X,-.018)@axis(Y,-.144))
for s in [-1,1]:
    side='.R' if s<0 else '.L'
    p=V((s*.174,0,.565)); q=V((s*.201,-.041,.345)); r=V((s*.191,0,.136))
    u=T['Pelvis']@p
    v=V((-.322,-.170,.325) if s<0 else (.276,.012,.329))
    w=V((-.319,-.084,.136) if s<0 else (.339,.107,.136))
    T['Thigh'+side]=beam(p,q,u,v)
    T['Shin'+side]=beam(q,r,v,w)
    T['Boot'+side]=mat(r,w,axis(Z,s*.20-.09))
    p=V((s*.31,-.038,.973)); q=V((s*.45,-.067,.756)); r=V((s*.44,-.257,.637))
    sh=T['Jacket']@p
    elbow=V((-.529,-.124,.846) if s<0 else (.486,-.041,.794))
    wrist=V((-.631,-.353,.994) if s<0 else (.677,-.183,.634))
    T['Sleeve'+side]=beam(p,q,sh,elbow)
    T['SleeveEnd'+side]=beam(q,r,elbow,wrist)
    if s<0:grip=wrist.copy()
    if s>0:
        hand=axis(Z,-2.43)@axis(X,.251)@axis(Y,-2.95)
        T['Glove'+side]=mat(r,wrist,hand)
        base=r+Z*.063+F*.028
        T['Fingers'+side]=T['Glove'+side]@mat(base,base,axis(X,.42))
        T['Thumb'+side]=T['Glove'+side]@mat(r,r,axis(Z,.22))
for o in list(b.data.objects):
    if o.type!='MESH':continue
    bone=o['swap_group']
    if bone in T:trs(o,T[bone])
    else:b.data.objects.remove(o,do_unlink=True)
for o in list(b.data.objects):
    if o.type=='ARMATURE':b.data.objects.remove(o,do_unlink=True)
with b.data.libraries.load(os.path.abspath(os.path.join(HERE,'..','arsenal','guns.blend')),link=False) as (src,dst):
    dst.collections=['Eagle']
gun=dst.collections[0]
scene.collection.children.link(gun)
gun.instance_offset=(0,0,0)
eagle=b.data.objects['Eagle']
# +Y forward, +X points to right hand in pistol frame. Grip fulcrum is at the palm centre.
R=axis(Z,math.pi-.312)@axis(X,.141)
S=2.1
eagle.matrix_world=trans(grip)@R.to_4x4()@trans((-.054,.094,.111))@M.Scale(S,4)
# Fresh clenched hand generated in pistol coordinates, with contact on the grip pads.
geo.palette(); geo.G=geo.Geo()
geo.ell((.046,-.038,-.064),(.032,.037,.042),geo.black,n=18)
geo.panel((.047,-.005,-.066),(.043,.076,.091),.017,.009,geo.gun)
geo.panel((.065,-.005,-.069),(.017,.059,.075),.008,.006,geo.white)
geo.panel((.073,-.009,-.068),(.006,.027,.037),.003,.002,geo.black)
for j in range(3):geo.box((.076,-.008,-.079+j*.01),(.002,.019,.004),geo.oran if j==0 else geo.cyan,.0006)
for j in range(4):
    z=-.030-j*.024
    if j==0:
        pts=[(.047,.016,z),(.035,.046,-.024),(.018,.057,-.024),(.003,.051,-.023)]
    else:
        u=.029-.005*(j-1)
        pts=[(.047,u-.014,z),(.034,u+.009,z),(-.006,u+.015,z),(-.033,u+.006,z)]
    for k in range(3):
        geo.joint_segment(V(pts[k]),V(pts[k+1]),.020 if j else .017,1,k==2)
for j,(p,q) in enumerate([((.031,-.061,-.058),(-.009,-.060,-.042)),((-.009,-.060,-.042),(-.042,-.037,-.039)),((-.042,-.037,-.039),(-.043,.002,-.036))]):
    geo.joint_segment(p,q,.024,-1,j==2)
geo.ell((.019,-.055,-.066),(.047,.019,.035),geo.seal,n=16)
glove=geo.G.bake('Right • power grip',None,None,gun)
glove.parent=eagle;glove.matrix_basis=M.Identity(4)
b.context.view_layer.update()
b.context.preferences.filepaths.save_version=0
scene.name='ORBIT • review pose'
scene['Camera guide']='eye (4,-8,2.25), aim (-0.155,-0.12,0.95).'
scene['Reference']='Static look-development scene only. Animation remains in the two source masters.'
b.ops.outliner.orphans_purge(do_recursive=True)
b.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'pose.blend'),compress=True)
