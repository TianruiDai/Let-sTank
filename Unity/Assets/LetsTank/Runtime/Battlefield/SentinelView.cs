using UnityEngine;

namespace LetsTank
{
    // Rigid patrol and sentry meshes share joint origins in metres. The stock
    // importer reflects Z, so forward is -Z inside this assembly.
    internal sealed class SentinelView
    {
        static readonly string[] Parts = { "Belt", "Jacket", "Head", "Thigh", "Sleeve", "Cuff" };
        static readonly string[] Common = { "Glove", "Puttee", "Boot" };
        static readonly string[] Weapons = { "arm_rifle", "arm_gunner", "arm_sniper" };

        public static GameObject Library(bool player = false)
        {
            if (Resources.Load<GameObject>(player ? "Overrides/crew" : "Overrides/opposition")) return null;
            var prefab = Resources.Load<GameObject>("Stock/fieldCrew");
            if (!prefab) return null;
            foreach (string part in Common) if (!prefab.transform.Find(part)) return null;
            foreach (string part in Parts) if (!prefab.transform.Find((player ? "patrol" : "sentinel")+part)) return null;
            if (!player) foreach (string part in Weapons) if (!prefab.transform.Find(part)) return null;
            return prefab;
        }

        static Transform Part(Transform library, Transform parent, string name)
        {
            var part = Object.Instantiate(library.Find(name), parent, false);
            part.name = name;
            return part;
        }

        sealed class Limb
        {
            const float Upper=.414f, Lower=.392f, Reach=Upper+Lower-.002f;
            readonly Transform thigh, shin, boot, sleeve, cuff, glove;
            readonly Vector3 shoulder;
            readonly int sign;
            Vector3 sole, hip;
            Quaternion foot;

            public Limb(Transform source, Transform belt, Transform coat, int side, string prefix)
            {
                sign = side;
                thigh = Part(source,belt,prefix+"Thigh");
                thigh.localPosition = Vector3.right * (.1f * side);
                shin = Part(source,thigh,"Puttee");
                shin.localPosition = Vector3.down * Upper;
                boot = Part(source,shin,"Boot");
                boot.localPosition = Vector3.down * Lower;
                sleeve = Part(source,coat,prefix+"Sleeve");
                cuff = Part(source,coat,prefix+"Cuff");
                glove = Part(source,coat,"Glove");
                glove.localScale = new Vector3(side,1,1);
                shoulder = new Vector3(side*.211f,.449f,-.005f);
            }

            // In stance, the boot moves back as far as the actor travels.
            // During swing the heel clears the pavement and the toe rolls down.
            public float Plant(Transform belt, float phase, float walk, float run, float duck,
                               float x, float z, float air, float length, float brace)
            {
                float t=Mathf.Repeat(phase/(2*Mathf.PI)+(sign<0?.5f:0),1);
                float cross=Mathf.Abs(x);
                float stance=.566f-.17f*run+.039f*duck-.093f*cross;
                float swing=Mathf.Clamp01((t-stance)/(1-stance));
                float step=length*walk*(stance*.5f-t+Mathf.SmoothStep(0,1,swing));
                float lift=Mathf.Sin(Mathf.PI*swing);
                lift*=lift*(1.29f-.62f*swing);
                float pitch=(.31f*Mathf.Sin(2*Mathf.PI*swing)*walk*z+air*(.33f+.14f*sign));
                float ankle=.1005f*Mathf.Cos(pitch)+Mathf.Max(.201f*Mathf.Sin(pitch),-.08f*Mathf.Sin(pitch));
                sole=new Vector3(sign*(.117f+.04f*duck+.12f*cross*walk)+step*x,
                    ankle+walk*lift*(.115f+.163f*run-.036f*duck)+air*(.187f+.061f*sign),
                    -step*z-sign*(.026f+.091f*brace+.078f*walk*cross+.176f*air));
                foot=Quaternion.Euler(-pitch*Mathf.Rad2Deg,-sign*(5+8*duck)-23*x*walk,0);
                hip=belt.localPosition+belt.localRotation*thigh.localPosition;
                var span=sole-hip;
                return span.y+Mathf.Sqrt(Mathf.Max(0,Reach*Reach-span.x*span.x-span.z*span.z));
            }

            public void Solve(Transform belt, float lateral)
            {
                Vector3 axis=sole-hip-Vector3.up*belt.localPosition.y;
                float d=Mathf.Max(.02f,axis.magnitude);
                axis/=d;
                float along=(Upper*Upper-Lower*Lower+d*d)/(2*d);
                var pole=Vector3.ProjectOnPlane(new Vector3(.18f*sign+.39f*lateral,0,-1),axis).normalized;
                var knee=axis*along+pole*Mathf.Sqrt(Mathf.Max(0,Upper*Upper-along*along));
                var femur=Quaternion.FromToRotation(Vector3.down,knee);
                var calf=Quaternion.FromToRotation(Vector3.down,axis*d-knee);
                thigh.localRotation=Quaternion.Inverse(belt.localRotation)*femur;
                shin.localRotation=Quaternion.Inverse(femur)*calf;
                boot.localRotation=Quaternion.Inverse(calf)*foot;
            }

            static void Segment(Transform bone, Vector3 a, Vector3 b)
            {
                Vector3 span=b-a;
                bone.localPosition=a;
                bone.localRotation=Quaternion.FromToRotation(Vector3.down,span);
                bone.localScale=new Vector3(1,span.magnitude,1);
            }

            public void Grip(Vector3 point, float raise=0, float reach=0)
            {
                var origin=shoulder+new Vector3(0,raise,-reach);
                var delta=point-origin;
                var pole=Vector3.ProjectOnPlane(new Vector3(sign*.61f,-1,.42f),delta.normalized);
                var elbow=origin+delta*.485f+pole.normalized*
                    Mathf.Sqrt(Mathf.Max(.001f,.308f*.308f-delta.sqrMagnitude*.485f*.485f));
                Segment(sleeve,origin,elbow);
                Segment(cuff,elbow,point);
                glove.localPosition=point;
                glove.localRotation=Quaternion.Euler(11,sign*13,0);
            }
        }

        readonly Transform belt, coat, head, gun;
        readonly Limb left, right;
        float last=-1, phase, walk, aim, forward=1, side;
        Vector3 previous;

        public SentinelView(Transform library, Transform parent, string role=null)
        {
            bool player=role==null;
            string prefix=player?"patrol":"sentinel";
            var root=Art.Group(player?"Patrol":"Sentinel",parent);
            if (!player) root.localRotation=Quaternion.Euler(0,180,0);
            belt=Part(library,root,prefix+"Belt");
            coat=Part(library,belt,prefix+"Jacket");
            head=Part(library,coat,prefix+"Head");
            head.localPosition=new Vector3(0,.571f,-.014f);
            if (!player) gun=Part(library,root,"arm_"+role);
            right=new Limb(library,belt,coat,-1,prefix);
            left=new Limb(library,belt,coat,1,prefix);
        }

        void Legs(float cycle,float speed,float run,float duck,float x,float z,float air,
                  float landing,float length,float brace)
        {
            speed*=1-air;
            float wave=Mathf.Cos(cycle-.17f)*speed, sway=Mathf.Sin(cycle)*speed;
            belt.localPosition=new Vector3(.031f*sway,0,.081f*duck+.025f*landing);
            belt.localRotation=Quaternion.Euler(0,6*wave*z-10*x*speed,2.8f*sway);
            float absorb=.5f+.5f*Mathf.Cos(cycle*2-.86f);
            float height=.897f-.384f*duck-.088f*landing-.042f*air
                         -speed*(.044f+.024f*run+(.052f+.048f*run)*absorb);
            height=Mathf.Min(height,right.Plant(belt,cycle,speed,run,duck,x,z,air,length,brace));
            height=Mathf.Min(height,left.Plant(belt,cycle,speed,run,duck,x,z,air,length,brace));
            belt.localPosition+=Vector3.up*height;
            left.Solve(belt,x*speed);
            right.Solve(belt,x*speed);
        }

        public void Draw(FieldActor actor, FieldState field, float time)
        {
            float dt=time-last;
            var delta=actor.position-previous;
            float travel=delta.magnitude;
            bool reset=last<0 || dt<0 || dt>.25f || travel>1.5f;
            previous=actor.position;
            last=time;
            if (reset) { phase=walk=side=0; forward=1; aim=actor.aiming?1:0; }
            else if (dt>0)
            {
                var relative=Quaternion.Euler(0,-actor.yaw,0)*delta.normalized;
                float blend=1-Mathf.Exp(-dt*15);
                if (travel>.0001f)
                {
                    forward=Mathf.Lerp(forward,relative.z,blend);
                    side=Mathf.Lerp(side,-relative.x,blend);
                }
                phase=Mathf.Repeat(phase+travel*(2*Mathf.PI/1.32f)*(1+.56f*Mathf.Abs(side)),2*Mathf.PI);
                walk=Mathf.Lerp(walk,Mathf.Clamp01(travel/dt),blend);
                aim=Mathf.Lerp(aim,field.live && actor.aiming?1:0,1-Mathf.Exp(-dt*11));
            }
            float kick=0;
            var muzzle=actor.position+Vector3.up*1.36f;
            foreach (var fx in field.effects)
                if (fx.kind==FieldFx.Muzzle && (fx.b-muzzle).sqrMagnitude<.09f)
                    kick=Mathf.Max(kick,Mathf.Clamp01(1-(time-fx.born)/.15f));
            float swing=Mathf.Sin(phase)*walk, lift=Mathf.Cos(phase)*walk;
            Legs(phase,walk,0,.23f*aim,side,forward,0,0,1.32f/(1+.56f*Mathf.Abs(side)),aim);
            coat.localRotation=Quaternion.Euler(-10*aim+4*kick,15*aim-3*swing,5*aim-4*swing);
            head.localRotation=Quaternion.Euler(4*aim,-15*aim+1.2f*Mathf.Sin(time),-3*aim);
            // The Unity muzzle is 1.36 m high when shouldered.
            gun.localPosition=new Vector3(-.15f-.04f*aim,
                Mathf.Lerp(belt.localPosition.y+.312f+.014f*lift,1.296f,aim),-.247f+.027f*aim+.067f*kick);
            gun.localRotation=Quaternion.Euler(-17*(1-aim)+4*kick,-52*(1-aim),0);
            var inverse=Quaternion.Inverse(belt.localRotation*coat.localRotation);
            var wrist=gun.localPosition-belt.localPosition+Vector3.down*.012f;
            right.Grip(inverse*wrist,.02f*aim);
            left.Grip(inverse*(wrist+gun.localRotation*(Vector3.back*.302f)),.02f*aim,.032f*aim);
        }

        public void DrawCrew(CrewState p,CrewMotion m,HeldItem prop,float time,float inspect)
        {
            string held=p.melee>0 ? "knife" : p.holding;
            prop.Set(held);
            var parts=prop.Operate(p);
            float wave=Mathf.Cos(m.phase-.2f)*m.walk, sway=Mathf.Sin(m.phase-.24f)*m.walk;
            float kick=CrewMotion.Kick(p), brace=string.IsNullOrEmpty(held)?0:1-m.run*.7f;
            Legs(m.phase,m.walk,m.run,m.crouch,-m.side,m.forward,m.airborne,m.landing,2*CrewMotion.StepLength(p),brace);
            float pitch=Mathf.Clamp(p.pitch+p.recoilPitch,-68,73);
            float lean=m.forward*m.walk*(3+5.6f*m.run)+m.landing*8;
            coat.localRotation=Quaternion.Euler(-2.5f-17*m.crouch-lean+kick*4-.5f*Mathf.Sin(time*2.63f),
                9*brace-7*wave*m.forward,2*brace-5*sway+6*m.side*m.walk);
            head.localRotation=Quaternion.Euler(.68f*pitch+10*m.crouch+lean*.7f,-8*brace,-1.5f*brace+2*sway);
            if (string.IsNullOrEmpty(held))
            {
                float drive=m.walk*(.11f+.196f*m.run)+.14f*m.airborne;
                right.Grip(new Vector3(-.26f,-.117f+drive,-.103f-.27f*wave*m.forward));
                left.Grip(new Vector3(.26f,-.117f+drive,-.103f+.27f*wave*m.forward));
                return;
            }
            bool firearm=Sim.SelectedGun(p)>=0 && p.melee<=0;
            float slash=p.melee>0?Mathf.Sin(Mathf.PI*Mathf.Clamp01(p.melee/.56f)):0;
            var inverse=Quaternion.Inverse(belt.localRotation*coat.localRotation);
            var rot=Quaternion.Euler(-pitch-15*parts.exchange+17*m.run+26*m.draw,
                180-16*m.run+wave*2+slash*60,parts.exchange*24+m.run*11);
            var offset=new Vector3(-.149f+.07f*m.aim+.22f*slash,(firearm?.37f:.29f)+.078f*m.aim
                -.07f*parts.exchange-.05f*m.run+.0021f*pitch,-.275f+.048f*kick-.17f*slash);
            float examine=WeaponHandling.Inspect(inspect);
            offset+=new Vector3(.042f,.084f,-.044f)*examine;
            rot*=Quaternion.Slerp(Quaternion.identity,Quaternion.Euler(-12,-38,30-52*inspect),examine);
            prop.SetPose(belt.localPosition+offset,rot,1);
            right.Grip(inverse*(offset+rot*parts.trigger),.014f*brace);
            left.Grip(inverse*(offset+rot*(firearm?parts.support:new Vector3(-.083f,0,.05f))),.018f*brace,.035f*brace);
        }

        // Preserve the authored expression clips by sampling their gestures on
        // the original rig and retargeting the torso and wrists to the uniform.
        public void Gesture(Transform jacket,Transform skull,Transform hips,Transform a,Transform b)
        {
            float drop=Mathf.Clamp01((.57f-hips.localPosition.y)/.397f);
            Legs(0,0,0,drop,0,1,0,0,1.42f,0);
            coat.localRotation=jacket.localRotation;
            head.localRotation=skull.localRotation;
            Vector3 Wrist(Transform t) => new Vector3(t.localPosition.x*.74f,t.localPosition.y+.1f,t.localPosition.z*.84f);
            left.Grip(Wrist(a));
            right.Grip(Wrist(b));
        }
    }
}
