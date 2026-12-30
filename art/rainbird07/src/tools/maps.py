import sys,bpy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from studio import *
sets={'base':['house','tower','tent','palm'],'convoy':['truck','flak','gate','paper'],'storage':['crate','drum','wall','sandbags','cache','wire'],'range':['house','tower','tent','truck','flak','cache','drum','crate','wall','palm','sandbags','wire']}
pos={'base':[(-1.5,0,0),(3.72,1,0),(2.69,-3.99,0),(-5,1.5,0)],'convoy':[(-1.95,0,0),(1.894,-1.05,0),(-.68,3.41,0),(2.934,1.626,0)],'storage':[(-1.89,-1,0),(-.816,-.919,0),(1.116,1.811,0),(-.58,.26,0),(1.103,-.94,0),(-2.326,1.818,0)],'range':[(-2,3,0),(3.2,2,0),(7,.33,0),(-6,-1,0),(3.77,-3.72,0),(1.56,-1.25,0),(-1,-4,0),(-2.6,-3.252,0),(5,-1.624,0),(-5.573,4.161,0),(.192,-3.063,0),(-4.781,-4.596,0)]}
for o in s.objects:
    if o.parent:continue
    if o.name not in sets[key]:
        for m in o.children_recursive:m.hide_render=True
    else:o.location=pos[key][sets[key].index(o.name)]
if key=='range':s.objects['truck'].rotation_euler.z=.33
if key=='convoy':s.objects['truck'].rotation_euler.z=-.28
bpy.context.view_layer.update()
(root/"renders").mkdir(exist_ok=True)
test='test' in sys.argv
output(key,800 if test else 1350,470 if test else 810,3 if test else 12)
framing((4,-9,4.3 if key!='storage' else 5.1),1.67,.08,True)
render()
