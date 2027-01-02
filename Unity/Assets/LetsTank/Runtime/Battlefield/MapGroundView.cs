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
        // Include the threshold beyond the northern edge of the driving grid.
        const int Border = 12 * PixelsPerMetre;
        const int Width = (MapSurface.Cols - 1) * MapSurface.Step * PixelsPerMetre + 2 * Border;
        const int Height = (MapSurface.Rows - 1) * MapSurface.Step * PixelsPerMetre + 2 * Border;
        const float MinX = MapLibrary.MinX, MinZ = MapLibrary.MinZ;
        readonly Mesh mesh, ridge;
        readonly Texture2D paint;
        readonly Material material;
        readonly Renderer flag;
        readonly BellfoundryPavingView paving;
        bool complete;

        public MapGroundView(Transform parent, MapDocument map, Color sand, bool airfield)
        {
            var root = Art.Group("地形与道路", parent);
            mesh = BuildMesh(map);
            var city = BellfoundryDirector.Matches(map.id)
                ? Resources.Load<Material>("BellfoundryPaving") : null;
            if (city)
            {
                mesh.RecalculateTangents();
                material = new Material(city) { name = "雨后石板路" };
                paving = new BellfoundryPavingView(root, map, material);
            }
            else
            {
                material = new Material(Art.Paint(Color.white)) { name = "场地表面" };
                ridge = SandstoneRim(parent);
            }
            paint = PaintMap(map, sand, airfield, paving);
            material.mainTexture = paint;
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
            if (ridge) Object.Destroy(ridge);
            paving?.Dispose();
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

        // A single faceted silhouette outside the playable grid replaces
        // dozens of primitive hills. The bands share three material passes.
        static Mesh SandstoneRim(Transform parent)
        {
            const int sides = 144;
            var root = Art.Group("远景岩层", parent);
            float[] radius = { 109, 132, 155, 160, 164, 166, 177, 187 };
            float[] profile = { -5, 8, 5, 16, 17, 32, 33, -5 };
            int[] bands = { 0, 0, 1, 2, 1, 2, 1 };
            var vertices = new Vector3[sides * radius.Length];
            var triangles = new System.Collections.Generic.List<int>[3];
            for (int k = 0; k < triangles.Length; k++)
                triangles[k] = new System.Collections.Generic.List<int>();
            for (int i = 0; i < sides; i++)
            {
                float a = i * (Mathf.PI * 2f / sides);
                float relief = .81f + .37f * Mathf.Sin(7*a) + .22f * Mathf.Cos(19*a);
                float offset = 6 * Mathf.Sin(11*a) + 3 * Mathf.Cos(23*a);
                for (int k = 0; k < radius.Length; k++)
                {
                    int v = k * sides + i;
                    float r = radius[k] + offset + Mathf.Cos(37*a + k);
                    float y = profile[k] < 0 ? profile[k] : profile[k] * relief + Mathf.Cos(17*a);
                    vertices[v] = new Vector3(r * Mathf.Sin(a), y, r * Mathf.Cos(a));
                    if (k == bands.Length) continue;
                    int next = k * sides + (i + 1) % sides;
                    var t = triangles[bands[k]];
                    t.Add(v); t.Add(v+sides); t.Add(next);
                    t.Add(next); t.Add(v+sides); t.Add(next+sides);
                }
            }
            var rim = new Mesh { name = "风蚀砂岩", vertices = vertices, subMeshCount = 3 };
            for (int k = 0; k < triangles.Length; k++) rim.SetTriangles(triangles[k], k);
            rim.RecalculateNormals();
            root.gameObject.AddComponent<MeshFilter>().sharedMesh = rim;
            var renderer = root.gameObject.AddComponent<MeshRenderer>();
            renderer.sharedMaterials = new[] {
                Art.Paint(new Color(.74f,.59f,.43f)), Art.Paint(new Color(.55f,.415f,.32f)),
                Art.Paint(new Color(.82f,.69f,.54f))
            };
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            return rim;
        }

        // Keep paint flush with the surface. The centres and lengths below
        // use the original Unity runway footprint, with z in map coordinates.
        static Color Apron(float x, float z, Color ground)
        {
            float offset = Mathf.Abs(x - 24);
            float along = z + 84.5f;
            if (offset > 5 || along < 0 || along > 95) return ground;
            Color chalk = new Color(.93f, .91f, .82f);
            if (offset < .14f && along % 4.6f < 2.5f) return chalk;
            if (offset > 4.25f && offset < 4.5f) return chalk;
            if (offset > 4.5f && along % 7 < 2)
                return along % 35 < 2 ? new Color(.95f,.59f,.25f) : new Color(.36f,.84f,.91f);
            if ((along < 4 || along > 91) && offset < 4 && offset % 1 < .5f) return chalk;
            if (along % 7 < .25f) return new Color(.225f, .277f, .32f);
            if (offset >= 1 && offset < 1.5f) return new Color(.295f,.348f,.395f);
            return new Color(.36f,.415f,.45f);
        }

        static readonly Color32 Road = new Color32(154, 123, 92, 255);
        static readonly Color32 Shoulder = new Color32(201, 164, 118, 255);

        static Texture2D PaintMap(MapDocument map, Color sand, bool airfield, BellfoundryPavingView paving)
        {
            var pixels = new Color32[Width * Height];
            if (paving == null)
            {
                // Bake the mineral patches and grit once per field, never per frame.
                var random = new System.Random(71219);
                for (int j = 0; j < Height; j++)
                for (int i = 0; i < Width; i++)
                {
                    float x = MinX + (i - Border + .5f) / PixelsPerMetre;
                    float z = MinZ + (j - Border + .5f) / PixelsPerMetre;
                    float variation = .83f + .23f * Mathf.PerlinNoise(x * .115f, z * .115f)
                        + .11f * (float)random.NextDouble();
                    var colour = (airfield ? Apron(x, z, sand) : sand) * variation;
                    colour.a = 1;
                    pixels[j * Width + i] = colour;
                }
            }
            if (map.roads != null)
                foreach (var road in map.roads)
                    for (int i = 1; i < road.points.Length; i++)
                        PaintStrip(pixels, road.points[i - 1], road.points[i], road.width * .5f, false);

            // Recolour after all roads have been unioned. Paint the goal ring last.
            paving?.Pave(pixels, Width, Height, PixelsPerMetre, Road.r, Shoulder.r);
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
                    else if (distance2 <= core * core) pixels[index] = Road;
                    else if (pixels[index].r != Road.r) pixels[index] = Shoulder;
                }
            }
        }
    }
}
