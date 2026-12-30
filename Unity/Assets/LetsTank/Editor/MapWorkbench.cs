using System;
using UnityEditor;
using UnityEngine;

[assembly: System.Runtime.CompilerServices.InternalsVisibleTo("LetsTank.Tests")]

namespace LetsTank.Editor
{
    // One draft shared by the 2D canvas and Scene view. It reads and writes the same
    // JSON files MapCatalog loads from Resources/Maps, so a saved map appears
    // in the hangar and can be launched straight into Play mode.
    public sealed partial class MapWorkbench : EditorWindow
    {
        public const string MapFolder = "Assets/LetsTank/Resources/Maps";
        const float SideWidth = 228f, HeaderHeight = 38f, FooterHeight = 44f, ActionHeight = 114f;
        const float GridStep = 8f;
        const float RotateStep = 15f;
        static readonly Vector2 CanvasMinimum = new Vector2(870, 600), SceneMinimum = new Vector2(320, 480);
        [SerializeField] bool sceneEnabled;
        [SerializeField] Rect previousWindow;
        float placeAngle;
        bool snap = true;

        enum Tool { Select, Place, Brush, Road, Spawn, Goal }

        static readonly string[] SoldierRoles = {"rifle", "sniper", "gunner"};
        static readonly string[] SoldierRoleNames = {"步枪兵", "狙击手", "机枪手"};
        static readonly string[] KindLabels = BuildKindLabels();

        string newId = "map-01", newName = "新地图";
        Tool tool = Tool.Select;
        string placeKind = "crate", placeRole = "rifle";
        int selected = -1;
        bool dragging;
        Vector2 dragOffset;
        Vector2 leftScroll, rightScroll;

        string status = "选择或新建一张地图开始摆放物件。";
        bool statusError;
        Rect canvas;
        float scale = 4f;
        GUIStyle siteStyle, footerStyle;

        [MenuItem("Lets Tank/地图工作台 Map Workbench")]
        public static void Open()
        {
            var window = GetWindow<MapWorkbench>(false, "地图工作台", true);
            window.minSize = window.sceneEnabled ? SceneMinimum : CanvasMinimum;
            window.Show();
        }

        void OnEnable()
        {
            titleContent = new GUIContent("地图工作台");
            if (!string.IsNullOrEmpty(draft)) doc = JsonUtility.FromJson<MapDocument>(draft);
            if (doc != null && doc.sites == null) doc.sites = Array.Empty<MapSite>();
            ResetSelection();
            UpdateDraft();
            RefreshFiles();
            wantsMouseMove = true;
            SceneView.duringSceneGui += OnSceneGUI;
        }

        void OnDisable()
        {
            SceneView.duringSceneGui -= OnSceneGUI;
            StopDrag();
            if (sceneEnabled) SceneView.RepaintAll();
        }

        void RepaintViews()
        {
            Repaint();
            if (sceneEnabled) SceneView.RepaintAll();
        }

        static string[] BuildKindLabels()
        {
            var labels = new string[MapRules.Kinds.Length];
            for (int i = 0; i < labels.Length; i++)
                labels[i] = MapLibrary.Describe(MapRules.Kinds[i], out var label, out _, out _) ? label : MapRules.Kinds[i];
            return labels;
        }

        void Styles()
        {
            if (siteStyle != null) return;
            siteStyle = new GUIStyle(EditorStyles.miniLabel) {alignment = TextAnchor.UpperCenter, fontSize = 11, clipping = TextClipping.Overflow};
            footerStyle = new GUIStyle(EditorStyles.miniLabel) {alignment = TextAnchor.MiddleLeft, wordWrap = true};
        }

        void SetStatus(string text, bool error)
        {
            status = text;
            statusError = error;
            Repaint();
        }

        void ToggleScene()
        {
            StopDrag();
            sceneEnabled = !sceneEnabled;
            minSize = sceneEnabled ? SceneMinimum : CanvasMinimum;
            if (!docked)
            {
                if (sceneEnabled)
                {
                    previousWindow = position;
                    position = new Rect(position.x, position.y, 352, position.height);
                }
                else if (previousWindow.width > 0) position = previousWindow;
            }
            if (sceneEnabled) FrameScene();
            else SceneView.RepaintAll();
            GUIUtility.ExitGUI();
        }

        void OnGUI()
        {
            Styles();
            if (EditorApplication.isPlayingOrWillChangePlaymode)
            {
                EditorGUILayout.HelpBox("停止试玩后可继续编辑。", MessageType.Info);
                return;
            }
            float priorWidth = EditorGUIUtility.labelWidth;
            EditorGUIUtility.labelWidth = 69f;
            try { DrawWorkbench(); }
            finally { EditorGUIUtility.labelWidth = priorWidth; }
        }

        void DrawWorkbench()
        {
            // Reserve the drag ID before selection-dependent inspector controls.
            int canvasControl = GUIUtility.GetControlID("LetsTank.MapCanvas".GetHashCode(), FocusType.Passive);
            float w = position.width, h = position.height;
            bool narrow = sceneEnabled || w < 750;
            float end = h - FooterHeight;
            EditorGUI.DrawRect(new Rect(0, 0, w, HeaderHeight), PanelColor(.02f));
            if (GUI.Button(new Rect(6, 6, 82, 26), sceneEnabled ? "返回 2D" : "3D 场景")) ToggleScene();
            int offset = 92;
            if (sceneEnabled)
            {
                if (GUI.Button(new Rect(offset, 6, 56, 26), "聚焦")) FrameScene();
                offset += 60;
            }
            using (new EditorGUI.DisabledScope(past.Count == 0))
                if (GUI.Button(new Rect(offset, 6, 48, 26), "撤销")) StepHistory(false);
            using (new EditorGUI.DisabledScope(future.Count == 0))
                if (GUI.Button(new Rect(offset + 52, 6, 48, 26), "重做")) StepHistory(true);
            snap = GUI.Toggle(new Rect(offset + 106, 9, 66, 20), snap, "0.5 m");
            if (!narrow)
            {
                string title = doc == null ? "未打开地图" : doc.name + "   [" + doc.id + "]" + (dirty ? "   *" : "");
                GUI.Label(new Rect(280, 9, w - 290, 20), title, EditorStyles.boldLabel);
            }
            if (narrow)
            {
                GUILayout.BeginArea(new Rect(8, HeaderHeight, w - 16, Mathf.Max(60, end - HeaderHeight - ActionHeight)));
                leftScroll = EditorGUILayout.BeginScrollView(leftScroll);
                EditorGUILayout.LabelField(sceneEnabled ? "Scene 视图 · 尺寸代理" : "请加宽窗口或打开 3D 场景", EditorStyles.boldLabel);
                if (sceneEnabled) EditorGUILayout.HelpBox("左键操作，Alt + 左键环绕，滚轮缩放。代理仅在编辑时显示。", MessageType.None);
                MapPicker();
                if (doc != null)
                {
                    LevelTools();
                    Palette();
                    Inspector();
                }
                EditorGUILayout.EndScrollView();
                GUILayout.EndArea();
                ActionPanel(new Rect(0, end - ActionHeight, w, ActionHeight));
            }
            else
            {
                Side(new Rect(0, HeaderHeight, SideWidth, end - HeaderHeight), ref leftScroll, true);
                Side(new Rect(w - SideWidth, HeaderHeight, SideWidth, end - HeaderHeight - ActionHeight), ref rightScroll, false);
                ActionPanel(new Rect(w - SideWidth, end - ActionHeight, SideWidth, ActionHeight));
                DrawCanvas(new Rect(SideWidth + 8, HeaderHeight + 8, w - 2 * SideWidth - 16, end - HeaderHeight - 16), canvasControl);
            }
            EditorGUI.DrawRect(new Rect(0, end, w, FooterHeight), PanelColor(.02f));
            var color = GUI.color;
            if (statusError) GUI.color = new Color(1f, .45f, .35f);
            GUI.Label(new Rect(10, end, w - 20, FooterHeight), new GUIContent(status, status), footerStyle);
            GUI.color = color;
            HandleShortcut(Event.current);
        }

        void Side(Rect area, ref Vector2 scroll, bool left)
        {
            EditorGUI.DrawRect(area, PanelColor(.06f));
            GUILayout.BeginArea(new Rect(area.x + 8, area.y + 8, area.width - 16, area.height - 16));
            scroll = EditorGUILayout.BeginScrollView(scroll);
            if (left)
            {
                MapPicker();
                if (doc != null) Palette();
            }
            else
            {
                if (doc != null) LevelTools();
                Inspector();
            }
            EditorGUILayout.EndScrollView();
            GUILayout.EndArea();
        }

        static Color PanelColor(float shade)
        {
            bool pro = EditorGUIUtility.isProSkin;
            return pro ? new Color(shade + .12f, shade + .12f, shade + .12f) : new Color(.84f - shade, .84f - shade, .83f - shade);
        }

        static Color Accent() => new Color(1f, .46f, 0f, 1f);

        void MapPicker()
        {
            EditorGUILayout.LabelField("地图  MAPS", EditorStyles.boldLabel);
            if (entries.Count == 0) EditorGUILayout.LabelField("暂无已保存地图", EditorStyles.miniLabel);
            for (int index = 0; index < entries.Count; index++)
            {
                var entry = entries[index];
                bool active = doc != null && sourceId == entry.id;
                var prev = GUI.backgroundColor;
                if (active) GUI.backgroundColor = Accent();
                if (GUILayout.Button(entry.title, GUILayout.Height(24)))
                {
                    if (entry.valid) OpenEntry(entry);
                    else SetStatus(entry.title, true);
                }
                GUI.backgroundColor = prev;
            }
            if (GUILayout.Button("刷新列表", GUILayout.Height(22)))
            {
                RefreshFiles();
                SetStatus("已刷新地图列表。", false);
            }

            EditorGUILayout.Space(10);
            EditorGUILayout.LabelField("新建  NEW", EditorStyles.boldLabel);
            newId = EditorGUILayout.TextField("ID", newId);
            newName = EditorGUILayout.TextField("名称", newName);
            if (GUILayout.Button("新建空地图", GUILayout.Height(26))) CreateNew();

        }

        void Palette()
        {
            EditorGUILayout.Space(10);
            EditorGUILayout.LabelField("物件  OBJECTS", EditorStyles.boldLabel);
            var selectPrev = GUI.backgroundColor;
            if (tool == Tool.Select) GUI.backgroundColor = Accent();
            if (GUILayout.Button("选择 / 拖动", GUILayout.Height(26)))
            {
                ChangeTool(Tool.Select);
            }
            GUI.backgroundColor = selectPrev;
            EditorGUILayout.Space(4);
            for (int i = 0; i < MapRules.Kinds.Length; i += 2)
            {
                GUILayout.BeginHorizontal();
                for (int j = i; j < i + 2 && j < MapRules.Kinds.Length; j++)
                {
                    string kind = MapRules.Kinds[j];
                    bool placing = tool == Tool.Place && placeKind == kind;
                    var prev = GUI.backgroundColor;
                    if (placing) GUI.backgroundColor = Accent();
                    if (GUILayout.Button(new GUIContent(KindLabels[j], kind), GUILayout.Height(26))) PickKind(kind);
                    GUI.backgroundColor = prev;
                }
                GUILayout.EndHorizontal();
            }
            if (placeKind == "soldier")
            {
                EditorGUILayout.LabelField("步兵兵种", EditorStyles.miniLabel);
                GUILayout.BeginHorizontal();
                for (int i = 0; i < SoldierRoles.Length; i++)
                {
                    var prev = GUI.backgroundColor;
                    if (placeRole == SoldierRoles[i]) GUI.backgroundColor = Accent();
                    if (GUILayout.Button(SoldierRoleNames[i], GUILayout.Height(24))) placeRole = SoldierRoles[i];
                    GUI.backgroundColor = prev;
                }
                GUILayout.EndHorizontal();
            }
            EditorGUILayout.HelpBox("选物件后点击画布放置（按住 Shift 可连续放置）。拖动移动，R 旋转 15°，Delete 删除。物件 0° 朝画布下方，90° 朝右。", MessageType.None);

        }

        void Inspector()
        {
            EditorGUILayout.Space(8);
            EditorGUILayout.LabelField("属性  INSPECTOR", EditorStyles.boldLabel);
            if (doc == null)
            {
                EditorGUILayout.HelpBox("在左侧打开或新建地图。", MessageType.Info);
            }
            else
            {
                EditorGUI.BeginChangeCheck();
                string id = EditorGUILayout.TextField("ID", doc.id ?? "");
                string name = EditorGUILayout.TextField("名称", doc.name ?? "");
                if (EditorGUI.EndChangeCheck())
                {
                    doc.id = id.Trim();
                    doc.name = name;
                    MarkDirty();
                }
                if (!string.IsNullOrEmpty(sourceId) && sourceId != doc.id)
                    EditorGUILayout.HelpBox("更换 ID 后另存为新地图，保留原文件。", MessageType.Info);
                EditorGUILayout.LabelField("物件数", (doc.sites?.Length ?? 0).ToString());
                EditorGUILayout.LabelField("文件", sourceId == "" ? "（尚未保存）" : sourceId + ".json", EditorStyles.miniLabel);
                if (selected >= 0 && selected < doc.sites.Length)
                {
                    var site = doc.sites[selected];
                    EditorGUILayout.Space(8);
                    EditorGUILayout.LabelField("选中物件 #" + (selected + 1), EditorStyles.boldLabel);
                    int kindIndex = Array.IndexOf(MapRules.Kinds, site.kind);
                    int nextKind = EditorGUILayout.Popup("类型", Mathf.Max(0, kindIndex), KindLabels);
                    if (nextKind != kindIndex && nextKind >= 0 && CanAssign(MapRules.Kinds[nextKind], selected))
                    {
                        site.kind = MapRules.Kinds[nextKind];
                        site.role = MapRules.NormalizeRole(site.kind, site.role ?? "");
                        MarkDirty();
                    }
                    EditorGUI.BeginChangeCheck();
                    float x = EditorGUILayout.FloatField("X（左右）", site.x);
                    float z = EditorGUILayout.FloatField("Z（上下）", site.z);
                    float angle = EditorGUILayout.FloatField("角度 °", site.angle);
                    if (EditorGUI.EndChangeCheck())
                    {
                        if (!float.IsNaN(x) && !float.IsInfinity(x)) site.x = Mathf.Clamp(x, MapRules.MinX, MapRules.MaxX);
                        if (!float.IsNaN(z) && !float.IsInfinity(z)) site.z = Mathf.Clamp(z, MapRules.MinZ, MapRules.MaxZ);
                        if (!float.IsNaN(angle) && !float.IsInfinity(angle)) site.angle = angle % 360;
                        MarkDirty();
                    }
                    if (site.kind == "soldier")
                    {
                        int role = Mathf.Max(0, Array.IndexOf(SoldierRoles, site.role));
                        int nextRole = EditorGUILayout.Popup("兵种", role, SoldierRoleNames);
                        if (nextRole != role)
                        {
                            site.role = SoldierRoles[nextRole];
                            MarkDirty();
                        }
                    }
                    else if (site.kind == "tank" || site.kind == "plane")
                        EditorGUILayout.LabelField("兵种", site.kind == "tank" ? "敌军坦克" : "战斗机");
                    EditorGUILayout.Space(6);
                    GUILayout.BeginHorizontal();
                    if (GUILayout.Button("旋转 -15°")) { site.angle -= RotateStep; MarkDirty(); }
                    if (GUILayout.Button("旋转 +15°")) { site.angle += RotateStep; MarkDirty(); }
                    GUILayout.EndHorizontal();
                    GUILayout.BeginHorizontal();
                    if (GUILayout.Button("复制")) DuplicateSelected();
                    if (GUILayout.Button("删除")) DeleteSelected();
                    GUILayout.EndHorizontal();
                    GUILayout.Label(new GUIContent("已绑定单位索引：" + UnitIndex(selected)), EditorStyles.miniLabel);
                }
                else
                {
                    EditorGUILayout.HelpBox("点击画布上的物件查看和修改属性。", MessageType.None);
                }
            }
        }

        bool CanAssign(string kind, int replace = -1)
        {
            if (replace < 0 && doc.sites.Length >= MapRules.MaxSites)
            {
                SetStatus("最多 " + MapRules.MaxSites + " 个物件。", true);
                return false;
            }
            if (MapRules.NormalizeRole(kind, "").Length == 0) return true;
            int actors = 0;
            for (int i = 0; i < doc.sites.Length; i++)
                if (i != replace && MapRules.NormalizeRole(doc.sites[i].kind, "").Length > 0) actors++;
            if (actors < MapRules.MaxActors) return true;
            SetStatus("最多 " + MapRules.MaxActors + " 个敌方单位。", true);
            return false;
        }

        int UnitIndex(int siteIndex)
        {
            int unit = 0;
            for (int i = 0; i < siteIndex && doc != null && i < doc.sites.Length; i++)
            {
                string kind = doc.sites[i].kind;
                if (kind == "soldier" || kind == "tank" || kind == "plane") unit++;
            }
            if (doc == null || siteIndex < 0 || siteIndex >= doc.sites.Length) return -1;
            string own = doc.sites[siteIndex].kind;
            return own == "soldier" || own == "tank" || own == "plane" ? unit : -1;
        }

        void ActionPanel(Rect area)
        {
            GUILayout.BeginArea(new Rect(area.x + 8, area.y + 8, area.width - 16, area.height - 12));
            using (new EditorGUI.DisabledScope(doc == null))
            {
                var prev = GUI.backgroundColor;
                GUI.backgroundColor = Accent();
                if (GUILayout.Button("保存并试玩  ▶", GUILayout.Height(32))) SaveAndPlay();
                GUI.backgroundColor = prev;
                GUILayout.BeginHorizontal();
                if (GUILayout.Button("保存", GUILayout.Height(28))) Save();
                if (GUILayout.Button("重新载入", GUILayout.Height(28))) Reload();
                GUILayout.EndHorizontal();
                using (new EditorGUI.DisabledScope(dirty || sourceId == ""))
                    if (GUILayout.Button("删除地图文件…", GUILayout.Height(24))) DeleteFile();
            }
            GUILayout.EndArea();
        }

    }
}
