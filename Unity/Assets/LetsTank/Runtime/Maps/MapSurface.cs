using System;
using UnityEngine;

namespace LetsTank
{
    // Rows go south. All consumers split a cell along its NE--SW diagonal.
    // Off-map samples only extend the edge height; picking clips to the authored bounds.
    public static class MapSurface
    {
        public const int Cols = 33, Rows = 30, Step = 4;
        public static float Height(MapDocument doc, float x, float z)
        {
            int[] h = doc?.heightsDm;
            if (h == null || h.Length == 0) return 0;
            float u = Mathf.Clamp((x - MapRules.MinX) / Step, 0, Cols - 1);
            float v = Mathf.Clamp((z - MapRules.MinZ) / Step, 0, Rows - 1);
            int i = Math.Min((int)u, Cols - 2), j = Math.Min((int)v, Rows - 2);
            float a = u - i, b = v - j;
            int k = i + j * Cols;
            return .1f * (a + b <= 1
                ? h[k] * (1 - a - b) + h[k + 1] * a + h[k + Cols] * b
                : h[k + Cols + 1] * (a + b - 1) + h[k + 1] * (1 - b) + h[k + Cols] * (1 - a));
        }

        public static Vector3 World(MapDocument doc, float x, float z) => new Vector3(x, Height(doc, x, z), -z);

        public static bool Brush(MapDocument doc, string mode, float x, float z, float radius, float strength, float level = 0)
        {
            if (doc == null || !MapRules.InBounds(x, z) || !(radius > 0 && radius <= 256) ||
                !(strength > 0 && strength <= 100) || !(level >= -4 && level <= 8)) return false;
            if (mode != "raise" && mode != "lower" && mode != "level" && mode != "smooth")
                throw new ArgumentException("未知地形笔刷 " + mode);
            var old = doc.heightsDm;
            if (old == null || old.Length == 0) old = new int[Cols * Rows];
            int[] next = null;
            for (int j = 0; j < Rows; j++)
            for (int i = 0; i < Cols; i++)
            {
                double dx = MapRules.MinX + i * Step - x, dz = MapRules.MinZ + j * Step - z;
                double falloff = 1 - (dx * dx + dz * dz) / (radius * radius);
                if (falloff <= 0) continue;
                int k = j * Cols + i;
                double amount = 10 * strength * falloff * falloff;
                double delta = mode == "raise" ? amount : -amount;
                if (mode == "smooth" || mode == "level")
                {
                    double target = level * 10;
                    if (mode == "smooth")
                    {
                        int sum = 0, count = 0;
                        for (int r = Math.Max(j - 1, 0); r <= Math.Min(j + 1, Rows - 1); r++)
                        for (int c = Math.Max(i - 1, 0); c <= Math.Min(i + 1, Cols - 1); c++)
                        { sum += old[r * Cols + c]; count++; }
                        target = (double)sum / count;
                    }
                    delta = Math.Max(-amount, Math.Min(amount, target - old[k]));
                }
                int h = Mathf.Clamp((int)Math.Round(old[k] + delta), -40, 80);
                if (h == old[k]) continue;
                if (next == null) next = (int[])old.Clone();
                next[k] = h;
            }
            if (next == null) return false;
            doc.version = MapRules.Version;
            doc.heightsDm = next;
            return true;
        }

        static bool Clip(double origin, double dir, double lo, double hi, ref double begin, ref double end)
        {
            if (dir == 0) return origin >= lo && origin <= hi;
            double a = (lo - origin) / dir, b = (hi - origin) / dir;
            begin = Math.Max(begin, Math.Min(a, b));
            end = Math.Min(end, Math.Max(a, b));
            return begin <= end;
        }

        // Next intersection with an integer grid line, in units of the ray parameter.
        static double NextLine(double start, double speed, double t)
        {
            if (speed == 0) return double.PositiveInfinity;
            double here = start + speed * t;
            double next = speed > 0 ? Math.Floor(here + 1e-9) + 1 : Math.Ceiling(here - 1e-9) - 1;
            return (next - start) / speed;
        }

        // Height difference is linear inside each triangle. Split at changes of cell
        // AND changes of diagonal. This handles a narrow crest even with both ends above it.
        static bool Trace(MapDocument doc, Vector3 o, Vector3 d, double end, out float tHit)
        {
            tHit = 0;
            double t = 0;
            if (!Clip(o.x, d.x, MapRules.MinX, MapRules.MaxX, ref t, ref end) ||
                !Clip(-o.z, -d.z, MapRules.MinZ, MapRules.MaxZ, ref t, ref end)) return false;
            double u = (o.x - MapRules.MinX) / Step, v = (-o.z - MapRules.MinZ) / Step;
            double du = (double)d.x / Step, dv = -(double)d.z / Step;
            double Gap(double a) => o.y + a * d.y - Height(doc, (float)(o.x + a * d.x), (float)(-o.z - a * d.z));
            double gap = Gap(t);
            if (gap < -1e-5 || (t > 0 && gap <= 0)) { tHit = (float)t; return true; }
            for (int n = 0; n < 2 * (Cols + Rows) + 4 && t < end; n++)
            {
                double next = Math.Min(end, Math.Min(NextLine(u, du, t), Math.Min(
                    NextLine(v, dv, t), NextLine(u + v, du + dv, t))));
                double other = Gap(next);
                if (other <= 0 && (gap > 0 || other < -1e-5))
                {
                    tHit = (float)(gap <= 0 ? t : t + (next - t) * gap / (gap - other));
                    return true;
                }
                t = next;
                gap = other;
            }
            return false;
        }

        public static bool Segment(MapDocument doc, Vector3 from, Vector3 to, out float fraction) =>
            Trace(doc, from, to - from, 1, out fraction);

        public static bool Raycast(MapDocument doc, Ray ray, out Vector3 worldPoint)
        {
            worldPoint = default;
            if (ray.direction.sqrMagnitude < 1e-10f) return false;
            // All elevations fit inside this slab, even from an orthographic scene camera.
            double a = 0, b = double.PositiveInfinity;
            if (!Clip(ray.origin.y, ray.direction.y, -4.01, 8.01, ref a, ref b)) return false;
            var start = ray.origin + (float)a * ray.direction;
            if (!Trace(doc, start, ray.direction, b - a, out float t)) return false;
            worldPoint = start + t * ray.direction;
            return Math.Abs(worldPoint.y - Height(doc, worldPoint.x, -worldPoint.z)) < .005f;
        }
    }
}
