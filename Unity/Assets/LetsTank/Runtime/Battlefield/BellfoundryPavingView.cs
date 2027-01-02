using System.Collections.Generic;
using UnityEngine;
using Object = UnityEngine.Object;

namespace LetsTank
{
    // The terrain keeps its normal map UVs and simulation mesh. A second scale
    // on URP Lit adds near-field stonework at a constant world-space size.
    internal sealed class BellfoundryPavingView : System.IDisposable
    {
        readonly Material surface;
        readonly Mesh tracks;
        readonly Material steel;
        readonly bool front;
        Texture2D slabs, normals, wetness, detailMask;

        public BellfoundryPavingView(Transform parent, MapDocument map, Material material)
        {
            surface = material;
            front = map.id == BellfoundryLocks.FrontId;
            if (map.roads == null || map.roads.Length == 0 || map.roads[0].width < 3) return;
            tracks = Rails(map);
            if (!tracks) return;
            var rail = Art.Group("旧电车双轨", parent);
            rail.gameObject.layer = 2;
            rail.gameObject.AddComponent<MeshFilter>().sharedMesh = tracks;
            steel = new Material(Art.Paint(new Color(.55f, .57f, .59f))) { name = "磨光轨面" };
            steel.SetFloat("_Metallic", front ? .46f : .77f);
            steel.SetFloat("_Smoothness", front ? .51f : .79f);
            if (front) steel.color = new Color(.29f,.265f,.23f);
            var renderer = rail.gameObject.AddComponent<MeshRenderer>();
            renderer.sharedMaterials = new[] { Art.Paint(new Color(.106f, .117f, .135f)), steel };
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        }

        public void Dispose()
        {
            if (tracks) Object.Destroy(tracks);
            if (steel) Object.Destroy(steel);
            Object.Destroy(slabs);
            Object.Destroy(normals);
            Object.Destroy(wetness);
            if (detailMask) Object.Destroy(detailMask);
        }

        static Texture2D Linear(string name, Color32[] pixels, int w, int h, TextureWrapMode wrap)
        {
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, true, true)
            {
                name = name, wrapMode = wrap, filterMode = FilterMode.Trilinear, anisoLevel = 4
            };
            tex.SetPixels32(pixels);
            tex.Apply(true, true);
            return tex;
        }

        public void Pave(Color32[] pixels, int width, int height, int ppm, byte road, byte curb)
        {
            // Sample the original union of road capsules so drain channels do
            // not cross junctions. Each cell is 25 cm at the stock resolution.
            var mask = new byte[pixels.Length];
            for (int i = 0; i < pixels.Length; ++i) mask[i] = pixels[i].r;
            var gloss = new Color32[pixels.Length];
            var detail = front ? new Color32[pixels.Length] : null;
            for (int y = 0; y < height; ++y)
            for (int x = 0; x < width; ++x)
            {
                int i = x + y * width;
                bool lane = mask[i] == road;
                bool drain = lane && x > 0 && x < width - 1 && y > 0 && y < height - 1 &&
                    (mask[i-1] == curb || mask[i+1] == curb || mask[i-width] == curb || mask[i+width] == curb);
                float noise = Mathf.PerlinNoise(7.3f + x * .34f / ppm, 2.5f + y * .47f / ppm);
                float pool = drain ? 1 : Mathf.SmoothStep(0, 1, (noise - .47f) * 5);
                if (front)
                {
                    // Washes of earth bury the stone edges. Only exposed puddles
                    // carry a smooth reflection of the sky and the ruins.
                    float soil = Mathf.PerlinNoise(31 + x * .12f / ppm, 12 + y * .16f / ppm);
                    float grit = Mathf.PerlinNoise(x * .71f, y * .73f);
                    float mud = Mathf.SmoothStep(0, 1, (soil + .22f * grit - (lane ? .48f : .34f)) * 4);
                    float water = Mathf.SmoothStep(0, 1, (noise + .17f * soil - .65f) * 9);
                    float level = (lane ? .395f : .34f) + .13f * (grit - .5f) - .105f * mud;
                    if (drain) level *= .73f;
                    var earth = new Color(level + .018f * mud, level - .016f * mud, level - .057f * mud);
                    pixels[i] = Color.Lerp(earth, new Color(.22f,.217f,.205f), water);
                    gloss[i] = new Color32(0, 0, 0, (byte)(76 + 38 * pool + 133 * water));
                    detail[i] = new Color32(0, 0, 0, (byte)(255 * (1 - water) * (1 - .77f * mud)));
                    continue;
                }
                float shade = drain ? 63 : mask[i] == curb ? 170 : lane ? 115 : 139;
                byte grey = (byte)(shade * (1.03f - .18f * pool - .09f * noise));
                pixels[i] = new Color32(grey, (byte)(grey + 6), (byte)(grey + 12), 255);
                gloss[i] = new Color32(0, 0, 0, (byte)((lane ? 142 : 111) + 84 * pool));
            }
            wetness = Linear("积水与湿度", gloss, width, height, TextureWrapMode.Clamp);
            surface.SetTexture("_MetallicGlossMap", wetness);
            if (front)
            {
                detailMask = Linear("泥浆与裸露石面", detail, width, height, TextureWrapMode.Clamp);
                surface.SetTexture("_DetailMask", detailMask);
            }
            Setts();
            surface.SetTexture("_DetailAlbedoMap", slabs);
            surface.SetTexture("_DetailNormalMap", normals);
            surface.SetTextureScale("_DetailAlbedoMap", new Vector2(width, height) / (4f * ppm));
        }

        // A seamless four-metre tile contains 8 x 16 staggered granite setts.
        // All detail maps are linear. URP's MULX2 detail uses 0.5 as neutral.
        void Setts()
        {
            const int size = 384, w = size / 8, h = size / 16;
            var rng = new System.Random(1944);
            var tint = new float[8 * 16];
            for (int i = 0; i < tint.Length; i++) tint[i] = .87f + .26f * (float)rng.NextDouble();
            var diffuse = new Color32[size * size];
            var bump = new Color32[size * size];
            for (int y = 0; y < size; ++y)
            for (int x = 0; x < size; ++x)
            {
                int row = y / h;
                int u = (x + (row % 2) * w / 2) % size;
                float dx = u % w + .5f - w / 2, dy = y % h + .5f - h / 2;
                float edgeX = w / 2 - Mathf.Abs(dx), edgeY = h / 2 - Mathf.Abs(dy);
                float grit = (float)rng.NextDouble() - .5f;
                float bevel = Mathf.SmoothStep(0, 1, (Mathf.Min(edgeX, edgeY) + grit * .9f) / 2.4f);
                byte value = (byte)((59 + 72 * bevel + 10 * grit) * tint[row * 8 + u / w]);
                int i = x + y * size;
                diffuse[i] = new Color32(value, value, value, 255);
                var n = new Vector3(Mathf.Sign(dx) * Mathf.Max(0, 3 - edgeX) * .29f + grit * .06f,
                                    Mathf.Sign(dy) * Mathf.Max(0, 3 - edgeY) * .29f - grit * .06f, 1).normalized;
                bump[i] = new Color32((byte)(128 + 127 * n.x), (byte)(128 + 127 * n.y),
                                      (byte)(128 + 127 * n.z), 255);
            }
            slabs = Linear("错缝花岗岩", diffuse, size, size, TextureWrapMode.Repeat);
            normals = Linear("磨圆石沿", bump, size, size, TextureWrapMode.Repeat);
        }

        static Mesh Rails(MapDocument map)
        {
            // Fillet each corner of the main street before offsetting the
            // rails. The tangent, not the map axes, sets the 1435 mm gauge.
            var points = map.roads[0].points;
            Vector2 Point(int i) => new Vector2(points[i].x, points[i].z);
            var path = new List<Vector2> { Point(0) };
            void LineTo(Vector2 end)
            {
                var from = path[path.Count - 1];
                int steps = Mathf.CeilToInt(Vector2.Distance(from, end) / .5f);
                for (int i = 1; i <= steps; ++i) path.Add(Vector2.Lerp(from, end, (float)i / steps));
            }
            for (int k = 1; k < points.Length - 1; ++k)
            {
                var p = Point(k);
                var a = p + Vector2.ClampMagnitude((Point(k - 1) - p) * .4f, 4);
                var b = p + Vector2.ClampMagnitude((Point(k + 1) - p) * .4f, 4);
                LineTo(a);
                for (int j = 1; j <= 16; ++j)
                {
                    float t = j / 16f;
                    path.Add(Vector2.Lerp(Vector2.Lerp(a, p, t), Vector2.Lerp(p, b, t), t));
                }
            }
            LineTo(Point(points.Length - 1));
            var goal = new Vector2(map.goalX, map.goalZ);
            if (map.goalRadius > 0)
            {
                int stop = path.FindIndex(p => Vector2.Distance(p, goal) < map.goalRadius + 1);
                if (stop >= 0) path.RemoveRange(stop, path.Count - stop);
            }
            if (path.Count < 2) return null;
            var vertices = new List<Vector3>(path.Count * 8);
            var groove = new List<int>();
            var crown = new List<int>();
            float[] edges = { -.098f, -.038f, .038f, .098f };
            for (int i = 0; i < path.Count; ++i)
            {
                var d = path[Mathf.Min(i + 1, path.Count - 1)] - path[Mathf.Max(0, i - 1)];
                var right = new Vector2(-d.y, d.x).normalized;
                for (int sign = -1; sign <= 1; sign += 2)
                for (int j = 0; j < 4; j++)
                {
                    var p = path[i] + right * (sign * .7175f + edges[j]);
                    vertices.Add(MapSurface.World(map, p.x, p.y) + Vector3.up * (j == 1 || j == 2 ? .022f : .012f));
                    if (i == 0 || j == 0) continue;
                    int a = vertices.Count - 10;
                    var indices = j == 2 ? crown : groove;
                    indices.Add(a); indices.Add(a+8); indices.Add(a+1);
                    indices.Add(a+1); indices.Add(a+8); indices.Add(a+9);
                }
            }
            var mesh = new Mesh { name = "电车钢轨", subMeshCount = 2 };
            if (vertices.Count > 65535)
            {
                mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
                mesh.subMeshCount = 2;
            }
            mesh.SetVertices(vertices);
            mesh.SetTriangles(groove, 0);
            mesh.SetTriangles(crown, 1);
            mesh.RecalculateNormals();
            return mesh;
        }
    }
}
