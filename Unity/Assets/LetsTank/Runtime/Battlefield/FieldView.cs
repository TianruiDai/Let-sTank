using System.Collections.Generic;
using UnityEngine;
using static LetsTank.Battlefield;

namespace LetsTank
{
    // Mesh bindings survive snapshot replacements. Cosmetic fragments and smoke
    // are reconstructed from a timestamp and never enter authoritative physics.
    public sealed class FieldView : System.IDisposable
    {
        sealed class Visual
        {
            public Transform root, art, left, right, turret, mantlet, prop, gear, arm;
            public long mask;
            public Transform[] blocks;
            public bool dead;
        }
        readonly Transform parent;
        Transform scene;
        Visual[] visuals;
        readonly List<Visual> allies = new List<Visual>();
        readonly List<Transform> particles = new List<Transform>();
        readonly List<Renderer> surfaces = new List<Renderer>();
        int cursor, mode = -1;
        string layoutId = "";
        string revision = "";
        MapGroundView ground;

        static readonly Color Sand = new Color(.91f,.69f,.46f);
        static readonly Color Stone = new Color(.71f,.44f,.29f);
        static readonly Color Bone = new Color(1,.87f,.68f);
        static readonly Color Steel = new Color(.17f,.19f,.22f);
        static readonly Color Rust = new Color(.68f,.23f,.14f);
        static readonly Color Khaki = new Color(.45f,.41f,.28f);
        static readonly Color Green = new Color(.22f,.41f,.3f);
        static readonly Color Bright = new Color(1,.76f,.25f);
        static readonly Color Orange = new Color(1,.38f,.15f);
        static readonly Color Smoke = new Color(.39f,.34f,.34f);

        public FieldView(Transform parent) { this.parent=parent; }

        static Transform Root(string name,Transform parent)
        {
            var t=new GameObject(name).transform;
            t.SetParent(parent,false);
            return t;
        }
        static Transform Shape(Transform parent,Color color,Vector3 position,Vector3 size,
            PrimitiveType type=PrimitiveType.Cube)
        {
            var g=GameObject.CreatePrimitive(type);
            var col=g.GetComponent<Collider>();
            if(col) { col.enabled=false; Object.Destroy(col); }
            g.GetComponent<Renderer>().sharedMaterial=Art.Paint(color);
            var t=g.transform;
            t.SetParent(parent,false);
            t.localPosition=position;
            t.localScale=size;
            return t;
        }
        static Transform Find(Transform parent,string name)
        {
            foreach(Transform t in parent.GetComponentsInChildren<Transform>(true))
                if(t.name==name) return t;
            return null;
        }
        static void Paper(Transform parent)
        {
            Shape(parent,Khaki,V(0,.58f,0),V(.11f,1.16f,.1f));
            Shape(parent,Bone,V(0,1.46f,0),V(1.54f,1.54f,.12f));
            for(int i=0;i<10;i++)
            {
                float size=1.36f-.136f*i;
                Color ink=i>=8 ? (i==8 ? Rust:Bright) : (i%2==0 ? Steel:Bone);
                Shape(parent,ink,V(0,1.46f,.063f+.004f*i),V(size,.002f,size),PrimitiveType.Cylinder)
                    .localRotation=Quaternion.Euler(90,0,0);
            }
        }
        static void Palm(Transform parent)
        {
            Shape(parent,Stone,V(0,2.65f,0),V(.38f,2.65f,.38f),PrimitiveType.Cylinder);
            for (int k=0;k<11;k++)
            {
                var rot=Quaternion.Euler(k%3*19-17,k*137,0);
                Shape(parent,k%2==0?Green:Khaki,V(0,5.3f,0)+rot*Vector3.forward*1.18f,
                    V(.48f,.15f,2.62f)).localRotation=rot;
            }
        }
        static void Truck(Transform parent)
        {
            Shape(parent,Steel,V(0,.74f,0),V(2.23f,.49f,5.55f));
            Shape(parent,Khaki,V(0,1.25f,1.85f),V(2.34f,.88f,1.84f));
            Shape(parent,Steel,V(0,1.94f,1.75f),V(2.24f,.58f,.88f));
            Shape(parent,Khaki,V(0,2.29f,1.66f),V(2.35f,.15f,1.2f));
            Shape(parent,Sand,V(0,1.76f,-.97f),V(2.3f,1.66f,3.61f));
            for(int k=0;k<4;k++)
                Shape(parent,Steel,V(k%2==0?-1:1,.47f,k<2?1.65f:-1.65f),
                    V(.96f,.22f,.96f),PrimitiveType.Cylinder).localRotation=Quaternion.Euler(0,0,90);
        }
        static void Emplacement(Transform t)
        {
            Shape(t,Steel,V(0,.26f,0),V(2.6f,.52f,2.9f));
            Shape(t,Khaki,V(0,1.08f,0),V(1.9f,1.28f,1.37f));
            foreach (int sign in new[]{-1,1})
            {
                Shape(t,Khaki,V(sign*.74f,1.57f,.68f),V(.57f,1.12f,.12f));
                Shape(t,Steel,V(sign*.28f,1.79f,.87f),V(.12f,.12f,2.6f)).localRotation=Quaternion.Euler(-27,0,0);
            }
        }
        static void Wire(Transform t)
        {
            for(int k=-1;k<=1;k++)
                Shape(t,Khaki,V(1.58f*k,.55f,0),V(.085f,1.1f,.11f)).localRotation=Quaternion.Euler(10*k,0,5);
            for(int k=0;k<3;k++)
                Shape(t,Steel,V(0,.26f+.35f*k,0),V(3.38f,.039f,.05f)).localRotation=Quaternion.Euler(0,0,k==1?-7:0);
        }
        Visual Build(Site s)
        {
            var v=new Visual { root=Root(s.label,scene) };
            var t=v.root;
            t.localPosition=s.origin; t.localRotation=Quaternion.Euler(0,s.yaw,0);
            bool unit=s.unit>=0;
            string key=unit?"Axis_"+s.role+"_body":s.kind;
            var g=Art.Spawn(unit?"opposition":"oasis",key,t);
            if (g)
            {
                v.art=g.transform;
                v.art.localPosition=Vector3.zero;
                // FieldContacts fixes the gate hinge at local +2.92 m and
                // the bar extends towards -X. Do not turn the hinge around.
                v.art.localRotation=s.kind=="gate"?Quaternion.identity:Quaternion.Euler(0,180,0);
                switch (s.kind)
                {
                    case "gate":
                        v.arm=Find(v.art,"Pivot");
                        break;
                    case "tank":
                        v.turret=Find(v.art,"Axis_tank_turret");
                        v.mantlet=Find(v.art,"Axis_tank_mantlet");
                        break;
                    case "plane":
                        v.prop=Find(v.art,"Axis_plane_prop");
                        v.gear=Find(v.art,"Axis_plane_gear");
                        break;
                    case "soldier":
                        v.left=Find(v.art,"Axis_"+s.role+"_left");
                        v.right=Find(v.art,"Axis_"+s.role+"_right");
                        break;
                }
                return v;
            }

            // Fallback for missing scenery in development builds.
            switch(s.kind)
            {
                case "paper": Paper(t); break;
                case "palm": Palm(t); break;
                case "wire": Wire(t); break;
                case "truck": Truck(t); break;
                case "flak": Emplacement(t); break;
                case "gate":
                    Shape(t,Khaki,V(2.92f,.69f,0),V(.27f,1.38f,.34f));
                    v.arm=Root("Pivot",t);
                    v.arm.localPosition=V(2.92f,1.14f,0);
                    for(int k=0;k<10;k++)
                        Shape(v.arm,k%2==0?Bone:Rust,V(-.295f-.59f*k,0,0),V(.59f,.2f,.14f));
                    break;
                default:
                    v.art=Shape(t,unit?Khaki:Stone,V(0,s.size.y*.5f,0),s.size);
                    break;
            }
            return v;
        }

        static void Rebuild(Visual v,Site s,long mask)
        {
            if(v.mask==mask) return;
            v.mask=mask;
            v.art.gameObject.SetActive(mask==0);
            if(v.blocks==null) v.blocks=new Transform[Columns(s)];
            for(int k=0;k<v.blocks.Length;k++)
            {
                bool show=mask!=0 && (mask&(1L<<k))==0;
                if(show && !v.blocks[k])
                {
                    Column(s,k,out var c,out var size);
                    v.blocks[k]=Shape(v.root,k==34?Stone:Bone,c,size);
                }
                if(v.blocks[k]) v.blocks[k].gameObject.SetActive(show);
            }
        }

        void Landscape(int type, MapDocument map)
        {
            bool authored = map != null && map.version >= 2;
            if (authored) ground = new MapGroundView(scene, map, Sand);
            else Shape(scene,type==0?new Color(.69f,.72f,.58f):Sand,V(0,-.35f,0),V(460,.7f,460));
            if (type==0) return;
            var rng=new System.Random(1942);
            for(int k=0;k<68;k++)
            {
                float radius=143+rng.Next(38),height=rng.Next(14,40);
                float angle=k*137.5f;
                Vector3 p=Quaternion.Euler(0,angle,0)*V(0,-height*.15f,radius);
                var hill=Shape(scene,k%2==0?Stone:Sand,p,V(56,height,32),PrimitiveType.Sphere);
                hill.localRotation=Quaternion.Euler(rng.Next(-9,10),angle,0);
            }
            if (authored) return;
            if(type==3)
            {
                for(int i=0;i<=5;++i)
                {
                    Shape(scene,Bone,V(0,.007f,i*10),V(25,.01f,.09f));
                    for(int j=0;j<2;j++)
                        Shape(scene,Rust,V(j==0?-10:10,.012f,i*10),V(1,.016f,.14f));
                }
                for (int k=0;k<2;k++)
                    Shape(scene,Stone,V(k==0?-17:17,1.05f,27),V(.41f,2.1f,64));
                Shape(scene,Stone,V(0,2.27f,59),V(34,4.55f,.61f));
                return;
            }
            Shape(scene,new Color(.76f,.56f,.4f),V(24,.005f,37),V(10,.01f,95));
            for(int i=0;i<20;i++) Shape(scene,Bone,V(24,.016f,i*4.6f-7),V(.18f,.015f,2.5f));
            for(int i=0;i<116;i++)
            {
                float x=rng.Next(-76,76), z=rng.Next(-53,87);
                if((x*x+z*z)<36) continue;
                float width=rng.Next(9,35)*.01f;
                Shape(scene,i%2==0?Stone:Bone,V(x,0,z),V(width,.13f,width*1.38f)).localRotation=
                    Quaternion.Euler(i*27,i*49,12);
            }
        }

        public void Dispose()
        {
            if(scene) { scene.gameObject.SetActive(false); Object.Destroy(scene.gameObject); }
            ground?.Dispose();
            ground=null;
            scene=null;
        }

        void BuildScene(WorldState w)
        {
            Dispose();
            mode=w.mode; layoutId=w.mapId ?? ""; revision=w.mapRevision ?? "";
            scene=Root("Field",parent);
            particles.Clear(); surfaces.Clear(); allies.Clear();
            Landscape(mode,MapLibrary.For(w));
            var sites=FieldLayout.For(w);
            visuals=new Visual[sites.Length];
            for(int i=0;i<sites.Length;i++) visuals[i]=Build(sites[i]);
        }

        Transform Fx(Vector3 pos,Vector3 size,Color color)
        {
            if(cursor==particles.Count)
            {
                var t=Shape(scene,color,pos,size);
                particles.Add(t); surfaces.Add(t.GetComponent<Renderer>());
            }
            var block=particles[cursor];
            if(!block.gameObject.activeSelf) block.gameObject.SetActive(true);
            block.localPosition=pos; block.localScale=size; block.localRotation=Quaternion.identity;
            surfaces[cursor++].sharedMaterial=Art.Paint(color);
            return block;
        }
        void Streak(Vector3 start,Vector3 end,float width,Color color)
        {
            Vector3 d=end-start;
            if (d.sqrMagnitude<.00001f) return;
            Fx((start+end)*.5f,V(width,width,d.magnitude),color).localRotation=Quaternion.LookRotation(d);
        }
        void SmokePuff(Vector3 p,float seconds,bool fire)
        {
            float t=Mathf.Clamp01(seconds/.74f);
            if(t<.23f && fire) Fx(p,Vector3.one*(1+t*6),Bright);
            for(int i=0;i<8;i++)
            {
                float r=.68f+i*.13f;
                Vector3 step=V(Mathf.Sin(i*17)*t*r, t*(1.88f+r)-1.4f*t*t,Mathf.Cos(i*17)*t*r);
                float size=(.36f+.07f*i)*(1-t*t);
                var particle=Fx(p+step,Vector3.one*size,fire?(t<.33f?Orange:Smoke):Stone);
                particle.localRotation=Quaternion.Euler(i*23+t*168,i*42,t*77);
            }
        }
        void Effects(WorldState w)
        {
            cursor=0;
            foreach (var r in w.field.rounds)
                Streak(r.position-r.velocity*.013f,r.position,r.type=="AP"||r.type=="HE"?.083f:.031f,r.from>=0?Orange:Bright);
            foreach (var fx in w.field.effects)
            {
                if (fx.kind==4) Fx(fx.a,Vector3.one*.13f,Steel);
                else if(fx.kind>=2) SmokePuff(fx.a,w.time-fx.born,fx.kind==2);
                else Streak(fx.a,fx.b,.016f,fx.kind==0?Bright:Orange);
            }
            while (cursor<particles.Count) particles[cursor++].gameObject.SetActive(false);
        }

        static void Pose(Visual v,FieldActor a,float time,bool dead,float groundY = 0)
        {
            v.root.localPosition=a.position;
            v.root.localRotation=Quaternion.Euler(-a.pitch,a.yaw,a.roll);
            if(v.left) v.left.localRotation=Quaternion.Euler(28*a.gait,0,0);
            if(v.right) v.right.localRotation=Quaternion.Euler(-28*a.gait,0,0);
            if(v.prop && !dead) v.prop.localRotation=Quaternion.Euler(0,0,time*1400);
            if(v.gear) v.gear.gameObject.SetActive(a.position.y-groundY<1.6f);
            if(v.turret)
            {
                // Elevation belongs to the gun assembly, never the chassis.
                v.root.localRotation=Quaternion.Euler(0,a.yaw,0);
                v.turret.localRotation=Quaternion.Euler(0,a.turret,0);
                if(v.mantlet) v.mantlet.localRotation=Quaternion.Euler(a.pitch,0,0);
            }
            if(dead && !v.dead)
                foreach(var r in v.root.GetComponentsInChildren<Renderer>()) r.sharedMaterial=Art.Paint(Smoke);
            v.dead=dead;
        }

        public void Draw(WorldState w)
        {
            if(w.field==null) return;
            if(!scene || w.mode!=mode || (w.mapId ?? "")!=layoutId || (w.mapRevision ?? "")!=revision) BuildScene(w);
            var f=w.field;
            ground?.SetComplete(f.goalReached);
            var sites=FieldLayout.For(w);
            for (int i=0;i<sites.Length;++i)
            {
                Site s=sites[i];
                Visual v=visuals[i];
                bool dead=f.hp[i]<=0;
                if(v.dead && !dead)
                {
                    v.root.gameObject.SetActive(false);
                    Object.Destroy(v.root.gameObject);
                    visuals[i]=v=Build(s);
                }
                bool show=!dead || s.Wreck;
                if(v.root.gameObject.activeSelf!=show) v.root.gameObject.SetActive(show);
                if(!show) continue;
                if(s.unit>=0)
                {
                    var actor=f.units[s.unit];
                    Pose(v,actor,w.time,dead,s.kind=="plane"?MapLibrary.Ground(w,actor.position):0);
                }
                if(s.Masonry) Rebuild(v,s,f.holes[i]);
                if(v.arm) v.arm.localRotation=Quaternion.Euler(0,0,f.gate?-88:0);
            }
            for(int i=0;i<f.allies.Count;i++)
            {
                if (allies.Count<=i)
                {
                    var v=Build(new Site("soldier",0,0,0,0,"rifle"));
                    Shape(v.root,new Color(.14f,.79f,.79f),V(0,2.07f,0),V(.35f,.12f,.12f));
                    Shape(v.root,new Color(.14f,.79f,.79f),V(0,2.07f,0),V(.12f,.35f,.12f));
                    allies.Add(v);
                }
                allies[i].root.gameObject.SetActive(f.allies[i].health>0);
                Pose(allies[i],f.allies[i],w.time,false);
            }
            for(int i=f.allies.Count;i<allies.Count;i++) allies[i].root.gameObject.SetActive(false);
            Effects(w);
        }
    }
}
