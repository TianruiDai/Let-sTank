using System;
using UnityEngine;
using UnityEngine.Rendering;

namespace LetsTank
{
    // One owner for simulation time. All transient local controls are sampled
    // in Update, and consumed exactly once at the next 60 Hz step.
    public sealed partial class TankGame : MonoBehaviour
    {
        enum Panel { Hangar, Flight, Pause, Settings, Net, Connecting, Workshop, Guide, Map }
        Panel panel=Panel.Hangar;
        Panel back=Panel.Hangar;
        Camera eye;
        VehicleView vehicle;
        FirstPerson hands;
        FieldView field;
        CrewView[] bodies;
        Foley audioBus;
        CrewSession session;
        float sensitivity, shoulderAim;
        float inspectStart;
        string inspected;
        int chosen=1, bind=-1;
        string customMap="";
        bool third, wheel, locked, suppressFire, probing=false;
        Vector2 wheelPoint;
        string focus="", message="", address="127.0.0.1", invite="";
        WorldState world => session.World;
        int local => session.Player>=0 ? session.Player : 0;
        bool Owner => session.IsHost;
        bool Playing => panel==Panel.Flight;
        bool Menu => panel==Panel.Hangar || panel==Panel.Net || panel==Panel.Connecting ||
            (panel==Panel.Settings && back==Panel.Hangar);
        CrewState Me => world.players[local];
        TankState Tank => world.tank;
        static readonly KeyCode[] Defaults={KeyCode.W,KeyCode.S,KeyCode.A,KeyCode.D,KeyCode.LeftControl,
            KeyCode.LeftShift,KeyCode.Space,KeyCode.E,KeyCode.R,KeyCode.F,KeyCode.M,KeyCode.B,KeyCode.Q};
        static readonly string[] KeyNames={"前进","后退","向左","向右","蹲起","跑步","跳跃 / 刹车","操作","装弹","近战","地图","包扎","表情"};
        const string RunModeKey="lt.toggleRun", CrouchModeKey="lt.toggleCrouch";
        readonly MovementButtons movementButtons=new MovementButtons();
        readonly KeyCode[] keys=(KeyCode[])Defaults.Clone();

        void Awake()
        {
            Application.runInBackground=true;
            internet=UnityRelay.Linked;
            Application.targetFrameRate=120;
            movementButtons.Configure(PlayerPrefs.GetInt(RunModeKey,0)==1,PlayerPrefs.GetInt(CrouchModeKey,0)==1);
            sensitivity=PlayerPrefs.GetFloat("lt.look",2.15f);
            third=PlayerPrefs.GetInt("lt.third",0)==1;
            for (int i=0;i<keys.Length;i++) keys[i]=(KeyCode)PlayerPrefs.GetInt("lt.bind."+i,(int)Defaults[i]);
            eye=Art.Group("Pilot eyes",transform).gameObject.AddComponent<Camera>();
            eye.tag="MainCamera";
            eye.gameObject.AddComponent<AudioListener>();
            eye.nearClipPlane=.018f; eye.farClipPlane=520;
            eye.clearFlags=CameraClearFlags.SolidColor; eye.backgroundColor=new Color(.52f,.69f,.79f);
            var sun=Art.Group("Late afternoon",transform).gameObject.AddComponent<Light>();
            sun.type=LightType.Directional; sun.shadows=LightShadows.Soft;
            sun.color=new Color(1,.89f,.75f); sun.intensity=1.7f;
            sun.transform.rotation=Quaternion.Euler(42,-41,0);
            RenderSettings.sun=sun;
            RenderSettings.ambientMode=AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=new Color(.79f,.85f,.96f);
            RenderSettings.ambientEquatorColor=new Color(.57f,.55f,.50f);
            RenderSettings.ambientGroundColor=new Color(.48f,.36f,.32f);
            RenderSettings.fog=true; RenderSettings.fogMode=FogMode.ExponentialSquared;
            RenderSettings.fogDensity=.0063f; RenderSettings.fogColor=new Color(.78f,.82f,.81f);
            if (!Resources.Load<GameObject>("Stock/cabin"))
            {
                Debug.LogError("Missing native prefabs. Run Lets Tank > Prepare project.");
                enabled=false;
                return;
            }
            MapCatalog.EnsureLoaded();
            bool launch=false;
            string pending=PlayerPrefs.GetString("lt.launchMap","");
            if (pending!="")
            {
                PlayerPrefs.DeleteKey("lt.launchMap"); PlayerPrefs.Save();
                if (MapLibrary.Find(pending)!=null)
                {
                    try { session=CrewSession.Solo(pending); customMap=pending; launch=true; }
                    catch (Exception e) { message="无法进入地图："+e.Message; }
                }
                else message="找不到地图："+pending;
            }
            if (session==null) session=CrewSession.Solo(1);
            vehicle=new VehicleView(transform);
            bodies=new CrewView[4];
            for (int i=0;i<bodies.Length;i++) bodies[i]=new CrewView(transform);
            hands=new FirstPerson(eye.transform);
            field=new FieldView(transform);
            audioBus=new Foley(gameObject);
            Switch(launch?Panel.Flight:Panel.Hangar);
        }
        void Switch(Panel to)
        {
            if (to==Panel.Flight && panel!=Panel.Map) hintSeat=-1;
            panel=to; locked=Playing && !probing;
            Cursor.lockState=locked?CursorLockMode.Locked:CursorLockMode.None;
            Cursor.visible=!locked;
            wheel=false; bind=-1; focus=""; suppressFire=true;
            inspected=null;
            movementButtons.Clear();
            session?.ReleaseInput();
            BellfoundryDirector.Sync(world,eye);
        }
        void PlayTraining()
        {
            chosen=3;
            customMap="";
            StartSession(false);
        }
        void PlayStreet()
        {
            if (MapLibrary.Revision(BellfoundryLocks.FrontId)=="")
            {
                message="无法试玩国王大道，请检查地图资源 "+BellfoundryLocks.FrontId;
                return;
            }
            customMap=BellfoundryLocks.FrontId;
            message="";
            Switch(Panel.Net);
        }
        void PlayStreetSolo() => StartSession(false,drive:true);
        void StartSession(bool host,bool drive=false)
        {
            try
            {
                string map=PlayableMap;
                var next=!host && drive ? CrewSession.SoloDriver(map)
                    : map!="" ? (host ? CrewSession.Host(map) : CrewSession.Solo(map))
                    : (host ? CrewSession.Host(chosen) : CrewSession.Solo(chosen));
                var previous=session;
                session=next;
                previous?.Dispose();
                message="";
                Switch(Panel.Flight);
            }
            catch (Exception e) { ReturnHome((host?"建房失败 · ":"无法进入关卡 · ")+e.Message); }
        }
        void Connect()
        {
            try
            {
                if (string.IsNullOrWhiteSpace(address)) throw new ArgumentException("请输入房主地址");
                var next=CrewSession.Join(address,invite);
                var previous=session;
                session=next;
                previous?.Dispose();
                message="";
                Switch(Panel.Connecting);
            }
            catch (Exception e) { ReturnHome(e.Message); }
        }
        void ReturnHome(string hint="")
        {
            CancelRelay();
            var previous=session;
            session=CrewSession.Solo(1);
            previous?.Dispose();
            customMap="";
            message=hint; Switch(Panel.Hangar);
        }
        void OnDestroy()
        {
            BellfoundryDirector.Restore();
            CancelRelay();
            var previous=session; session=null; previous?.Dispose();
            Cursor.lockState=CursorLockMode.None; Cursor.visible=true;
            audioBus?.Dispose();
            field?.Dispose();
            Sim.ResetAnchors();
            if (survey) Destroy(survey);
            if (menuShade) Destroy(menuShade);
            if (face) Destroy(face);
        }
        void OnApplicationFocus(bool active)
        {
            if (!active && Playing && !probing) Switch(Panel.Pause);
        }
        void ToggleView() { third=!third; PlayerPrefs.SetInt("lt.third",third?1:0); }
        void Update()
        {
            double now=Time.realtimeSinceStartupAsDouble;
            if (relayRequest!=null && now-requestStart>30)
            { ReturnHome("公网服务响应超时 · 请检查网络后重试"); return; }
            if (session.IsNetworked)
            {
                bool relay=session.IsRelay;
                try { session.Poll(now); }
                catch (Exception e) { ReturnHome(relay?"公网连接中断 · 请重新加入车组":"连接失败 · "+e.Message); return; }
                if (session.MapMismatch) { ReturnHome("地图不同 · 请确认和房主使用同一份地图文件"); return; }
                if (session.Lost) { ReturnHome(relay?"公网连接已断开 · 请确认房主仍然在线":"连接超时 · 核对房间码、IPv4 和本机防火墙"); return; }
                if (panel==Panel.Connecting && session.Ready && session.Player>=0)
                    Switch(Panel.Flight);
            }
            if (!probing && bind<0 && Input.GetKeyDown(KeyCode.Escape) &&
                (panel!=Panel.Settings || string.IsNullOrEmpty(Input.compositionString)))
            {
                if (Playing) Switch(Panel.Pause);
                else if (panel==Panel.Map || panel==Panel.Pause) Switch(Panel.Flight);
                else if (panel==Panel.Connecting || panel==Panel.Net) ReturnHome();
                else if (panel==Panel.Settings) Switch(back);
                else if (!Menu) Switch(Panel.Pause);
            }
            else if (!probing && (Playing || panel==Panel.Map) && Input.GetKeyDown(keys[10]))
                Switch(Playing?Panel.Map:Panel.Flight);
            if (Menu) return;
            if (Playing && locked && !probing)
            {
                if (Input.GetMouseButtonDown(2)) ToggleView();
                if (!Input.GetMouseButton(0)) suppressFire=false;
                var controls=ReadControls();
                InspectWeapon(controls,Input.GetKeyDown(KeyCode.I) && Array.IndexOf(keys,KeyCode.I)<0);
                session.Submit(controls,now);
            }
            if (!session.IsHost) return;
            if (session.IsSolo && !Playing && panel!=Panel.Map) return;
            session.Advance(Time.unscaledDeltaTime,now);
        }
        // Local view animation only. Never intercept or defer a trigger edge.
        void InspectWeapon(InputFrame f,bool toggle)
        {
            var p=Me;
            if (wheel || p.hp<=0 || !p.outside || p.seat!=0 || p.aiming || p.running ||
                p.melee>0 || p.reload>0 || p.work!="" || p.emote!=0 || Sim.SelectedGun(p)<0 ||
                p.fireBuffer>0 || f.fire || f.click || f.aim || f.reload || f.use || f.melee ||
                f.jump || f.run || f.slot!=0 || f.emote!=0 || f.heal)
            {
                inspected=null;
                return;
            }
            if (!toggle) return;
            inspected=inspected==null ? p.holding : null;
            inspectStart=world.time;
        }

        float InspectPhase()
        {
            if (inspected==null) return 0;
            float phase=(world.time-inspectStart)/2.6f;
            if (phase>=0 && phase<1 && inspected==Me.holding && Me.reload==0 && !Me.aiming && Me.hp>0)
                return phase;
            inspected=null;
            return 0;
        }

        int Wedge()
        {
            if (wheelPoint.magnitude<22) return 0;
            float degrees=Mathf.Atan2(wheelPoint.x,wheelPoint.y)*Mathf.Rad2Deg;
            return 1+(Mathf.RoundToInt(degrees/60)+6)%6;
        }
        InputFrame ReadControls()
        {
            Vector2 mouse=new Vector2(Input.GetAxisRaw("Mouse X"),Input.GetAxisRaw("Mouse Y"));
            if (Input.GetKeyDown(keys[12]) && Me.seat==0) { wheel=true; wheelPoint=Vector2.zero; }
            if (wheel)
            {
                movementButtons.Clear();
                wheelPoint=Vector2.ClampMagnitude(wheelPoint+mouse*18,117);
                if (Input.GetKey(keys[12])) return default;
                wheel=false;
                return new InputFrame{emote=Wedge()};
            }
            var p=Me;
            movementButtons.Sample(p.active && p.seat==0 && p.hp>0 && p.work!="climb",p.outside,
                Input.GetKey(keys[5]),Input.GetKey(keys[4]),Input.GetKeyDown(keys[5]),Input.GetKeyDown(keys[4]));
            var f=new InputFrame {
                x=(Input.GetKey(keys[3])?1:0)-(Input.GetKey(keys[2])?1:0),
                z=(Input.GetKey(keys[0])?1:0)-(Input.GetKey(keys[1])?1:0),
                dx=mouse.x*sensitivity*(Me.aiming ? .53f:1), dy=mouse.y*sensitivity*(Me.aiming ? .53f:1),
                crouch=movementButtons.Crouch,run=movementButtons.Run,jump=Input.GetKeyDown(keys[6]),
                brake=Input.GetKey(keys[6]),use=Input.GetKeyDown(keys[7]),reload=Input.GetKeyDown(keys[8]),
                melee=Input.GetKeyDown(keys[9]),heal=Input.GetKeyDown(keys[11]),
                target=focus,fire=!suppressFire&&Input.GetMouseButton(0),click=!suppressFire&&Input.GetMouseButtonDown(0),
                aim=Input.GetMouseButton(1),leave=Input.GetMouseButtonDown(1) && Me.seat!=0,
                channel=Math.Sign(Input.mouseScrollDelta.y)
            };
            for (int i=0;i<4;i++) if (Input.GetKeyDown(KeyCode.Alpha1+i)) f.slot=i+1;
            return f;
        }

        void LateUpdate()
        {
            BellfoundryDirector.Sync(world,eye);
            var t=Tank; var p=Me;
            bool climb=p.work=="climb", cabin=!Menu && p.seat==0 && (climb ? Sim.Feet(world,local).y-t.position.y<1.37f : !p.outside);
            bool act=p.emoteTime>0;
            bool chase=(third || act) && !climb && p.seat==0 && (!p.aiming || p.outside);
            bool shoulder=chase && p.outside && !act && !Menu;
            shoulderAim=shoulder ? Mathf.Lerp(shoulderAim,p.aiming?1:0,
                1-Mathf.Exp(-Time.unscaledDeltaTime*17)) : 0;
            float inspect=InspectPhase();
            field.Draw(world,eye);
            vehicle.Draw(world,cabin);
            vehicle.Cutaway(cabin && chase);
            for (int i=0;i<4;i++)
            {
                var q=world.players[i];
                bool show=!Menu && (i==local ? chase : q.outside!=cabin && q.seat==0);
                bodies[i].Draw(world,i,show,i==local?inspect:0);
            }
            hands.Draw(p,!Menu && !chase && !climb && p.seat==0 && p.hp>0,world.time,inspect);
            Vector3 origin=Sim.Eye(world,local);
            Vector3 dir=Sim.Aim(world,local);
            float fov=p.aiming?44:72;
            if (Menu)
            {
                float orbit=Time.unscaledTime*.037f;
                Vector3 aim=t.position+Vector3.up*1.54f;
                origin=aim+Quaternion.Euler(0,11*Mathf.Sin(orbit),0)*new Vector3(6.7f,2.4f,7.15f);
                dir=Quaternion.Euler(0,-11,0)*(aim-origin);
                fov=42;
            }
            else if (p.seat!=0)
            {
                var yaw=Quaternion.Euler(0,t.yaw,0);
                if (p.seat==3) { origin=t.position+Vector3.up*2.64f+dir*4.22f; fov=31; }
                if (p.seat==2) { origin=t.position+yaw*new Vector3(.78f,1.51f,2.98f)+dir*1.12f; fov=61; }
                if (p.seat==1) { origin=t.position+yaw*new Vector3(-.65f,1.96f,3.61f); fov=76; }
                if (p.seat==4) { origin=t.position+Vector3.up*3.84f; fov=67; }
            }
            else if (chase)
            {
                var aim=origin-Vector3.up*(act?.49f:Mathf.Lerp(.22f,.107f,shoulderAim));
                if (act) dir=Quaternion.Euler(14,156,0)*dir;
                var follow=Quaternion.LookRotation(dir);
                float distance=cabin?.72f:(act?2.55f:Mathf.Lerp(2.05f,.99f,shoulderAim));
                origin=aim+follow*new Vector3(act?0:cabin?.21f:Mathf.Lerp(.44f,.38f,shoulderAim),
                    Mathf.Lerp(.27f,.15f,shoulderAim),-distance);
                if (!cabin)
                {
                    var route=origin-aim;
                    var inv=Quaternion.Euler(0,-t.yaw,0);
                    int n=1;
                    for (;n<14;n++)
                    {
                        var point=aim+route*(n/14f);
                        var q=inv*(point-t.position);
                        if ((Mathf.Abs(q.x)<1.73f && Mathf.Abs(q.z)<3.5f && q.y<3.1f) ||
                            (world.mode==MapLibrary.CustomMode && point.y < MapLibrary.Ground(world,point)+.18f) ||
                            Battlefield.Blocked(world,point,.12f)) break;
                    }
                    origin=aim+route*Mathf.Clamp((n-.6f)/14f,.12f,1);
                }
                var sight=Sim.Eye(world,local);
                var aimTarget=act ? aim : shoulder ? Battlefield.SightPoint(world,sight,dir)
                                                : sight+dir*(cabin?.84f:12);
                dir=aimTarget-origin;
                fov=cabin?88:Mathf.Lerp(63,42,shoulderAim);
            }
            var orientation=Quaternion.LookRotation(dir);
            if (!Owner && !Menu && (eye.transform.position-origin).sqrMagnitude<.32f)
            {
                float blend=1f-Mathf.Exp(-Time.unscaledDeltaTime*38f);
                origin=Vector3.Lerp(eye.transform.position,origin,blend);
                orientation=Quaternion.Slerp(eye.transform.rotation,orientation,blend);
            }
            eye.transform.SetPositionAndRotation(origin,orientation);
            eye.fieldOfView=Mathf.Lerp(eye.fieldOfView,fov,1-Mathf.Exp(-Time.unscaledDeltaTime*16));
            focus=Playing && !wheel && p.seat==0 ? Target() : "";
            audioBus.Update(world,local,!Menu && (Playing || session.IsNetworked));
        }
        string Target()
        {
            string best="";
            float cost=float.MaxValue;
            var p=Me;
            void Consider(string key)
            {
                var point=Sim.Marker(Tank,key);
                var v=eye.WorldToViewportPoint(point);
                if (v.z<=.01f) return;
                float error=new Vector2((v.x-.5f)*eye.aspect,v.y-.5f).magnitude;
                float radius=key=="hatch"||key.StartsWith("fix",StringComparison.Ordinal)?.18f:.112f;
                if (error>radius) return;
                float score=error+v.z*.009f+(Sim.Near(world,local,key)?0:.17f);
                if (score>=cost) return;
                best=key;cost=score;
            }
            if (p.outside)
            {
                if (world.mode==3) return "";
                foreach (var k in Sim.Services) if (k=="enter" || Sim.Available(world,k)) Consider(k);
            }
            else
            {
                // Exact collider intersections take priority over the small-screen aim assist.
                if (Physics.Raycast(eye.transform.position,eye.transform.forward,out RaycastHit hit,2.4f,
                    Physics.DefaultRaycastLayers,QueryTriggerInteraction.Collide))
                {
                    var marker=hit.collider.GetComponent<InteractionAnchor>();
                    if (marker && marker.key!="armory" && Sim.Near(world,local,marker.key)) return marker.key;
                }
                foreach (var k in Sim.Targets) if (k!="armory") Consider(k);
                foreach (var k in Sim.GunKeys) Consider(k);
            }
            return best;
        }
    }
}
