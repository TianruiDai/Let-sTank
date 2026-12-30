using UnityEditor;
using UnityEngine;

namespace LetsTank.Editor
{
    public sealed partial class MapWorkbench
    {
        Vector2 MapToCanvas(float x, float z) =>
            new Vector2(canvas.x + (x - MapRules.MinX) * scale, canvas.y + (z - MapRules.MinZ) * scale);

        Vector2 CanvasToMap(Vector2 point) =>
            new Vector2(MapRules.MinX + (point.x - canvas.x) / scale, MapRules.MinZ + (point.y - canvas.y) / scale);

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
                Vector2 d = point - rect.center;
                float angle = doc.sites[i].angle * Mathf.Deg2Rad;
                Vector2 local = new Vector2(d.x * Mathf.Cos(angle) - d.y * Mathf.Sin(angle),
                    d.x * Mathf.Sin(angle) + d.y * Mathf.Cos(angle));
                if (rect.Contains(rect.center + local)) return i;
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
            GUI.Label(new Rect(region.x, region.y, region.width, 22), ToolTip, footerStyle);
            region.yMin += 24;
            bool pro = EditorGUIUtility.isProSkin;
            EditorGUI.DrawRect(region, PanelColor(0.10f));
            float mapW = MapRules.MaxX - MapRules.MinX, mapH = MapRules.MaxZ - MapRules.MinZ;
            scale = Mathf.Clamp(Mathf.Min((region.width - 12f) / mapW, (region.height - 12f) / mapH), 1.5f, 7f);
            canvas = new Rect(region.x + (region.width - mapW * scale) * .5f, region.y + (region.height - mapH * scale) * .5f,
                mapW * scale, mapH * scale);

            CanvasEvents();
            if (Event.current.type != EventType.Repaint) return;
            var ground = pro ? new Color(.20f, .19f, .17f) : new Color(.91f, .88f, .82f);
            EditorGUI.DrawRect(canvas, ground);
            if (doc != null && doc.heightsDm != null && doc.heightsDm.Length > 0)
            {
                const float step = MapSurface.Step;
                for (float z = MapRules.MinZ; z < MapRules.MaxZ; z += step)
                    for (float x = MapRules.MinX; x < MapRules.MaxX; x += step)
                    {
                        float h = MapSurface.Height(doc, x + step / 2, z + step / 2);
                        if (Mathf.Abs(h) < .01f) continue;
                        var tint = h > 0 ? new Color(.93f, .68f, .32f) : new Color(.24f, .54f, .74f);
                        tint.a = Mathf.Clamp01(.15f * Mathf.Abs(h));
                        EditorGUI.DrawRect(new Rect(MapToCanvas(x,z), Vector2.one * (step * scale + .4f)), tint);
                    }
            }
            var grid = pro ? new Color(1f, 1f, 1f, .07f) : new Color(0f, 0f, 0f, .08f);
            for (float x = Mathf.Ceil(MapRules.MinX / GridStep) * GridStep; x < MapRules.MaxX; x += GridStep)
            {
                float px = MapToCanvas(x, MapRules.MinZ).x;
                EditorGUI.DrawRect(new Rect(px, canvas.y, 1f, canvas.height), grid);
            }
            for (float z = Mathf.Ceil(MapRules.MinZ / GridStep) * GridStep; z < MapRules.MaxZ; z += GridStep)
            {
                float py = MapToCanvas(MapRules.MinX, z).y;
                EditorGUI.DrawRect(new Rect(canvas.x, py, canvas.width, 1f), grid);
            }
            var axis = pro ? new Color(1f, 1f, 1f, .22f) : new Color(0f, 0f, 0f, .22f);
            EditorGUI.DrawRect(new Rect(MapToCanvas(0, MapRules.MinZ).x, canvas.y, 1f, canvas.height), axis);
            EditorGUI.DrawRect(new Rect(canvas.x, MapToCanvas(MapRules.MinX, 0).y, canvas.width, 1f), axis);

            var edge = pro ? new Color(1f, 1f, 1f, .28f) : new Color(0f, 0f, 0f, .35f);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.y - 1, canvas.width + 2, 1), edge);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.yMax, canvas.width + 2, 1), edge);
            EditorGUI.DrawRect(new Rect(canvas.x - 1, canvas.y - 1, 1, canvas.height + 2), edge);
            EditorGUI.DrawRect(new Rect(canvas.xMax, canvas.y - 1, 1, canvas.height + 2), edge);

            siteStyle.normal.textColor = pro ? new Color(.92f, .92f, .90f) : new Color(.12f, .12f, .10f);
            if (doc == null)
            {
                GUI.Label(canvas, "打开地图或新建空地图", EditorStyles.centeredGreyMiniLabel);
                return;
            }
            Rect fullCanvas = canvas;
            GUI.BeginGroup(fullCanvas);
            canvas.position = Vector2.zero;
            using (new Handles.DrawingScope(Color.white))
            {
                for (int i = 0; i < RoadCount; ++i)
                {
                    var road = doc.roads[i];
                    var path = new Vector3[road.points.Length];
                    for (int j = 0; j < path.Length; ++j)
                        path[j] = MapToCanvas(road.points[j].x, road.points[j].z);
                    Handles.color = RoadColor;
                    Handles.DrawAAPolyLine(road.width * scale, path);
                    Handles.color = Color.white;
                    Handles.DrawAAPolyLine(1f, path);
                }
                Vector2 spawn = MapToCanvas(doc.spawnX, doc.spawnZ);
                Handles.color = Accent();
                Handles.DrawSolidDisc(spawn, Vector3.forward, 5f);
                float yaw = doc.spawnYaw * Mathf.Deg2Rad;
                Handles.DrawLine(spawn, spawn + new Vector2(Mathf.Sin(yaw), -Mathf.Cos(yaw)) * 15, 2f);
                GUI.Label(new Rect(spawn.x - 40, spawn.y + 6, 80, 16), "出生点", siteStyle);
                if (doc.goalRadius > 0)
                {
                    Vector2 goal = MapToCanvas(doc.goalX, doc.goalZ);
                    Handles.color = GoalColor;
                    Handles.DrawWireDisc(goal, Vector3.forward, doc.goalRadius * scale, 2);
                    GUI.Label(new Rect(goal.x - 35, goal.y - 7, 70, 16), "终点", siteStyle);
                }
                var outline = pro ? new Color(0f, 0f, 0f, .45f) : new Color(1f, 1f, 1f, .35f);
                for (int i = 0; i < doc.sites.Length; i++)
                {
                    var site = doc.sites[i];
                    var rect = SiteRect(site, out string label, out _);
                    Matrix4x4 original = GUI.matrix;
                    GUIUtility.RotateAroundPivot(-site.angle, rect.center);
                    EditorGUI.DrawRect(rect, SiteFill(site.kind));
                    EditorGUI.DrawRect(new Rect(rect.x, rect.y, rect.width, 1), outline);
                    EditorGUI.DrawRect(new Rect(rect.x, rect.yMax - 1, rect.width, 1), outline);
                    EditorGUI.DrawRect(new Rect(rect.x, rect.y, 1, rect.height), outline);
                    EditorGUI.DrawRect(new Rect(rect.xMax - 1, rect.y, 1, rect.height), outline);
                    var dir = Vector2.up;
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
                    GUI.matrix = original;
                    if (i == selected || rect.width >= 20f)
                        GUI.Label(new Rect(rect.center.x - 45, rect.yMax + 1, 90, 14), label, siteStyle);
                }
            }

            DrawCursor(Event.current.mousePosition);
            canvas = fullCanvas;
            GUI.EndGroup();
        }

        void DrawCursor(Vector2 mouse)
        {
            if (!canvas.Contains(mouse)) return;
            var p = SnapPoint(CanvasToMap(mouse));
            Vector2 q = MapToCanvas(p.x, p.y);
            using (new Handles.DrawingScope(Accent()))
            {
                if (tool == Tool.Brush)
                    Handles.DrawWireDisc(mouse, Vector3.forward, radius * scale, 2);
                else if (tool == Tool.Road && (firstPoint || drawingRoad >= 0))
                    Handles.DrawAAPolyLine(2, MapToCanvas(start.x, start.y), q);
                else if (tool == Tool.Place && MapLibrary.Describe(placeKind, out _, out _, out var size))
                {
                    var m = GUI.matrix;
                    GUIUtility.RotateAroundPivot(-placeAngle, q);
                    EditorGUI.DrawRect(new Rect(q.x - size.x * scale / 2, q.y - size.z * scale / 2,
                        size.x * scale, size.z * scale), new Color(1, .5f, .06f, .7f));
                    GUI.matrix = m;
                }
                else if (tool != Tool.Select) Handles.DrawWireDisc(q, Vector3.forward, tool == Tool.Goal ? goalSize * scale : 5f, 2);
            }
        }

        void CanvasEvents()
        {
            if (doc == null) return;
            Event e = Event.current;
            int control = GUIUtility.GetControlID("LetsTank.MapCanvas".GetHashCode(), FocusType.Passive);
            if (e.type == EventType.MouseMove) Repaint();
            var p = CanvasToMap(e.mousePosition);
            if (HandleDrag(e, control, p, canvas.Contains(e.mousePosition))) return;
            if (e.type != EventType.MouseDown || e.button != 0 || !canvas.Contains(e.mousePosition)) return;
            PointerDown(p, tool == Tool.Select ? HitTest(e.mousePosition) : -1, control, e.shift);
            e.Use();
        }
    }
}
