using UnityEngine;
using static UnityEngine.Mathf;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        Texture2D survey;
        int revealed=-1;
        string TargetLabel(string key)
        {
            int i=System.Array.IndexOf(Sim.Targets,key);
            if (i>=5 && i<=8) return Points[i]+" · "+NameOf(Tank.rack[i-5]);
            if (key=="hatch") return Tank.hatch?"从舱盖爬出":"打开舱盖";
            if (i>=0) return Points[i];
            i=System.Array.IndexOf(Sim.Services,key);
            if (i>=0) return i==0?"攀上车顶进入舱盖":"维修"+Parts[i-1];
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
                var col=key==focus?Paper:near?Gold:new Color(1,1,1,.48f);
                float size=key==focus?12:near?8:5;
                float x=q.x*W-size*.5f,y=(1-q.y)*H-size*.5f;
                Box(x-1,y-1,size+2,size+2,Glass);Box(x,y,size,size,col);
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
        void Hud()
        {
            var p=Me; var t=Tank;
            if (p.hurt>0) Box(0,0,W,H,new Color(1,.12f,.03f,.15f*p.hurt));
            if (p.seat==3 || p.seat==1 || p.seat==2)
            {
                float bar=p.seat==3?.139f:p.seat==2?.083f:.06f;
                Box(0,0,W,H*bar,Ink); Box(0,H*(1-bar),W,H*bar,Ink);
                if (p.seat!=1)
                {
                    for (int i=-8;i<=8;i++) if (i!=0)
                        Box(W/2+34*i,H/2-(i%2==0?8:4),1,i%2==0?16:8,Ink);
                    for (int j=1;j<6;j++) Box(W/2-17+2*j,H/2+29*j,34-4*j,1,Ink);
                }
            }
            if (!wheel && p.work!="climb" && p.emote==0)
            {
                if (p.seat==0) Dots();
                float gap=p.aiming?4:9+p.kick*9;
                for (int s=-1;s<=1;s+=2)
                {
                    Box(W/2-1,H/2+s*gap-4,2,8,Paper);Box(W/2+s*gap-4,H/2-1,8,2,Paper);
                }
                Box(W/2-1,H/2-1,3,3,Gold);
            }
            Box(27,22,277,58,Glass);
            Text(43,26,253,ModeName()+"    /    "+(p.outside?"车外":Stations[p.seat]),17,Paper,TextAnchor.MiddleLeft,true);
            Text(43,52,248,session.IsNetworked?"车组 0"+(local+1)+"    /    "+(session.IsRelay?"RELAY":session.Code):"RAINBIRD    07",13,Sea);
            if (world.mode==3)
            {
                Box(W-348,22,320,56,Glass);
                Center(W-348,34,320,"命中  "+world.field.hits+"    /    射击  "+world.field.shots+"    /    击倒  "+world.field.kills,16,Paper);
            }
            var map = MapLibrary.For(world);
            if (map != null && map.goalRadius > 0)
            {
                float dx = map.goalX - t.position.x, dz = -map.goalZ - t.position.z;
                float distance = Sqrt(dx*dx + dz*dz);
                float turn = DeltaAngle(t.yaw, Atan2(dx, dz) * Rad2Deg);
                string course = Abs(turn) < 6 ? "正前方" : (turn < 0 ? "左转 " : "右转 ") + Abs(turn).ToString("0") + "°";
                bool done = world.field.goalReached;
                Box(W-320,22,292,56,Glass);
                Center(W-320,34,292,done ? "车组已抵达终点" :
                    "终点  " + distance.ToString("0.0") + " m    /    " + course,16,done ? Sea : Gold,true);
            }
            string readout="";
            if (p.seat==1) readout=(t.engine?"运转":"熄火")+"     "+(t.speed*3.6f).ToString("0.0")+" km/h     油量 "+t.fuel.ToString("0.0")+" L";
            if (p.seat==2) readout="车首机枪    "+t.belt+"  /  100     "+(t.mgReload>0?"换带中":"就绪");
            if (p.seat==3) readout="75 mm     "+(t.loaded==""?"空膛":NameOf(t.loaded))+"      "+t.turret.ToString("0")+"°      "+t.pitch.ToString("+0.0;-0.0;0")+"°";
            if (p.seat==4)
            {
                readout="CH "+t.channel.ToString("00")+"     "+(!t.radio?"离线":t.listen>0?"接收中…":Sim.CallSigns[t.channel]+"班")+
                    (t.eta>0?"      增援 "+CeilToInt(t.eta)+" s":"");
            }
            if (readout!="")
            {
                Box(W/2-265,24,530,52,Ink);Center(W/2-265,33,530,readout,21,Gold,true);
            }
            Box(27,H-94,255,67,Glass);
            Text(41,H-89,104,"体力  "+p.hp,17,Paper);
            Box(42,H-49,95,5,Ink); Box(42,H-49,.95f*p.hp,5,p.hp<30?Fire:Sea);
            if (!p.outside)
            {
                Text(155,H-89,120,"车体  "+t.hp,17,Paper);
                Box(156,H-49,101,5,Ink); Box(156,H-49,t.hp,5,t.hp<35?Fire:Gold);
                float row=0;
                for (int i=0;i<6;i++) if (t.parts[i]<=0)
                {
                    Box(28,H-132-row,165,31,Glass);
                    Text(40,H-131-row,143,Parts[i]+"故障",16,Fire);row+=34;
                }
            }
            if (p.seat==0)
            {
                for (int i=0;i<4;i++)
                {
                    float x=W/2-206+i*105;
                    Box(x,H-94,99,67,p.selected==i?Ink:Glass);
                    if (p.selected==i) Box(x,H-94,99,4,Gold);
                    Text(x+8,H-89,90,(i+1).ToString(),13,Dim);
                    Center(x,H-70,99,NameOf(p.slots[i]),17,p.selected==i?Gold:Paper,true);
                }
                int gun=Sim.SelectedGun(p);
                if (!string.IsNullOrEmpty(p.holding))
                {
                    Box(W-281,H-94,254,67,Glass);
                    string count=gun>=0?"    "+p.ammo[gun]+" / "+(world.mode==3?"∞":p.reserve[gun].ToString()):"";
                    Center(W-281,H-80,254,NameOf(p.holding)+count,21,Paper,true);
                }
            }
            string hint="";
            if (p.seat>0) hint=new[]{"","移动驾驶   ·   操作键点火或熄火","按住左键扫射","左键开炮"+(world.mode!=0?"   ·   装弹键 AP / 近战键 HE":""),"滚轮换台   ·   左键呼叫支援   ·   地图键查看"}[p.seat]+"     右键离座";
            else if (focus!="")
            {
                bool near=Sim.Near(world,local,focus);
                hint=(near?"左键    ":"靠近    ")+TargetLabel(focus);
                if (!near && (focus=="drive" || focus=="mg")) hint="蹲下进入前舱    /    "+TargetLabel(focus);
            }
            else if (!p.outside && world.time<9) hint="金色标记可以操作    /    蹲下进前舱    /    Esc 操作指南";
            if (p.noticeTime>0) hint=p.notice;
            if (world.field.until>world.time && p.noticeTime<=0) hint=world.field.feedback;
            if (p.hp==0) hint=world.mode==3?"即将返回射击线":"按 "+keys[11]+" 包扎自救";
            if (p.work!="" || p.reload>0)
            {
                float progress=p.reload>0 ? 1-p.reload/Sim.ReloadTime[Max(0,Sim.SelectedGun(p))]:p.progress;
                hint=p.reload>0?"换弹中":NameOf(p.work);
                Box(W/2-111,H-176,222,6,Ink);Box(W/2-111,H-176,Clamp01(progress)*222,6,Gold);
            }
            if (hint!="" && !wheel)
            {
                Box(W/2-271,H-157,542,41,Glass);Center(W/2-271,H-151,542,hint,17,Paper);
            }
            if (wheel)
            {
                Box(0,0,W,H,new Color(.02f,.05f,.07f,.45f));
                for (int i=0;i<6;i++)
                {
                    float a=i*PI/3,x=W/2+Sin(a)*165-68,y=H/2-Cos(a)*144-24;
                    bool picked=Wedge()==i+1;
                    Box(x,y,136,48,picked?Gold:Ink);Center(x,y+8,136,Faces[i],18,picked?Ink:Paper,true);
                }
                Box(W/2+wheelPoint.x-5,H/2-wheelPoint.y-5,10,10,Gold);
            }
        }
        void Chart()
        {
            float left=W/2-452,top=H/2-322;
            Box(left-20,top-18,944,680,Ink);
            if (!survey || revealed!=Tank.known)
            {
                revealed=Tank.known;
                if (!survey) survey=new Texture2D(320,320,TextureFormat.RGBA32,false);
                var pixels=new Color32[320*320];
                for (int z=-160;z<160;z++) for (int x=-160;x<160;x++)
                {
                    int k=(z+160)*320+x+160;
                    bool open=false;
                    for (int j=0;j<10;j++)
                    {
                        if ((revealed & (1<<j))==0) continue;
                        var d=new Vector3(x,0,z)-Sim.Stations[j];
                        if (d.sqrMagnitude<Sim.Radius[j]*Sim.Radius[j]) { open=true;break; }
                    }
                    bool line=x%20==0 || z%20==0;
                    pixels[k]=open?new Color32(193,175,129,255):new Color32(37,55,61,255);
                    if (line) pixels[k]=open?new Color32(156,145,107,255):new Color32(46,64,70,255);
                }
                survey.SetPixels32(pixels);survey.Apply();
            }
            GUI.DrawTexture(new Rect(left,top,640,640),survey);
            foreach (var s in FieldLayout.For(world))
            {
                if (s.unit>=0 || Abs(s.origin.x)>=159 || Abs(s.origin.z)>=159) continue;
                if (survey.GetPixel((int)(160+s.origin.x),(int)(160+s.origin.z)).r<.22f) continue;
                Box(left+318+2*s.origin.x,top+318-2*s.origin.z,Max(3,2*s.size.x),Max(3,2*s.size.z),Glass);
            }
            float col=left+667;
            Text(col,top+8,238,"无线电情报",26,Paper,TextAnchor.MiddleLeft,true);
            Text(col,top+56,224,"地图北向上   /   每格 20 m",15,Dim);
            for (int i=0;i<10;i++)
            {
                bool known=(revealed&(1<<i))!=0;
                var unit=Sim.Stations[i];
                if (known)
                {
                    var x=left+320+2*unit.x;var y=top+320-2*unit.z;
                    Box(x-5,y-5,10,10,Ink); Text(x+9,y-12,102,Sim.CallSigns[i],16,Ink);
                }
                string title="CH "+i.ToString("00")+"     "+(known?Sim.CallSigns[i]+"班":"未接收");
                Text(col,top+102+i*39,225,title,17,known?Sea:Dim);
            }
            var map = MapLibrary.For(world);
            if (map != null && map.goalRadius > 0)
            {
                var color = world.field.goalReached ? Sea : Gold;
                float x = left + 320 + 2 * map.goalX, y = top + 320 + 2 * map.goalZ;
                Box(x-5,y-5,10,10,color);
                Box(x+9,y-14,52,28,Ink);
                Center(x+9,y-14,52,"终点",15,color,true);
            }
            Vector3 pos=Me.outside?Me.position:Tank.position;
            Box(left+314+Clamp(pos.x*2,-310,310),top+314-Clamp(pos.z*2,-310,310),12,12,Fire);
            Text(col,top+506,224,"红点为当前位置",15,Paper);
            if (Button(col,top+571,222,51,"收起地图",true)) Switch(Panel.Flight);
        }
    }
}
