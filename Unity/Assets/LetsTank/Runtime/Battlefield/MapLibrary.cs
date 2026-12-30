using System;
using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    // Authored map data uses the editor's top-down coordinates: +X right, +Z down,
    // angle in degrees clockwise. Site reflects Z and converts yaw once at build time.
    [Serializable]
    public sealed class MapSite
    {
        public string kind = "crate";
        public float x, z, angle;
        public string role = "";
    }

    [Serializable]
    public sealed class MapDocument
    {
        public int version = 1;
        public string id = "";
        public string name = "";
        public MapSite[] sites = new MapSite[0];
    }

    // Custom maps live beside the frozen legacy layouts instead of replacing them.
    // Only mode 4 resolves through this library; modes 1, 2 and 3 keep their arrays.
    public static class MapLibrary
    {
        public const int Version = 1;
        public const int CustomMode = 4;
        public const float MinX = -64f, MaxX = 64f, MinZ = -76f, MaxZ = 40f;
        public static readonly string[] Kinds = {
            "house", "wall", "sandbags", "crate", "drum", "wire", "cache", "gate",
            "tower", "tent", "truck", "flak", "palm", "paper", "soldier", "tank", "plane"
        };

        static readonly Site[] None = new Site[0];
        static readonly Dictionary<string, MapDocument> documents = new Dictionary<string, MapDocument>();
        static readonly Dictionary<string, Site[]> layouts = new Dictionary<string, Site[]>();

        public static bool IsValidId(string id)
        {
            if (string.IsNullOrEmpty(id) || id.Length > 32) return false;
            for (int i = 0; i < id.Length; i++)
            {
                char c = id[i];
                bool lower = c >= 'a' && c <= 'z';
                bool digit = c >= '0' && c <= '9';
                if (i == 0 && !(lower || digit)) return false;
                if (!(lower || digit || c == '-' || c == '_')) return false;
            }
            return true;
        }

        public static string NormalizeRole(string kind, string role)
        {
            if (kind == "soldier") return role == "sniper" || role == "gunner" ? role : "rifle";
            if (kind == "tank") return "tank";
            if (kind == "plane") return "plane";
            return "";
        }

        public static bool InBounds(float x, float z) =>
            !float.IsNaN(x) && !float.IsNaN(z) && !float.IsInfinity(x) && !float.IsInfinity(z) &&
            x >= MinX && x <= MaxX && z >= MinZ && z <= MaxZ;

        public static bool Describe(string kind, out string label, out int health, out Vector3 size)
        {
            try
            {
                var site = new Site(kind, 0, 0, 0);
                label = site.label;
                health = site.health;
                size = site.size;
                return true;
            }
            catch (ArgumentException)
            {
                label = "";
                health = 0;
                size = default;
                return false;
            }
        }

        public static void Clear()
        {
            documents.Clear();
            layouts.Clear();
        }

        public static MapDocument NewDocument(string id, string name) =>
            new MapDocument {version = Version, id = id, name = name, sites = new MapSite[0]};

        public static void Validate(MapDocument doc)
        {
            if (doc == null) throw new ArgumentException("地图文档为空");
            if (!IsValidId(doc.id)) throw new ArgumentException("地图 ID 只能使用小写字母、数字、- 和 _，且以字母或数字开头");
            if (doc.version != Version) throw new ArgumentException("不支持的地图版本：" + doc.version);
            if (string.IsNullOrWhiteSpace(doc.name)) throw new ArgumentException("地图名称不能为空");
            if (doc.sites == null) return;
            for (int i = 0; i < doc.sites.Length; i++)
            {
                var s = doc.sites[i];
                if (s == null) throw new ArgumentException("第 " + (i + 1) + " 个物件为空");
                if (!Describe(s.kind, out _, out _, out _)) throw new ArgumentException("未知物件类型：" + s.kind);
                if (!InBounds(s.x, s.z)) throw new ArgumentException("第 " + (i + 1) + " 个物件超出地图边界");
                if (float.IsNaN(s.angle) || float.IsInfinity(s.angle)) throw new ArgumentException("第 " + (i + 1) + " 个物件角度无效");
            }
        }

        static MapDocument Clone(MapDocument doc)
        {
            int count = doc.sites == null ? 0 : doc.sites.Length;
            var copy = new MapDocument {
                version = doc.version, id = doc.id, name = doc.name.Trim(), sites = new MapSite[count]
            };
            for (int i = 0; i < count; i++)
            {
                var s = doc.sites[i];
                copy.sites[i] = new MapSite {
                    kind = s.kind, x = s.x, z = s.z, angle = s.angle,
                    role = NormalizeRole(s.kind, s.role ?? "")
                };
            }
            return copy;
        }

        static Site[] BuildSites(MapDocument doc)
        {
            int count = doc.sites == null ? 0 : doc.sites.Length;
            var result = new Site[count];
            int unit = 0;
            for (int i = 0; i < count; i++)
            {
                var s = doc.sites[i];
                bool actor = s.kind == "soldier" || s.kind == "tank" || s.kind == "plane";
                result[i] = new Site(s.kind, s.x, s.z, s.angle * Mathf.Deg2Rad, actor ? unit++ : -1, s.role);
            }
            return result;
        }

        public static MapDocument Parse(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) throw new FormatException("地图文件为空");
            MapDocument doc;
            try { doc = JsonUtility.FromJson<MapDocument>(json); }
            catch (Exception e) { throw new FormatException("地图 JSON 解析失败：" + e.Message); }
            Validate(doc);
            return doc;
        }

        public static void Register(MapDocument doc)
        {
            Validate(doc);
            var copy = Clone(doc);
            layouts[copy.id] = BuildSites(copy);
            documents[copy.id] = copy;
        }

        public static MapDocument Load(string json)
        {
            var doc = Parse(json);
            Register(doc);
            return documents[doc.id];
        }

        public static bool Remove(string id)
        {
            if (string.IsNullOrEmpty(id)) return false;
            layouts.Remove(id);
            return documents.Remove(id);
        }

        public static MapDocument Find(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            return documents.TryGetValue(id, out var doc) ? doc : null;
        }

        public static MapDocument[] Documents()
        {
            var list = new List<MapDocument>(documents.Values);
            list.Sort((a, b) => string.CompareOrdinal(a.id, b.id));
            return list.ToArray();
        }

        internal static Site[] Sites(string id)
        {
            if (string.IsNullOrEmpty(id)) return None;
            return layouts.TryGetValue(id, out var sites) ? sites : None;
        }

        public static string Serialize(MapDocument doc) => JsonUtility.ToJson(doc);
    }
}
