"""Rain Swift • articulated tanker's gloves.
Run in Blender 4.3+ with --background --factory-startup -P art/src/hands.py.
Millimetres in the eye frame (+X right, +Y above, -Z forward) are converted
to metres in Blender when creating meshes and bones.
"""
from pathlib import Path
from math import pi, sin, cos, radians
from mathutils import Vector as V, Quaternion
import bpy
import bmesh

OUT = Path(__file__).resolve().parent.parent / 'generated'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name='Rain Swift • gloves'
sc.render.fps=20
sc.frame_start=0
sc.frame_end=150
sc.unit_settings.system='METRIC'
sc.unit_settings.length_unit='MILLIMETERS'
sc.render.engine='BLENDER_EEVEE_NEXT'
sc.view_settings.view_transform='Standard'

# All components share a single colour attribute material to limit draw calls.
def dye(hexcode):
    rgb=[((hexcode>>s)&255)/255 for s in (16,8,0)]
    return (*[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in rgb],1.0)
mat=bpy.data.materials.new("Rough waxed hide and cotton")
mat.use_nodes=True
shader=mat.node_tree.nodes.get('Principled BSDF')
colors=mat.node_tree.nodes.new("ShaderNodeVertexColor")
colors.layer_name='Dye'
colors.location=(-340,340)
mat.node_tree.links.new(colors.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.83
nut=0xA0552E
rust=0xC67337
honey=0xE99D4B
soft=0xF7BB69
buff=0xFFCD88
welt=0x9B502D
band=0x673729
buckle=0xF5AD47
shadow=0x45291F
seam=0xFFDA91
twill=0x788653
rib=0x526240
tube=0x647447
gold=0xFFCE6C

def blend(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(dye(a),dye(b)))

def cv(p,side=1):
    x,y,z=p
    return V((side*x,-z,y))
def mm(p,side=1):return cv(p,side)*.001

def smooth(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)
class Cloth:
    def __init__(self,side):
        self.side=side
        self.vertices=[];self.colors=[];self.faces=[];self.weights={}
    def add(self,p,color,bone='Wrist'):
        i=len(self.vertices)
        self.vertices.append(mm(p,self.side))
        self.colors.append(dye(color) if isinstance(color,int) else color)
        if isinstance(bone,str):bone={bone:1}
        for b,w in bone.items():
            if w>.00001:self.weights.setdefault(b,[]).append((i,w))
        return i
    def join(self,a,b,opening=False):
        for i in range(len(a)):
            if opening and 1<=i<5:continue
            j=(i+1)%len(a)
            self.faces.append((a[i],a[j],b[j],b[i]))
    def cap(self,a,p,col,bone='Wrist'):
        k=self.add(p,col,bone)
        for i in range(0,len(a),2):
            self.faces.append((a[i],a[i+1],a[(i+2)%len(a)],k))
    def build(self,name,rig,subd=0):
        data=bpy.data.meshes.new(name)
        data.from_pydata(self.vertices,[],self.faces)
        bm=bmesh.new();bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        assert all(e.is_manifold for e in bm.edges), name+' has an open seam'
        bm.to_mesh(data);bm.free()
        data.update()
        data.materials.append(mat)
        for f in data.polygons:f.use_smooth=True
        attr=data.color_attributes.new('Dye','BYTE_COLOR','POINT')
        for i,c in enumerate(self.colors):attr.data[i].color=c
        obj=bpy.data.objects.new(name,data)
        sc.collection.objects.link(obj)
        if subd:
            mod=obj.modifiers.new("Soft leather | editable cage","SUBSURF")
            mod.levels=subd;mod.render_levels=2
        if rig:
            obj.parent=rig
            for b,weights in self.weights.items():
                vg=obj.vertex_groups.new(name=b+'_'+('R' if self.side==1 else 'L'))
                for i,w in weights:vg.add([i],w,'REPLACE')
            deform=obj.modifiers.new('Hand articulation','ARMATURE')
            deform.object=rig;deform.use_deform_preserve_volume=False
        return obj
    def loft(self,profile,n=20):
        prev=None
        for row in profile:
            z,rx,ry,c,*shift=row
            x,y=shift if shift else (0,0)
            a=[self.add((x+rx*cos(j*2*pi/n),y+ry*sin(j*2*pi/n),z),c) for j in range(n)]
            if prev:self.join(prev,a)
            else:self.faces.append(a[::-1])
            prev=a
        self.faces.append(a)
    def cord(self,curve,r,col,n=6):
        v=list(map(V,curve))
        prev=None
        for i,p in enumerate(v):
            aim=(v[min(i+1,len(v)-1)]-v[max(i-1,0)]).normalized()
            if i==0:u=aim.orthogonal().normalized()
            w=aim.cross(u).normalized()
            u=w.cross(aim).normalized()
            a=[self.add(p+r*(u*cos(j*2*pi/n)+w*sin(j*2*pi/n)),col) for j in range(n)]
            if prev:self.join(prev,a)
            else:self.faces.append(a[::-1])
            prev=a
        self.faces.append(a)
    def rivet(self,origin,axis,rows,n=16):
        p=V(origin)
        d=V(axis).normalized()
        u=V((0,0,1))
        v=d.cross(u).normalized()
        prev=None
        for length,r,c in rows:
            a=[self.add(p+d*length+r*(u*cos(j*2*pi/n)+v*sin(j*2*pi/n)),c) for j in range(n)]
            if prev:self.join(prev,a)
            else:self.faces.append(a[::-1])
            prev=a
        self.faces.append(a)

# A continuous palm with a side opening for the thumb, and shared webs
# beneath the four fingers. Smooth skin weights cross each joint.
digits=['Index','Middle','Ring','Little']
lengths=[111,118,108,88]
widths=[21.9,22.2,21.3,19.3]
joints=[0,.415,.729,1]
def finger(i,t):
    return V((0,53-35*i,(-26 if i==3 else -31)-lengths[i]*t))
def weights(d,t):
    last='Wrist'
    for j,k in enumerate(joints[:3]):
        b=d+str(j+1)
        radius=.165 if j==0 else .148
        if t<k-radius:return {last:1}
        if t<=k+radius:
            f=smooth((t-k+radius)/(2*radius))
            return {last:1-f,b:f}
        last=b
    return {last:1}

def thumb(t,kind='Free',s=1):
    a=V((-10,43,6))
    v=V((-45,84,14))
    b=V((-80,82,-24))
    if kind=='Open':v=V((-48,76,11));b=V((-93,74,-21))
    if kind=='Loose':v=V((-41,82,20));b=V((-82,77,-15))
    if kind=='Point':b=V((-77,83,-35))
    if kind=='Flat':v=V((-53,81,9));b=V((-94,87,-27))
    if kind=='Shell':v=V((-49,83,50));b=V((-100,56,60))
    if kind=='Grip':v=V((-46,84,21));b=V((-86,52,-5))
    if kind in ['Pistol','Pull','Long','LongPull','Support']:
        if s<0 or kind=='Support':v=V((-49,79,-12));b=V((-54,55,-74))
        elif kind.startswith('Long'):v=V((-44,99,-19));b=V((-102,44,-51))
        else:v=V((-34,19,99));b=V((-106,25,62))
    if kind=='Drive':v=V((-43,82,64));b=V((-85,50,51))
    if kind=='Button':v=V((-38,61,61));b=V((-54,107,103))
    if kind=='Press':v=V((-35,73,54));b=V((-54,123,81))
    return (1-t)**2*a+2*t*(1-t)*v+t*t*b

def build_glove(side,rig):
    c=Cloth(side)
    rim=[];roots=[]
    for i,d in enumerate(digits):
        y=53-i*35
        a=[c.add((30,y,-32),honey,{d+'1':.33,'Wrist':.67})]
        if i:a.extend([roots[i-1][7],roots[i-1][6],roots[i-1][5]])
        else:a.extend([c.add((25,70,-30),soft),c.add((0,72,-30),soft),c.add((-23,69,-29),honey)])
        a.append(c.add((-24,y,-30),rust,{d+'1':.33,'Wrist':.67}))
        for x in (-22,0,24):
            a.append(c.add((x,y-17.5,-24 if i==3 else -30),rust if i==3 else nut))
        roots.append(a)
    rim.extend(roots[0][1:4])
    for a in roots:rim.extend(a[4:6])
    rim.extend(roots[-1][6:])
    for i in range(3,-1,-1):
        rim.append(roots[i][0])
        if i:rim.append(roots[i][1])
    def ring(z,rx,ry,dy,opening=False):
        out=[]
        for j,k in enumerate(rim):
            q=c.vertices[k]
            u=q.x*side/.03; v=q.z/.07
            if opening and 1<j<5:out.append(None)
            else:
                tint=blend(rust,honey,max(0,min(1,.41+.58*u+.18*v)))
                out.append(c.add((u*rx*(1.23-.29*v*v),v*ry*(1.075-.11*u*u)+dy,z),tint))
        return out
    mid=ring(1,39,72,0,True)
    heel=ring(36,37,62,-4);wrist=ring(71,31,44,-10)
    c.join(rim,mid,True);c.join(mid,heel,True);c.join(heel,wrist)
    c.cap(wrist,(0,-10,71),rust)
    for i,d in enumerate(digits):
        prev=roots[i]
        for t,w,clr in [
          (.107,1.04,honey),(.217,1.08,honey),(.34,1.04,honey),(.407,.985,rust),
          (.468,1.017,honey),(.620,1.027,soft),(.729,.99,honey),(.807,.99,soft),
          (.897,.823,soft),(.960,.546,buff),(.987,.275,buff)]:
            p=finger(i,t)
            r=widths[i]*w
            a=[]
            for k in range(8):
                phase=k*pi/4
                shade=blend(rust,clr,.87+.13*cos(phase))
                if k==3 and t<.75:shade=blend(nut,clr,.52)
                if k==7 and t<=.82:shade=blend(rust,clr,.81)
                a.append(c.add(p+V((1.06*r*cos(phase),r*sin(phase),0)),shade,weights(d,t)))
            c.join(prev,a);prev=a
        c.cap(prev,finger(i,1),buff,d+'3')
    prev=[*rim[1:6],mid[5],*heel[1:6][::-1],mid[1]]
    for t,r,clr in [(.17,35,rust),(.32,34,honey),(.455,32,honey),(.586,30,soft),
                      (.684,28,honey),(.77,27,soft),(.84,25.2,soft),(.921,19,buff),(.974,10,buff)]:
        v=(thumb(t+.001)-thumb(t-.001)).normalized()
        u=V((-v.y,v.x,0)).normalized();w=v.cross(u).normalized()
        a=[]
        for j in range(12):
            # Tuck the thumb gusset into a narrow raised seam. The groove
            # shares the underlying weights, so it stays flush through a curl.
            phase=(j+7)*pi/6
            seam_fade=smooth((t-.18)/.28)*smooth((.99-t)/.14)
            if j in [8,10]:phase+=(9-j)*seam_fade*.291
            seam_height=(2.2 if j==9 else .3 if j in [8,10] else 0)
            p=thumb(t)+(r+seam_fade*seam_height)*(u*cos(phase)+w*sin(phase))
            shade=blend(rust,clr,.94+.06*sin(phase)) if j not in [5,6] else blend(nut,clr,.62)
            if j==9:shade=blend(welt,clr,1-.82*seam_fade)
            if j==10:shade=blend(buff,clr,1-.72*seam_fade)
            a.append(c.add(p,shade,weights('Thumb',t)))
        c.join(prev,a);prev=a
    c.cap(prev,thumb(1),buff,'Thumb3')
    name='Glove_'+('R' if side==1 else 'L')
    return c.build(name,rig,1)

def wriststrap(side,rig):
    c=Cloth(side)
    c.loft([(19,34,54,nut,-1,-4),(20,44,67,nut,-1,-4),(23,48,73,welt,-1,-4),
      (27,49,73,band,-1,-4),(30,48,72,shadow,-1,-5),(33,49,73,band,-1,-5),
      (55,46,68,0x7E3A25,-1,-7),(66,44,64,band,-1,-9),(70,44,62,shadow,-2,-10),
      (74,41,58,band,-2,-10),(77,35,50,shadow,-2,-10)],28)
    # Burnished edge, basket stitch, and keeper with an inset brass snap.
    for z,rx,ry,dy in [(26,49,73,-4),(65,44.5,64.5,-9)]:
        for i in range(13):
            a=i*.22
            curve=[(-1+rx*cos(a+t),dy+ry*sin(a+t),z) for t in [0,.07,.14]]
            c.cord(curve,1.23,seam,4)
    c.rivet((34,36,45),(.84,.53,0),[(-10,15,band),(-4,20,nut),(3,20,band),(6,18,welt),(6.5,14,shadow),
                                              (8,12,band),(9,12,buckle),(12,10.5,gold),(13,8,buckle),(14,4,0xB76F26)])
    return c.build('Strap_'+('R' if side==1 else 'L'),rig)

def sleeve(side):
    c=Cloth(side)
    c.loft([(-10,37,40,shadow),(0,55,55,rib),(18,56,55,tube),(64,60,61,rib),(105,52,52,rib)])
    for i in range(4):
        z=8+i*12;r=56+i*1.45
        c.loft([(z-6,r-4,r-4,rib),(z-3,r,r,tube),(z,r+1,r+1,0x798657),
            (z+4,r,r,tube),(z+7,r-3,r-3,rib)],20)
    c.loft([(42,53,53,0x37422c),(44,66,65,0x4A552E),(51,72,72,0x67773E),
        (60,76,75,twill),(72,78,77,0x818E55),(84,78,78,twill),(119,81,83,twill),
        (159,83,84,twill),(173,81,80,0x626E42),(177,79,79,0x546436),(189,86,82,twill),
        (241,94,94,twill),(302,100,101,twill),(350,97,101,twill),(410,84,84,rib)],28)
    for z in [97,123]:
        for y0,w,clr in [(-3,7,rib),(2,5,gold)]:
            c.cord([(x,y0+82-x*x*.0062+.046*(z-111),z+abs(x)*.46) for x in [-32,-16,-5,0,5,16,32]],w,clr,8)
    for x in [-1,1]:
        c.cord([(x*66,38,63),(x*71,40,128),(x*72,41,162),(x*68,38,175),(x*77,42,200)],1.7,0x55633A)
    return c.build('Sleeve_'+('R' if side==1 else 'L'),None)

def rig(side):
    suffix='_'+('R' if side==1 else 'L')
    data=bpy.data.armatures.new('Skeleton'+suffix)
    obj=bpy.data.objects.new('Gauntlet'+suffix,data)
    sc.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    data.display_type='STICK'
    bpy.ops.object.mode_set(mode='EDIT')
    def bone(name,a,b,parent=None):
        x=data.edit_bones.new(name+suffix)
        x.head=mm(a,side);x.tail=mm(b,side)
        x.use_connect=False
        if parent:x.parent=parent
        return x
    palm=bone('Wrist',(0,-10,65),(0,-10,-17))
    for i,d in enumerate(digits):
        parent=palm
        for j in range(3):
            parent=bone(d+str(j+1),finger(i,joints[j]),finger(i,joints[j+1]),parent)
    parent=palm
    for j in range(3):
        parent=bone('Thumb'+str(j+1),thumb(joints[j]),thumb(joints[j+1]),parent)
    bpy.ops.object.mode_set(mode='OBJECT');obj.select_set(False)
    return obj

poses=['Free','Loose','Open','Point','Flat','Shell','Grip','Pistol','Pull','Long','LongPull','Support','Drive','Button','Press','Free']
def animate(s,arm):
    suffix='_'+('R' if s==1 else 'L')
    previous={}
    for index,kind in enumerate(poses):
        frame=index*10
        def key(d,p,q):
            b=arm.pose.bones[d+suffix]
            # Set a delta in the local coordinates of each phalanx.
            rest=b.bone.matrix_local.to_quaternion()
            rot=rest.inverted() @ p.inverted() @ q @ rest
            if d in previous: rot.make_compatible(previous[d])
            previous[d]=rot.copy()
            b.rotation_mode='QUATERNION';b.rotation_quaternion=rot
            b.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=d)
        for i,d in enumerate(digits):
            start=.22+i*.083;arc=.88+i*.195;spread=(1.5-i)*.069
            if kind=='Loose':start+=.09;arc+=.22
            if kind=='Open':start-=.09;arc-=.18
            if kind=='Point' and i==0:start=.03;arc=.28
            if kind=='Flat':start=.04;arc=.35;spread=(1.5-i)*.195
            if kind=='Shell':start=.60;arc=1.12;spread=0
            if kind in ['Drive','Button','Press']:start=.135;arc=2.79;spread=0
            if kind in ['Grip','Pistol','Pull','Long','LongPull','Support']:
                start=.525;arc=2.91;spread=0
                if kind in ['Pistol','Pull','Long','LongPull','Support']:
                    trigger=s>0 and i==0 and kind!='Support'
                    if trigger:
                        start=-.17 if kind.startswith('Long') else .245
                        arc=2.45 if kind.startswith('Long') else 2.25
                        if kind.endswith('Pull'):arc+=.32
                        spread=.055
                    elif s<0 or kind=='Support':arc=2.37
            parent=Quaternion()
            for j in range(3):
                factor=(joints[j]+joints[j+1])*.5
                angle=start+factor*arc
                q=Quaternion((0,0,1),angle*s) @ Quaternion((1,0,0),spread)
                key(d+str(j+1),parent,q);parent=q
        parent=Quaternion()
        for j in range(3):
            def direction(action):
                return cv(thumb(joints[j+1],action,s)-thumb(joints[j],action,s),s).normalized()
            q=direction('Free').rotation_difference(direction(kind))
            key('Thumb'+str(j+1),parent,q);parent=q
    arm.animation_data.action.name='Grasp'+suffix
    for f in arm.animation_data.action.fcurves:
        for k in f.keyframe_points:k.interpolation='LINEAR'

for side in (-1,1):
    hand=rig(side)
    build_glove(side,hand)
    wriststrap(side,hand)
    jacket=sleeve(side)
    hand.location.x=side*.14
    jacket.location=mm((138,-10,67),side)
    animate(side,hand)

for i,kind in enumerate(poses):sc.timeline_markers.new(kind,frame=i*10)
sc.frame_set(0)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        space=area.spaces.active
        space.clip_start=.001
        space.shading.type='SOLID';space.shading.color_type='VERTEX'
        space.overlay.show_floor=False;space.overlay.show_axis_x=False;space.overlay.show_axis_y=False
        space.region_3d.view_location=(0,-.096,0)
        space.region_3d.view_distance=.71
        space.region_3d.view_rotation=Quaternion((1,0,0),radians(22))
        space.region_3d.view_perspective='ORTHO'
bpy.ops.object.select_all(action='DESELECT')
sc['Pose pads']=' | '.join(str(i*10)+' '+p for i,p in enumerate(poses))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'hands.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'hands.glb'),export_format='GLB',export_apply=True,
    export_texcoords=False,export_extras=True,export_yup=True,export_normals=True,
    export_animations=True,export_animation_mode='SCENE',export_frame_range=True,
    export_optimize_animation_size=True,export_frame_step=5,
    export_force_sampling=True,export_materials='EXPORT')
