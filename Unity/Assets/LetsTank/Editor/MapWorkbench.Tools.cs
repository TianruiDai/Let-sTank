using System;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Editor
{
    public sealed partial class MapWorkbench
    {
        static readonly string[] Brushes = { "raise", "lower", "smooth", "level" };
        static readonly string[] BrushNames = { "抬升", "降低", "平滑", "整平" };
        int brush;
        float radius = 10f, strength = .5f, level, roadWidth = 6f, goalSize = 5f;
        bool firstPoint;
        Vector2 start, lastStamp;
        int drawingRoad = -1;
        int dragControl;
        int RoadCount => doc?.roads?.Length ?? 0;
        string ToolTip
        {
            get
            {
                switch (tool)
                {
                    case Tool.Brush: return BrushNames[brush] + " · 按住左键涂抹，Shift 临时平滑";
                    case Tool.Road: return "逐点画路 · Enter 完成，Esc 结束，撤销可移除最后一段";
                    case Tool.Spawn: return "点击地面设置我方坦克出生点";
                    case Tool.Goal: return "点击地面设置终点";
                    case Tool.Place: return "左键放置 · Shift 连放，R 旋转，Esc 取消";
                    default: return "选择 / 拖动 · R 旋转，Delete 删除";
                }
            }
        }

        void StopDrag()
        {
            if (dragControl != 0 && GUIUtility.hotControl == dragControl) GUIUtility.hotControl = 0;
            dragControl = 0;
            dragging = grouped = false;
        }

        void ResetSelection()
        {
            selected = -1;
            goalSize = doc != null && doc.goalRadius > 0 ? doc.goalRadius : 5f;
            ChangeTool(Tool.Select);
        }

        void ChangeTool(Tool next)
        {
            StopDrag();
            firstPoint = false;
            drawingRoad = -1;
            tool = next;
            if (tool != Tool.Select) selected = -1;
            SetStatus(ToolTip, false);
            RepaintViews();
        }

        void ToolButton(string text, Tool next)
        {
            Color old = GUI.backgroundColor;
            if (tool == next) GUI.backgroundColor = Accent();
            if (GUILayout.Button(text, GUILayout.Height(24)))
                ChangeTool(tool == next ? Tool.Select : next);
            GUI.backgroundColor = old;
        }

        void LevelTools()
        {
            EditorGUILayout.Space(6);
            EditorGUILayout.LabelField("地形与路线", EditorStyles.boldLabel);
            GUILayout.BeginHorizontal();
            ToolButton("地形", Tool.Brush);
            ToolButton(tool == Tool.Road ? "完成" : "画路", Tool.Road);
            GUILayout.EndHorizontal();
            if (tool == Tool.Brush)
            {
                brush = GUILayout.Toolbar(brush, BrushNames);
                radius = EditorGUILayout.Slider("半径 m", radius, 4, 32);
                strength = EditorGUILayout.Slider("力度", strength, .1f, 2);
                if (brush == 3) level = EditorGUILayout.Slider("目标高 m", level, -4, 8);
            }
            if (tool == Tool.Road)
            {
                using (new EditorGUI.DisabledScope(drawingRoad >= 0))
                    roadWidth = EditorGUILayout.Slider("路宽 m", roadWidth, 1, 16);
                EditorGUILayout.HelpBox(firstPoint ? "已定起点，再点地面生成第一段。" : "至少两点成路，点完成结束当前道路。", MessageType.None);
            }
            if (RoadCount > 0)
            {
                EditorGUILayout.BeginHorizontal();
                EditorGUILayout.LabelField("道路 " + RoadCount, GUILayout.Width(62));
                if (GUILayout.Button("移除末条"))
                {
                    Array.Resize(ref doc.roads, RoadCount - 1);
                    ChangeTool(Tool.Select);
                    MarkDirty();
                }
                EditorGUILayout.EndHorizontal();
            }
            GUILayout.BeginHorizontal();
            ToolButton("出生点", Tool.Spawn);
            ToolButton("终点", Tool.Goal);
            GUILayout.EndHorizontal();
            if (tool == Tool.Spawn)
            {
                EditorGUI.BeginChangeCheck();
                float heading = EditorGUILayout.Slider("朝向 °", doc.spawnYaw, -180, 180);
                if (EditorGUI.EndChangeCheck()) { doc.spawnYaw = heading; MarkDirty(); }
                EditorGUILayout.HelpBox("出生朝向 0° 向上，90° 向右。", MessageType.None);
            }
            if (tool == Tool.Goal || doc.goalRadius > 0)
            {
                EditorGUI.BeginChangeCheck();
                goalSize = EditorGUILayout.Slider("终点半径", goalSize, 1, 20);
                if (EditorGUI.EndChangeCheck() && doc.goalRadius > 0)
                {
                    doc.goalRadius = goalSize;
                    MarkDirty();
                }
                if (doc.goalRadius > 0 && GUILayout.Button("移除终点"))
                {
                    doc.goalRadius = 0;
                    MarkDirty();
                }
            }
        }

        internal void RoadPoint(Vector2 p)
        {
            if (drawingRoad < 0 && !firstPoint)
            {
                if (RoadCount >= 32) { SetStatus("最多 32 条道路。", true); return; }
                start = p;
                firstPoint = true;
                SetStatus("再点一处创建第一段道路。", false);
                return;
            }
            if ((start - p).sqrMagnitude < .25f) { SetStatus("相邻端点间距至少 0.5 米。", true); return; }
            if (firstPoint)
            {
                drawingRoad = RoadCount;
                Array.Resize(ref doc.roads, drawingRoad + 1);
                doc.roads[drawingRoad] = new MapRoad {width = roadWidth, points = new[] {new MapPoint(start.x, start.y)}};
                firstPoint = false;
            }
            MapRoad road = doc.roads[drawingRoad];
            if (road.points.Length >= 64) { SetStatus("每条路最多 64 个点，请先完成。", true); return; }
            int last = road.points.Length;
            Array.Resize(ref road.points, last + 1);
            road.points[last] = new MapPoint(p.x, p.y);
            start = p;
            MarkDirty();
            SetStatus("道路已接入 " + road.points.Length + " 个点，按 Enter 完成。", false);
        }

        float Snap(float value) => snap ? Mathf.Round(value * 2f) * .5f : value;
        Vector2 SnapPoint(Vector2 p) => new Vector2(
            Mathf.Clamp(Snap(p.x), MapRules.MinX, MapRules.MaxX),
            Mathf.Clamp(Snap(p.y), MapRules.MinZ, MapRules.MaxZ));

        internal void Stamp(Vector2 p, bool smooth)
        {
            lastStamp = p;
            if (MapSurface.Brush(doc, smooth ? "smooth" : Brushes[brush], p.x, p.y, radius, strength, level)) MarkDirty();
        }

        // The two viewports differ only in how they find the ground and the candidate site.
        void PointerDown(Vector2 p, int hit, int control, bool shift)
        {
            GUI.FocusControl(null);
            StopDrag();
            Vector2 q = SnapPoint(p);
            switch (tool)
            {
                case Tool.Place:
                    AddSite(placeKind, q.x, q.y, placeAngle, placeRole);
                    if (!shift) tool = Tool.Select;
                    break;
                case Tool.Road: RoadPoint(q); break;
                case Tool.Spawn:
                    doc.spawnX = q.x;
                    doc.spawnZ = q.y;
                    MarkDirty();
                    break;
                case Tool.Goal:
                    doc.goalX = q.x;
                    doc.goalZ = q.y;
                    doc.goalRadius = goalSize;
                    MarkDirty();
                    break;
                case Tool.Brush:
                    dragging = true;
                    Stamp(p, shift);
                    break;
                case Tool.Select:
                    selected = hit;
                    if (selected >= 0)
                    {
                        var site = doc.sites[selected];
                        dragOffset = new Vector2(site.x, site.z) - p;
                        dragging = true;
                    }
                    break;
            }
            if (dragging)
            {
                dragControl = control;
                GUIUtility.hotControl = control;
            }
            RepaintViews();
        }

        bool HandleDrag(Event e, int control, Vector2 point, bool valid)
        {
            if (!dragging || dragControl != control) return false;
            if (e.rawType == EventType.MouseUp || e.type == EventType.Ignore || GUIUtility.hotControl != control)
            {
                StopDrag();
                if (e.type == EventType.MouseUp) e.Use();
                return true;
            }
            if (e.type != EventType.MouseDrag) return false;
            if (valid && tool == Tool.Brush)
            {
                if (Vector2.Distance(lastStamp, point) >= 1f) Stamp(point, e.shift);
            }
            else if (valid && selected >= 0 && selected < doc.sites.Length)
            {
                Vector2 q = SnapPoint(point + dragOffset);
                doc.sites[selected].x = q.x;
                doc.sites[selected].z = q.y;
                MarkDirty();
            }
            e.Use();
            return true;
        }

        void HandleShortcut(Event e)
        {
            if (doc == null || e.type != EventType.KeyDown || EditorGUIUtility.editingTextField || e.alt) return;
            if (e.control || e.command)
            {
                if (e.keyCode == KeyCode.S) Save();
                else if (e.keyCode == KeyCode.Z) StepHistory(e.shift);
                else if (e.keyCode == KeyCode.Y) StepHistory(true);
                else return;
            }
            else if (e.keyCode == KeyCode.Escape)
            {
                selected = -1;
                ChangeTool(Tool.Select);
            }
            else if (tool == Tool.Road && (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter))
                ChangeTool(Tool.Select);
            else if (tool == Tool.Place && e.keyCode == KeyCode.R) placeAngle += e.shift ? -RotateStep : RotateStep;
            else if (tool == Tool.Select && selected >= 0 && selected < doc.sites.Length)
            {
                if (e.keyCode == KeyCode.Delete || e.keyCode == KeyCode.Backspace) DeleteSelected();
                else if (e.keyCode == KeyCode.R)
                {
                    doc.sites[selected].angle += e.shift ? -RotateStep : RotateStep;
                    MarkDirty();
                }
                else return;
            }
            else return;
            e.Use();
            RepaintViews();
        }

        void PickKind(string kind)
        {
            placeKind = kind;
            if (kind == "soldier")
            {
                if (Array.IndexOf(SoldierRoles, placeRole) < 0) placeRole = "rifle";
            }
            else placeRole = MapRules.NormalizeRole(kind, "");
            placeAngle = 0;
            ChangeTool(Tool.Place);
            int index = Array.IndexOf(MapRules.Kinds, kind);
            SetStatus("放置模式：" + KindLabels[Mathf.Max(0, index)] + "（" + kind + "）。点击画布放下，按住 Shift 可连续放置。", false);
        }

        internal void AddSite(string kind, float x, float z, float angle, string role)
        {
            if (doc == null) return;
            if (doc.sites.Length >= MapRules.MaxSites) { SetStatus("最多 256 个物件。", true); return; }
            var site = new MapSite {
                kind = kind,
                x = Mathf.Clamp(Snap(x), MapRules.MinX, MapRules.MaxX),
                z = Mathf.Clamp(Snap(z), MapRules.MinZ, MapRules.MaxZ),
                angle = angle,
                role = MapRules.NormalizeRole(kind, role ?? "")
            };
            var next = new MapSite[doc.sites.Length + 1];
            Array.Copy(doc.sites, next, doc.sites.Length);
            next[doc.sites.Length] = site;
            doc.sites = next;
            selected = doc.sites.Length - 1;
            MarkDirty();
            SetStatus("已放置 " + KindLabels[Mathf.Max(0, Array.IndexOf(MapRules.Kinds, kind))] + "，记得保存。", false);
        }

        void DuplicateSelected()
        {
            if (doc == null || selected < 0 || selected >= doc.sites.Length) return;
            var source = doc.sites[selected];
            if (doc.sites.Length >= MapRules.MaxSites) { SetStatus("最多 256 个物件。", true); return; }
            var copy = new MapSite {
                kind = source.kind,
                x = Mathf.Clamp(source.x + 1f, MapRules.MinX, MapRules.MaxX),
                z = Mathf.Clamp(source.z + 1f, MapRules.MinZ, MapRules.MaxZ),
                angle = source.angle,
                role = MapRules.NormalizeRole(source.kind, source.role ?? "")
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
            StopDrag();
            MarkDirty();
            SetStatus("已删除物件。", false);
        }

    }
}
