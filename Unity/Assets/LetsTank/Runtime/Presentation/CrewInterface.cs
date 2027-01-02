using System;
using System.Globalization;
using System.Text;
using UnityEngine;
using static UnityEngine.Mathf;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        enum StartAction { Settings, Range, Street }
        public static System.Collections.Generic.IReadOnlyList<string> HangarLabels {get;} =
            Array.AsReadOnly(new[] {"设置","射击场","国王大道试玩"});
        static readonly string[] Modes={"自由练车","北非试验场","北非交战","射击场"};
        string PlayableMap => customMap!="" && MapLibrary.Revision(customMap)!="" ? customMap : "";
        string ModeName()
        {
            if (world==null) return "";
            if (world.mode==MapLibrary.CustomMode)
                return string.IsNullOrEmpty(world.mapName) ? "自定义地图" : world.mapName;
            return world.mode>=0 && world.mode<Modes.Length ? Modes[world.mode] : "训练";
        }
        static readonly string[] Stations={"自由活动","驾驶席","车首机枪","主炮瞄具","无线电"};
        static readonly string[] Parts={"左履带","右履带","发动机","装甲","炮管","车首机枪"};
        static readonly string[] Faces={"哈哈大笑","敬礼","气鼓鼓","吓一跳","呜呜呜","干得漂亮"};
        static readonly string[] Points={"驾驶席","车首机枪","主炮瞄具","无线电","舱盖","弹架 1","弹架 2","弹架 3","弹架 4",
            "炮膛","扳手","油桶 A","油桶 B","加油口","枪架","弹带箱","补给","弹匣"};
        // Neutral instruments, amber controls and red damage warnings.
        static readonly Color Ink=new Color(.036f,.044f,.052f,.98f), Glass=new Color(.032f,.043f,.052f,.83f),
            Gold=new Color(1,.711f,.307f), Paper=new Color(.976f,.98f,.985f), Sea=new Color(.811f,.862f,.889f),
            Dim=new Color(.644f,.682f,.704f), Fire=new Color(1,.298f,.239f),
            Recess=new Color(.017f,.021f,.026f,.96f), Rim=new Color(.798f,.843f,.868f,.31f),
            Steel=new Color(.137f,.164f,.185f), Hover=new Color(.207f,.245f,.275f);
        static readonly Color Silver=new Color(.78f,.822f,.851f), Chalk=Color.white,
            Soot=new Color(.03f,.038f,.046f,.96f);
        GUIStyle label,entry;
        Font face;
        float W,H;
        const string PlateKey="lt.vehicleName";
        const string DefaultName="雨燕号";
        string vehicleName, nameDraft="";
        Texture2D menuArt, menuShade;
        Panel previousPage;

        public string VehicleName => vehicleName ?? (vehicleName=SanitizeVehicleName(PlayerPrefs.GetString(PlateKey,DefaultName)));

        public static string SanitizeVehicleName(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return DefaultName;
            var clean=new StringBuilder();
            for (int i=0;i<value.Length;i++)
            {
                char ch=value[i];
                if (char.IsSurrogatePair(value,i)) { clean.Append(ch).Append(value[++i]); continue; }
                if (char.IsSurrogate(ch) || char.IsControl(ch) || ch=='<' || ch=='>') continue;
                if (char.GetUnicodeCategory(ch)==UnicodeCategory.Format && ch!='\u200d') continue;
                if (char.IsWhiteSpace(ch))
                {
                    if (clean.Length>0 && clean[clean.Length-1]!=' ') clean.Append(' ');
                }
                else clean.Append(ch);
            }
            string text=clean.ToString().Trim(' ','\u200d').Normalize();
            if (text.Length==0) return DefaultName;
            // Mono may report emoji sequences as individual text elements.
            // Apply both limits at whole cluster boundaries, as in the trial.
            int count=0, flags=0, accepted=0;
            var starts=StringInfo.ParseCombiningCharacters(text);
            for (int i=0;i<starts.Length;i++)
            {
                int start=starts[i], cp=char.ConvertToUtf32(text,start);
                int end=i+1==starts.Length?text.Length:starts[i+1];
                flags=cp>=0x1f1e6 && cp<=0x1f1ff && end-start==2 ? flags+1 : 0;
                if (start>0 && (cp==0x200d || (text[start-1]=='\u200d' && char.GetUnicodeCategory(text,start)==UnicodeCategory.OtherSymbol) ||
                    (cp>=0x1f3fb && cp<=0x1f3ff) || (flags!=0 && flags%2==0))) continue;
                if (Encoding.UTF8.GetByteCount(text,0,start)>192) break;
                accepted=start;
                if (++count>12) break;
            }
            if (count<=12 && Encoding.UTF8.GetByteCount(text)<=192) accepted=text.Length;
            text=text.Substring(0,accepted).TrimEnd(' ','\u200d');
            return text.Length==0 ? DefaultName : text;
        }
        void SaveVehicleName()
        {
            vehicleName=nameDraft=SanitizeVehicleName(nameDraft);
            PlayerPrefs.SetString(PlateKey,vehicleName);
            PlayerPrefs.Save();
            GUI.FocusControl(null);
        }
        void EditVehicleName(float x,float y,float width)
        {
            var rect=new Rect(x,y,width,42);
            if (Event.current.type==EventType.MouseDown && rect.Contains(Event.current.mousePosition)) bind=-1;
            GUI.SetNextControlName("VehicleName");
            nameDraft=GUI.TextField(rect,nameDraft,192,entry);
        }
        void Nameplate(float x,float y,float width,int size,Color tint)
        {
            label.fontSize=size;
            label.fontStyle=FontStyle.Bold;
            float measured=label.CalcSize(new GUIContent(VehicleName)).x;
            int fit=Min(size,Max(12,FloorToInt(size*(width-4)/Max(1,measured))));
            Text(x,y+(size-fit)/2f,width,VehicleName,fit,tint,TextAnchor.MiddleLeft,true);
        }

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
        static void Box(float x,float y,float width,float height,Color c,float radius=0,float stroke=0)
        {
            if (width<=0 || height<=0 || Event.current.type!=EventType.Repaint) return;
            GUI.DrawTexture(new Rect(x,y,width,height),Texture2D.whiteTexture,
                ScaleMode.StretchToFill,true,0,c,stroke,radius);
        }

        static void Plate(float x,float y,float width,float height,Color body,float radius=2)
        {
            radius=Min(radius,2);
            Box(x,y+2,width,height,new Color(0,0,0,.29f),radius);
            Box(x,y,width,height,body,radius);
            Box(x,y,width,height,Rim,radius,1);
        }

        static void Lens(float cx,float cy,float r)
        {
            void Disc(float size,Color c) => Box(cx-r*size,cy-r*size,2*r*size,2*r*size,c,r*size);
            Disc(1,Paper); Disc(.86f,Steel); Disc(.77f,Recess);
            Disc(.58f,Sea); Disc(.49f,Hover); Disc(.37f,Sea); Disc(.21f,Paper);
            Box(cx-.43f*r,cy-.55f*r,.2f*r,.2f*r,Paper,.1f*r);
        }

        string Key(int index)
        {
            switch (keys[index])
            {
                case KeyCode.LeftControl: return "Ctrl";
                case KeyCode.RightControl: return "右 Ctrl";
                case KeyCode.LeftShift: return "Shift";
                case KeyCode.RightShift: return "右 Shift";
                case KeyCode.Space: return "空格";
                case KeyCode.Return: return "回车";
                default: return keys[index].ToString();
            }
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
            Box(x,y,width,height,primary?(hover?Chalk:Gold):(hover?Hover:Steel),2);
            Box(x,y,width,height,hover?Paper:Rim,2,1);
            Center(x+3,y+(height-31)*.5f,width-6,title,18,primary?Ink:Paper,true);
            return GUI.Button(r,GUIContent.none,GUIStyle.none);
        }
        void OnGUI()
        {
            if (!enabled || session==null || world==null || probing || (Playing && Event.current.type!=EventType.Repaint)) return;
            if (label==null)
            {
                face=Font.CreateDynamicFontFromOSFont(new[]{"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","WenQuanYi Micro Hei","Arial"},24);
                label=new GUIStyle(GUI.skin.label) {font=face,richText=false,wordWrap=false,clipping=TextClipping.Clip,padding=new RectOffset()};
                entry=new GUIStyle(GUI.skin.textField) {font=face,richText=false,fontSize=20,padding=new RectOffset(12,10,6,6)};
            }
            if (previousPage!=panel)
            {
                if (panel==Panel.Settings) nameDraft=VehicleName;
                GUI.FocusControl(null);
                previousPage=panel;
            }
            // Keep the 4:3 safe area for panels and cap peripheral HUD travel on wide screens.
            Matrix4x4 old=GUI.matrix;
            float scale=Min(Screen.width/1240f,Screen.height/760f);
            if (scale<=0) return;
            W=Screen.width/scale; H=Screen.height/scale;
            GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1));
            if (Playing) { Hud(); GUI.matrix=old; return; }
            if (panel==Panel.Hangar) { Hangar(); GUI.matrix=old; return; }
            bool findingCrew=panel==Panel.Net || panel==Panel.Connecting;
            if (Menu && menuArt) GUI.DrawTexture(new Rect(0,0,W,H),menuArt,ScaleMode.ScaleAndCrop,false);
            Box(0,0,W,H,findingCrew ? new Color(.035f,.038f,.036f,.51f) : new Color(.025f,.028f,.028f,.67f));
            if (panel==Panel.Map) Chart();
            else
            {
                float width=panel==Panel.Settings || panel==Panel.Guide || panel==Panel.Workshop ? 750:542;
                GUI.BeginGroup(new Rect((W-width)/2,(H-626)/2,width,626));
                if (findingCrew || panel==Panel.Settings)
                {
                    Box(0,0,width,626,Soot,2);
                    Box(0,0,width,2,Gold);
                    Nameplate(38,20,width-110,15,Silver);
                }
                else
                {
                    Plate(0,0,width,626,Ink);
                    Box(0,0,width,2,Gold);
                    Lens(56,40,16);
                    Nameplate(85,26,width-210,15,Sea);
                }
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
            if (!menuShade)
            {
                menuArt=Resources.Load<Texture2D>("BellfoundryMenu");
                menuShade=new Texture2D(128,1,TextureFormat.RGBA32,false) {wrapMode=TextureWrapMode.Clamp};
                for (int i=0;i<menuShade.width;i++)
                {
                    float t=Clamp01(i/(.74f*(menuShade.width-1)));
                    menuShade.SetPixel(i,0,new Color(.022f,.024f,.027f,SmoothStep(.94f,0,t)));
                }
                menuShade.Apply(false,true);
            }
            var screen=new Rect(0,0,W,H);
            if (menuArt) GUI.DrawTexture(screen,menuArt,ScaleMode.ScaleAndCrop,false);
            GUI.DrawTexture(screen,menuShade);

            float x=W*.077f, width=Min(W*.26f,336), top=H*.5f-200;
            Text(x-3,top,width,"LET’S",59,Chalk,TextAnchor.MiddleLeft,true);
            for (int i=0;i<3;i++) Box(x+198,top+18+i*17,86,5,Gold);
            Text(x-6,top+47,width+30,"TANK",99,Paper,TextAnchor.MiddleLeft,true);
            float y=top+198;
            for (int i=0;i<HangarLabels.Count;i++)
            {
                var action=(StartAction)i;
                if (!HangarButton(x,y+i*68,width,action)) continue;
                switch (action)
                {
                    case StartAction.Settings: OpenSettings(); break;
                    case StartAction.Range: PlayTraining(); break;
                    case StartAction.Street: PlayStreet(); break;
                }
                return;
            }
            if (message!="") Text(x,y+211,W-x*2,message,17,Gold);
        }
        void OpenSettings()
        {
            // Both the title screen and pause menu share the same editor.
            runDraft=movementButtons.ToggleRun;
            crouchDraft=movementButtons.ToggleCrouch;
            back=panel;
            Switch(Panel.Settings);
        }

        bool HangarButton(float x,float y,float width,StartAction action)
        {
            const float height=60;
            var rect=new Rect(x,y,width,height);
            bool hover=rect.Contains(Event.current.mousePosition);
            bool street=action==StartAction.Street;
            Color edge=street || hover ? Gold : Silver;
            Box(x,y,width,height,hover ? new Color(.209f,.163f,.102f,.95f) : Glass,2);
            Box(x,y,width,height,hover ? Gold : Rim,2,1);
            if (street || hover) Box(x,y,4,height,Gold);
            float cx=x+29,cy=y+height*.5f;
            if (street)
            {
                Box(cx-8,cy-3,16,12,edge,1,1.6f);
                Box(cx-4,cy-11,8,9,edge,1,1.6f);
                Box(cx-2,cy+2,4,7,edge);
                Box(cx-11,cy+8,22,1.6f,edge);
            }
            else if (action==StartAction.Range)
            {
                Box(cx-9,cy-9,18,18,edge,9,1.6f);
                for (int i=-1;i<=1;i+=2)
                {
                    Box(cx+i*9-3,cy-1,6,2,edge);
                    Box(cx-1,cy+i*9-3,2,6,edge);
                }
                Box(cx-1.5f,cy-1.5f,3,3,edge,1.5f);
            }
            else
            {
                for (int i=-1;i<=1;i++)
                {
                    Box(cx-11,cy+8*i-1,22,2,edge);
                    Box(cx+(i==0 ? 3 : -7),cy+8*i-3,5,6,edge,1);
                }
            }
            Text(x+56,cy-17,width-102,HangarLabels[(int)action],21,hover?Gold:Chalk,TextAnchor.MiddleLeft,true);
            Center(x+width-45,cy-22,40,"›",30,edge);
            return GUI.Button(rect,GUIContent.none,GUIStyle.none);
        }
        void NetworkPage()
        {
            Text(38,63,225,"国王大道 · 前线",24,Paper);
            if (Button(278,56,226,48,"单人试玩",true)) { PlayStreetSolo(); return; }
            if (Button(38,123,226,44,"公网中继",internet)) { internet=true; message=""; }
            if (Button(278,123,226,44,"局域网",!internet)) { internet=false; message=""; }
            if (internet && !UnityRelay.Linked)
            {
                Text(38,212,466,"此版本尚未绑定 Unity Cloud 项目",22,Gold);
                Text(38,267,466,"开发者可在 Unity 的 Project Settings → Services",16,Silver);
                Text(38,297,466,"关联项目，启用 Relay 后重新打包。",16,Silver);
                if (Button(38,372,466,52,"改用局域网")) internet=false;
            }
            else
            {
                Text(38,181,466,internet?"通过 Unity Relay 加密连接，无需交换 IP。":"仅限可信局域网或私有虚拟组网。",16,Silver);
                if (Button(38,224,466,53,"创建四人协作房间",true))
                {
                    if (internet) BeginRelay(true); else StartSession(true);
                    return;
                }
                if (internet)
                {
                    Text(38,295,466,"公网房间码",16,Silver);
                    relayCode=GUI.TextField(new Rect(38,332,466,44),relayCode,12,entry).Trim().ToUpperInvariant();
                }
                else
                {
                    Text(38,295,285,"房主 IPv4",16,Silver);Text(331,295,174,"房间码",16,Silver);
                    address=GUI.TextField(new Rect(38,332,277,44),address,15,entry);
                    invite=GUI.TextField(new Rect(331,332,173,44),invite,8,entry);
                }
                if (Button(38,395,466,53,"加入车组"))
                {
                    if (internet) BeginRelay(false); else Connect();
                    return;
                }
                Text(38,459,466,message!=""?message:"房主按 Esc 查看邀请信息。房主退出时，对局结束。",16,message!=""?Gold:Dim);
                Text(38,489,466,"请使用相同版本，仅将房间码告知队友。",15,Silver);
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
            if (Button(278,238,226,47,"设置")) OpenSettings();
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
            Box(38,433,466,54,Steel,2);
            Text(51,445,442,"车组    "+Roster(),16,Paper);
            if (Button(38,534,226,53,session.IsNetworked && Owner?"解散房间并返回":"返回主菜单")) ReturnHome();
            if (Button(278,534,226,53,"退出游戏")) Application.Quit();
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
                Key(5)+(movementButtons.ToggleRun?" 切换跑步":" 按住跑步")+"，"+Key(4)+
                    (movementButtons.ToggleCrouch?" 切换蹲起":" 按住蹲下")+"。前舱低矮处会保持蹲姿。",
                "驾驶位按 "+Key(7)+" 点火，按 "+Key(6)+" 刹车。",
                "机枪位按住左键连射，按 "+Key(8)+" 换带。准星随散布扩大，松开可恢复。",
                "从左侧弹架拿炮弹，对准炮膛按住左键。入座瞄准后左键开火。",
                "北非场地的炮手还可按装弹键装穿甲弹，按近战键装榴弹。",
                "用 1–4 收纳或取出物品。走到舱盖下，空手连续操作两次出舱。",
                "停车并带扳手出舱，靠近故障部位按住左键。加油在车内完成。",
                "无线电滚轮换台，听完情报后左键呼叫支援。按地图键看已侦察区域。",
                "车外左键开火、右键瞄准，I 检视。空仓自动换弹，切枪或冲刺可打断。",
                "按住表情键再移动鼠标，松开表演。操作键位可在设置中查看。"
            };
            for (int i=0;i<lines.Length;i++)
            {
                float y=121+36*i;
                Box(39,y+11,6,6,Sea,3);
                Text(60,y,651,lines[i],17,i%2==0?Paper:Dim);
            }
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
        bool runDraft,crouchDraft;
        void MovementMode(float x,string title,ref bool toggle)
        {
            Text(x,166,119,title,17,Paper);
            if (Button(x+125,164,89,37,"按住",!toggle)) { toggle=false; bind=-1; }
            if (Button(x+219,164,89,37,"切换",toggle)) { toggle=true; bind=-1; }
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
            Text(38,60,236,"设置",32,Paper);
            Text(283,69,135,"车名 · 最多 12 字",15,Dim);
            EditVehicleName(421,60,291);
            Text(38,116,235,"鼠标灵敏度    "+sensitivity.ToString("0.00"),17,Paper);
            sensitivity=GUI.HorizontalSlider(new Rect(249,126,218,26),sensitivity,.2f,6f);
            if (Button(510,110,202,41,Screen.fullScreen?"切换窗口":"切换全屏"))
                Screen.fullScreen=!Screen.fullScreen;
            MovementMode(38,"跑步方式",ref runDraft);
            MovementMode(382,"蹲起方式",ref crouchDraft);
            const float firstRow=216, rowStep=42;
            for (int i=0;i<keys.Length;i++)
            {
                float x=38+(i/7)*344, y=firstRow+i%7*rowStep;
                Text(x,y+2,125,KeyNames[i],17,Paper);
                if (Button(x+125,y,183,37,bind==i?"请按键":Key(i),bind==i)) { GUI.FocusControl(null); bind=i; }
            }
            Text(382,firstRow+6*rowStep+2,125,"步行视角",17,Paper);
            if (Button(507,firstRow+6*rowStep,183,37,third?"第三人称":"第一人称")) ToggleView();
            if (Button(38,534,230,53,"恢复默认"))
            { Array.Copy(Defaults,keys,keys.Length); sensitivity=2.15f; bind=-1; nameDraft=DefaultName; runDraft=crouchDraft=false; }
            if (Button(282,534,430,53,"保存并返回",true))
            {
                movementButtons.Configure(runDraft,crouchDraft);
                PlayerPrefs.SetInt(RunModeKey,runDraft?1:0);
                PlayerPrefs.SetInt(CrouchModeKey,crouchDraft?1:0);
                for (int i=0;i<keys.Length;i++) PlayerPrefs.SetInt("lt.bind."+i,(int)keys[i]);
                PlayerPrefs.SetFloat("lt.look",sensitivity);SaveVehicleName();Switch(back);
            }
        }
    }
}
