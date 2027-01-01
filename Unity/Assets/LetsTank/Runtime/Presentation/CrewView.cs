using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    // The same distance-based cycle drives boots, shoulders and the viewmodel.
    // Sampling twice at the same simulation time cannot advance the pose.
    sealed class CrewMotion
    {
        public float phase, walk, run, crouch, aim, forward, side, airborne, landing, yawLag, pitchLag, draw;
        float previousYaw, previousPitch;
        string holding;
        float clock = -1;
        Vector3 previous;
        bool outside;

        public static float StepLength(CrewState p)
        {
            float lateral=Mathf.Abs((Quaternion.Euler(0,-p.yaw,0)*p.velocity.normalized).x);
            return (p.running ? .96f : p.crouched ? .53f : .71f)/(1+.56f*lateral);
        }

        public void Update(CrewState p, float time)
        {
            float dt = time - clock;
            Vector3 travel = p.position - previous;
            travel.y = 0;
            bool reset = clock < 0 || dt < 0 || dt > .25f || p.outside != outside || travel.sqrMagnitude > 1.44f;
            clock = time; previous = p.position; outside = p.outside;
            float blend = reset ? 1 : 1 - Mathf.Exp(-dt * 15);
            bool grounded = p.seat == 0 && p.work != "climb" && p.hp > 0 && Mathf.Abs(p.vertical) < .05f;
            float speed = grounded ? p.velocity.magnitude : 0;
            var heading = Quaternion.Euler(0,-p.yaw,0) * p.velocity.normalized;
            walk = Mathf.Lerp(walk, Mathf.SmoothStep(0,1,speed / 1.5f), blend);
            run = Mathf.Lerp(run, p.running && grounded ? 1 : 0, blend);
            crouch = Mathf.Lerp(crouch, p.seat != 0 || p.crouched || p.hp <= 0 ? 1 : 0, blend);
            aim = Mathf.Lerp(aim, p.aiming && p.melee <= 0 ? 1 : 0, reset ? 1 : 1 - Mathf.Exp(-dt * 21));
            float jump = Mathf.Abs(p.vertical) > .05f ? 1 : 0;
            if (reset) landing=draw=yawLag=pitchLag=0;
            else if (dt > 0)
            {
                if (jump==0 && airborne>.65f) landing=airborne;
                landing*=Mathf.Exp(-dt*12);
                draw=holding!=p.holding ? 1 : Mathf.Max(0,draw-dt*5.8f);
                float damping=Mathf.Exp(-dt*17);
                yawLag=Mathf.Clamp(yawLag*damping+Mathf.DeltaAngle(previousYaw,p.yaw),-11,11);
                pitchLag=Mathf.Clamp(pitchLag*damping+p.pitch-previousPitch,-9,9);
            }
            airborne=Mathf.Lerp(airborne,jump,blend);
            previousYaw=p.yaw; previousPitch=p.pitch; holding=p.holding;
            if (speed > .01f)
            {
                forward = Mathf.Lerp(forward,heading.z,blend);
                side = Mathf.Lerp(side,heading.x,blend);
            }
            if (reset) phase = 0;
            else if (grounded && dt > 0)
                phase = Mathf.Repeat(phase + travel.magnitude * Mathf.PI / StepLength(p), 2 * Mathf.PI);
        }

        public static float Kick(CrewState p) =>
            p.kick * p.kick * (p.aiming ? .63f : 1) * (p.crouched ? .86f : 1);
    }

    // Use a per-character skeleton. An animation preview must never modify a
    // teammate's fingers, or move the authoritative collider while emoting.
    sealed class CrewView
    {
        readonly Transform actor;
        readonly SentinelView uniform;
        readonly Animation clips;
        readonly Dictionary<string,Transform> bones=new Dictionary<string,Transform>();
        readonly HeldItem prop;
        readonly List<(Transform bone, Vector3 position, Quaternion rotation, Vector3 scale)> rest =
            new List<(Transform,Vector3,Quaternion,Vector3)>();
        readonly static string[] Emotes={"idle","happy","salute","angry","shock","sad","wink"};
        readonly CrewMotion motion=new CrewMotion();
        int previous;

        public CrewView(Transform parent)
        {
            actor=Art.Spawn("crew",null,parent).transform;
            clips=actor.GetComponent<Animation>();
            bool bindPose=!clips || !clips.GetClip("salute");
            foreach (var bone in actor.GetComponentsInChildren<Transform>())
            {
                bones[bone.name]=bone;
                if (bindPose && bone!=actor)
                    rest.Add((bone,bone.localPosition,bone.localRotation,bone.localScale));
            }
            var library=SentinelView.Library(true);
            if (library && Bone("Jacket") && Bone("Head") && Bone("Pelvis") && Bone("Glove.L") && Bone("Glove.R"))
            {
                // Retain the original skeleton as the authored gesture source.
                // A personal crew override keeps its own meshes and clips.
                foreach (var skin in actor.GetComponentsInChildren<Renderer>(true)) skin.enabled=false;
                uniform=new SentinelView(library.transform,actor);
            }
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

        public void Draw(WorldState w,int id,bool visible,float inspect=0)
        {
            var p=w.players[id];
            if (p.active) motion.Update(p,w.time);
            actor.gameObject.SetActive(p.active && visible);
            if (!actor.gameObject.activeSelf) return;
            // User overrides may have matching bones but no stock pose clip.
            // Restore their authored transforms before any additive motion.
            foreach (var pose in rest)
            {
                pose.bone.localPosition=pose.position;
                pose.bone.localRotation=pose.rotation;
                pose.bone.localScale=pose.scale;
            }
            Vector3 feet=Sim.Feet(w,id);
            float yaw=p.yaw+(p.outside?0:w.tank.yaw);
            actor.SetPositionAndRotation(feet,Quaternion.Euler(0,yaw+180,0));
            float scale=uniform!=null ? (p.outside?1:.85f) : (p.outside?.89f:.77f);
            actor.localScale=Vector3.one*scale;
            float walk=motion.walk, stride=motion.phase, crouch=motion.crouch;
            float wave=walk*Mathf.Sin(stride), cross=walk*Mathf.Cos(stride);
            float run=motion.run, aim=motion.aim, kick=CrewMotion.Kick(p);
            float breath=Mathf.Sin(w.time*2.55f+id)*(1-aim*.82f)*(1-walk*.72f);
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
                uniform?.Gesture(Bone("Jacket"),Bone("Head"),Bone("Pelvis"),Bone("Glove.L"),Bone("Glove.R"));
                previous=p.emote;
                return;
            }
            // Sample idle before additive rotation so blending is frame-rate independent.
            if (previous!=0) Sample(Emotes[previous],0);
            previous=0;
            if (uniform!=null)
            {
                uniform.DrawCrew(p,motion,prop,w.time,inspect);
                return;
            }
            Sample("salute",0);
            var pelvis=Bone("Pelvis");
            if (pelvis)
            {
                pelvis.localPosition+=new Vector3(.019f*cross,-.225f*crouch-.022f*walk*Mathf.Cos(2*stride),.046f*crouch);
                pelvis.localRotation*=Quaternion.Euler(0,4.2f*wave,0);
            }
            var jacket=Bone("Jacket");
            if (jacket) jacket.localRotation*=Quaternion.Euler(-crouch*18-walk*4-run*8+kick*3+breath*.7f,
                -wave*(7-aim*4)+aim*8,cross*2.5f-motion.side*walk*4);
            Bend("Head",Mathf.Clamp((p.pitch+p.recoilPitch)*.48f+crouch*9+run*4,-22,25));
            string held=p.melee>0 ? "knife" : p.holding;
            prop.Set(held);
            var mechanics=prop.Operate(p);
            float reload=mechanics.exchange;
            // Carry the weapon below the projecting optics. Build the grip
            // and the IK targets in the same space as the shoulder bones.
            bool gun=Sim.SelectedGun(p)>=0 && p.melee<=0;
            float lift=Mathf.Clamp(p.pitch*.002f,-.12f,.11f);
            var grip=new Vector3(-.15f+aim*.055f,(gun?.316f:.25f)+lift-.09f*reload+.073f*aim-.037f*run,
                -.49f+.047f*kick+.046f*run);
            var origin=jacket?actor.InverseTransformPoint(jacket.TransformPoint(grip)):grip+Vector3.up*.59f;
            var rotation=Quaternion.Euler(-p.pitch-p.recoilPitch-20*reload+run*18,180+wave*(1-aim)*2,9*run+reload*18);
            rotation*=Quaternion.Slerp(Quaternion.identity,Quaternion.Euler(-12,-38,23),WeaponHandling.Inspect(inspect));
            prop.SetPose(origin,rotation,gun?1:.86f);
            foreach (var s in Sides)
            {
                var side=s>0?"L":"R";
                float step=s*wave;
                float liftKnee=Mathf.Max(0,s*cross)*(1-.5f*crouch);
                float thigh=step*motion.forward*(28+run*10)+crouch*53+liftKnee*(13+run*9);
                float shin=-88*crouch-liftKnee*(31+run*17);
                Bend("Thigh."+side,thigh);
                var hip=Bone("Thigh."+side);
                if (hip) hip.localRotation*=Quaternion.Euler(0,0,-step*motion.side*24);
                Bend("Shin."+side,shin);
                Bend("Boot."+side,-thigh-shin-liftKnee*9);
                if (string.IsNullOrEmpty(held))
                    Bend("Sleeve."+side,-23*step);
                else
                {
                    bool longGun=held=="smg" || held=="rifle";
                    var offset=s>0 ? new Vector3(-.077f,-.057f,longGun?.195f:gun?.046f:.012f)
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
        readonly Dictionary<string,GunMechanism> parts=new Dictionary<string,GunMechanism>();
        GameObject item;
        GunMechanism mechanism;
        public bool Reflex => mechanism?.Reflex==true;
        string active;
        public HeldItem(Transform p) { parent=p; }
        public void Set(string id)
        {
            if (active==id) return;
            mechanism?.Apply(default);
            mechanism=null;
            if (item) item.SetActive(false);
            active=id; item=null;
            if (string.IsNullOrEmpty(id)) return;
            if (!pool.TryGetValue(id,out item))
            {
                pool[id]=item=Art.Item(id,parent);
                int index=System.Array.IndexOf(Sim.Guns,id);
                if (index>=0 && !Resources.Load<GameObject>("Overrides/Items/"+id) &&
                    !Resources.Load<GameObject>("Overrides/guns"))
                    parts[id]=new GunMechanism(item.transform,index);
            }
            parts.TryGetValue(id,out mechanism);
            item.SetActive(true);
        }
        public WeaponHandling Operate(CrewState p)
        {
            int g=Sim.SelectedGun(p);
            var pose=g>=0 && p.melee<=0 ? new WeaponHandling(p,g) : default;
            mechanism?.Apply(pose);
            return pose;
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
        readonly CrewMotion motion=new CrewMotion();
        public bool RedDot => root.activeSelf && prop.Reflex && motion.aim>.93f;
        public FirstPerson(Transform camera)
        {
            root=Art.Group("Viewmodel",camera).gameObject;
            rig=Art.Spawn("hands",null,root.transform);
            clips=rig.GetComponent<Animation>();
            left=Art.Find(rig.transform,"Gauntlet_L"); right=Art.Find(rig.transform,"Gauntlet_R");
            sleeveL=Art.Find(rig.transform,"Sleeve_L"); sleeveR=Art.Find(rig.transform,"Sleeve_R");
            prop=new HeldItem(root.transform);
        }
        void Hand(Transform hand,Transform sleeve,Vector3 target,Vector3 rot,float pose,Quaternion? weapon=null)
        {
            if (!hand || !sleeve) return;
            var clip=clips ? clips.GetClip(hand.name) : null;
            if (clip) clip.SampleAnimation(rig,pose);
            hand.localRotation=(weapon ?? Quaternion.identity)*Quaternion.Euler(rot);
            hand.localPosition=target;
            sleeve.localRotation=hand.localRotation;
            sleeve.localPosition=target-hand.localRotation*new Vector3(0,.01f,.064f);
        }
        public void Draw(CrewState p,bool visible,float time,float inspect=0)
        {
            motion.Update(p,time);
            root.SetActive(visible);
            if (!visible) return;
            int g=Sim.SelectedGun(p);
            string item=p.melee>0 ? "knife" : p.holding;
            prop.Set(item);
            bool gun=g>=0 && p.melee<=0, longGun=g==1 || g==2;
            float ads=gun?motion.aim:0,run=motion.run;
            float kick=CrewMotion.Kick(p);
            float pitch=p.recoilPitch*(1-.74f*ads);
            var parts=prop.Operate(p);
            float r=parts.exchange;
            float raise=Mathf.SmoothStep(0,1,motion.draw);
            float lag=1-.86f*ads;
            float sway=motion.walk*(.009f+run*.012f)*(1-.92f*ads);
            float work=p.work==""?0:Mathf.Sin(p.progress*Mathf.PI);
            Vector3 offset=new Vector3(Mathf.Sin(motion.phase)*sway-.008f*motion.side*motion.walk*(1-ads),
                .003f*Mathf.Sin(time*2.55f)*(1-.91f*ads)-sway*.71f*Mathf.Cos(2*motion.phase),0);
            // The Scout optic rises 135.6 mm above its grip before scaling.
            // Keep the optical housing below the centre ray even at full ADS.
            // Centre the frontline reflex window on the camera ray after scaling.
            float sightY=prop.Reflex?-.077f*.91f:g==2?-.139f:longGun?-.093f:-.073f;
            Vector3 grip=Vector3.Lerp(new Vector3(.136f,-.133f,.38f),new Vector3(0,sightY,.332f),ads)
                +offset+new Vector3(-run*.12f,-run*.06f-.035f*r,-kick*(g==1?.029f:g==2?.057f:g==3?.06f:.042f));
            if (gun)
            {
                float roll=kick*((p.shotCount&1)==0?1.1f:-1.1f);
                grip+=new Vector3(-.003f*motion.yawLag*lag-.036f*r,
                    -.002f*motion.pitchLag*lag-.135f*raise-.024f*motion.landing+.011f*parts.seat,
                    -.04f*raise-.019f*motion.airborne);
                var rot=Quaternion.Euler(-pitch*(longGun?.72f:1.35f)-kick*1.7f-r*15+run*8
                    +raise*26+.27f*motion.pitchLag*lag+2*motion.landing-1.8f*parts.seat,
                    -3*(1-ads)-run*28+roll*.31f-.23f*motion.yawLag*lag-9*r,
                    7*run+29*r+roll+raise*11+motion.side*motion.walk*lag*2);
                if (inspect>0)
                {
                    float weight=WeaponHandling.Inspect(inspect);
                    float turn=Mathf.SmoothStep(0,1,Mathf.InverseLerp(.32f,.71f,inspect));
                    var examine=Quaternion.Euler(-9+turn*16,-54+turn*22,34-59*turn);
                    grip=Vector3.Lerp(grip,new Vector3(.084f,-.073f,.406f+.027f*turn),weight);
                    rot=Quaternion.Slerp(rot,examine,weight);
                }
                prop.SetPose(grip,rot,.91f);
                Hand(right,sleeveR,grip+rot*(parts.trigger*.91f),new Vector3(-8,-8,9-21*parts.lift),longGun?4.5f:3.5f,rot);
                Hand(left,sleeveL,grip+rot*(parts.support*.91f),
                    new Vector3(-8+14*parts.handOff,23,30-21*parts.handOff),longGun?5.5f:3f,
                    Quaternion.Slerp(rot,Quaternion.identity,parts.handOff*.52f));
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
