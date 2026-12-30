using System;
using UnityEngine;
using Object = UnityEngine.Object;

namespace LetsTank
{
    // One mesh and one baked albedo per authored field. Roads share the
    // terrain triangles exactly, including at crossings and on steep slopes.
    internal sealed class MapGroundView : IDisposable
    {
        const int PixelsPerMetre = 4;
        const int Border = PixelsPerMetre;
        const int Width = (MapSurface.Cols - 1) * MapSurface.Step * PixelsPerMetre + 2 * Border;
        const int Height = (MapSurface.Rows - 1) * MapSurface.Step * PixelsPerMetre + 2 * Border;
        const float MinX = MapLibrary.MinX, MinZ = MapLibrary.MinZ;
        readonly Mesh mesh;
        readonly Texture2D paint;
        readonly Material material;
        readonly Renderer flag;
        bool complete;

        public MapGroundView(Transform parent, MapDocument map, Color sand)
        {
            var root = Art.Group("地形与道路", parent);
            mesh = BuildMesh(map);
            paint = PaintMap(map, sand);
            material = new Material(Art.Paint(Color.white)) { name = "场地表面", mainTexture = paint };
            root.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            root.gameObject.AddComponent<MeshRenderer>().sharedMaterial = material;
            if (map.goalRadius <= 0) return;

            // Put the non-colliding flag at the rim, leaving the centre open.
            float offset = map.goalX > 0 ? -map.goalRadius : map.goalRadius;
            var foot = MapSurface.World(map, map.goalX + offset, map.goalZ);
            Art.Shape(root, PrimitiveType.Cylinder, foot + Vector3.up * 2, new Vector3(.13f, 2, .13f), Color.gray);
            flag = Art.Shape(root, PrimitiveType.Cube, foot + new Vector3(.92f, 3.4f, 0),
                new Vector3(1.84f, 1.1f, .12f), new Color(1, .72f, .08f)).GetComponent<Renderer>();
        }

        public void SetComplete(bool reached)
        {
            if (!flag || reached == complete) return;
            complete = reached;
            flag.sharedMaterial = Art.Paint(reached ? new Color(.08f, .82f, .47f) : new Color(1, .72f, .08f));
        }

        public void Dispose()
        {
            Object.Destroy(mesh);
            Object.Destroy(material);
            Object.Destroy(paint);
        }

        static Mesh BuildMesh(MapDocument map)
        {
            // A single ring beyond the playable grid extends the boundary
            // heights to the horizon just like MapSurface.Height's clamp.
            const int cols = MapSurface.Cols + 2, rows = MapSurface.Rows + 2;
            var vertices = new Vector3[cols * rows];
            var uv = new Vector2[vertices.Length];
            var indices = new int[(cols - 1) * (rows - 1) * 6];
            int cursor = 0;
            for (int j = 0; j < rows; j++)
            for (int i = 0; i < cols; i++)
            {
                int k = i + j * cols;
                float x = i == 0 ? -230 : i == cols - 1 ? 230 : MinX + (i - 1) * MapSurface.Step;
                float z = j == 0 ? -230 : j == rows - 1 ? 230 : MinZ + (j - 1) * MapSurface.Step;
                vertices[k] = MapSurface.World(map, x, z);
                uv[k] = new Vector2(((x - MinX) * PixelsPerMetre + Border) / Width,
                                    ((z - MinZ) * PixelsPerMetre + Border) / Height);
                if (i == cols - 1 || j == rows - 1) continue;
                indices[cursor++] = k;
                indices[cursor++] = k + 1;
                indices[cursor++] = k + cols;
                indices[cursor++] = k + 1;
                indices[cursor++] = k + cols + 1;
                indices[cursor++] = k + cols;
            }
            var mesh = new Mesh { name = "地图高程", vertices = vertices, uv = uv, triangles = indices };
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        static Texture2D PaintMap(MapDocument map, Color sand)
        {
            var pixels = new Color32[Width * Height];
            Color32 ground = sand;
            for (int i = 0; i < pixels.Length; i++) pixels[i] = ground;
            if (map.roads != null)
                foreach (var road in map.roads)
                    for (int i = 1; i < road.points.Length; i++)
                        PaintStrip(pixels, road.points[i - 1], road.points[i], road.width * .5f, false);

            if (map.goalRadius > 0)
            {
                var goal = new MapPoint(map.goalX, map.goalZ);
                PaintStrip(pixels, goal, goal, map.goalRadius, true);
            }
            var texture = new Texture2D(Width, Height, TextureFormat.RGBA32, true)
                { name = "道路和终点标识", wrapMode = TextureWrapMode.Clamp };
            texture.SetPixels32(pixels);
            texture.Apply(true, true);
            return texture;
        }

        // Paint a capsule around each road segment. Union the interiors
        // before adding shoulders to avoid seams where two roads meet.
        static void PaintStrip(Color32[] pixels, MapPoint start, MapPoint end, float radius, bool goal)
        {
            Vector2 Texel(MapPoint p) => new Vector2(
                (p.x - MinX) * PixelsPerMetre + Border, (p.z - MinZ) * PixelsPerMetre + Border);
            var a = Texel(start);
            var b = Texel(end);
            Vector2 d = b - a;
            float r = radius * PixelsPerMetre;
            int minY = Mathf.Max(Border, Mathf.FloorToInt(Mathf.Min(a.y, b.y) - r));
            int maxY = Mathf.Min(Height - Border, Mathf.CeilToInt(Mathf.Max(a.y, b.y) + r));
            var road = new Color32(154, 123, 92, 255);
            float invLength2 = d.sqrMagnitude > 0 ? 1 / d.sqrMagnitude : 0;
            float core = r - (goal ? 2 : 1);
            for (int y = minY; y < maxY; ++y)
            {
                // Only the part of the centreline within r of this row can
                // affect it. Avoid scanning a full map per diagonal section.
                float dy = y + .5f - a.y;
                float x0 = d.y == 0 ? a.x : a.x + d.x * Mathf.Clamp01((dy - r) / d.y);
                float x1 = d.y == 0 ? b.x : a.x + d.x * Mathf.Clamp01((dy + r) / d.y);
                int minX = Mathf.Max(Border, Mathf.FloorToInt(Mathf.Min(x0, x1) - r));
                int maxX = Mathf.Min(Width - Border, Mathf.CeilToInt(Mathf.Max(x0, x1) + r));
                for (int x = minX; x < maxX; ++x)
                {
                    Vector2 v = new Vector2(x + .5f - a.x, dy);
                    float t = Mathf.Clamp01(Vector2.Dot(v, d) * invLength2);
                    float distance2 = (v - t * d).sqrMagnitude;
                    if (distance2 > r * r) continue;
                    int index = y * Width + x;
                    if (goal)
                    {
                        if (distance2 >= core * core) pixels[index] = new Color32(255, 231, 92, 255);
                    }
                    else if (distance2 <= core * core) pixels[index] = road;
                    else if (pixels[index].r != road.r) pixels[index] = new Color32(201, 164, 118, 255);
                }
            }
        }
    }
}
