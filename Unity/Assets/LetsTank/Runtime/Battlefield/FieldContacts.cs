using UnityEngine;

namespace LetsTank
{
    public static partial class Battlefield
    {
        const int None = -1, OwnTank = -2, Terrain = -3, Player = -10, Ally = -20;
        internal static Vector3 V(float x, float y, float z) => new Vector3(x,y,z);
        static Vector3 Rotate(Vector3 p, float yaw)
        {
            float s = Mathf.Sin(yaw*Mathf.Deg2Rad), c = Mathf.Cos(yaw*Mathf.Deg2Rad);
            return V(c*p.x + s*p.z, p.y, -s*p.x + c*p.z);
        }
        static float Heading(Vector3 delta) => Mathf.Atan2(delta.x, delta.z)*Mathf.Rad2Deg;
        internal static Vector3 Pos(Site site, FieldState f) =>
            site.unit < 0 ? site.origin : f.units[site.unit].position;
        internal static float Angle(Site site, FieldState f) =>
            site.unit < 0 ? site.yaw : f.units[site.unit].yaw;

        static bool UsesTerrain(WorldState w) => MapLibrary.For(w)?.version >= 2;

        // Test the centre only. A long hull spawned next to an edge must
        // still be able to turn even if its front probe extends past it.
        internal static bool OutsideMap(WorldState w, Vector3 p) =>
            UsesTerrain(w) && !MapRules.InBounds(p.x, -p.z);

        // A raised roof drops when its supports are destroyed. The ballistic,
        // collision and rendering queries all use the very same column boxes.
        internal static int Columns(Site site) => site.kind == "house" ? 35 : 7;
        internal static void Column(Site site,int n,out Vector3 center,out Vector3 size)
        {
            if (site.kind == "wall")
            {
                size = V(3.2f/7,1.6f,.5f); center = V((n-3)*size.x,.8f,0);
            }
            else if (n < 20)
            {
                size = V(.586f,3.47f,.34f); center = V((n%10 - 4.5f)*size.x,1.735f,n<10 ? -2.13f:2.13f);
            }
            else if (n < 34)
            {
                size = V(.34f,3.47f,.56f); center = V(n<27 ? -2.76f:2.76f,1.735f,((n-20)%7-3)*size.z);
            }
            else { size = V(6,.44f,4.74f); center = V(0,3.69f,0); }
        }

        static bool Overlap(Vector3 p,Vector3 size,float radius)
        {
            float x = Mathf.Max(0,Mathf.Abs(p.x) - size.x*.5f);
            float z = Mathf.Max(0,Mathf.Abs(p.z) - size.z*.5f);
            return x*x + z*z < radius*radius;
        }
        public static bool Blocked(WorldState w,Vector3 position,float radius) =>
            Blocked(w,position,radius,-1);
        static bool Blocked(WorldState w,Vector3 p,float radius,int skip)
        {
            if (w.mode==3 && (Mathf.Abs(p.x)>16.65f || p.z>58.6f || p.z < -4.6f)) return true;
            if (w.mode!=0 && (Mathf.Abs(p.x)>75 || p.z>95 || p.z < -55)) return true;
            var f = w.field;
            var sites = FieldLayout.For(w);
            for (int i=0; i<sites.Length; ++i)
            {
                var s=sites[i];
                if (i==skip || (f.hp[i]<=0 && !s.Wreck)) continue;
                var o=Pos(s,f);
                if (Mathf.Abs(p.x-o.x)>radius+7 || Mathf.Abs(p.z-o.z)>radius+7) continue;
                if (s.kind=="plane" && o.y-MapLibrary.Ground(w,o)>2.9f) continue;
                var v=Rotate(p-o,-Angle(s,f));
                if (s.kind=="gate" && f.gate)
                {
                    if (Overlap(v-V(2.92f,0,0),V(.3f,1,.3f),radius)) return true;
                }
                else if (f.holes[i]!=0)
                {
                    for (int j=0;j<Columns(s) && j<34;++j)
                    {
                        if ((f.holes[i] & (1L<<j))!=0) continue;
                        Column(s,j,out var c,out var size);
                        if (Overlap(v-c,size,radius)) return true;
                    }
                }
                else if (Overlap(v,s.size,radius)) return true;
            }
            return false;
        }

        // Segment slab intersection. A segment has no length-dependent tolerance
        // and cannot step through a wall between fixed simulation updates.
        struct Trace
        {
            public float t;
            public int id, part;
            static bool Slab(float p,float d,float h,ref float near,ref float far)
            {
                if (Mathf.Abs(d)<.000001f) return Mathf.Abs(p)<=h;
                float a=(-h-p)/d,b=(h-p)/d;
                near=Mathf.Max(near,Mathf.Min(a,b));
                far=Mathf.Min(far,Mathf.Max(a,b));
                return near<=far;
            }
            public void Box(int index,Vector3 p,Vector3 d,Vector3 center,Vector3 size,int what=3)
            {
                p-=center;
                float a=0, b=t;
                if (!Slab(p.x,d.x,size.x*.5f,ref a,ref b) ||
                    !Slab(p.z,d.z,size.z*.5f,ref a,ref b) ||
                    !Slab(p.y,d.y,size.y*.5f,ref a,ref b)) return;
                if (a<t) { t=a; id=index; part=what; }
            }
            public void Armor(int index,Vector3 p,Vector3 d,float turret,float pitch,float scale)
            {
                p/=scale; d/=scale;
                // The stock opposition meshes face +Z in the source, unlike
                // the player's hull. Their additional half turn flips local X.
                float side=index==OwnTank?1f:-1f;
                Box(index,p,d,V(-1.25f*side,.58f,0),V(.54f,1,5.76f),0);
                Box(index,p,d,V(1.25f*side,.58f,0),V(.54f,1,5.76f),1);
                Box(index,p,d,V(0,1.13f,-2.17f),V(2.1f,1.08f,1.37f),2);
                Box(index,p,d,V(.63f*side,1.48f,2.2f),V(.34f,.34f,.8f),5);
                Box(index,p,d,V(0,.79f,0),V(2.38f,.78f,5.6f));
                Box(index,p,d,V(0,1.405f,-.49f),V(2.38f,.45f,4.61f));
                p=Rotate(p,-turret); d=Rotate(d,-turret);
                Box(index,p,d,V(0,2.08f,0),V(2.16f,1,2.7f),index==OwnTank?3:6);
                var inverse=Quaternion.Euler(pitch,0,0);
                Box(index,inverse*(p-V(0,2.08f,1.25f)),inverse*d,V(0,0,1.76f),V(.28f,.28f,3.52f),4);
            }
        }

        static Trace Cast(WorldState w,Vector3 a,Vector3 b,int skip=None,bool friendly=false,bool wave=false,bool own=false)
        {
            Vector3 d=b-a;
            var contact=new Trace {t=1,id=None};
            var map = MapLibrary.For(w);
            if (map != null && map.version >= 2 && MapSurface.Segment(map,a,b,out float fraction))
            {
                contact.id = Terrain;
                contact.t = fraction;
            }
            var sites=FieldLayout.For(w);
            var f=w.field;
            float minX=Mathf.Min(a.x,b.x),maxX=Mathf.Max(a.x,b.x);
            float minZ=Mathf.Min(a.z,b.z),maxZ=Mathf.Max(a.z,b.z);
            for (int i=0; i<sites.Length; ++i)
            {
                var s=sites[i];
                if (i==skip || (f.hp[i]<=0 && !s.Wreck) || (wave && s.kind=="soldier")) continue;
                var origin=Pos(s,f);
                if (origin.x<minX-7 || origin.x>maxX+7 || origin.z<minZ-7 || origin.z>maxZ+7) continue;
                float yaw=-Angle(s,f);
                Vector3 p=Rotate(a-origin,yaw), v=Rotate(d,yaw);
                if (s.kind=="tank")
                    contact.Armor(i,p,v,f.units[s.unit].turret,f.units[s.unit].pitch,1);
                else if (s.kind=="plane")
                {
                    var aircraft=f.units[s.unit];
                    var inv=Quaternion.Inverse(Quaternion.Euler(-aircraft.pitch,0,aircraft.roll));
                    p=inv*p; v=inv*v;
                    contact.Box(i,p,v,V(0,1.38f,0),V(1.1f,1.5f,9));
                    contact.Box(i,p,v,V(0,1.16f,1),V(10,.31f,1.84f));
                    contact.Box(i,p,v,V(0,1,-3.42f),V(3.6f,.65f,1.27f));
                }
                else if (s.kind=="paper") contact.Box(i,p,v,V(0,1.46f,0),V(1.54f,1.54f,.12f));
                else if (s.kind=="gate")
                {
                    contact.Box(i,p,v,V(2.92f,.69f,0),V(.27f,1.38f,.34f));
                    if (!f.gate) contact.Box(i,p,v,V(0,1.14f,0),V(5.91f,.2f,.14f));
                }
                else if (s.Masonry)
                {
                    for(int j=0;j<Columns(s);j++)
                    {
                        if ((f.holes[i] & (1L<<j))!=0) continue;
                        Column(s,j,out var c,out var size);
                        contact.Box(i,p,v,c,size,j);
                    }
                }
                else contact.Box(i,p,v,Vector3.up*(s.size.y*.5f),s.size);
            }
            if (friendly || own)
            {
                var t=w.tank;
                if (w.mode!=3)
                    contact.Armor(OwnTank,Rotate(a-t.position,-t.yaw),Rotate(d,-t.yaw),t.turret,t.pitch,1.15f);
            }
            if (friendly)
            {
                for (int j=0;j<w.players.Length;++j)
                {
                    var actor=w.players[j];
                    if (!actor.active || !actor.outside || actor.hp<=0) continue;
                    float h=actor.crouched?1.12f:1.8f;
                    contact.Box(Player-j,a-actor.position,d,V(0,h*.5f,0),V(.56f,h,.56f));
                }
                for (int j=0;j<f.allies.Count;++j)
                    if(f.allies[j].health>0)
                        contact.Box(Ally-j,a-f.allies[j].position,d,V(0,.9f,0),V(.6f,1.8f,.6f));
            }
            return contact;
        }
    }
}
