using System;

namespace LetsTank
{
    // Coordinates on disk are metres on a top-down drawing. +z points down.
    // Neither an editor selection nor mutable battle state belongs in this document.
    [Serializable]
    public sealed class MapSite
    {
        public string kind = "crate";
        public float x, z, angle;
        public string role = "";
        public MapSite Copy() => (MapSite)MemberwiseClone();
    }

    [Serializable]
    public struct MapPoint
    {
        public float x, z;
        public MapPoint(float x, float z) { this.x = x; this.z = z; }
    }

    [Serializable]
    public sealed class MapRoad
    {
        public float width = 6f;
        public MapPoint[] points = Array.Empty<MapPoint>();
    }

    [Serializable]
    public sealed class MapDocument
    {
        public int version = MapRules.Version;
        public string id = "", name = "";
        public MapSite[] sites = Array.Empty<MapSite>();
        public float spawnX, spawnZ, spawnYaw;
        public float goalX, goalZ, goalRadius;
        public int[] heightsDm = Array.Empty<int>();
        public MapRoad[] roads = Array.Empty<MapRoad>();

        public MapDocument Copy()
        {
            var d = (MapDocument)MemberwiseClone();
            d.name = (name ?? "").Trim();
            d.sites = Array.ConvertAll(sites ?? Array.Empty<MapSite>(), s => s.Copy());
            foreach (var site in d.sites) site.role = MapRules.NormalizeRole(site.kind, site.role);
            d.heightsDm = heightsDm == null ? Array.Empty<int>() : (int[])heightsDm.Clone();
            d.roads = Array.ConvertAll(roads ?? Array.Empty<MapRoad>(), r => new MapRoad {
                width = r.width, points = (MapPoint[])r.points.Clone()
            });
            return d;
        }
    }

    // The editor, headless tests and Unity game all use this contract.
    public static class MapRules
    {
        public const int Version = 2, MaxSites = 256, MaxActors = 32;
        public const float MinX = -64, MaxX = 64, MinZ = -76, MaxZ = 40;
        public static readonly string[] Kinds = {
            "house", "wall", "sandbags", "crate", "drum", "wire", "cache", "gate",
            "tower", "tent", "truck", "flak", "palm", "paper", "soldier", "tank", "plane"
        };

        public static bool IsValidId(string id)
        {
            if (string.IsNullOrEmpty(id) || id.Length > 32) return false;
            for (int i = 0; i < id.Length; i++)
            {
                char c = id[i];
                if (c >= 'a' && c <= 'z' || c >= '0' && c <= '9') continue;
                if (i == 0 || c != '-' && c != '_') return false;
            }
            if (id == "con" || id == "prn" || id == "aux" || id == "nul") return false;
            return !(id.Length == 4 && (id.StartsWith("com", StringComparison.Ordinal) || id.StartsWith("lpt", StringComparison.Ordinal)) &&
                     id[3] >= '1' && id[3] <= '9');
        }

        public static string NormalizeRole(string kind, string role)
        {
            if (kind == "soldier") return role == "sniper" || role == "gunner" ? role : "rifle";
            return kind == "tank" || kind == "plane" ? kind : "";
        }

        public static bool InBounds(float x, float z) =>
            x >= MinX && x <= MaxX && z >= MinZ && z <= MaxZ;

        static bool Angle(float a) => a >= -36000 && a <= 36000;

        public static void Validate(MapDocument doc)
        {
            if (doc == null) throw new ArgumentException("地图文档为空");
            if (doc.version != 1 && doc.version != Version) throw new ArgumentException("不支持的地图版本 " + doc.version);
            if (!IsValidId(doc.id)) throw new ArgumentException("地图 ID 须以小写字母或数字开头，仅允许 a-z、0-9、- 和 _，最长 32 位");
            if (string.IsNullOrWhiteSpace(doc.name) || doc.name.Length > 64)
                throw new ArgumentException("地图名称须在 1 到 64 个字符之间");
            if (doc.sites == null || doc.sites.Length > MaxSites) throw new ArgumentException("请提供 sites 数组，最多 256 个物件");
            int actors = 0;
            for (int i = 0; i < doc.sites.Length; i++)
            {
                var s = doc.sites[i];
                if (s == null || Array.IndexOf(Kinds, s.kind) < 0)
                    throw new ArgumentException($"物件 {i + 1} 类型无效");
                if (!InBounds(s.x, s.z) || !Angle(s.angle)) throw new ArgumentException($"物件 {i + 1} 坐标或角度无效");
                if (!string.IsNullOrEmpty(s.role) && NormalizeRole(s.kind, s.role) != s.role)
                    throw new ArgumentException($"物件 {i + 1} 的角色类型无效");
                if (NormalizeRole(s.kind, s.role).Length != 0 && ++actors > MaxActors)
                    throw new ArgumentException("每张地图最多 32 个敌方单位");
            }
            int heights = doc.heightsDm?.Length ?? 0, roads = doc.roads?.Length ?? 0;
            if (doc.version == 1 && (heights != 0 || roads != 0 || doc.spawnX != 0 || doc.spawnZ != 0 ||
                doc.spawnYaw != 0 || doc.goalRadius != 0 || doc.goalX != 0 || doc.goalZ != 0))
                throw new ArgumentException("请先升级地图到版本 2");
            if (!InBounds(doc.spawnX, doc.spawnZ) || !Angle(doc.spawnYaw)) throw new ArgumentException("出生位置或朝向无效");
            if (!InBounds(doc.goalX, doc.goalZ) || !(doc.goalRadius == 0 || doc.goalRadius >= 1 && doc.goalRadius <= 20))
                throw new ArgumentException("终点须在地图内，半径为 1 到 20 米或 0（关闭）");
            if (heights != 0 && heights != MapSurface.Cols * MapSurface.Rows) throw new ArgumentException("地形应有 33 × 30 个高程");
            for (int i = 0; i < heights; i++)
                if (doc.heightsDm[i] < -40 || doc.heightsDm[i] > 80) throw new ArgumentException($"高程 {i} 超出 -4 至 8 米");
            if (roads > 32) throw new ArgumentException("最多 32 条路");
            for (int i = 0; i < roads; i++)
            {
                var r = doc.roads[i];
                if (r?.points == null || r.points.Length < 2 || r.points.Length > 64 || !(r.width >= 1 && r.width <= 16))
                    throw new ArgumentException($"道路 {i + 1} 需要 2 到 64 个点，路宽 1 到 16 米");
                for (int j = 0; j < r.points.Length; j++)
                {
                    var p = r.points[j];
                    if (!InBounds(p.x, p.z)) throw new ArgumentException($"道路 {i + 1} 的点 {j + 1} 超出地图");
                    if (j == 0) continue;
                    float dx = p.x - r.points[j - 1].x, dz = p.z - r.points[j - 1].z;
                    if (dx * dx + dz * dz < .25f) throw new ArgumentException($"道路 {i + 1} 相邻点应间隔至少 0.5 米");
                }
            }
        }
    }
}
