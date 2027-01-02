using System;
using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    // Models use two spaces: the hull in metres, and the rotating basket with
    // its floor at Sim.Floor. The main gun and bow gun traverse independently.
    sealed class VehicleView
    {
        public readonly Transform hull;
        readonly Transform exterior,cabin,basket,turret,mantlet,bow,heavy,shortGun,longGun;
        readonly Vector3 stockBarrel,longBarrel;
        readonly Transform slide,lever;
        readonly Vector3 slideShut;
        readonly Quaternion leverShut;
        float slideTravel;
        bool firstView=true;
        readonly Transform[] lids=new Transform[2];
        readonly Vector3[] closed=new Vector3[2];
        readonly Transform[] guns=new Transform[4];
        readonly Transform[] ap=new Transform[4], he=new Transform[4];
        readonly Dictionary<string,List<GameObject>> groups=new Dictionary<string,List<GameObject>>();
        readonly Light flash;
        readonly Transform[] links;
        readonly Vector3[] path;
        readonly Quaternion[] rotation;
        float phase;
        bool cutaway;
        readonly Renderer[] interior;
        readonly MaterialPropertyBlock cut = new MaterialPropertyBlock();

        // Remove only the near wall of the compartment. Cropping the entire
        // camera here also clips the player and any held props.
        public void Cutaway(bool enabled)
        {
            if (cutaway==enabled) return;
            cutaway=enabled;
            foreach (var surface in interior)
            {
                surface.GetPropertyBlock(cut);
                cut.SetFloat("_CabinClip",enabled?.59f:0f);
                surface.SetPropertyBlock(cut);
            }
        }

        public VehicleView(Transform root)
        {
            hull=Art.Group("M4A3 · Rainbird 07",root);
            exterior=Art.Spawn("sherman",null,hull).transform;
            exterior.localScale=Vector3.one*1.15f;
            turret=Art.Find(exterior,"Turret"); mantlet=Art.Find(turret,"Mantlet");
            bow=Art.Find(exterior,"BowGun"); heavy=Art.Find(exterior,"HeavyMG");
            shortGun=Art.Find(mantlet,"Cannon"); longGun=Art.Find(mantlet,"LongGun");
            if (shortGun) stockBarrel=shortGun.localPosition;
            if (longGun) longBarrel=longGun.localPosition;
            var belts=new List<Transform>();
            foreach (var node in exterior.GetComponentsInChildren<Transform>())
                if (node.name.StartsWith("Link",StringComparison.Ordinal)) belts.Add(node);
            belts.Sort((a,b)=>string.CompareOrdinal(a.name,b.name));
            links=belts.ToArray(); path=new Vector3[links.Length]; rotation=new Quaternion[links.Length];
            for (int i=0;i<links.Length;i++) { path[i]=links[i].localPosition; rotation[i]=links[i].localRotation; }

            cabin=Art.Spawn("cabin",null,hull).transform;
            cabin.localPosition=Vector3.up*Sim.Floor;
            Sim.ResetAnchors();
            foreach (var anchor in cabin.GetComponentsInChildren<InteractionAnchor>(true))
                Sim.SetAnchor(anchor.key,cabin.InverseTransformPoint(anchor.transform.position));
            basket=Art.Group("Turret basket",cabin);
            foreach (var node in cabin.GetComponentsInChildren<Transform>(true))
            {
                if (!node.name.StartsWith("Station_",StringComparison.Ordinal)) continue;
                var key=node.name.Split('_')[1];
                if (!groups.TryGetValue(key,out var list)) groups[key]=list=new List<GameObject>();
                list.Add(node.gameObject);
                if (Array.IndexOf(new[]{"drive","mg","brake","belt","trigger","forward","left","right","ignition","Hulldriversandenginebulkhead"},key)<0)
                    node.SetParent(basket,false);
            }
            slide=Art.Find(basket,"Station_breech_2");
            lever=Art.Find(basket,"Station_breech_1");
            if (slide) slideShut=slide.localPosition;
            if (lever) leverShut=lever.localRotation;
            for (int i=0;i<2;i++)
            {
                lids[i]=Art.Find(basket,"Station_hatch_"+(i+1));
                if (lids[i]) closed[i]=lids[i].localPosition;
            }
            for (int i=0;i<4;i++)
            {
                ap[i]=Art.Find(basket,"Station_slot"+i+"_1");
                he[i]=Art.Find(basket,"Station_slot"+i+"_2");
                guns[i]=Art.Item(Sim.Guns[i],basket).transform;
                guns[i].localPosition=Sim.Marker(new TankState(),Sim.GunKeys[i])-Vector3.up*Sim.Floor;
                guns[i].localEulerAngles=new Vector3(0,-9,0);
                guns[i].localScale=Vector3.one*.64f;
            }
            interior=cabin.GetComponentsInChildren<Renderer>(true);
            PointLight(basket,new Vector3(.51f,1.75f,.63f),new Color(1,.79f,.53f),1.85f,3.15f);
            PointLight(basket,new Vector3(-.45f,1.68f,-.64f),new Color(.73f,.89f,1f),1.65f,3f);
            // The bow consoles stay lit when the turret turns away.
            PointLight(cabin,new Vector3(0,1.14f,1.92f),new Color(.63f,.87f,1f),.27f,1.8f);
            flash=PointLight(root,Vector3.zero,new Color(1,.58f,.18f),0,8);
        }

        static Light PointLight(Transform root, Vector3 pos, Color color,float power,float range)
        {
            var t=Art.Group("Lamp",root);
            t.localPosition=pos;
            var lamp=t.gameObject.AddComponent<Light>();
            lamp.type=LightType.Point; lamp.color=color; lamp.intensity=power; lamp.range=range;
            return lamp;
        }
        void Show(string id,bool on)
        {
            if (groups.TryGetValue(id,out var objects))
                foreach (var g in objects) if (g.activeSelf!=on) g.SetActive(on);
        }
        public void Draw(WorldState w,bool inside)
        {
            var t=w.tank;
            hull.SetPositionAndRotation(t.position,Quaternion.Euler(0,t.yaw,0));
            exterior.gameObject.SetActive(!inside);
            cabin.gameObject.SetActive(inside);
            basket.localRotation=Quaternion.Euler(0,t.turret,0);
            if (turret) turret.localRotation=basket.localRotation;
            if (mantlet) mantlet.localRotation=Quaternion.Euler(-t.pitch,0,0);
            if (shortGun)
            {
                shortGun.gameObject.SetActive(!t.plus[4]);
                shortGun.localPosition=stockBarrel-Vector3.forward*t.recoil*.36f;
            }
            if (longGun)
            {
                longGun.gameObject.SetActive(t.plus[4]);
                longGun.localPosition=longBarrel-Vector3.forward*t.recoil*.36f;
            }
            if (bow) { bow.gameObject.SetActive(!t.plus[5]); bow.localRotation=Quaternion.Euler(-t.mgPitch,t.mgYaw,0); }
            if (heavy) { heavy.gameObject.SetActive(t.plus[5]); heavy.localRotation=Quaternion.Euler(-t.mgPitch,t.mgYaw,0); }
            // Match the shared open-bore mesh. Only presentation moves.
            // The simulation still grants a single round at load completion.
            float goal=string.IsNullOrEmpty(t.loaded) ? 1f : 0f;
            slideTravel=firstView || !inside ? goal :
                Mathf.MoveTowards(slideTravel,goal,Time.deltaTime/(goal>0 ? .145f : .185f));
            firstView=false;
            if (inside)
            {
                float open=Mathf.SmoothStep(0f,1f,slideTravel);
                if (slide) slide.localPosition=slideShut+Vector3.down*(.256f*open);
                if (lever) lever.localRotation=leverShut*Quaternion.AngleAxis(Mathf.Lerp(.08f,-.61f,open)*Mathf.Rad2Deg,Vector3.forward);
                Show("wrench",Sim.OnRack(w,"wrench"));
                Show("canA",Sim.OnRack(w,"canA")); Show("canB",Sim.OnRack(w,"canB"));
                for (int i=0;i<4;i++)
                {
                    // Keep the empty cup and its interaction anchor accessible.
                    if (ap[i] && he[i])
                    {
                        ap[i].gameObject.SetActive(t.rack[i]=="AP");
                        he[i].gameObject.SetActive(t.rack[i]=="HE");
                    }
                    else Show("slot"+i,!string.IsNullOrEmpty(t.rack[i]));
                    guns[i].gameObject.SetActive(Sim.OnRack(w,Sim.Guns[i]));
                }
                for (int i=0;i<2;i++) if (lids[i])
                    lids[i].localPosition=Vector3.Lerp(lids[i].localPosition,closed[i]+(t.hatch ? Vector3.right*(i==0?-.35f:.35f):Vector3.zero),Time.deltaTime*10);
            }
            else if (links.Length==168 && Mathf.Abs(t.speed)>.01f)
            {
                const int span=84;
                phase=Mathf.Repeat(phase+t.speed*Time.deltaTime/.157f,span);
                for (int i=0;i<links.Length;i++)
                {
                    int start=i<span?0:span;
                    float q=Mathf.Repeat(i-phase,span);
                    int a=start+(int)q,b=start+((int)q+1)%span;
                    links[i].localPosition=Vector3.Lerp(path[a],path[b],q%1);
                    links[i].localRotation=Quaternion.Slerp(rotation[a],rotation[b],q%1);
                }
            }
            flash.intensity=t.recoil>.8f ? 18*t.recoil : 0;
            flash.transform.position=mantlet ? mantlet.position+mantlet.forward*3.2f : hull.position;
        }
    }
}
