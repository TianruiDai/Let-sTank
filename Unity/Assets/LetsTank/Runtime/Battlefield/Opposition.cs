using UnityEngine;

namespace LetsTank
{
    public static partial class Battlefield
    {
        static void ClearTerrain(WorldState w, FieldActor a)
        {
            if (UsesTerrain(w))
                a.position.y = Mathf.Max(a.position.y, MapLibrary.Ground(w, a.position) + 3);
        }

        static void Fly(FieldActor a,int index,Vector3 anchor,float dt)
        {
            // A figure eight leaves a straight attack run between banked turns.
            a.phase+=dt*.264f;
            float sn=Mathf.Sin(a.phase), cs=Mathf.Cos(a.phase);
            float turn=index%2==0 ? -10f : 100f;
            if (dt==0 || (sn*sn>.999f && cs>0)) a.goal=anchor;
            a.position=a.goal+Rotate(V(48*sn*sn*sn,8.4f+30*sn*sn,132*sn*cs),turn);
            Vector3 course=Rotate(V(144*sn*sn*cs,0,132*(cs*cs-sn*sn)),turn);
            float next=Heading(course);
            if(dt>0) a.roll=Mathf.MoveTowards(a.roll,
                Mathf.Clamp(-Mathf.DeltaAngle(a.yaw,next)/dt,-50,50),dt*100);
            a.pitch=Mathf.Atan2(60*sn*cs,course.magnitude)*Mathf.Rad2Deg-7;
            a.yaw=next;
        }

        static Vector3 Target(WorldState w,FieldActor actor,bool infantry,out bool exposed)
        {
            Vector3 target=w.tank.position+Vector3.up*1.1f;
            float best=infantry?10000:(target-actor.position).sqrMagnitude;
            exposed=false;
            foreach(var c in w.players)
            {
                if (!c.active || !c.outside || c.hp<=0) continue;
                Vector3 chest=c.position+Vector3.up*(c.crouched?.66f:1.09f);
                float score=(actor.position-chest).sqrMagnitude;
                if (score<best) { best=score; target=chest; exposed=true; }
            }
            foreach(var escort in w.field.allies)
            {
                if(escort.health<=0) continue;
                float score=(actor.position-escort.position).sqrMagnitude;
                if(score<best) { best=score; target=escort.position+Vector3.up; exposed=true; }
            }
            return target;
        }

        static void Fire(WorldState w,int i,FieldActor a,Vector3 start,Vector3 goal,string type,float error)
        {
            if (Cast(w,start,goal,i).id!=None) return;
            float speed=type=="shell"?48:type=="sniper"?90:type=="mg"?78:53;
            var delta=goal-start;
            float time=Mathf.Max(.02f,delta.magnitude/speed);
            ++a.fired;
            delta+=Rotate(V(error*Mathf.Sin(a.fired*2.4f+i),error*.36f*Mathf.Cos(a.fired*4.3f),0),Heading(delta));
            delta.y+=4.9f*time*time;
            w.field.rounds.Add(new FieldRound {from=i,position=start,velocity=delta/time,type=type});
        }

        static void Move(WorldState w,int i,FieldActor a,Vector3 goal,float step,bool tank=false)
        {
            bool terrain = UsesTerrain(w);
            if (terrain) goal.y = a.position.y;
            var p=Vector3.MoveTowards(a.position,goal,step);
            if (OutsideMap(w,p)) return;
            if (terrain) p.y = MapLibrary.Ground(w,p);
            if ((p-w.tank.position).sqrMagnitude<(tank?32:15) || Blocked(w,p,tank?1.68f:.33f,i)) return;
            if (tank)
            {
                var nose=Rotate(Vector3.forward*1.42f,a.yaw);
                if (Blocked(w,p-nose,1.54f,i) || Blocked(w,p+nose,1.54f,i)) return;
            }
            var dx=(p-a.position).magnitude;
            a.stride+=dx*3.45f;
            a.gait=Mathf.Sin(a.stride)*Mathf.Min(1,dx*200);
            a.position=p;
        }

        static void Infantry(WorldState w,int i,FieldActor a,Site site,float dt)
        {
            var f=w.field;
            var target=Target(w,a,true,out bool exposed);
            bool sniper=site.role=="sniper",mg=site.role=="gunner";
            a.yaw=Mathf.MoveTowardsAngle(a.yaw,Heading(target-a.position),dt*240);
            if (f.clock>=a.think)
            {
                a.think=f.clock+1.1f+.44f*Mathf.Sin(i+f.clock);
                if (w.mode==3)
                {
                    float x=9.6f*Mathf.Sin(f.clock*1.55f+3.25f*i);
                    if(i==1) x=Mathf.Min(x,-1);
                    if(i==2) x=Mathf.Max(x,1);
                    a.goal=V(x,0,site.origin.z+1.7f*Mathf.Cos(1.74f*f.clock+i));
                }
                else
                {
                    // Pivot between shelter and a peek point beside the nearest
                    // intact cover. If the cover falls, seek a new one.
                    float side=Mathf.Sin(2.05f*f.clock+i)>0?1:-1;
                    a.goal=site.origin+Rotate(V(side*1.6f,0,.3f),a.yaw);
                    float best=49;
                    var sites=FieldLayout.For(w);
                    for(int j=0;j<sites.Length;j++)
                    {
                        var c=sites[j];
                        if(f.hp[j]<=0 || f.holes[j]!=0 ||
                           (c.kind!="crate" && c.kind!="sandbags" && c.kind!="wall")) continue;
                        float score=(site.origin-c.origin).sqrMagnitude;
                        if(score>=best) continue;
                        best=score;
                        bool peek=a.next-f.clock<1.45f;
                        a.goal=c.origin+Rotate(V(side*(peek?c.size.x*.5f+.53f:.18f),0,-c.size.z*.5f-.83f),a.yaw);
                    }
                }
            }
            if ((!sniper && !mg) || (a.next-f.clock>.31f || !exposed))
                Move(w,i,a,a.goal,dt*(sniper?1.75f:mg?2.2f:3.54f));
            if (!exposed || f.clock<a.next) return;
            Fire(w,i,a,a.position+Vector3.up*1.36f,target,sniper?"sniper":mg?"mg":"rifle",sniper?.38f:mg?1.15f:.69f);
            a.next=f.clock+(mg && ++a.burst%5!=0?.14f:sniper?5.1f:mg?3.5f:2.48f);
        }

        static void Armor(WorldState w,int i,FieldActor a,float dt)
        {
            var f=w.field;
            var goal=Target(w,a,false,out _);
            var delta=goal-a.position;
            var desired=Heading(delta);
            var sight=Heading(a.position-w.tank.position);
            bool danger=Mathf.Abs(Mathf.DeltaAngle(w.tank.yaw+w.tank.turret,sight))<9;
            if (a.parts[0]>0 && a.parts[1]>0 && a.parts[2]>0)
            {
                float sign=Mathf.Sin(f.clock*.67f+i)>0?1:-1;
                float turn=danger ? 87 : delta.sqrMagnitude>35*35?18:71;
                float course=desired+sign*turn;
                a.yaw=Mathf.MoveTowardsAngle(a.yaw,course,dt*34);
                float speed=danger?5.2f:2.25f;
                if (Mathf.Abs(Mathf.DeltaAngle(a.yaw,course))<70)
                    Move(w,i,a,a.position+Rotate(Vector3.forward,a.yaw),dt*speed,true);
            }
            if(a.parts[6]>0) a.turret=Mathf.MoveTowardsAngle(a.turret,desired-a.yaw,dt*29);
            a.pitch=a.parts[4]>0 ? -1.5f : -12;
            if (a.parts[4]>0 && f.clock>=a.next && Mathf.Abs(Mathf.DeltaAngle(a.yaw+a.turret,desired))<6)
            {
                a.next=f.clock+6.9f;
                Fire(w,i,a,a.position+Vector3.up*2.08f,goal,"shell",2.12f);
            }
            if (a.parts[5]>0 && f.clock>=a.secondary && Mathf.Abs(Mathf.DeltaAngle(a.yaw,desired))<36)
            {
                a.secondary=f.clock+(++a.burst%4==0?4.1f:.17f);
                Fire(w,i,a,a.position+Vector3.up*1.49f,goal,"mg",1.4f);
            }
        }

        static void Escort(WorldState w,FieldActor ally)
        {
            if (ally.health<=0 || w.field.clock<ally.next) return;
            ally.next=w.field.clock+.71f;
            var sites=FieldLayout.For(w);
            int foe=-1;
            float closest=42*42;
            for(int i=0;i<sites.Length;i++)
            {
                if(sites[i].kind!="soldier" || w.field.hp[i]<=0) continue;
                float d=(Pos(sites[i],w.field)-ally.position).sqrMagnitude;
                if(d>=closest) continue;
                closest=d;foe=i;
            }
            if(foe<0) return;
            var target=Pos(sites[foe],w.field)+Vector3.up;
            ally.yaw=Heading(target-ally.position);
            var start=ally.position+Vector3.up*1.31f;
            if(Cast(w,start,target,None,false,false,true).id!=foe) return;
            Hit(w,foe,3,27,"escort",target);
            Effect(w,start,target,0);
        }

        public static void Tick(WorldState w,float dt)
        {
            var f=w.field;
            var sites=FieldLayout.For(w);
            for (int i=f.effects.Count-1;i>=0;i--)
            {
                FieldFx fx=f.effects[i];
                if (w.time-fx.born > (fx.kind==4?34:fx.kind>=2?.74f:.11f)) f.effects.RemoveAt(i);
            }
            if(!f.live)
                for (int i=f.rounds.Count-1;i>=0;i--) if (f.rounds[i].from>=0) f.rounds.RemoveAt(i);
            Travel(w,dt);
            if(w.mode==0) return;
            var map=MapLibrary.For(w);
            if (!f.goalReached && map != null && map.goalRadius > 0)
            {
                float dx=w.tank.position.x-map.goalX, dz=w.tank.position.z+map.goalZ;
                if (dx*dx+dz*dz<=map.goalRadius*map.goalRadius)
                {
                    f.goalReached=true;
                    Message(w,"车组已抵达终点");
                }
            }
            if(f.live) f.clock+=dt;
            for (int i=0;i<sites.Length;i++)
            {
                var s=sites[i];
                if(s.kind=="gate")
                {
                    bool open=(w.tank.position-s.origin).sqrMagnitude<62;
                    foreach (var p in w.players)
                        if(p.active && p.outside && (p.position-s.origin).sqrMagnitude<13) open=true;
                    f.gate=open;
                }
                if(s.unit<0) continue;
                var a=f.units[s.unit];
                if(f.hp[i]<=0)
                {
                    if (w.mode==3 && f.clock>=a.next)
                    {
                        a.position=a.goal=s.origin;
                        a.next=f.clock+2.1f;
                        f.hp[i]=s.health;
                    }
                    if(s.kind=="plane" && a.position.y>MapLibrary.Ground(w,a.position))
                    {
                        a.position+=Rotate(V(0,-11,14),a.yaw)*dt;
                        a.roll+=104*dt;
                        float floor=MapLibrary.Ground(w,a.position);
                        if(a.position.y<=floor) { a.position.y=floor; Effect(w,a.position,a.position,2); }
                    }
                    continue;
                }
                if (!f.live) continue;
                a.gait=0;
                if (s.kind=="soldier") Infantry(w,i,a,s,dt);
                else if (s.kind=="tank") Armor(w,i,a,dt);
                else
                {
                    Fly(a,i,w.tank.position,dt);
                    ClearTerrain(w,a);
                    var target=Target(w,a,false,out _);
                    if (a.position.y-MapLibrary.Ground(w,a.position)<20 && f.clock>=a.next &&
                        Mathf.Abs(Mathf.DeltaAngle(a.yaw,Heading(target-a.position)))<25)
                    {
                        Fire(w,i,a,a.position+Vector3.up,target,"mg",1.95f);
                        a.next=f.clock+.14f;
                    }
                }
            }
            if(f.live) foreach(var ally in f.allies) Escort(w,ally);
        }
    }
}
