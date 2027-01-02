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
            public SentinelView soldier;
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
        BellfoundryStreet street;
        FrontlineEffects front;
        GameObject infantry;

        static readonly Color Sand = new Color(.795f,.682f,.546f);
        static readonly Color Stone = new Color(.61f,.48f,.36f);
        static readonly Color Bone = new Color(.92f,.91f,.84f);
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
        Visual Build(Site s,bool enemy=true)
        {
            var v=new Visual { root=Root(s.label,scene) };
            var t=v.root;
            t.localPosition=s.origin; t.localRotation=Quaternion.Euler(0,s.yaw,0);
            if(street!=null)
            {
                v.art=street.Bind(s,t);
                if(v.art) return v;
            }
            if (enemy && infantry && s.kind=="soldier")
            {
                v.soldier=new SentinelView(infantry.transform,t,s.role);
                return v;
            }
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

        void Rebuild(Visual v,Site s,long mask)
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
                    Color surface=front!=null ? (k==34 ? new Color(.17f,.16f,.15f) : new Color(.31f,.29f,.27f))
                        : street==null ? (k==34?Stone:Bone)
                        : k==34 ? new Color(.21f,.24f,.28f) : new Color(.46f,.25f,.21f);
                    v.blocks[k]=Shape(v.root,surface,c,size);
                }
                if(v.blocks[k]) v.blocks[k].gameObject.SetActive(show);
            }
        }

        void Landscape(int type, MapDocument map)
        {
            bool authored = map != null && map.version >= 2;
            if (type==0)
            {
                Shape(scene,new Color(.69f,.72f,.58f),V(0,-.35f,0),V(460,.7f,460));
                return;
            }
            // Legacy fields have a level deck. Only the original airfield
            // carries the painted strip, never an authored road or the range.
            ground = new MapGroundView(scene, map ?? new MapDocument(), Sand, !authored && type != 3);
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
            var rng = new System.Random(1942);
            for(int i=0;i<116;i++)
            {
                float x=rng.Next(-76,76), z=rng.Next(-53,87);
                if((x*x+z*z)<36 || (Mathf.Abs(x-24)<5.4f && z>-11)) continue;
                float width=rng.Next(9,35)*.01f;
                Shape(scene,i%2==0?Stone:Sand,V(x,0,z),V(width,width*.40f,width*1.38f)).localRotation=
                    Quaternion.Euler(i*27,i*49,12);
            }
        }

        public void Dispose()
        {
            if(scene) { scene.gameObject.SetActive(false); Object.Destroy(scene.gameObject); }
            street?.Dispose();
            street=null;
            front?.Dispose();
            front=null;
            infantry=null;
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
            var map=MapLibrary.For(w);
            Landscape(mode,map);
            if(BellfoundryDirector.AppliesTo(w) && map!=null)
                street=new BellfoundryStreet(scene,map);
            var sites=FieldLayout.For(w);
            if (BellfoundryLocks.Frontline(w))
            {
                front=new FrontlineEffects(scene);
                infantry=SentinelView.Library();
            }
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
            if (front!=null) surfaces[cursor-1].sharedMaterial=front.Tracer(color==Orange);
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
            {
                bool heavy=r.type=="AP" || r.type=="HE" || (front!=null && r.type=="shell");
                float tail=front!=null ? Mathf.Min(.026f,r.age+.003f) : .013f;
                Streak(r.position-r.velocity*tail,r.position,heavy?.083f:.031f,r.from>=0?Orange:Bright);
            }
            foreach (var fx in w.field.effects)
            {
                if (front!=null && fx.kind>=2 && fx.kind!=4) front.Impact(fx,w.time-fx.born);
                else if (fx.kind==4) Fx(fx.a,Vector3.one*.13f,Steel);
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

        public void Draw(WorldState w, Camera eye=null)
        {
            if(w.field==null) return;
            if(!scene || w.mode!=mode || (w.mapId ?? "")!=layoutId || (w.mapRevision ?? "")!=revision) BuildScene(w);
            var f=w.field;
            var focus=eye ? eye.transform.position : w.tank.position;
            street?.Follow(focus,f);
            front?.Begin(w.time,focus,street?.Embers);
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
                    v.soldier?.Draw(actor,f,w.time);
                    if (dead && s.kind=="tank") front?.Wreck(actor.position,i);
                }
                if(s.Masonry) Rebuild(v,s,f.holes[i]);
                if(v.arm) v.arm.localRotation=Quaternion.Euler(0,0,f.gate?-88:0);
            }
            for(int i=0;i<f.allies.Count;i++)
            {
                if (allies.Count<=i)
                {
                    var v=Build(new Site("soldier",0,0,0,0,"rifle"),false);
                    Shape(v.root,new Color(.14f,.79f,.79f),V(0,2.07f,0),V(.35f,.12f,.12f));
                    Shape(v.root,new Color(.14f,.79f,.79f),V(0,2.07f,0),V(.12f,.35f,.12f));
                    allies.Add(v);
                }
                allies[i].root.gameObject.SetActive(f.allies[i].health>0);
                Pose(allies[i],f.allies[i],w.time,false);
            }
            for(int i=f.allies.Count;i<allies.Count;i++) allies[i].root.gameObject.SetActive(false);
            Effects(w);
            front?.End();
        }
    }

    // One fixed billboard batch and one unshadowed light for the entire district.
    // Rebuild from the host clock, so joining mid-battle shows existing wreck fires
    // without replicating individual smoke particles or advancing a second clock.
    internal sealed class FrontlineEffects : System.IDisposable
    {
        static readonly Vector3[] Rooftops = {
            new Vector3(-30.6f,5,5), new Vector3(14.1f,5,10.2f), new Vector3(-12.5f,5,39),
            new Vector3(49,5,43.5f), new Vector3(-4.3f,5,17), new Vector3(30.8f,5,62)
        };
        static readonly Color Flame = new Color(1,.28f,.035f,.92f);
        static readonly Color Hot = new Color(1,.77f,.32f,1);
        readonly ParticleSystem.Particle[] buffer = new ParticleSystem.Particle[256];
        readonly ParticleSystem clouds;
        readonly Light flash;
        readonly Material smoke, incoming, friendly;
        Vector3 focus;
        float time, best;
        int count;

        public FrontlineEffects(Transform parent)
        {
            incoming=Glow(new Color(1,.23f,.05f));
            friendly=Glow(new Color(1,.73f,.23f));
            flash=Art.Group("炮火反光",parent).gameObject.AddComponent<Light>();
            flash.type=LightType.Point;
            flash.shadows=LightShadows.None;
            flash.color=new Color(1,.46f,.15f);
            flash.enabled=false;
            var shader=Resources.Load<Shader>("BellfoundryDrizzle");
            if (!shader) return;
            smoke=new Material(shader) { name="前线烟尘" };
            clouds=Art.Group("前线烟尘",parent).gameObject.AddComponent<ParticleSystem>();
            clouds.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main=clouds.main;
            main.simulationSpace=ParticleSystemSimulationSpace.Local;
            main.maxParticles=buffer.Length;
            main.playOnAwake=false;
            var emission=clouds.emission;
            emission.enabled=false;
            var renderer=clouds.GetComponent<ParticleSystemRenderer>();
            renderer.sharedMaterial=smoke;
            renderer.renderMode=ParticleSystemRenderMode.Billboard;
            renderer.sortMode=ParticleSystemSortMode.Distance;
            renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            renderer.receiveShadows=false;
            clouds.Play();
            clouds.Pause();
        }

        static Material Glow(Color tint)
        {
            var mat=new Material(Art.Paint(tint));
            mat.EnableKeyword("_EMISSION");
            mat.SetColor("_EmissionColor",tint*2.8f);
            return mat;
        }

        public Material Tracer(bool hostile) => hostile ? incoming : friendly;

        void Puff(Vector3 position,float size,Color color,float angle=0)
        {
            if (count==buffer.Length) return;
            buffer[count++]=new ParticleSystem.Particle {
                position=position, startSize=size, startColor=color, rotation=angle,
                startLifetime=1, remainingLifetime=1
            };
        }

        void LightAt(Vector3 p,float intensity,float range)
        {
            float score=intensity/(16+(p-focus).sqrMagnitude);
            if (score<=best) return;
            best=score;
            flash.transform.localPosition=p;
            flash.intensity=intensity;
            flash.range=range;
        }

        void Plume(Vector3 p,int seed,float scale,bool embers)
        {
            // The transparent drizzle shader has no fog pass. Fade the smoke
            // with its supporting roof so it cannot float over an invisible street.
            float distance=Vector3.Distance(focus,p);
            float haze=1-Mathf.SmoothStep(0,1,(distance-20)/75);
            for (int j=0;j<12;++j)
            {
                float u=Mathf.Repeat(time*.19f+j/12f+seed*.21f,1);
                float phase=seed+j*3.8f;
                var drift=new Vector3(3*u*u+.44f*Mathf.Sin(phase+u*7),9*u,.58f*Mathf.Cos(phase+u*5));
                var tint=new Color(.14f,.136f,.13f,.61f*(1-u)*haze);
                Puff(p+drift*scale,(1.45f+5.8f*u)*scale,tint,phase*67+u*90);
            }
            if (!embers) return;
            for (int j=0;j<5;++j)
            {
                float u=Mathf.Repeat(time*1.65f+j/6f+seed*.25f,1);
                var tint=Color.Lerp(Hot,Flame,u*2);
                tint.a*=.76f*(1-u)*haze;
                var tongue=new Vector3(.42f*Mathf.Sin(j*11+time*4),u*1.8f,.32f*Mathf.Cos(j*7));
                Puff(p+tongue*scale,(1.6f-u)*scale,tint,30+j*21);
            }
        }

        public const float SalvoPeriod=5.7f;
        public void Begin(float clock,Vector3 eye,IReadOnlyList<Vector3> embers)
        {
            time=clock;
            focus=eye;
            best=0;
            count=0;
            if (embers!=null)
                for (int i=0;i<embers.Count;++i)
                    if ((embers[i]-eye).sqrMagnitude<42*42) Plume(embers[i],i,.42f,true);
            int salvo=Mathf.FloorToInt(time/SalvoPeriod);
            float age=time-salvo*SalvoPeriod;
            for (int i=0;i<Rooftops.Length;++i)
            {
                var p=Rooftops[i];
                if ((p-eye).sqrMagnitude<95*95) Plume(p,i,1.35f,false);
                if (i!=salvo%Rooftops.Length || age>.32f) continue;
                p+=Vector3.up*3;
                float strength=1-age/.32f;
                Puff(p,10, new Color(1,.57f,.3f,.58f*strength));
                Puff(p,4*strength,Hot);
                LightAt(p,52*strength,18);
            }
        }

        public void Wreck(Vector3 position,int id)
        {
            if ((position-focus).sqrMagnitude>70*70) return;
            var p=position+Vector3.up*1.74f;
            Plume(p,id,.9f,true);
            LightAt(p,6+1.5f*Mathf.Sin(time*13+id),7);
        }

        public void Impact(FieldFx fx,float age)
        {
            bool spark=fx.kind==FieldFx.Ricochet;
            bool shot=fx.kind==FieldFx.Muzzle || fx.kind==FieldFx.Cannon;
            bool heavy=fx.kind==2 || fx.kind==FieldFx.Cannon;
            float u=Mathf.Clamp01(age/(shot || spark?.25f:.74f));
            float scale=heavy?2.8f:.74f;
            var p=fx.a;
            if (u<.42f && (heavy || shot))
            {
                float pulse=1-u/.42f;
                Puff(p,scale*2*pulse,Hot);
                LightAt(p,(heavy?45:5)*pulse,heavy?12:4);
            }
            for (int j=0;j<5;++j)
            {
                var drift=new Vector3(Mathf.Sin(j*15),1.2f+.18f*j-u,Mathf.Cos(j*15));
                var tint=spark ? Hot : new Color(.39f,.33f,.29f,.66f);
                tint.a*=1-u;
                Puff(p+drift*(u*scale),spark?.15f:scale*(.46f+u),tint,j*51+u*180);
            }
        }

        public void End()
        {
            if (clouds) clouds.SetParticles(buffer,count);
            flash.enabled=best>0;
        }

        public void Dispose()
        {
            Object.Destroy(smoke);
            Object.Destroy(incoming);
            Object.Destroy(friendly);
        }
    }
}
