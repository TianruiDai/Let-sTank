using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    public static partial class Battlefield
    {
        public static void Init(WorldState w)
        {
            var sites=FieldLayout.For(w);
            int count=0;
            foreach (var site in sites) if (site.unit>=0) count++;
            var f=w.field=new FieldState {
                hp=new int[sites.Length], holes=new long[sites.Length],
                units=new FieldActor[count], live=w.mode>=2
            };
            for (int i=0;i<sites.Length;++i)
            {
                var s=sites[i];
                f.hp[i]=s.health;
                if (s.unit<0) continue;
                var actor=f.units[s.unit]=new FieldActor {
                    position=s.origin, goal=s.origin, yaw=s.yaw, next=4+i%6, secondary=6+i%4
                };
                if(s.kind=="tank")
                {
                    actor.parts=new[]{55,55,85,100,38,32,80};
                    actor.next=i==0 ? 4.8f : i==1 ? 11f : 8.4f;
                }
                if(s.kind=="plane" && (w.mode==2 || w.mode==MapLibrary.CustomMode))
                {
                    actor.phase=i%2==0 ? -2.03f : -3.16f;
                    Fly(actor,i,w.tank.position,0);
                    ClearTerrain(w,actor);
                }
            }
        }

        public static void Support(WorldState w,Vector3 target)
        {
            w.field.allies.Clear();
            for(int side=-1;side<=1;side+=2)
            {
                var p=target+Rotate(V(side*3.3f,0,2),w.tank.yaw);
                if (OutsideMap(w,p) || Blocked(w,p,.3f)) p=target+Rotate(V(side*3.3f,0,-2),w.tank.yaw);
                if (OutsideMap(w,p)) continue;
                p.y=MapLibrary.Ground(w,p);
                w.field.allies.Add(new FieldActor {position=p,health=100,yaw=w.tank.yaw,next=1});
            }
        }

        static void Effect(WorldState w,Vector3 a,Vector3 b,int kind)
        {
            var fx=w.field.effects;
            if (fx.Count>=32) fx.RemoveAt(0);
            fx.Add(new FieldFx{a=a,b=b,born=w.time,kind=kind});
        }

        static void Message(WorldState w,string text)
        {
            w.field.feedback=text;
            w.field.until=w.time+1.1f;
        }

        // Each column retains the original direct damage by target class.
        static int Damage(string weapon,Site site)
        {
            int Value(int infantry,int light,int plane,int cover,int steel)
            {
                switch(site.kind)
                {
                    case "tank": return steel;
                    case "plane": return plane;
                    case "soldier": return infantry;
                    case "wall": case "house": case "tower": case "sandbags": return cover;
                    default: return light;
                }
            }
            switch(weapon)
            {
                case "pistol": return Value(52,14,3,0,0);
                case "pistol2": return Value(105,26,7,0,0);
                case "smg": return Value(27,10,2,0,0);
                case "rifle": return Value(120,34,16,0,0);
                case "knife": return Value(115,site.kind=="crate"?30:0,0,0,0);
                case "mg": return Value(16,9,8,3,0);
                case "AP": return Value(130,90,110,85,110);
                case "HE": return Value(150,150,115,150,40);
                default: return 0;
            }
        }

        static readonly int[] ArmorAP={42,42,96,110,30,23,82};
        static readonly int[] ArmorHE={26,26,36,40,22,18,34};
        static readonly string[] ArmorLabel={"左履带","右履带","发动机","装甲","炮管","车首机枪","炮塔"};

        static void Hit(WorldState w,int i,int part,int amount,string type,Vector3 point)
        {
            var f=w.field;
            if(i<0 || f.hp[i]==0 || amount<=0) return;
            var s=FieldLayout.For(w)[i];
            bool direct=type=="AP" || type=="HE";
            if (BellfoundryLocks.AppliesTo(w))
            {
                if (s.kind=="gate") return;
                if (s.kind=="wall" && !direct && type!="blast") return;
            }
            string text=s.label;
            if (s.kind=="tank")
            {
                var a=f.units[s.unit];
                a.parts[part]=Mathf.Max(0,a.parts[part]-amount);
                if(direct) amount=(type=="AP"?ArmorAP:ArmorHE)[part];
                text+=" · "+ArmorLabel[part]+(a.parts[part]==0?" 瘫痪":"");
            }
            if (s.Masonry && (direct || (type=="blast" && amount>=28)))
            {
                var local=Rotate(point-s.origin,-s.yaw);
                float r=type=="HE"?3.2f:type=="AP"?(s.kind=="wall"?.91f:1.14f):.48f+amount*.018f;
                int remaining=0;
                for(int j=0;j<Columns(s) && j<34;++j)
                {
                    Column(s,j,out var c,out _);
                    c.y=local.y;
                    if((c-local).sqrMagnitude < r*r) f.holes[i]|=1L<<j;
                    if((f.holes[i] & (1L<<j))==0) remaining++;
                }
                if (direct) amount=Mathf.RoundToInt(amount*(s.kind=="house"?.48f:.41f));
                if (s.kind=="house" && (remaining<27 || part==34 || type=="HE" || f.hp[i]-amount<72))
                    f.holes[i]|=1L<<34;
                if (remaining < Columns(s)*.15f) amount=f.hp[i];
                text+=remaining>0?" · 破口":"";
                Effect(w,point,point,3);
            }
            f.hp[i]=Mathf.Max(0,f.hp[i]-amount);
            if(type!="blast") Message(w,text+(f.hp[i]>0?"  −"+amount:" · 摧毁"));
            if (f.hp[i]>0) return;
            if (s.unit>=0)
            {
                f.kills++;
                f.units[s.unit].next=f.clock+2.7f;
                if (s.kind=="soldier") return;
            }
            var p=Pos(s,f)+Vector3.up*Mathf.Min(1,s.size.y*.5f);
            bool drum=s.kind=="drum" || s.kind=="cache";
            Effect(w,p,p,drum || s.Wreck || s.kind=="truck"?2:3);
            if (drum) Wave(w,p,5.6f,155,i,true);
        }

        // Resolve cover for every recipient before opening any subsequent gaps.
        // Zero HP above also prevents cyclic barrel detonations.
        static void Wave(WorldState w,Vector3 p,float radius,int force,int except,bool drum)
        {
            var f=w.field;
            var sites=FieldLayout.For(w);
            var pending=new List<(int id,int part,int damage,Vector3 at)>();
            void Expose(int id,Vector3 target,bool armored)
            {
                Vector3 delta=target-p;
                if (delta.sqrMagnitude>(radius+5)*(radius+5)) return;
                var hit=Cast(w,p,target,None,false,true,true);
                if (hit.id!=None && hit.id!=id) return;
                float energy=armored ? (drum?76f:force*.15f):force;
                int damage=Mathf.RoundToInt(energy*(1-hit.t*delta.magnitude/radius));
                if(damage>0) pending.Add((id,hit.part,damage,p+delta*hit.t));
            }
            for(int i=0;i<sites.Length;i++)
            {
                var s=sites[i];
                if (i!=except && f.hp[i]>0 && s.kind!="paper")
                    Expose(i, Pos(s,f)+Vector3.up*Mathf.Min(.94f,s.size.y*.5f),s.kind=="tank");
            }
            if(w.mode!=3) Expose(OwnTank,w.tank.position+Vector3.up*.88f,true);
            for (int j=0;j<w.players.Length;++j)
            {
                var c=w.players[j];
                if (c.active && c.outside) Expose(Player-j,c.position+Vector3.up*(c.crouched?.55f:.95f),false);
            }
            for (int j=0;j<f.allies.Count;j++) Expose(Ally-j,f.allies[j].position+Vector3.up,false);
            foreach (var h in pending)
            {
                if (h.id==OwnTank) Sim.DamagePart(w,h.part,h.damage);
                else if (h.id<=Ally) f.allies[Ally-h.id].health-=h.damage;
                else if (h.id<=Player) Sim.DamageCrew(w,Player-h.id,h.damage);
                else Hit(w,h.id,h.part,h.damage,"blast",h.at);
            }
        }

        static void Strike(WorldState w,Trace h,Vector3 p,string type)
        {
            var f=w.field;
            if(type=="HE") Effect(w,p,p,2);
            if(h.id>=0 && f.hp[h.id]>0)
            {
                var s=FieldLayout.For(w)[h.id];
                if (s.unit>=0 || s.kind=="paper") f.hits++;
                if (s.kind=="paper")
                {
                    float distance=(p-s.origin-Vector3.up*1.46f).magnitude;
                    int rings=Mathf.Max(0,10-Mathf.FloorToInt(distance/.068f));
                    Effect(w,p,p,4);
                    Message(w,"固定靶 · "+rings+" 环");
                    return;
                }
                Hit(w,h.id,h.part,Damage(type,s),type,p);
            }
            // Keep a ground impact above the triangle for outgoing visibility tests.
            if(type=="HE") Wave(w,h.id==Terrain ? p+Vector3.up*.01f : p,6.8f,202,h.id,false);
        }

        // Shoulder camera convergence uses the same obstruction as a shot,
        // including the hull, but this read-only trace never records a hit.
        internal static Vector3 SightPoint(WorldState w,Vector3 eye,Vector3 direction)
        {
            var end=eye+direction*85;
            var hit=Cast(w,eye,end,None,false,false,true);
            return eye+direction*Mathf.Max(.5f,85*hit.t);
        }

        public static void Shoot(WorldState w,int player,string weapon,Vector3 origin,Vector3 direction)
        {
            var f=w.field;
            direction=direction.normalized;
            if(weapon!="knife") f.shots++;
            if(weapon=="AP" || weapon=="HE" || weapon=="mg")
            {
                float speed=weapon=="mg"?104:weapon=="AP"?145:120;
                f.rounds.Add(new FieldRound{from=None,type=weapon,position=origin,velocity=direction*speed});
                return;
            }
            float range=weapon=="knife"?2.05f:weapon=="rifle"?220:weapon=="smg"?85:65;
            if(direction.y<0 && !UsesTerrain(w)) range=Mathf.Min(range,-origin.y/direction.y);
            var h=Cast(w,origin,origin+direction*range,None,false,false,true);
            var contact=origin+direction*(range*h.t);
            if(weapon!="knife") Effect(w,origin+direction*.45f-Vector3.up*.14f,contact,0);
            int hits = f.hits;
            Strike(w,h,contact,weapon);
            if (f.hits > hits && player >= 0 && player < w.players.Length)
            {
                var target = FieldLayout.For(w)[h.id];
                if (target.kind != "paper" && Damage(weapon,target) <= 0) return;
                var shooter = w.players[player];
                shooter.lethalHit = target.unit >= 0 && f.hp[h.id] == 0;
                shooter.hitUntil = w.time + (shooter.lethalHit ? .24f : .14f);
            }
        }

        // Smaller crews have fewer free hands for repairs under fire.
        static int FrontArmorDamage(WorldState w,int amount)
        {
            int crew=0;
            foreach (var p in w.players) if (p.active) ++crew;
            return Mathf.RoundToInt(amount*(.6f+.1f*crew));
        }

        static void Travel(WorldState w,float dt)
        {
            var f=w.field;
            for(int i=f.rounds.Count-1;i>=0;i--)
            {
                var r=f.rounds[i];
                r.age+=dt;
                var d=r.velocity*dt;
                d.y-=4.9f*dt*dt;
                r.velocity.y-=9.8f*dt;
                var h=Cast(w,r.position,r.position+d,r.from,r.from>=0);
                if(r.position.y+h.t*d.y<0 && d.y<0 && !UsesTerrain(w)) { h.t=-r.position.y/d.y; h.id=None; }
                r.position+=d*h.t;
                if(h.t>=1 && r.age<3) continue;
                f.rounds.RemoveAt(i);
                if(r.from==None) Strike(w,h,r.position,r.type);
                else if (h.id==OwnTank)
                {
                    bool front=BellfoundryLocks.Frontline(w);
                    if (r.type=="shell") Sim.DamagePart(w,h.part,front?FrontArmorDamage(w,31):31);
                    else
                    {
                        if (front) Effect(w,r.position,r.position,FieldFx.Ricochet);
                        if (r.type=="mg" && (!front || FieldLayout.For(w)[r.from].kind=="tank"))
                            Sim.DamagePart(w,h.part,front?FrontArmorDamage(w,3):3);
                    }
                }
                else if (h.id<=Ally) f.allies[Ally-h.id].health-=12;
                else if (h.id<=Player)
                {
                    var crew=w.players[Player-h.id];
                    bool front=BellfoundryLocks.Frontline(w);
                    if (!front || w.time>=crew.enemyHitAllowedAt)
                    {
                        Sim.DamageCrew(w,Player-h.id,r.type=="shell"?24:r.type=="mg"?5:r.type=="sniper"?22:10);
                        if (front) crew.enemyHitAllowedAt=w.time+1.07f;
                    }
                }
                else if (h.id>=0 && FieldLayout.For(w)[h.id].unit<0)
                    Hit(w,h.id,h.part,r.type=="shell"?85:9,r.type=="shell"?"AP":"incoming",r.position);
                if(r.from>=0 && r.type=="shell") Effect(w,r.position,r.position,2);
            }
        }
    }
}
