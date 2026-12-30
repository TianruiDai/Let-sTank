using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    // Use a per-character skeleton. An animation preview must never modify a
    // teammate's fingers, or move the authoritative collider while emoting.
    sealed class CrewView
    {
        readonly Transform actor;
        readonly Animation clips;
        readonly Dictionary<string,Transform> bones=new Dictionary<string,Transform>();
        readonly HeldItem prop;
        readonly static string[] Emotes={"idle","happy","salute","angry","shock","sad","wink"};
        float stride,walk,crouch;
        Vector3 last;
        int previous;

        public CrewView(Transform parent)
        {
            actor=Art.Spawn("crew",null,parent).transform;
            clips=actor.GetComponent<Animation>();
            foreach (var bone in actor.GetComponentsInChildren<Transform>()) bones[bone.name]=bone;
            prop=new HeldItem(actor);
        }
        Transform Bone(string name) => bones.TryGetValue(name,out var t) ? t : null;
        void Bend(string id,float angle)
        {
            var b=Bone(id);
            if (b) b.localRotation*=Quaternion.Euler(angle,0,0);
        }
        void Sample(string id,float seconds)
        {
            if (!clips) return;
            var clip=clips.GetClip(id);
            if (clip) clip.SampleAnimation(actor.gameObject,seconds);
        }
        // Stretch cloth along each upper/lower arm bone only up to the wrist.
        // Endpoints are in the authored skeleton's local frame, facing -Z.
        void Arm(string side,float s,Vector3 aim)
        {
            var sleeve=Bone("Sleeve."+side); var cuff=Bone("SleeveEnd."+side); var palm=Bone("Glove."+side);
            if (!sleeve || !cuff || !palm) return;
            Vector3 start=sleeve.localPosition;
            var delta=Vector3.ClampMagnitude(aim-start,.655f);
            var elbow=start+delta*.49f+Vector3.ProjectOnPlane(new Vector3(s*.13f,-.23f,.09f),delta.normalized).normalized*
                Mathf.Sqrt(Mathf.Max(.001f,.33f*.33f-delta.sqrMagnitude*.25f));
            var to=start+delta;
            AimBone(sleeve,cuff.localPosition,elbow);
            AimBone(cuff,palm.localPosition,to-elbow+cuff.localPosition);
            cuff.localPosition=elbow;
            palm.localPosition=to;
        }
        static void AimBone(Transform bone,Vector3 endpoint,Vector3 target)
        {
            var a=endpoint-bone.localPosition; var b=target-bone.localPosition;
            bone.localRotation=Quaternion.FromToRotation(a,b)*bone.localRotation;
            bone.localScale=new Vector3(1,Mathf.Clamp(b.magnitude/Mathf.Max(.001f,a.magnitude),.78f,1.23f),1);
        }

        public void Draw(WorldState w,int id,bool visible)
        {
            var p=w.players[id];
            actor.gameObject.SetActive(p.active && visible);
            if (!actor.gameObject.activeSelf) return;
            Vector3 feet=Sim.Feet(w,id);
            float yaw=p.yaw+(p.outside?0:w.tank.yaw);
            actor.SetPositionAndRotation(feet,Quaternion.Euler(0,yaw+180,0));
            float scale=p.outside?.89f:.77f;
            actor.localScale=Vector3.one*scale;
            bool seated=p.seat!=0;
            bool crawling=seated || p.crouched || p.hp<=0;
            crouch=Mathf.MoveTowards(crouch,crawling ? 1 : 0,Time.deltaTime*6);
            Vector3 dp=p.position-last;
            last=p.position;
            float speed=p.velocity.magnitude;
            walk=Mathf.MoveTowards(walk,Mathf.Clamp01(speed/.96f),Time.deltaTime*7);
            stride+=Mathf.Min(dp.magnitude,.3f)*(p.running?3.6f:5.2f);
            if (p.emote!=0 && p.emote<Emotes.Length)
            {
                prop.Set("");
                float t=3-p.emoteTime;
                Sample(Emotes[p.emote],t);
                if (p.emote==5)
                {
                    float fold=Mathf.SmoothStep(0,1,t/.67f)*Mathf.SmoothStep(0,1,(3-t)/.62f);
                    var hips=Bone("Pelvis");
                    if (hips) hips.localPosition+=new Vector3(0,-.397f,.064f)*fold;
                    foreach (var sign in Sides)
                    {
                        string side=sign>0?"L":"R";
                        var thigh=Bone("Thigh."+side); var shin=Bone("Shin."+side); var boot=Bone("Boot."+side);
                        if (!thigh || !shin || !boot) continue;
                        var upper=Quaternion.Euler(102.28f*fold,0,0);
                        var lower=Quaternion.Euler(-68.75f*fold,sign*57.07f*fold,0);
                        var foot=Quaternion.Euler(0,-sign*138f*Mathf.Pow(fold,1.12f),-sign*90*fold*fold);
                        thigh.localRotation=upper*thigh.localRotation;
                        shin.rotation=actor.rotation*lower*Quaternion.Inverse(upper)*Quaternion.Inverse(actor.rotation)*shin.rotation;
                        boot.rotation=actor.rotation*foot*Quaternion.Inverse(lower)*Quaternion.Inverse(actor.rotation)*boot.rotation;
                        Arm(side,sign,Vector3.Lerp(new Vector3(sign*.44f,.05f,-.25f),
                            new Vector3(sign*.235f,.685f+.024f*Mathf.Sin(t*17),-.425f),fold));
                    }
                }
                previous=p.emote;
                return;
            }
            // Sample idle before additive rotation so blending is frame-rate independent.
            if (previous!=0) Sample(Emotes[previous],0);
            previous=0;
            Sample("salute",0);
            var pelvis=Bone("Pelvis");
            if (pelvis) pelvis.localPosition+=Vector3.down*(.225f*crouch+.018f*walk*Mathf.Cos(2*stride));
            var jacket=Bone("Jacket");
            if (jacket) jacket.localRotation*=Quaternion.Euler(-crouch*18-walk*6,0,Mathf.Sin(stride)*walk*3);
            Bend("Head",Mathf.Clamp(p.pitch*.44f,-22,25));
            string held=p.melee>0 ? "knife" : p.holding;
            prop.Set(held);
            float reload=p.reload>0 ? Mathf.Sin(Mathf.PI*p.reload/Sim.ReloadTime[Mathf.Max(0,Sim.SelectedGun(p))]) : 0;
            // Carry the weapon below the projecting optics. Build the grip
            // and the IK targets in the same space as the shoulder bones.
            bool gun=Sim.SelectedGun(p)>=0 && p.melee<=0;
            float lift=Mathf.Clamp(p.pitch*.002f,-.12f,.11f);
            var grip=new Vector3(-.15f,(gun?.316f:.25f)+lift-.09f*reload,-.55f+.03f*p.kick);
            var origin=jacket?actor.InverseTransformPoint(jacket.TransformPoint(grip)):grip+Vector3.up*.59f;
            var rotation=Quaternion.Euler(-p.pitch-20*reload,180,0);
            prop.SetPose(origin,rotation,gun?1:.86f);
            foreach (var s in Sides)
            {
                var side=s>0?"L":"R";
                float step=s*walk*Mathf.Sin(stride);
                Bend("Thigh."+side,step*(p.running?41:28)+crouch*61);
                Bend("Shin."+side,-90*crouch-27*Mathf.Max(0,-step));
                if (string.IsNullOrEmpty(held))
                    Bend("Sleeve."+side,-23*step);
                else
                {
                    var offset=s>0 ? new Vector3(-.092f,-.057f,gun?.063f:.012f)
                                   : new Vector3(.024f,-.06f,-.038f);
                    var socket=origin+rotation*offset;
                    var target=jacket?jacket.InverseTransformPoint(actor.TransformPoint(socket)):grip+rotation*offset;
                    if (s>0) target+=Vector3.forward*(reload*.28f);
                    Arm(side,s,target);
                }
            }
        }
        static readonly int[] Sides={1,-1};
    }

    sealed class HeldItem
    {
        readonly Transform parent;
        readonly Dictionary<string,GameObject> pool=new Dictionary<string,GameObject>();
        GameObject item;
        string active;
        public HeldItem(Transform p) { parent=p; }
        public void Set(string id)
        {
            if (active==id) return;
            if (item) item.SetActive(false);
            active=id; item=null;
            if (string.IsNullOrEmpty(id)) return;
            if (!pool.TryGetValue(id,out item)) pool[id]=item=Art.Item(id,parent);
            item.SetActive(true);
        }
        public void SetPose(Vector3 pos,Quaternion rot,float scale)
        {
            if (!item) return;
            item.transform.localPosition=pos;
            item.transform.localRotation=rot;
            item.transform.localScale=Vector3.one*scale;
        }
    }

    sealed class FirstPerson
    {
        readonly GameObject root,rig;
        readonly Transform left,right,sleeveL,sleeveR;
        readonly Animation clips;
        readonly HeldItem prop;
        float ads,run;
        public FirstPerson(Transform camera)
        {
            root=Art.Group("Viewmodel",camera).gameObject;
            rig=Art.Spawn("hands",null,root.transform);
            clips=rig.GetComponent<Animation>();
            left=Art.Find(rig.transform,"Gauntlet_L"); right=Art.Find(rig.transform,"Gauntlet_R");
            sleeveL=Art.Find(rig.transform,"Sleeve_L"); sleeveR=Art.Find(rig.transform,"Sleeve_R");
            prop=new HeldItem(root.transform);
        }
        void Hand(Transform hand,Transform sleeve,Vector3 target,Vector3 rot,float pose)
        {
            if (!hand || !sleeve) return;
            var clip=clips ? clips.GetClip(hand.name) : null;
            if (clip) clip.SampleAnimation(rig,pose);
            hand.localRotation=Quaternion.Euler(rot);
            hand.localPosition=target;
            sleeve.localRotation=hand.localRotation;
            sleeve.localPosition=target-hand.localRotation*new Vector3(0,.01f,.064f);
        }
        public void Draw(CrewState p,bool visible,float time)
        {
            root.SetActive(visible);
            if (!visible) return;
            int g=Sim.SelectedGun(p);
            string item=p.melee>0 ? "knife" : p.holding;
            prop.Set(item);
            bool gun=g>=0 && p.melee<=0, longGun=g==1 || g==2;
            ads=Mathf.MoveTowards(ads,p.aiming && gun?1:0,Time.deltaTime*7);
            run=Mathf.MoveTowards(run,p.running?1:0,Time.deltaTime*5);
            float r=gun&&p.reload>0?Mathf.Sin(Mathf.PI*(1-Mathf.Clamp01(p.reload/Sim.ReloadTime[g]))):0;
            float sway=Mathf.Clamp01(p.velocity.magnitude)*(.007f+run*.012f)*(1-ads);
            float work=p.work==""?0:Mathf.Sin(p.progress*Mathf.PI);
            Vector3 offset=new Vector3(Mathf.Sin(time*8)*sway,.003f*Mathf.Sin(time*3)+sway*Mathf.Sin(16*time),0);
            // The Scout optic rises 135.6 mm above its grip before scaling.
            // Keep the optical housing below the centre ray even at full ADS.
            float sightY=g==2?-.139f:longGun?-.093f:-.073f;
            Vector3 grip=Vector3.Lerp(new Vector3(.136f,-.133f,.38f),new Vector3(0,sightY,.332f),ads)
                +offset+new Vector3(-run*.12f,-run*.06f-.021f*r,-p.kick*.052f);
            if (gun)
            {
                var rot=Quaternion.Euler(-p.kick*(g==3?19:7)-r*22,-3*(1-ads)-run*28,7*run+33*r);
                prop.SetPose(grip,rot,.91f);
                Hand(right,sleeveR,grip+rot*new Vector3(.008f,-.061f,-.012f),new Vector3(-8,-8,9),longGun?4.5f:3.5f);
                var support=longGun?new Vector3(-.028f,-.069f,.235f):new Vector3(-.061f,-.07f,.022f);
                Hand(left,sleeveL,grip+rot*Vector3.Lerp(support,new Vector3(-.085f,-.235f,.12f),r),
                    new Vector3(-8,23,30),longGun?5.5f:3f);
            }
            else if (item=="knife")
            {
                float slash=Mathf.Sin(Mathf.PI*Mathf.Clamp01(p.melee/.55f));
                var pos=grip+new Vector3(.13f-.43f*slash,.115f*slash,.18f*slash);
                prop.SetPose(pos,Quaternion.Euler(-42,35-98*slash,8),1);
                Hand(right,sleeveR,pos,new Vector3(-9,12-44*slash,12),3);
                Hand(left,sleeveL,new Vector3(-.24f,-.21f,.32f),Vector3.zero,1);
            }
            else if (!string.IsNullOrEmpty(item))
            {
                var pos=new Vector3(.08f,-.114f+work*.072f,.421f+work*.14f)+offset;
                bool round=item=="HE" || item=="AP";
                prop.SetPose(pos,Quaternion.Euler(round?58+32*work:0,0,item=="wrench"?35*work:-8),.82f);
                Hand(right,sleeveR,pos+new Vector3(.046f,-.043f,-.035f),new Vector3(-8,-5,14),round?2.5f:3);
                Hand(left,sleeveL,pos+new Vector3(-.093f,-.032f,.108f),new Vector3(0,20,28),round?2.5f:3);
            }
            else
            {
                Hand(right,sleeveR,new Vector3(.22f,-.207f,.36f)+offset,new Vector3(-8,-14,12),.5f);
                Hand(left,sleeveL,new Vector3(-.22f,-.207f,.36f)-offset,new Vector3(-8,14,-12),.5f);
            }
        }
    }
}
