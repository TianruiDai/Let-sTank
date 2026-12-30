using UnityEngine;
using static UnityEngine.Mathf;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        Texture2D survey;
        int revealed=-1, surveyMode=-1, hintSeat=-1;
        MapDocument surveyMap;
        float helpUntil;
        string TargetLabel(string key)
        {
            int i=System.Array.IndexOf(Sim.Targets,key);
            if (i>=5 && i<=8) return Points[i]+" · "+NameOf(Tank.rack[i-5]);
            if (key=="hatch") return Tank.hatch?"出舱":"打开舱盖";
            if (i>=0) return Points[i];
            i=System.Array.IndexOf(Sim.Services,key);
            if (i>=0) return i==0?"登车":"维修"+Parts[i-1];
            i=System.Array.IndexOf(Sim.GunKeys,key);
            return i<0?"":NameOf(Sim.Guns[i])+" · "+(Sim.Available(world,key)?"取出":"归还");
        }
        void Dots()
        {
            void DrawKey(string key)
            {
                var q=eye.WorldToViewportPoint(Sim.Marker(Tank,key));
                if (q.z<=.05f || q.z>4 || q.x<0 || q.x>1 || q.y<0 || q.y>1) return;
                bool near=Sim.Near(world,local,key);
                bool aimed=key==focus;
                float dx=(q.x-.5f)*W/H, dy=q.y-.5f;
                if (!aimed && (!near || dx*dx+dy*dy>.065f)) return;
                float x=q.x*W,y=(1-q.y)*H;
                Box(x-4,y-4,8,8,Glass,4);
                Box(x-2.5f,y-2.5f,5,5,aimed && near?Gold:Paper,3);
                if (aimed) Box(x-9,y-9,18,18,near?Gold:Sea,9,1.5f);
            }
            if (Me.outside)
            {
                if (world.mode==3) return;
                foreach (var k in Sim.Services) if (k=="enter" || Sim.Available(world,k)) DrawKey(k);
            }
            else
            {
                foreach (var k in Sim.Targets) if (k!="armory") DrawKey(k);
                foreach (var k in Sim.GunKeys) DrawKey(k);
            }
        }
        static void Meter(float x,float y,float width,float ratio,Color tint)
        {
            Box(x,y,width,6,Steel,3);
            Box(x,y,width*Clamp01(ratio),6,tint,3);
        }

        // The tape follows the camera bearing, including turret travel.
        void Compass()
        {
            float cx=W*.5f, heading=eye.transform.eulerAngles.y;
            Plate(cx-197,20,394,53,Glass);
            int tick=RoundToInt(heading/5);
            for (int i=tick-10;i<=tick+10;i++)
            {
                float offset=(5*i-heading)*3.6f;
                if (Abs(offset)>180 || Abs(offset)<41) continue;
                int degrees=(i*5+360)%360;
                bool major=degrees%15==0;
                Box(cx+offset-1,major?48:54,2,major?14:8,major?Sea:Dim);
                if (major)
                {
                    string title=degrees==0?"北":degrees==90?"东":degrees==180?"南":degrees==270?"西":degrees.ToString();
                    Center(cx+offset-18,22,36,title,14,Paper,true);
                }
            }
            Center(cx-42,26,84,(RoundToInt(heading)%360).ToString("000")+"°",22,Paper,true);
            Box(cx-13,61,26,4,Gold,2);
        }

        void Header(float margin)
        {
            var p=Me; var t=Tank;
            Plate(margin,20,234,47,Glass);
            Lens(margin+24,43,14);
            Nameplate(margin+47,28,174,17,Paper);
            if (session.IsNetworked && Time.unscaledTime<helpUntil)
            {
                Box(margin,73,218,30,Glass,7);
                Center(margin,73,218,"车组 0"+(local+1)+"    /    "+(session.IsRelay?"RELAY":session.Code),15,Paper);
            }
            if (p.seat>0 || p.outside) Compass();
            float right=W-margin-320;
            if (world.mode==3)
            {
                Plate(right,20,320,47,Glass);
                Center(right,28,320,"命中  "+world.field.hits+"    /    射击  "+world.field.shots+"    /    击倒  "+world.field.kills,16,Paper);
            }
            var map=MapLibrary.For(world);
            if (map!=null && map.goalRadius>0)
            {
                float dx=map.goalX-t.position.x, dz=-map.goalZ-t.position.z;
                float distance=Sqrt(dx*dx+dz*dz), turn=DeltaAngle(t.yaw,Atan2(dx,dz)*Rad2Deg);
                string course=Abs(turn)<6?"正前方":(turn<0?"左转 ":"右转 ")+Abs(turn).ToString("0")+"°";
                bool done=world.field.goalReached;
                Plate(right,20,320,47,Glass);
                Center(right,28,320,done?"车组已抵达终点":"终点  "+distance.ToString("0.0")+" m    /    "+course,16,done?Sea:Gold,true);
            }
        }

        void VitalSigns(float x,float y)
        {
            var p=Me; var t=Tank;
            // The weapon mounts can fail independently of hull health.
            if (!p.outside && p.hp==100 && t.hp==100 && System.Array.IndexOf(t.parts,0)<0) return;
            Plate(x,y,p.outside?120:236,52,Glass);
            Text(x+14,y+2,96,"体力  "+p.hp,16,Paper);
            Meter(x+14,y+35,92,p.hp*.01f,p.hp<30?Fire:Sea);
            if (p.outside) return;
            Text(x+130,y+2,96,"车体  "+t.hp,16,Paper);
            Meter(x+130,y+35,92,t.hp*.01f,t.hp<35?Fire:Gold);
            for (int i=0;i<6;i++) if (t.parts[i]<=0)
            {
                y-=35;
                Box(x,y,155,30,Ink,8); Box(x+10,y+10,9,9,Fire,5);
                Text(x+28,y,118,Parts[i]+"故障",16,Fire);
            }
        }

        void InventoryBar(float right,float y)
        {
            var p=Me;
            bool carrying=!string.IsNullOrEmpty(p.holding);
            if (!carrying && p.selected<0 && System.Array.TrueForAll(p.slots,string.IsNullOrEmpty)) return;
            for (int i=0;i<4;i++)
            {
                bool active=p.selected==i;
                float x=W/2-214+i*108;
                Box(x,y,102,45,active?Paper:Glass,9);
                Text(x+10,y+9,18,(i+1).ToString(),14,active?Ink:Dim);
                Center(x+24,y+7,74,NameOf(p.slots[i]),16,active?Ink:Paper,true);
                if (active) Box(x+16,y+42,70,3,Gold,2);
            }
            if (!carrying) return;
            int gun=Sim.SelectedGun(p);
            if (gun<0 && p.selected>=0 && p.slots[p.selected]==p.holding) return;
            Box(right+80,y,202,45,Glass,9);
            string item=gun<0?NameOf(p.holding):p.ammo[gun]+"  /  "+(world.mode==3?"∞":p.reserve[gun].ToString());
            Center(right+80,y+5,202,item,20,gun<0?Paper:Gold,true);
        }

        static void SightBar(float x,float y,float w,float h,Color tint)
        {
            Box(x-1,y-1,w+2,h+2,Ink,1);
            Box(x,y,w,h,tint,1);
        }

        void Sight()
        {
            var p=Me; var t=Tank;
            if (wheel || p.work=="climb" || p.emote!=0 || p.seat==1 || p.seat==4) return;
            float cx=W*.5f,cy=H*.5f,gap=p.aiming?4:9+p.kick*9;
            Color bead=Gold;
            if (p.seat==2)
            {
                // Project the simulation's maximum cone angle through the live
                // vertical FOV. Keep a small inner aperture even when cold.
                float focal=H*.5f/Tan(Clamp(eye.fieldOfView,5,175)*Deg2Rad*.5f);
                float r=Max(5,focal*Tan((.16f+1.96f*t.mgHeat)*Deg2Rad));
                bool broken=t.hp<=0 || t.parts[5]<=0;
                bead=broken?Fire:t.mgReload>0?Gold:Color.Lerp(Sea,Gold,t.mgHeat);
                Box(cx-r-1,cy-r-1,2*r+2,2*r+2,Ink,r+1,3.4f);
                Box(cx-r,cy-r,2*r,2*r,bead,r,1.5f);
                gap=r+10;
                if (t.mgReload>0 && !broken)
                {
                    float meterY=cy+Max(49,gap+12);
                    Box(cx-55,meterY,110,15,Ink,8);
                    Meter(cx-48,meterY+4,96,1-t.mgReload/1.4f,Gold);
                }
            }
            else if (p.seat==3)
            {
                gap=14;
                for (int i=-7;i<=7;i++) if (i!=0)
                {
                    float half=i%2==0?8:4;
                    SightBar(cx+32*i-1,cy-half,2,half*2,Sea);
                }
                for (int i=1;i<=5;i++) SightBar(cx-17+2*i,cy+29*i,34-4*i,1.5f,Paper);
            }
            else if (!p.outside)
            {
                if (p.work=="") Dots();
                if (focus=="") Box(cx-2,cy-2,4,4,Paper,2);
                return;
            }
            else Dots();
            for (int s=-1;s<=1;s+=2)
            {
                SightBar(cx-1,cy+s*gap-4,2,8,Paper);
                SightBar(cx+s*gap-4,cy-1,8,2,Paper);
            }
            Box(cx-3,cy-3,6,6,Ink,3); Box(cx-2,cy-2,4,4,bead,2);
        }

        // The driver and bow gun cameras sit beyond the hull. Keep their
        // mechanical frame on the perimeter, clear of markers and reticles.
        void StationTrim(int seat)
        {
            float cx=W*.5f;
            Box(-10,-10,W+20,H+20,Recess,64,19);
            Box(8,8,W-16,H-16,Rim,46,2);
            Box(-24,H-43,W+48,72,Steel,28);
            Box(-24,H-38,W+48,72,Ink,28);
            Box(cx-231,H-112,462,136,Recess,27);
            Box(cx-227,H-109,454,132,Paper,24);
            Box(cx-223,H-106,446,129,Steel,21);
            for (int s=-1;s<=1;s+=2)
            {
                float edge=s<0?-18:W-18;
                Box(edge,H*.5f-78,36,156,Steel,16);
                Box(edge+4,H*.5f-71,28,142,Paper,12);
                Box(edge+(s<0?23:9),H*.5f-44,4,88,Ink,2);
                Box(edge+(s<0?23:9),H*.5f-40,4,52,Sea,2);
            }
            // A centered index moves with steering rate or weapon traverse.
            float deflection=seat==1?Tank.turnRate/.53f:seat==2?Tank.mgYaw/65f:DeltaAngle(0,Tank.turret)/180;
            float pos=cx+Clamp(deflection,-1,1)*121;
            Box(cx-127,H-17,254,7,Recess,3);
            Box(cx-1,H-19,2,11,Paper);
            Box(pos-6,H-17,12,7,Abs(deflection)>=.98f?Gold:Sea,3);
        }

        void DriverPanel(float x,float y)
        {
            var t=Tank;
            string motion=Abs(t.speed)<.01f?"停稳":t.speed<0?"倒车":"前进";
            Text(x+16,y+6,87,(Abs(t.speed)*3.6f).ToString("0.0"),30,Paper,TextAnchor.MiddleLeft,true);
            Text(x+99,y+14,51,"km/h",15,Dim);
            Meter(x+17,y+53,118,Abs(t.speed)/((t.speed<0?4:11)*(t.plus[2]?1.2f:1)),Sea);
            Text(x+162,y+12,121,t.fuel.ToString("0.0")+" L",20,Paper,TextAnchor.MiddleLeft,true);
            Meter(x+162,y+53,98,t.fuel*.01f,t.fuel<=12?Fire:Gold);
            Box(x+290,y+16,8,8,t.engine?Sea:Gold,4);
            Text(x+307,y+5,98,t.engine?motion:"熄火",16,Paper);
            for (int i=0;i<2;i++)
            {
                float health=t.parts[i]/(t.plus[i]?150f:100f);
                float lane=x+287+i*61;
                Text(lane,y+36,20,i==0?"左":"右",14,Dim);
                Meter(lane+20,y+47,31,health,health<.3f?Fire:Sea);
            }
        }

        void GunneryPanel(float x,float y,bool mg)
        {
            var t=Tank;
            bool broken=t.hp<=0 || t.parts[mg?5:4]<=0;
            bool loading=mg?t.mgReload>0:t.gunDelay>0 && t.loaded!="";
            string ammo=mg?t.belt.ToString():t.loaded==""?"空膛":NameOf(t.loaded);
            Color state=broken?Fire:loading || (mg?t.belt<=20:t.loaded=="")?Gold:Sea;
            Text(x+16,y+7,128,ammo,mg?30:24,Paper,TextAnchor.MiddleLeft,true);
            if (mg) Text(x+83,y+15,60,"/ 100",16,Dim);
            Meter(x+17,y+53,118,mg?t.belt*.01f:t.loaded==""?0:1,state);
            string status=broken?"故障":loading?(mg?"换带  "+t.mgReload.ToString("0.0")+" s":"装填中"):
                mg?(t.plus[5]?"加强机枪":"车首机枪"):"75 mm 主炮";
            Text(x+161,y+5,116,status,17,state,TextAnchor.MiddleLeft,true);
            if (mg)
            {
                Text(x+161,y+36,122,"散布  "+(.16f+1.96f*t.mgHeat).ToString("0.00")+"°",15,Dim);
            }
            else
            {
                int remaining=0;
                foreach (string shell in t.rack) if (!string.IsNullOrEmpty(shell)) remaining++;
                Text(x+161,y+36,116,"弹架  "+remaining+" 发",15,Dim);
            }
            float yaw=mg?t.mgYaw:t.turret, pitch=mg?t.mgPitch:t.pitch;
            Text(x+292,y+5,118,"横向   "+yaw.ToString("+0;-0;0")+"°",15,mg && Abs(yaw)>=64?Gold:Paper);
            Text(x+292,y+36,118,"俯仰   "+pitch.ToString("+0;-0;0")+"°",15,mg && (pitch>=35 || pitch<=-27)?Gold:Dim);
        }

        void StationPanel(int seat,float right)
        {
            float x=W*.5f-212, y=H-99;
            Plate(x,y,424,74,Ink,14);
            Box(x+147,y+15,1,44,Rim);
            Box(x+274,y+15,1,44,Rim);
            bool tips=Time.unscaledTime<helpUntil;
            string primary="", secondary="";
            if (seat==1)
            {
                DriverPanel(x,y);
                if (tips)
                {
                    primary=Key(0)+"/"+Key(1)+" 前后    "+Key(2)+"/"+Key(3)+" 转向";
                    secondary=Key(6)+" 刹车    "+Key(7)+" 点火";
                }
                else if (!Tank.engine && Tank.parts[2]>0 && Tank.fuel>0) secondary=Key(7)+" 点火";
            }
            else if (seat==2 || seat==3)
            {
                GunneryPanel(x,y,seat==2);
                if (tips) primary=(seat==2?"按住左键连射":"左键开炮")+"    视场 "+eye.fieldOfView.ToString("0")+"°";
                if (seat==2 && (tips || Tank.belt<=20 && Tank.mgReload<=0)) secondary=Key(8)+" 换带";
                if (seat==3 && (tips || Tank.loaded=="")) secondary=world.mode==0?"炮膛装弹":Key(8)+" 穿甲弹  "+Key(9)+" 榴弹";
            }
            else
            {
                var t=Tank;
                Center(x+3,y+17,142,"CH "+t.channel.ToString("00"),23,Paper,true);
                Center(x+150,y+20,121,!t.radio?"离线":t.listen>0?"接收中":Sim.CallSigns[t.channel]+"班",19,Sea,true);
                Center(x+277,y+20,142,t.eta>0?"增援 "+CeilToInt(t.eta)+" s":Key(10)+" 地图",16,Paper);
                if (tips)
                {
                    primary="滚轮换台    左键支援";
                    secondary=Key(7)+" 开关";
                }
            }
            float width=tips || secondary!=""?282:108;
            float col=right+282-width;
            Box(col,tips?y:H-68,width,tips?74:36,Glass,10);
            if (tips) Text(col+15,y+6,width-30,primary,16,Paper);
            if (secondary!="") Text(col+15,H-65,width-107,secondary,15,Paper);
            Text(right+181,H-65,86,"右键离座",15,Gold,TextAnchor.MiddleRight);
        }

        void Prompt(string hint,bool working)
        {
            label.fontStyle=FontStyle.Normal;
            label.fontSize=16;
            float width=Clamp(label.CalcSize(new GUIContent(hint)).x+42,124,540);
            float x=(W-width)*.5f,y=H-(Me.seat>0?166:126);
            Box(x,y,width,38,Glass,10);
            Center(x+10,y+4,width-20,hint,16,Paper);
            if (working)
            {
                float progress=Me.reload>0?1-Me.reload/Sim.ReloadTime[Max(0,Sim.SelectedGun(Me))]:Me.progress;
                Meter(x+13,y+35,width-26,progress,Gold);
            }
        }

        void Hud()
        {
            var p=Me;
            float margin=Max(24,(W-1720)*.5f);
            if (hintSeat!=p.seat)
            {
                hintSeat=p.seat;
                helpUntil=Time.unscaledTime+6;
            }
            if (p.hurt>0) Box(0,0,W,H,new Color(1,.12f,.03f,.15f*p.hurt));
            if (p.seat>=1 && p.seat<=3) StationTrim(p.seat);
            Sight();
            Header(margin);
            VitalSigns(margin,H-79);
            float right=W-margin-282;
            if (p.seat==0) InventoryBar(right,H-72);
            else StationPanel(p.seat,right);
            string hint="";
            if (p.seat==0 && focus!="")
            {
                bool near=Sim.Near(world,local,focus);
                if (near) hint="左键   "+TargetLabel(focus);
                else if ((Sim.Marker(Tank,focus)-eye.transform.position).sqrMagnitude<=16)
                    hint=(focus=="drive" || focus=="mg"?Key(4)+" 蹲下   ":"靠近   ")+TargetLabel(focus);
            }
            else if (p.seat==0 && !p.outside && world.time<5) hint="左键互动    ·    Esc 指南";
            if (p.noticeTime>0) hint=p.notice;
            if (world.field.until>world.time && p.noticeTime<=0) hint=world.field.feedback;
            if (p.hp==0) hint=world.mode==3?"即将返回射击线":"按 "+Key(11)+" 包扎自救";
            bool working=p.work!="" || p.reload>0;
            if (working) hint=p.reload>0?"换弹中":NameOf(p.work);
            if (hint!="" && !wheel) Prompt(hint,working);
            if (wheel)
            {
                Box(0,0,W,H,new Color(.02f,.05f,.07f,.45f));
                for (int i=0;i<6;i++)
                {
                    float a=i*PI/3,x=W/2+Sin(a)*165-68,y=H/2-Cos(a)*144-24;
                    bool picked=Wedge()==i+1;
                    Plate(x,y,136,48,picked?Gold:Ink);Center(x,y+8,136,Faces[i],18,picked?Ink:Paper,true);
                }
                Box(W/2+wheelPoint.x-5,H/2-wheelPoint.y-5,10,10,Gold,5);
            }
        }
        // Terrain paths are the base chart. Static structures still require
        // radio coverage and mobile actors are never copied onto the chart.
        bool ChartKnown(int x,int z)
        {
            for (int i=0;i<Sim.Stations.Length;i++)
            {
                if ((revealed & (1<<i))==0) continue;
                var d=new Vector3(x,0,z)-Sim.Stations[i];
                if (d.sqrMagnitude<Sim.Radius[i]*Sim.Radius[i]) return true;
            }
            return false;
        }

        static void DrawRoad(Color32[] pixels,MapPoint a,MapPoint b,float width,bool runway=false)
        {
            // Disk +z points south, while the texture starts at its bottom.
            Vector2 start=new Vector2(a.x+160,160-a.z), end=new Vector2(b.x+160,160-b.z);
            Vector2 edge=end-start;
            float length=edge.magnitude, r=Max(1.1f,width*.5f);
            if (length<.001f) return;
            Vector2 axis=edge/length;
            int x0=Max(0,FloorToInt(Min(start.x,end.x)-r)), x1=Min(319,CeilToInt(Max(start.x,end.x)+r));
            int y0=Max(0,FloorToInt(Min(start.y,end.y)-r)), y1=Min(319,CeilToInt(Max(start.y,end.y)+r));
            for (int y=y0;y<=y1;y++) for (int x=x0;x<=x1;x++)
            {
                Vector2 d=new Vector2(x+.5f,y+.5f)-start;
                float along=Vector2.Dot(d,axis);
                if (runway && (along<0 || along>length)) continue;
                along=Clamp(along,0,length);
                float dist=(d-along*axis).sqrMagnitude;
                if (dist>r*r) continue;
                bool stripe=width>=4 && dist<.42f && along%7<3;
                pixels[y*320+x]=stripe?new Color32(163,210,225,255):new Color32(68,107,130,255);
            }
        }

        void BakeSurvey(MapDocument map)
        {
            if (survey && surveyMode==world.mode && revealed==Tank.known && surveyMap==map) return;
            surveyMode=world.mode;
            surveyMap=map;
            revealed=Tank.known;
            if (!survey) survey=new Texture2D(320,320,TextureFormat.RGBA32,false)
                {name="雨燕 07 · 战术图",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear};
            var pixels=new Color32[320*320];
            for (int z=-160;z<160;z++) for (int x=-160;x<160;x++)
            {
                bool open=ChartKnown(x,z);
                int grid=(x%80==0 || z%80==0)?19:(x%20==0 || z%20==0)?9:0;
                int a=open?13:0;
                pixels[(z+160)*320+x+160]=new Color32((byte)(10+grid+a),(byte)(24+grid+3*a),(byte)(39+grid+3*a),255);
            }
            if (map!=null && map.version>=2)
            {
                if (map.roads!=null) foreach (var road in map.roads)
                    for (int i=1;i<road.points.Length;i++) DrawRoad(pixels,road.points[i-1],road.points[i],road.width);
            }
            else if (world.mode!=0 && world.mode!=3)
            {
                // Legacy airstrip, centered at (24, 37) in world space.
                DrawRoad(pixels,new MapPoint(24,-84.5f),new MapPoint(24,10.5f),10,true);
            }
            survey.SetPixels32(pixels);
            survey.Apply(false,false);
        }

        static void BearingMarker(float x,float y,float yaw)
        {
            Box(x-17,y-17,34,34,Ink,17);
            Box(x-17,y-17,34,34,Sea,17,2);
            Box(x-6,y-6,12,12,Sea,6);
            Box(x-3,y-3,6,6,Paper,3);
            Matrix4x4 old=GUI.matrix;
            GUI.matrix=old*Matrix4x4.TRS(new Vector3(x,y,0),Quaternion.Euler(0,0,yaw),Vector3.one);
            for (int i=0;i<6;i++)
                Box(-1.5f-i,-25+i*2,3+i*2,2.4f,Paper,1);
            GUI.matrix=old;
        }

        void Chart()
        {
            float left=W*.5f-450,top=H*.5f-320,col=left+663;
            Plate(left-18,top-18,936,676,Ink,18);
            var map=MapLibrary.For(world);
            if (Event.current.type==EventType.Repaint)
            {
                BakeSurvey(map);
                GUI.DrawTexture(new Rect(left,top,640,640),survey);
                Box(left,top,640,640,Rim,0,1);
                foreach (var s in FieldLayout.For(world))
                {
                    if (s.unit>=0 || Abs(s.origin.x)>=159 || Abs(s.origin.z)>=159) continue;
                    if (!ChartKnown(FloorToInt(s.origin.x),FloorToInt(s.origin.z))) continue;
                    float x=left+320+2*s.origin.x,y=top+320-2*s.origin.z;
                    float w=Max(3,2*s.size.x), h=Max(3,2*s.size.z);
                    Matrix4x4 old=GUI.matrix;
                    GUI.matrix=old*Matrix4x4.TRS(new Vector3(x,y,0),Quaternion.Euler(0,0,s.yaw),Vector3.one);
                    Box(-w*.5f,-h*.5f,w,h,s.Masonry?Paper:Dim,1);
                    GUI.matrix=old;
                }
            }
            // Height, local gun pitch and third-person camera offsets do not
            // affect a north-up chart. Show the actual person or hull bearing.
            bool onFoot=Me.outside;
            Vector3 pos=onFoot?Me.position:Tank.position;
            float heading=onFoot?Me.yaw:Tank.yaw;
            float px=left+320+Clamp(pos.x*2,-294,294), py=top+320-Clamp(pos.z*2,-294,294);
            Center(left+12,top+8,48,"N",17,Paper,true);
            Box(left+35,top+37,2,17,Sea,1);
            Box(left+31,top+39,10,2,Sea,1);
            Box(left+22,top+608,40,3,Paper);
            Box(left+22,top+603,2,8,Paper);
            Box(left+60,top+603,2,8,Paper);
            Text(left+72,top+591,72,"20 m",14,Dim);

            Text(col,top+4,228,"战术地图",25,Paper,TextAnchor.MiddleLeft,true);
            Text(col,top+45,228,ModeName(),16,Dim);
            Box(col,top+93,235,80,Glass,10);
            BearingMarker(col+31,top+133,heading);
            if (onFoot) Text(col+62,top+99,160,"步行",16,Paper);
            else Nameplate(col+62,top+99,160,16,Paper);
            Text(col+62,top+133,166,"航向   "+(RoundToInt(Repeat(heading,360))%360).ToString("000")+"°",16,Sea);
            bool hasGoal=map!=null && map.goalRadius>0;
            int heard=0;
            for (int i=0;i<Sim.Stations.Length;i++)
            {
                bool known=(revealed&(1<<i))!=0;
                string id=i.ToString("00");
                if (known)
                {
                    heard++;
                    var unit=Sim.Stations[i];
                    float x=left+320+2*unit.x,y=top+320-2*unit.z;
                    Box(x-12,y-10,24,20,Ink,6);
                    Center(x-12,y-13,24,id,13,Sea,true);
                }
                float tx=col+(i%2)*121, ty=top+297+(i/2)*43;
                bool tuned=Tank.radio && Tank.channel==i;
                Box(tx,ty,114,37,tuned?Steel:Glass,8);
                if (tuned) Box(tx+3,ty+8,3,21,Gold,1);
                Text(tx+14,ty+4,35,id,15,known?Sea:Dim);
                Text(tx+51,ty+4,57,known?Sim.CallSigns[i]:"—",15,known?Paper:Dim);
            }
            if (hasGoal)
            {
                bool done=world.field.goalReached;
                Color tint=done?Sea:Gold;
                float gx=left+320+2*map.goalX, gy=top+320+2*map.goalZ;
                float r=Max(9,map.goalRadius*2);
                Box(gx-r,gy-r,2*r,2*r,tint,r,2);
                Box(gx-3,gy-3,6,6,tint,3);
                float dx=map.goalX-Tank.position.x, dz=-map.goalZ-Tank.position.z;
                Box(col+8,top+199,16,16,tint,8,2);
                Text(col+39,top+190,189,done?"已抵达终点":"终点    "+Sqrt(dx*dx+dz*dz).ToString("0")+" m",17,tint,TextAnchor.MiddleLeft,true);
            }
            BearingMarker(px,py,heading);
            Box(col,top+241,235,1,Rim);
            Text(col,top+252,150,"无线电情报",17,Paper,TextAnchor.MiddleLeft,true);
            Text(col+154,top+252,76,heard+" / "+Sim.Stations.Length,16,Sea,TextAnchor.MiddleRight);
            if (heard<Sim.Stations.Length) Text(col,top+518,235,"无线电席换台可侦察",15,Dim);
            if (Button(col,top+578,235,52,Key(10)+"    收起地图",true)) Switch(Panel.Flight);
        }
    }
}
