using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace LetsTank.Editor
{
    public sealed partial class MapWorkbench
    {
        // Draw and pick proxies directly. Never add transient GameObjects or
        // colliders to the user's open scene, including during script reloads.
        static readonly Color GoalColor = new Color(.18f, .85f, .61f);
        static readonly Color RoadColor = new Color(.52f, .42f, .31f, .78f);
        readonly Vector3[] ring = new Vector3[49];

        void FrameScene()
        {
            var view = SceneView.lastActiveSceneView;
            if (!view) view = GetWindow<SceneView>();
            view.Show();
            view.Focus();
            view.in2DMode = false;
            Vector3 center = new Vector3(0, 0, 18);
            if (doc != null && selected >= 0 && selected < doc.sites.Length)
            {
                var s = doc.sites[selected];
                center = MapSurface.World(doc, s.x, s.z);
            }
            view.LookAt(center, Quaternion.Euler(47, -18, 0), selected >= 0 ? 12f : 85f, false);
            view.Repaint();
        }

        void OnSceneGUI(SceneView view)
        {
            if (!sceneEnabled || doc == null || EditorApplication.isPlayingOrWillChangePlaymode ||
                view != SceneView.lastActiveSceneView) return;
            var e = Event.current;
            int control = GUIUtility.GetControlID("LetsTank.MapScene".GetHashCode(), FocusType.Passive);
            if (e.type == EventType.Layout && !e.alt) HandleUtility.AddDefaultControl(control);
            if (e.type == EventType.KeyDown && focusedWindow == view) HandleShortcut(e);
            if (e.type == EventType.MouseMove && mouseOverWindow == view) view.Repaint();
            if (e.type == EventType.Layout || e.type == EventType.Used) return;

            Ray ray = HandleUtility.GUIPointToWorldRay(e.mousePosition);
            bool hit = MapSurface.Raycast(doc, ray, out Vector3 world);
            Vector2 p = new Vector2(world.x, -world.z);
            if (HandleDrag(e, control, p, hit)) return;
            if (e.type == EventType.MouseDown && e.button == 0 && !e.alt &&
                GUIUtility.hotControl == 0 && HandleUtility.nearestControl == control)
            {
                int index = tool == Tool.Select ? PickSite(ray, hit ? Vector3.Distance(ray.origin, world) : float.PositiveInfinity) : -1;
                if (!hit && index < 0) return;
                if (!hit) p = new Vector2(doc.sites[index].x, doc.sites[index].z);
                PointerDown(p, index, control, e.shift);
                e.Use();
                return;
            }
            if (e.type != EventType.Repaint) return;
            var test = Handles.zTest;
            using (new Handles.DrawingScope(Color.white, Matrix4x4.identity))
            {
                try
                {
                    Handles.zTest = CompareFunction.Always;
                    DrawGround();
                    DrawMarkers();
                    for (int i = 0; i < doc.sites.Length; i++)
                    {
                        var s = doc.sites[i];
                        Proxy(s.kind, s.x, s.z, s.angle, i == selected);
                    }
                    if (hit && mouseOverWindow == view && !e.alt) SceneCursor(p);
                }
                finally { Handles.zTest = test; }
            }
        }

        internal int PickSite(Ray ray, float nearest)
        {
            int result = -1;
            for (int i = 0; i < doc.sites.Length; ++i)
            {
                var s = doc.sites[i];
                if (!MapLibrary.Describe(s.kind, out _, out _, out var size)) continue;
                var inverse = Quaternion.Euler(0, s.angle - 180f, 0);
                var local = new Ray(inverse * (ray.origin - MapSurface.World(doc, s.x, s.z)), inverse * ray.direction);
                var box = new Bounds(Vector3.up * (.5f * size.y), size);
                if (box.IntersectRay(local, out float t) && t < nearest)
                {
                    nearest = t;
                    result = i;
                }
            }
            return result;
        }

        void Proxy(string kind, float x, float z, float angle, bool highlight)
        {
            if (!MapLibrary.Describe(kind, out var label, out _, out var size)) return;
            var position = MapSurface.World(doc, x, z);
            var matrix = Matrix4x4.TRS(position, Quaternion.Euler(0, 180f - angle, 0), Vector3.one);
            using (new Handles.DrawingScope(highlight ? Accent() : SiteFill(kind), matrix))
            {
                Handles.DrawWireCube(Vector3.up * (size.y * .5f), size);
                var front = new Vector3(0, size.y, size.z * .5f);
                Handles.DrawLine(front, front + Vector3.forward * 1.2f, 2f);
                Vector3 r = Vector3.right * (.5f * size.x), d = Vector3.forward * size.z;
                var fill = Handles.color;
                fill.a = .48f;
                Handles.color = fill;
                Handles.DrawAAConvexPolygon(front - r, front + r, front + r - d, front - r - d);
            }
            if (highlight) Handles.Label(position + Vector3.up * (size.y + .25f), label);
        }

        Vector3 Surface(Vector2 p) => MapSurface.World(doc, p.x, p.y);
        static Vector2 Point(MapPoint p) => new Vector2(p.x, p.z);

        const int GridSegments = (MapSurface.Cols - 1) * MapSurface.Rows + (MapSurface.Rows - 1) * MapSurface.Cols;
        readonly Vector3[] lines = new Vector3[2 * GridSegments];
        [System.NonSerialized] int[] lastHeights;
        [System.NonSerialized] bool gridReady;

        void DrawGround()
        {
            Handles.color = new Color(.77f, .68f, .5f, .62f);
            // A brush replaces the heights array. Rebuild lines only when this
            // reference changes, and draw all 1,917 edges in a single batch.
            if (!gridReady || lastHeights != doc.heightsDm)
            {
                int count = 0;
                for (int r = 0; r < MapSurface.Rows; r++)
                for (int c = 0; c < MapSurface.Cols; c++)
                {
                    float x = MapRules.MinX + c * MapSurface.Step;
                    float z = MapRules.MinZ + r * MapSurface.Step;
                    var v = MapSurface.World(doc, x, z);
                    if (c > 0)
                    {
                        lines[count++] = v;
                        lines[count++] = MapSurface.World(doc, x - MapSurface.Step, z);
                    }
                    if (r > 0)
                    {
                        lines[count++] = v;
                        lines[count++] = MapSurface.World(doc, x, z - MapSurface.Step);
                    }
                }
                lastHeights = doc.heightsDm;
                gridReady = true;
            }
            Handles.DrawLines(lines);
            for (int i = 0; i < RoadCount; i++)
            {
                var road = doc.roads[i];
                for (int j = 1; j < road.points.Length; j++)
                    RoadStrip(Point(road.points[j - 1]), Point(road.points[j]), road.width, RoadColor);
            }
        }

        void RoadStrip(Vector2 a, Vector2 b, float width, Color color)
        {
            var d = b - a;
            var side = new Vector2(-d.y, d.x).normalized * (.5f * width);
            int steps = Mathf.Max(1, Mathf.CeilToInt(d.magnitude / MapSurface.Step));
            Vector2 from = a;
            for (int i = 1; i <= steps; ++i)
            {
                Vector2 to = Vector2.Lerp(a, b, (float)i / steps);
                Handles.color = color;
                Handles.DrawAAConvexPolygon(Surface(from - side), Surface(from + side), Surface(to + side), Surface(to - side));
                Handles.color = Color.white;
                Handles.DrawLine(Surface(from), Surface(to));
                from = to;
            }
        }

        void SurfaceRing(Vector2 center, float radiusMetres, Color color)
        {
            Handles.color = color;
            for (int i = 0; i < ring.Length; i++)
            {
                float a = 2 * Mathf.PI * i / (ring.Length - 1);
                ring[i] = Surface(center + radiusMetres * new Vector2(Mathf.Cos(a), Mathf.Sin(a)));
            }
            Handles.DrawAAPolyLine(3f, ring);
        }

        void DrawMarkers()
        {
            Vector2 spawn = new Vector2(doc.spawnX, doc.spawnZ);
            SurfaceRing(spawn, 2, Accent());
            var p = Surface(spawn);
            Handles.DrawLine(p, p + Quaternion.Euler(0, doc.spawnYaw, 0) * Vector3.forward * 4, 3);
            Handles.Label(p, "出生点");
            if (doc.goalRadius <= 0) return;
            var goal = new Vector2(doc.goalX, doc.goalZ);
            SurfaceRing(goal, doc.goalRadius, GoalColor);
            Handles.Label(Surface(goal), "终点");
        }

        void SceneCursor(Vector2 p)
        {
            var q = SnapPoint(p);
            switch (tool)
            {
                case Tool.Brush: SurfaceRing(p, radius, Accent()); break;
                case Tool.Place: Proxy(placeKind, q.x, q.y, placeAngle, true); break;
                case Tool.Spawn: SurfaceRing(q, 2, Accent()); break;
                case Tool.Goal: SurfaceRing(q, goalSize, GoalColor); break;
                case Tool.Road:
                    if (drawingRoad >= 0 || firstPoint) RoadStrip(start, q, roadWidth, Accent());
                    SurfaceRing(q, .6f, Color.white);
                    break;
            }
        }
    }
}
