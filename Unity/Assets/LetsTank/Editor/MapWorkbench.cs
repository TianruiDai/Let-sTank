using System;
using System.IO;
using System.Text;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace LetsTank.Editor
{
    // Top-down authoring window for custom maps. It reads and writes the same
    // JSON files MapCatalog loads from Resources/Maps, so a saved map appears
    // in the hangar and can be launched straight into Play mode.
    public sealed class MapWorkbench : EditorWindow
    {
        public const string MapFolder = "Assets/LetsTank/Resources/Maps";
        const float SideWidth = 216f, HeaderHeight = 34f, FooterHeight = 26f, ActionHeight = 104f;
        const float GridStep = 8f;
        const float PlaceAngle = 0f, RotateStep = 15f;

        enum Tool { Select, Place }

        static readonly string[] SoldierRoles = {"rifle", "sniper", "gunner"};
        static readonly string[] SoldierRoleNames = {"步枪兵", "狙击手", "机枪手"};
        static readonly string[] KindLabels = BuildKindLabels();

        MapDocument doc;
        string sourceId = "";
        string newId = "map-01", newName = "新地图";
        Tool tool = Tool.Select;
        string placeKind = "crate", placeRole = "rifle";
        int selected = -1;
        bool dragging, dirty;
        Vector2 dragOffset;
        Vector2 leftScroll, rightScroll;

        string status = "选择或新建一张地图开始摆放物件。";
        bool statusError;
        readonly System.Collections.Generic.List<FileEntry> entries = new System.Collections.Generic.List<FileEntry>();

        sealed class FileEntry
        {
            public string path, id, title;
            public bool valid;
        }

        Rect canvas;
        float scale = 4f;
        GUIStyle hintStyle, siteStyle, tagStyle, headerStyle, footerStyle;

        [MenuItem("Lets Tank/地图工作台 Map Workbench")]
        public static void Open()
        {
            var window = GetWindow<MapWorkbench>(false, "地图工作台", true);
            window.minSize = new Vector2(920, 640);
            window.Show();
        }

        void OnEnable()
        {
            titleContent = new GUIContent("地图工作台");
            RefreshFiles();
        }

        static string[] BuildKindLabels()
        {
            var labels = new string[MapLibrary.Kinds.Length];
            for (int i = 0; i < labels.Length; i++)
                labels[i] = MapLibrary.Describe(MapLibrary.Kinds[i], out var label, out _, out _) ? label : MapLibrary.Kinds[i];
            return labels;
        }

        void Styles()
        {
            if (hintStyle != null) return;
            hintStyle = new GUIStyle(EditorStyles.miniLabel) {wordWrap = true};
            siteStyle = new GUIStyle(EditorStyles.miniLabel) {alignment = TextAnchor.UpperCenter, fontSize = 9, clipping = TextClipping.Overflow};
            tagStyle = new GUIStyle(EditorStyles.boldLabel) {fontSize = 10};
            headerStyle = new GUIStyle(EditorStyles.boldLabel) {fontSize = 13};
            footerStyle = new GUIStyle(EditorStyles.miniLabel) {alignment = TextAnchor.MiddleLeft};
        }

        void RefreshFiles()
        {
            entries.Clear();
            try
            {
                if (Directory.Exists(MapFolder))
                {
                    var paths = Directory.GetFiles(MapFolder, "*.json", SearchOption.TopDirectoryOnly);
                    Array.Sort(paths, StringComparer.Ordinal);
                    foreach (var path in paths)
                    {
                        var entry = new FileEntry {path = path, id = Path.GetFileNameWithoutExtension(path)};
                        try
                        {
                            var parsed = MapLibrary.Parse(File.ReadAllText(path));
                            entry.title = parsed.name + "  ·  " + parsed.id;
                            entry.valid = true;
                        }
                        catch (Exception error)
                        {
                            entry.title = entry.id + "  （读取失败：" + error.Message + "）";
                        }
                        entries.Add(entry);
                    }
                }
            }
            catch (Exception error)
            {
                SetStatus("读取地图目录失败：" + error.Message, true);
            }
            if (File.Exists(MapFolder + "/" + newId + ".json") || (doc != null && doc.id == newId) ||
                entries.Exists(item => item.id == newId))
                newId = SuggestId();
        }

        void SetStatus(string text, bool error)
        {
            status = text;
            statusError = error;
            Repaint();
        }

        void MarkDirty()
        {
            dirty = true;
            Repaint();
        }

        void OnGUI()
        {
            Styles();
            if (doc != null && doc.sites == null) doc.sites = new MapSite[0];
            float w = position.width, h = position.height;

            var header = new Rect(0, 0, w, HeaderHeight);
            EditorGUI.DrawRect(header, PanelColor(0.02f));
            GUI.Label(new Rect(12, 7, w * .6f, 22), "地图工作台   /   MAP WORKBENCH", headerStyle);
            string title = doc == null ? "未打开地图" : doc.name + "   [" + doc.id + "]" + (dirty ? "   *" : "");
            GUI.Label(new Rect(w * .42f, 8, w * .58f - 12, 20), title, new GUIStyle(footerStyle) {alignment = TextAnchor.MiddleRight});

            LeftPanel(new Rect(0, HeaderHeight, SideWidth, h - HeaderHeight - FooterHeight));
            RightPanel(new Rect(w - SideWidth, HeaderHeight, SideWidth, h - HeaderHeight - FooterHeight - ActionHeight));
            ActionPanel(new Rect(w - SideWidth, h - FooterHeight - ActionHeight, SideWidth, ActionHeight));

            float x0 = SideWidth + 8f, x1 = w - SideWidth - 8f;
            var region = new Rect(x0, HeaderHeight + 8f, Mathf.Max(120f, x1 - x0), Mathf.Max(120f, h - HeaderHeight - FooterHeight - 16f));
            DrawCanvas(region);

            var footer = new Rect(0, h - FooterHeight, w, FooterHeight);
            EditorGUI.DrawRect(footer, PanelColor(0.02f));
            var color = GUI.color;
            GUI.color = statusError ? new Color(1f, .45f, .35f) : color;
            GUI.Label(new Rect(12, h - FooterHeight, w - 24, FooterHeight), status, footerStyle);
            GUI.color = color;
        }

        static Color PanelColor(float shade)
        {
            bool pro = EditorGUIUtility.isProSkin;
            return pro ? new Color(shade + .12f, shade + .12f, shade + .12f) : new Color(.84f - shade, .84f - shade, .83f - shade);
        }

        static Color Accent() => new Color(1f, .46f, 0f, 1f);

        void LeftPanel(Rect area)
        {
            EditorGUI.DrawRect(area, PanelColor(0.06f));
            GUILayout.BeginArea(new Rect(area.x + 8, area.y + 8, area.width - 16, area.height - 16));
            leftScroll = EditorGUILayout.BeginScrollView(leftScroll);

            EditorGUILayout.LabelField("地图  MAPS", EditorStyles.boldLabel);
            if (entries.Count == 0) EditorGUILayout.LabelField("暂无已保存地图", EditorStyles.miniLabel);
            foreach (var entry in entries)
            {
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

            EditorGUILayout.Space(10);
            EditorGUILayout.LabelField("物件  OBJECTS", EditorStyles.boldLabel);
            var selectPrev = GUI.backgroundColor;
            if (tool == Tool.Select) GUI.backgroundColor = Accent();
            if (GUILayout.Button("选择 / 拖动", GUILayout.Height(26)))
            {
                tool = Tool.Select;
                Repaint();
            }
            GUI.backgroundColor = selectPrev;
            EditorGUILayout.Space(4);
            for (int i = 0; i < MapLibrary.Kinds.Length; i += 2)
            {
                GUILayout.BeginHorizontal();
                for (int j = i; j < i + 2 && j < MapLibrary.Kinds.Length; j++)
                {
                    string kind = MapLibrary.Kinds[j];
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
            EditorGUILayout.HelpBox("选物件后点击画布放置（按住 Shift 可连续放置）。拖动移动，R 旋转 15°，Delete 删除。角度 0° 面向下方出生点，顺时针为正。", MessageType.None);

            EditorGUILayout.EndScrollView();
            GUILayout.EndArea();
        }

        void RightPanel(Rect area)
        {
            EditorGUI.DrawRect(area, PanelColor(0.06f));
            GUILayout.BeginArea(new Rect(area.x + 8, area.y + 8, area.width - 16, area.height - 16));
            rightScroll = EditorGUILayout.BeginScrollView(rightScroll);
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
                EditorGUILayout.LabelField("物件数", (doc.sites?.Length ?? 0).ToString());
                EditorGUILayout.LabelField("文件", sourceId == "" ? "（尚未保存）" : sourceId + ".json", EditorStyles.miniLabel);
                if (selected >= 0 && selected < doc.sites.Length)
                {
                    var site = doc.sites[selected];
                    EditorGUILayout.Space(8);
                    EditorGUILayout.LabelField("选中物件 #" + (selected + 1), EditorStyles.boldLabel);
                    int kindIndex = Array.IndexOf(MapLibrary.Kinds, site.kind);
                    int nextKind = EditorGUILayout.Popup("类型", Mathf.Max(0, kindIndex), KindLabels);
                    if (nextKind != kindIndex && nextKind >= 0)
                    {
                        site.kind = MapLibrary.Kinds[nextKind];
                        site.role = MapLibrary.NormalizeRole(site.kind, site.role ?? "");
                        MarkDirty();
                    }
                    EditorGUI.BeginChangeCheck();
                    float x = EditorGUILayout.FloatField("X（左右）", site.x);
                    float z = EditorGUILayout.FloatField("Z（上下）", site.z);
                    float angle = EditorGUILayout.FloatField("角度 °", site.angle);
                    if (EditorGUI.EndChangeCheck())
                    {
                        if (!float.IsNaN(x) && !float.IsInfinity(x)) site.x = Mathf.Clamp(x, MapLibrary.MinX, MapLibrary.MaxX);
                        if (!float.IsNaN(z) && !float.IsInfinity(z)) site.z = Mathf.Clamp(z, MapLibrary.MinZ, MapLibrary.MaxZ);
                        if (!float.IsNaN(angle) && !float.IsInfinity(angle)) site.angle = angle;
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
            EditorGUILayout.EndScrollView();
            GUILayout.EndArea();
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
                if (GUILayout.Button("删除地图文件…", GUILayout.Height(24))) DeleteFile();
            }
            GUILayout.EndArea();
        }

        Vector2 MapToCanvas(float x, float z) =>
            new Vector2(canvas.x + (x - MapLibrary.MinX) * scale, canvas.y + (z - MapLibrary.MinZ) * scale);

        Vector2 CanvasToMap(Vector2 point) =>
            new Vector2(MapLibrary.MinX + (point.x - canvas.x) / scale, MapLibrary.MinZ + (point.y - canvas.y) / scale);

        // Drags settle on half-metre steps; numeric fields keep exact values.
        static float Snap(float value) => Mathf.Round(value * 2f) * .5f;

        Rect SiteRect(MapSite site, out string label, out Vector3 size)
        {
            MapLibrary.Describe(site.kind, out label, out _, out size);
            Vector2 center = MapToCanvas(site.x, site.z);
            float w = Mathf.Max(7f, size.x * scale), h = Mathf.Max(7f, size.z * scale);
            return new Rect(center.x - w * .5f, center.y - h * .5f, w, h);
        }

        int HitTest(Vector2 point)
        {
            if (doc == null) return -1;
            for (int i = doc.sites.Length - 1; i >= 0; i--)
            {
                var rect = SiteRect(doc.sites[i], out _, out _);
                rect.xMin -= 2f; rect.xMax += 2f; rect.yMin -= 2f; rect.yMax += 2f;
                if (rect.Contains(point)) return i;
            }
            return -1;
        }

        static Color SiteFill(string kind)
        {
            switch (kind)
            {
                case "house": case "wall": case "tower": return new Color(.47f, .45f, .42f);
                case "soldier": return new Color(.82f, .30f, .22f);
                case "tank": return new Color(.70f, .20f, .14f);
                case "plane": return new Color(.24f, .47f, .72f);
                case "drum": return new Color(.86f, .48f, .12f);
                case "paper": return new Color(.96f, .93f, .84f);
                case "palm": return new Color(.22f, .50f, .30f);
                case "gate": case "wire": return new Color(.50f, .50f, .52f);
                default: return new Color(.62f, .47f, .30f);
            }
        }

        void DrawCanvas(Rect region)
        {
            bool pro = EditorGUIUtility.isProSkin;
            EditorGUI.DrawRect(region, PanelColor(0.10f));
            float mapW = MapLibrary.MaxX - MapLibrary.MinX, mapH = MapLibrary.MaxZ - MapLibrary.MinZ;
            scale = Mathf.Clamp(Mathf.Min((region.width - 12f) / mapW, (region.height - 12f) / mapH), 1.5f, 7f);
            canvas = new Rect(region.x + (region.width - mapW * scale) * .5f, region.y + (region.height - mapH * scale) * .5f,
                mapW * scale, mapH * scale);

            var ground = pro ? new Color(.20f, .19f, .17f) : new Color(.91f, .88f, .82f);
            EditorGUI.DrawRect(canvas, ground);
            var grid = pro ? new Color(1f, 1f, 1f, .07f) : new Color(0f, 0f, 0f, .08f);
            for (float x = Mathf.Ceil(MapLibrary.MinX / GridStep) * GridStep; x < MapLibrary.MaxX; x += GridStep)
            {
                float px = MapToCanvas(x, MapLibrary.MinZ).x;
                EditorGUI.DrawRect(new Rect(px, canvas.y, 1f, canvas.height), grid);
            }
            for (float z = Mathf.Ceil(MapLibrary.MinZ / GridStep) * GridStep; z < MapLibrary.MaxZ; z += GridStep)
            {
                float py = MapToCanvas(MapLibrary.MinX, z).y;
                EditorGUI.DrawRect(new Rect(canvas.x, py, canvas.width, 1f), grid);
            }
            var axis = pro ? new Color(1f, 1f, 1f, .22f) : new Color(0f, 0f, 0f, .22f);
            EditorGUI.DrawRect(new Rect(MapToCanvas(0, MapLibrary.MinZ).x, canvas.y, 1f, canvas.height), axis);
            EditorGUI.DrawRect(new Rect(canvas.x, MapToCanvas(MapLibrary.MinX, 0).y, canvas.width, 1f), axis);

            var edge = pro ? new Color(1f, 1f, 1f, .28f) : new Color(0f, 0f, 0f, .35f);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.y - 1, canvas.width + 2, 1), edge);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.yMax, canvas.width + 2, 1), edge);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.y - 1, 1, canvas.height + 2), edge);
            EditorGUI.DrawRect(new Rect(canvas.xMax, canvas.y - 1, 1, canvas.height + 2), edge);

            siteStyle.normal.textColor = pro ? new Color(.92f, .92f, .90f) : new Color(.12f, .12f, .10f);
            Vector2 spawn = MapToCanvas(0, 0);
            EditorGUI.DrawRect(new Rect(spawn.x - 6, spawn.y - 6, 12, 12), Accent());
            EditorGUI.DrawRect(new Rect(spawn.x - 4, spawn.y - 4, 8, 8), new Color(.10f, .10f, .10f));
            GUI.Label(new Rect(spawn.x - 60, spawn.y + 8, 120, 14), "我方出生点 (0, 0)", siteStyle);

            if (doc != null)
            {
                var outline = pro ? new Color(0f, 0f, 0f, .45f) : new Color(1f, 1f, 1f, .35f);
                for (int i = 0; i < doc.sites.Length; i++)
                {
                    var site = doc.sites[i];
                    var rect = SiteRect(site, out string label, out _);
                    EditorGUI.DrawRect(rect, SiteFill(site.kind));
                    EditorGUI.DrawRect(new Rect(rect.x, rect.y, rect.width, 1), outline);
                    EditorGUI.DrawRect(new Rect(rect.x, rect.yMax - 1, rect.width, 1), outline);
                    EditorGUI.DrawRect(new Rect(rect.x, rect.y, 1, rect.height), outline);
                    EditorGUI.DrawRect(new Rect(rect.xMax - 1, rect.y, 1, rect.height), outline);
                    float rad = site.angle * Mathf.Deg2Rad;
                    var dir = new Vector2(Mathf.Sin(rad), Mathf.Cos(rad));
                    var center = new Vector2(rect.center.x, rect.center.y);
                    float length = Mathf.Max(rect.width, rect.height) * .5f + Mathf.Max(7f, scale * 1.4f);
                    for (int k = 0; k < 3; k++)
                    {
                        Vector2 marker = center + dir * (length * (.62f + k * .19f));
                        EditorGUI.DrawRect(new Rect(marker.x - 1.5f, marker.y - 1.5f, 3, 3), Accent());
                    }
                    if (i == selected)
                    {
                        var frame = new Rect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8);
                        EditorGUI.DrawRect(new Rect(frame.x, frame.y, frame.width, 2), Accent());
                        EditorGUI.DrawRect(new Rect(frame.x, frame.yMax - 2, frame.width, 2), Accent());
                        EditorGUI.DrawRect(new Rect(frame.x, frame.y, 2, frame.height), Accent());
                        EditorGUI.DrawRect(new Rect(frame.xMax - 2, frame.y, 2, frame.height), Accent());
                    }
                    if (i == selected || rect.width >= 20f)
                        GUI.Label(new Rect(rect.center.x - 45, rect.yMax + 1, 90, 14), label, siteStyle);
                }
            }

            string tip = tool == Tool.Place
                ? "放置模式：" + KindLabels[Mathf.Max(0, Array.IndexOf(MapLibrary.Kinds, placeKind))] + "   ·   点击画布放下，Shift 连续放置，Esc 取消"
                : "选择模式：点击物件后拖动   ·   R 旋转 15°   ·   Delete 删除";
            GUI.Label(new Rect(region.x, region.y - 4, region.width, 16), tip, footerStyle);
            CanvasEvents();
        }

        void CanvasEvents()
        {
            var e = Event.current;
            if (e == null || doc == null) return;
            if (e.type == EventType.MouseDown && e.button == 0 && canvas.Contains(e.mousePosition))
            {
                if (tool == Tool.Place)
                {
                    Vector2 point = CanvasToMap(e.mousePosition);
                    AddSite(placeKind, point.x, point.y, PlaceAngle, placeRole);
                    if (!e.shift) tool = Tool.Select;
                    e.Use();
                    Repaint();
                    return;
                }
                selected = HitTest(e.mousePosition);
                if (selected >= 0)
                {
                    Vector2 point = CanvasToMap(e.mousePosition);
                    dragOffset = new Vector2(doc.sites[selected].x - point.x, doc.sites[selected].z - point.y);
                    dragging = true;
                }
                e.Use();
                Repaint();
                return;
            }
            if (e.type == EventType.MouseDrag && dragging && selected >= 0 && selected < doc.sites.Length)
            {
                Vector2 point = CanvasToMap(e.mousePosition) + dragOffset;
                var site = doc.sites[selected];
                site.x = Mathf.Clamp(Snap(point.x), MapLibrary.MinX, MapLibrary.MaxX);
                site.z = Mathf.Clamp(Snap(point.y), MapLibrary.MinZ, MapLibrary.MaxZ);
                MarkDirty();
                e.Use();
                return;
            }
            if (e.type == EventType.MouseUp && dragging)
            {
                dragging = false;
                e.Use();
                return;
            }
            if (e.type != EventType.KeyDown || EditorGUIUtility.editingTextField) return;
            if (e.keyCode == KeyCode.Escape)
            {
                if (tool == Tool.Place) tool = Tool.Select;
                else selected = -1;
                e.Use();
                Repaint();
            }
            else if (selected >= 0 && selected < doc.sites.Length)
            {
                if (e.keyCode == KeyCode.Delete || e.keyCode == KeyCode.Backspace)
                {
                    DeleteSelected();
                    e.Use();
                }
                else if (e.keyCode == KeyCode.R)
                {
                    doc.sites[selected].angle += e.shift ? -RotateStep : RotateStep;
                    MarkDirty();
                    e.Use();
                }
            }
        }

        void PickKind(string kind)
        {
            placeKind = kind;
            if (kind == "soldier")
            {
                if (Array.IndexOf(SoldierRoles, placeRole) < 0) placeRole = "rifle";
            }
            else placeRole = MapLibrary.NormalizeRole(kind, "");
            tool = Tool.Place;
            selected = -1;
            dragging = false;
            int index = Array.IndexOf(MapLibrary.Kinds, kind);
            SetStatus("放置模式：" + KindLabels[Mathf.Max(0, index)] + "（" + kind + "）。点击画布放下，按住 Shift 可连续放置。", false);
        }

        void AddSite(string kind, float x, float z, float angle, string role)
        {
            if (doc == null) return;
            var site = new MapSite {
                kind = kind,
                x = Mathf.Clamp(Snap(x), MapLibrary.MinX, MapLibrary.MaxX),
                z = Mathf.Clamp(Snap(z), MapLibrary.MinZ, MapLibrary.MaxZ),
                angle = angle,
                role = MapLibrary.NormalizeRole(kind, role ?? "")
            };
            var next = new MapSite[doc.sites.Length + 1];
            Array.Copy(doc.sites, next, doc.sites.Length);
            next[doc.sites.Length] = site;
            doc.sites = next;
            selected = doc.sites.Length - 1;
            MarkDirty();
            SetStatus("已放置 " + KindLabels[Mathf.Max(0, Array.IndexOf(MapLibrary.Kinds, kind))] + "，记得保存。", false);
        }

        void DuplicateSelected()
        {
            if (doc == null || selected < 0 || selected >= doc.sites.Length) return;
            var source = doc.sites[selected];
            var copy = new MapSite {
                kind = source.kind,
                x = Mathf.Clamp(source.x + 1f, MapLibrary.MinX, MapLibrary.MaxX),
                z = Mathf.Clamp(source.z + 1f, MapLibrary.MinZ, MapLibrary.MaxZ),
                angle = source.angle,
                role = MapLibrary.NormalizeRole(source.kind, source.role ?? "")
            };
            var next = new MapSite[doc.sites.Length + 1];
            Array.Copy(doc.sites, next, doc.sites.Length);
            next[doc.sites.Length] = copy;
            doc.sites = next;
            selected = doc.sites.Length - 1;
            MarkDirty();
            SetStatus("已复制选中物件。", false);
        }

        void DeleteSelected()
        {
            if (doc == null || selected < 0 || selected >= doc.sites.Length) return;
            var next = new MapSite[doc.sites.Length - 1];
            for (int i = 0, j = 0; i < doc.sites.Length; i++)
                if (i != selected) next[j++] = doc.sites[i];
            doc.sites = next;
            selected = Mathf.Min(selected, next.Length - 1);
            dragging = false;
            MarkDirty();
            SetStatus("已删除物件。", false);
        }

        void OpenEntry(FileEntry entry)
        {
            try
            {
                var parsed = MapLibrary.Parse(File.ReadAllText(entry.path));
                doc = parsed;
                sourceId = Path.GetFileNameWithoutExtension(entry.path);
                selected = -1;
                dragging = false;
                dirty = false;
                tool = Tool.Select;
                SetStatus("已打开 " + entry.path + "。", false);
            }
            catch (Exception error)
            {
                SetStatus("无法打开地图：" + error.Message, true);
            }
        }

        void Reload()
        {
            if (sourceId == "")
            {
                SetStatus("当前地图尚未保存，没有可重新载入的文件。", false);
                return;
            }
            RefreshFiles();
            var entry = entries.Find(item => item.id == sourceId);
            if (entry != null && entry.valid) OpenEntry(entry);
            else SetStatus("找不到可载入的地图文件：" + sourceId + ".json", true);
        }

        string SuggestId()
        {
            for (int n = 1; n < 100; n++)
            {
                string candidate = "map-" + n.ToString("00");
                if (File.Exists(MapFolder + "/" + candidate + ".json")) continue;
                if (doc != null && doc.id == candidate) continue;
                if (entries.Exists(item => item.id == candidate)) continue;
                return candidate;
            }
            return "map-new";
        }

        void CreateNew()
        {
            string id = (newId ?? "").Trim();
            string name = (newName ?? "").Trim();
            if (!MapLibrary.IsValidId(id))
            {
                SetStatus("ID 只能使用小写字母、数字、- 和 _，且以字母或数字开头（最长 32 位）。", true);
                return;
            }
            if (name == "")
            {
                SetStatus("地图名称不能为空。", true);
                return;
            }
            if (entries.Exists(item => item.id == id) || File.Exists(MapFolder + "/" + id + ".json"))
            {
                SetStatus("已存在 ID 为 " + id + " 的地图文件，请换一个 ID 或直接打开。", true);
                return;
            }
            if (doc != null && doc.id == id)
            {
                SetStatus("当前正在编辑 " + id + "，请换一个 ID。", true);
                return;
            }
            doc = MapLibrary.NewDocument(id, name);
            sourceId = "";
            selected = -1;
            dragging = false;
            dirty = true;
            tool = Tool.Select;
            RefreshFiles();
            newId = SuggestId();
            SetStatus("已新建空地图 " + id + "，摆放物件后保存。", false);
        }

        bool Save()
        {
            if (doc == null) return false;
            doc.name = (doc.name ?? "").Trim();
            doc.sites = doc.sites ?? new MapSite[0];
            try { MapLibrary.Validate(doc); }
            catch (Exception error)
            {
                SetStatus("无法保存：" + error.Message, true);
                return false;
            }
            string target = MapFolder + "/" + doc.id + ".json";
            try
            {
                Directory.CreateDirectory(MapFolder);
                string json = MapLibrary.Serialize(doc);
                File.WriteAllText(target, json + "\n", new UTF8Encoding(false));
                if (sourceId != "" && sourceId != doc.id)
                {
                    string old = MapFolder + "/" + sourceId + ".json";
                    if (File.Exists(old))
                    {
                        AssetDatabase.DeleteAsset(old);
                        if (File.Exists(old)) File.Delete(old);
                    }
                }
                sourceId = doc.id;
                dirty = false;
                AssetDatabase.ImportAsset(target, ImportAssetOptions.ForceUpdate);
                AssetDatabase.Refresh();
                RefreshFiles();
                SetStatus("已保存 " + target + "，重启游戏或再次试玩即可载入。", false);
                return true;
            }
            catch (Exception error)
            {
                SetStatus("保存失败：" + error.Message, true);
                return false;
            }
        }

        void SaveAndPlay()
        {
            if (!Save()) return;
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            if (EditorSceneManager.GetActiveScene().path != ProjectSetup.Scene)
                EditorSceneManager.OpenScene(ProjectSetup.Scene);
            PlayerPrefs.SetString("lt.launchMap", doc.id);
            PlayerPrefs.Save();
            SetStatus("正在进入 Play 模式：" + doc.name + "（" + doc.id + "）", false);
            EditorApplication.isPlaying = true;
        }

        void DeleteFile()
        {
            if (doc == null || sourceId == "")
            {
                SetStatus("当前地图尚未保存，没有可删除的文件。", false);
                return;
            }
            string path = MapFolder + "/" + sourceId + ".json";
            if (!File.Exists(path))
            {
                SetStatus("找不到地图文件：" + path, true);
                return;
            }
            if (!EditorUtility.DisplayDialog("删除地图", "确定删除 " + sourceId + ".json？对应的 .meta 也会一起删除。", "删除", "取消")) return;
            AssetDatabase.DeleteAsset(path);
            if (File.Exists(path)) File.Delete(path);
            AssetDatabase.Refresh();
            doc = null;
            sourceId = "";
            selected = -1;
            dragging = false;
            dirty = false;
            tool = Tool.Select;
            RefreshFiles();
            SetStatus("已删除地图文件 " + path + "。", false);
        }
    }
}
