using System;
using UnityEngine;
using static UnityEngine.Mathf;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        static readonly string[] Modes={"自由练车","北非试验场","北非交战","练枪房"};
        static readonly string[] Descriptions={"独自熟悉舱内设备、登车和维修","拆掉墙体，观察装甲与油桶连爆","与步兵、装甲车和低空飞机交战","移动靶、实弹还击与自动换弹"};
        string PlayableMap => customMap!="" && MapLibrary.Find(customMap)!=null ? customMap : "";
        string ModeName()
        {
            if (world==null) return "";
            if (world.mode==MapLibrary.CustomMode)
                return string.IsNullOrEmpty(world.mapName) ? "自定义地图" : world.mapName;
            return world.mode>=0 && world.mode<Modes.Length ? Modes[world.mode] : "训练";
        }
        string SelectedModeName()
        {
            var doc=MapLibrary.Find(PlayableMap);
            if (doc!=null) return doc.name;
            return chosen>=0 && chosen<Modes.Length ? Modes[chosen] : Modes[1];
        }
        static readonly string[] Stations={"自由活动","驾驶席","车首机枪","主炮瞄具","无线电"};
        static readonly string[] Parts={"左履带","右履带","发动机","装甲","炮管","车首机枪"};
        static readonly string[] Faces={"哈哈大笑","敬礼","气鼓鼓","吓一跳","呜呜呜","干得漂亮"};
        static readonly string[] Points={"驾驶席","车首机枪","主炮瞄具","无线电","舱盖","弹架 1","弹架 2","弹架 3","弹架 4",
            "炮膛","扳手","油桶 A","油桶 B","加油口","枪架","弹带箱","补给","弹匣"};
        static readonly Color Ink=new Color(.058f,.106f,.139f,.96f), Glass=new Color(.04f,.088f,.109f,.82f),
            Gold=new Color(1,.758f,.325f), Paper=new Color(.972f,.97f,.9f), Sea=new Color(.49f,.886f,.81f),
            Dim=new Color(.68f,.766f,.78f), Fire=new Color(1,.454f,.35f);
        GUIStyle label,entry;
        Font face;
        float W,H;
        static string NameOf(string id)
        {
            switch (id)
            {
                case "pistol": return "M1911"; case "pistol2": return "沙鹰";
                case "rifle": return "栓狙"; case "smg": return "冲锋枪";
                case "AP": return "穿甲弹"; case "HE": return "榴弹";
                case "canA": return "油桶 A"; case "canB": return "油桶 B"; case "wrench": return "扳手";
                case "refill": return "补给"; case "load": return "推入炮膛"; case "bandage": return "包扎";
                case "climb": return "穿过舱口"; case "refuel": return "加油"; case "repair": return "维修";
                default: return "—";
            }
        }
        static void Box(float x,float y,float width,float height,Color c)
        {
            var old=GUI.color; GUI.color=c;
            GUI.DrawTexture(new Rect(x,y,width,height),Texture2D.whiteTexture);
            GUI.color=old;
        }
        void Text(float x,float y,float width,string text,int size,Color c,TextAnchor anchor=TextAnchor.MiddleLeft,bool bold=false)
        {
            label.normal.textColor=c; label.fontSize=size; label.alignment=anchor;
            label.fontStyle=bold?FontStyle.Bold:FontStyle.Normal;
            GUI.Label(new Rect(x,y,width,size+13),text,label);
        }
        void Center(float x,float y,float width,string text,int size,Color c,bool bold=false)
            => Text(x,y,width,text,size,c,TextAnchor.MiddleCenter,bold);
        bool Button(float x,float y,float width,float height,string title,bool primary=false)
        {
            Rect r=new Rect(x,y,width,height);
            bool hover=r.Contains(Event.current.mousePosition);
            Box(x,y,width,height,primary?(hover?Paper:Gold):(hover?Sea:new Color(.16f,.245f,.288f)));
            Center(x,y+(height-31)*.5f,width,title,18,primary||hover?Ink:Paper,true);
            return GUI.Button(r,GUIContent.none,GUIStyle.none);
        }
        void OnGUI()
        {
            if (world==null || !enabled || probing) return;
            if (label==null)
            {
                face=Font.CreateDynamicFontFromOSFont(new[]{"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","WenQuanYi Micro Hei","Arial"},24);
                label=new GUIStyle(GUI.skin.label) {font=face,wordWrap=false,clipping=TextClipping.Clip,padding=new RectOffset()};
                entry=new GUIStyle(GUI.skin.textField) {font=face,fontSize=22,padding=new RectOffset(12,10,6,6)};
            }
            Matrix4x4 old=GUI.matrix;
            float scale=Min(Screen.width/1240f,Screen.height/760f);
            if (scale<=0) return;
            W=Screen.width/scale; H=Screen.height/scale;
            GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1));
            if (Playing) { Hud(); GUI.matrix=old; return; }
            if (panel==Panel.Hangar) { Hangar(); GUI.matrix=old; return; }
            Box(0,0,W,H,new Color(.023f,.049f,.065f,.56f));
            if (panel==Panel.Map) Chart();
            else
            {
                float width=panel==Panel.Settings || panel==Panel.Guide || panel==Panel.Workshop ? 750:542;
                GUI.BeginGroup(new Rect((W-width)/2,(H-626)/2,width,626));
                Box(0,0,width,626,Ink);Box(0,0,82,5,Gold);
                Text(38,25,width-70,"RAINBIRD   /   M4A3      •      07",14,Sea);
                switch (panel)
                {
                    case Panel.Pause: PausePage(); break;
                    case Panel.Net: NetworkPage(); break;
                    case Panel.Connecting:
                        Text(38,88,450,"正在连接车组…",32,Paper);
                        Text(38,150,450,internet
                            ? (relayRequest!=null && !session.IsRelay ? "正在登录并分配公网房间…"
                                : session.Ready ? "正在同步车组状态…" : "正在建立加密连接…")
                            : address+"   /   "+invite,20,Dim);
                        if (Button(38,534,466,53,"取消")) ReturnHome();
                        break;
                    case Panel.Workshop: Modules(); break;
                    case Panel.Settings: Settings(); break;
                    case Panel.Guide: Guide(); break;
                }
                GUI.EndGroup();
            }
            GUI.matrix=old;
        }
        void Hangar()
        {
            float y=(H-696)*.5f;
            Box(0,0,495,H,Ink);Box(493,0,2,H,new Color(.95f,.72f,.37f,.4f));
            Text(54,y+9,410,"L E T ’ S    T A N K       /       0 7",17,Sea);
            Text(50,y+45,400,"雨燕号",64,Paper,TextAnchor.MiddleLeft,true);
            Text(55,y+132,409,"北非车组     •     训练与交战",19,Dim);
            for (int i=0;i<4;i++)
            {
                float top=y+186+i*62;
                bool sel=PlayableMap=="" && chosen==i;
                var rect=new Rect(52,top,392,56);
                bool hover=rect.Contains(Event.current.mousePosition);
                Box(52,top,392,56,sel?new Color(.20f,.305f,.317f):hover?new Color(.17f,.225f,.27f):Glass);
                if (sel) Box(52,top,4,56,Gold);
                Text(69,top+14,46,"0"+(i+1),18,sel?Gold:Dim);
                Text(116,top+3,314,Modes[i],20,sel?Gold:Paper,TextAnchor.MiddleLeft,true);
                Text(116,top+29,320,Descriptions[i],13,Dim);
                if (GUI.Button(rect,GUIContent.none,GUIStyle.none)) { chosen=i; customMap=""; }
            }
            var docs=MapLibrary.Documents();
            float cy=y+432, ry=cy+26;
            Text(54,cy,360,"自定义地图  /  MAP WORKBENCH",12,Sea);
            if (docs.Length==0)
                Text(54,ry,390,"尚无地图 · 打开 Lets Tank → 地图工作台创建",14,Dim);
            else
            {
                customBrowse=Clamp(customBrowse,0,docs.Length-1);
                var doc=docs[customBrowse];
                bool sel=PlayableMap==doc.id;
                var mapRect=new Rect(90,ry,314,50);
                bool hover=mapRect.Contains(Event.current.mousePosition);
                Box(52,ry,392,50,sel?new Color(.20f,.305f,.317f):hover?new Color(.17f,.225f,.27f):Glass);
                if (sel) Box(52,ry,4,50,Gold);
                if (Button(54,ry+3,32,44,"‹"))
                {
                    customBrowse=(customBrowse+docs.Length-1)%docs.Length;
                    if (PlayableMap!="") customMap=docs[customBrowse].id;
                }
                if (Button(408,ry+3,32,44,"›"))
                {
                    customBrowse=(customBrowse+1)%docs.Length;
                    if (PlayableMap!="") customMap=docs[customBrowse].id;
                }
                if (GUI.Button(mapRect,GUIContent.none,GUIStyle.none)) customMap=doc.id;
                Text(96,ry+5,300,doc.name,16,sel?Gold:Paper,TextAnchor.MiddleLeft,true);
                Text(96,ry+26,300,sel?"已选中 · 开始训练进入      "+doc.id:doc.id+" · "+doc.sites.Length+" 个物件",12,Dim);
            }
            if (Button(52,y+526,392,58,"开始单人训练     ›",true)) StartSession(false);
            if (Button(52,y+596,191,48,"多人车组   1–4")) { message=""; Switch(Panel.Net); }
            if (Button(253,y+596,191,48,"设置")) { back=panel; Switch(Panel.Settings); }
            Text(53,y+654,435,"UNITY    /    0.30.0   PREVIEW     •     "+Application.version,13,Dim);
            if (message!="")
            {
                Box(520,H-100,W-542,64,Ink);
                Text(535,H-85,W-566,message,17,Gold);
            }
            if (Button(W-148,30,112,44,"退出游戏")) Application.Quit();
            Text(W-404,H-62,354,"M4A3     /     NORTH AFRICA     /     1943",15,Paper,TextAnchor.MiddleRight);
        }
        void NetworkPage()
        {
            Text(38,63,455,"多人车组",32,Paper);
            if (Button(38,123,226,44,"公网中继",internet)) { internet=true; message=""; }
            if (Button(278,123,226,44,"局域网",!internet)) { internet=false; message=""; }
            if (internet && !UnityRelay.Linked)
            {
                Text(38,212,466,"此版本尚未绑定 Unity Cloud 项目",22,Gold);
                Text(38,267,466,"开发者可在 Unity 的 Project Settings → Services",16,Dim);
                Text(38,297,466,"关联项目，启用 Relay 后重新打包。",16,Dim);
                if (Button(38,372,466,52,"改用局域网")) internet=false;
            }
            else
            {
                Text(38,181,466,internet?"通过 Unity Relay 加密连接，无需交换 IP。":"仅限可信局域网或私有虚拟组网。",16,Dim);
                if (Button(38,224,466,53,"创建房间   /   "+SelectedModeName(),true))
                {
                    if (internet) BeginRelay(true); else StartSession(true);
                }
                if (internet)
                {
                    Text(38,295,466,"公网房间码",16,Sea);
                    relayCode=GUI.TextField(new Rect(38,332,466,44),relayCode,12,entry).Trim().ToUpperInvariant();
                }
                else
                {
                    Text(38,295,285,"房主 IPv4",16,Sea);Text(331,295,174,"房间码",16,Sea);
                    address=GUI.TextField(new Rect(38,332,277,44),address,15,entry);
                    invite=GUI.TextField(new Rect(331,332,173,44),invite,8,entry);
                }
                if (Button(38,395,466,53,"加入车组"))
                {
                    if (internet) BeginRelay(false); else Connect();
                }
                Text(38,459,466,message!=""?message:"房主按 Esc 查看邀请信息。房主退出时，对局结束。",16,message!=""?Gold:Dim);
                Text(38,489,466,"请使用相同版本，仅将房间码告知队友。",15,Dim);
            }
            if (Button(38,534,466,53,"返回")) ReturnHome();
        }
        void PausePage()
        {
            Text(38,65,458,session.IsNetworked?"车组仍在行动":"已暂停",32,Paper);
            string status=!session.IsNetworked ? ModeName() :
                session.IsRelay ? (session.IsHost?"公网房主":"公网车组")+"    /    "+session.Code : session.IsHost ? "房主  "+session.Address+"    /    "+session.Code :
                "已加入  "+address+"    /    "+session.Code;
            Text(38,116,session.IsNetworked && session.IsRelay?335:466,status,18,Sea);
            if (session.IsNetworked && session.IsRelay && Button(376,108,128,39,"复制房间码"))
                GUIUtility.systemCopyBuffer=session.Code;
            if (Button(38,171,466,53,"继续",true)) Switch(Panel.Flight);
            if (Button(38,238,226,47,third?"改用第一人称":"改用第三人称")) ToggleView();
            if (Button(278,238,226,47,"设置")) { back=panel;Switch(Panel.Settings); }
            if (Button(38,299,226,47,"操作指南")) Switch(Panel.Guide);
            if (Button(278,299,226,47,"车库与故障演练")) Switch(Panel.Workshop);
            if (Owner)
            {
                if (world.mode>=2 && Button(38,361,226,47,world.field.live?"敌军停火":"恢复交战"))
                    world.field.live=!world.field.live;
                if (Button(278,361,226,47,"重置场地"))
                {
                    session.ResetField();
                    Switch(Panel.Flight);
                }
            }
            Text(38,438,465,"机组成员    "+Roster(),16,Dim);
            if (Button(38,534,466,53,session.IsNetworked && Owner?"解散房间并返回":"返回主菜单")) ReturnHome();
        }
        string Roster()
        {
            string result="";
            for (int i=0;i<4;i++) if (world.players[i].active)
                result+=(i==local?"•":" ")+(i+1)+" "+(world.players[i].outside?"车外":Stations[world.players[i].seat])+"  ";
            return result;
        }
        void Guide()
        {
            Text(38,65,680,"操作指南",31,Paper);
            string[] lines={
                "走近设备，对准金色标记并点击。右键退出工位，中键切换视角。",
                "前舱需要蹲下。驾驶位按操作键点火，方向键位控制履带，空格刹车。",
                "从左侧弹架拿炮弹，对准炮膛按住左键。入座瞄准后左键开火。",
                "北非场地的炮手还可按装弹键装穿甲弹，按近战键装榴弹。",
                "用 1–4 收纳或取出物品。走到舱盖下，空手连续操作两次出舱。",
                "停车并带扳手出舱，靠近故障部位按住左键。加油在车内完成。",
                "无线电滚轮换台，听完情报后左键呼叫支援。按地图键看已侦察区域。",
                "车外左键开火、右键瞄准。空仓自动换弹，冲刺、切枪、挥刀可打断。",
                "按住表情键再移动鼠标，松开表演。操作键位可在设置中查看。"
            };
            for (int i=0;i<lines.Length;i++) Text(38,132+41*i,683,lines[i],17,i%2==0?Paper:Dim);
            if (Button(38,534,674,53,"返回")) Switch(Panel.Pause);
        }
        void Modules()
        {
            Text(38,65,665,"车库与故障演练",31,Paper);
            Text(38,114,675,!Owner?"只有房主可操作":Me.outside?"返回车内查看车辆状态":"停稳、熄火并完整维修后可换装。损坏部件须带扳手出舱修理。",17,Dim);
            if (!Me.outside && Owner)
            {
                for (int i=0;i<6;i++)
                {
                    float y=165+i*54;
                    Text(38,y,185,Parts[i],18,Paper);
                    Text(207,y,132,Tank.parts[i]+" / "+(Tank.plus[i]?150:100),17,Tank.parts[i]==0?Fire:Sea);
                    if (Button(341,y,176,40,Tank.plus[i]?"换回标准件":"换加强件")) Sim.Fit(world,i,!Tank.plus[i]);
                    if (Button(533,y,179,40,"模拟故障")) Sim.DamagePart(world,i,200);
                }
                if (Me.seat==1 && Button(38,480,252,40,"模拟缺油")) Tank.fuel=0;
                if (Button(340,480,372,40,"模拟乘员受伤")) Sim.DamageCrew(world,local,30);
            }
            if (Button(38,534,674,53,"返回")) Switch(Panel.Pause);
        }
        void Settings()
        {
            var e=Event.current;
            if (bind>=0 && e.type==EventType.KeyDown && e.keyCode!=KeyCode.None)
            {
                var k=e.keyCode;
                if (k!=KeyCode.Escape && !(k>=KeyCode.Alpha1 && k<=KeyCode.Alpha4))
                {
                    int prev=Array.IndexOf(keys,k);
                    if (prev>=0) keys[prev]=keys[bind];
                    keys[bind]=k;
                }
                bind=-1; e.Use();
            }
            Text(38,60,640,"控制与画面",32,Paper);
            Text(38,116,235,"鼠标灵敏度    "+sensitivity.ToString("0.00"),17,Paper);
            sensitivity=GUI.HorizontalSlider(new Rect(249,126,218,26),sensitivity,.2f,6f);
            if (Button(510,110,202,41,Screen.fullScreen?"切换窗口":"切换全屏"))
                Screen.fullScreen=!Screen.fullScreen;
            for (int i=0;i<keys.Length;i++)
            {
                float x=38+(i/7)*344, y=180+i%7*45;
                Text(x,y+2,125,KeyNames[i],17,Dim);
                if (Button(x+125,y,183,37,bind==i?"请按键":keys[i].ToString(),bind==i)) bind=i;
            }
            if (Button(507,450,183,37,third?"第三人称":"第一人称")) ToggleView();
            if (Button(38,534,230,53,"恢复默认"))
            { Array.Copy(Defaults,keys,keys.Length); sensitivity=2.15f; bind=-1; }
            if (Button(282,534,430,53,"保存并返回",true))
            {
                for (int i=0;i<keys.Length;i++) PlayerPrefs.SetInt("lt.bind."+i,(int)keys[i]);
                PlayerPrefs.SetFloat("lt.look",sensitivity);PlayerPrefs.Save();Switch(back);
            }
        }
    }
}
