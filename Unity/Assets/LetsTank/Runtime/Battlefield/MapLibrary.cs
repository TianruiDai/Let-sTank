using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using UnityEngine;

namespace LetsTank
{
    // One immutable registration binds a source document, its collider/actor layout
    // and its network revision. Never modify a map in place during a sortie.
    public static class MapLibrary
    {
        public const int Version = MapRules.Version, CustomMode = 4;
        public const float MinX = MapRules.MinX, MaxX = MapRules.MaxX, MinZ = MapRules.MinZ, MaxZ = MapRules.MaxZ;
        public static readonly string[] Kinds = MapRules.Kinds;
        static readonly Dictionary<string, Entry> entries = new Dictionary<string, Entry>();
        static MapDocument[] sorted = Array.Empty<MapDocument>();

        sealed class Entry
        {
            public readonly MapDocument document;
            public readonly Site[] sites;
            public readonly int actors;
            public readonly string revision;

            public Entry(MapDocument source)
            {
                document = source.Copy();
                sites = new Site[document.sites.Length];
                for (int i = 0; i < sites.Length; i++)
                {
                    var s = document.sites[i];
                    int unit = s.role == "" ? -1 : actors++;
                    sites[i] = new Site(s.kind, s.x, s.z, s.angle * Mathf.Deg2Rad, unit, s.role,
                        MapSurface.Height(document, s.x, s.z));
                }
                // Serialize normalized fields, excluding whitespace and original key order.
                using (var sha = SHA256.Create())
                    revision = Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(Serialize(document))));
            }
        }

        public static bool IsValidId(string id) => MapRules.IsValidId(id);
        public static string NormalizeRole(string kind, string role) => MapRules.NormalizeRole(kind, role);
        public static bool InBounds(float x, float z) => MapRules.InBounds(x, z);
        public static void Validate(MapDocument doc) => MapRules.Validate(doc);
        public static MapDocument Clone(MapDocument doc) => doc.Copy();
        public static MapDocument NewDocument(string id, string name) => new MapDocument { id = id, name = name };
        public static string Serialize(MapDocument doc) => JsonUtility.ToJson(doc);

        public static bool Describe(string kind, out string label, out int health, out Vector3 size)
        {
            label = ""; health = 0; size = default;
            if (Array.IndexOf(Kinds, kind) < 0) return false;
            var site = new Site(kind, 0, 0, 0);
            label = site.label; health = site.health; size = site.size;
            return true;
        }

        public static MapDocument Parse(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) throw new FormatException("地图文件为空");
            MapDocument doc;
            try { doc = JsonUtility.FromJson<MapDocument>(json); }
            catch (Exception e) { throw new FormatException("地图 JSON 解析失败 " + e.Message, e); }
            Validate(doc);
            return doc.Copy();
        }

        public static void Register(MapDocument doc)
        {
            Validate(doc);
            entries[doc.id] = new Entry(doc);
            sorted = null;
        }

        public static MapDocument Load(string json)
        {
            var doc = Parse(json);
            Register(doc);
            return doc;
        }

        public static void Clear()
        {
            entries.Clear();
            sorted = Array.Empty<MapDocument>();
        }

        public static bool Remove(string id)
        {
            if (string.IsNullOrEmpty(id) || !entries.Remove(id)) return false;
            sorted = null;
            return true;
        }

        static Entry Get(string id) => id != null && entries.TryGetValue(id, out var entry) ? entry : null;
        public static string Revision(string id) => Get(id)?.revision ?? "";
        public static MapDocument Find(string id) => Get(id)?.document.Copy();
        internal static MapDocument For(WorldState w) => w != null && w.mode == CustomMode ? Get(w.mapId)?.document : null;
        internal static float Ground(WorldState w, Vector3 p) => MapSurface.Height(For(w), p.x, -p.z);
        internal static Site[] Sites(string id) => Get(id)?.sites ?? Array.Empty<Site>();

        internal static bool Accepts(WorldState w)
        {
            if (w.mode != CustomMode) return w.mode >= 0 && w.mode <= 3;
            var entry = Get(w.mapId);
            return entry != null && entry.revision == w.mapRevision &&
                w.field?.hp?.Length == entry.sites.Length && w.field.holes?.Length == entry.sites.Length &&
                w.field.units?.Length == entry.actors;
        }

        // Read only inside the runtime. Editor and test consumers receive independent copies.
        internal static MapDocument[] Menu()
        {
            if (sorted != null) return sorted;
            var list = new List<MapDocument>(entries.Count);
            foreach (var entry in entries.Values) list.Add(entry.document);
            list.Sort((a, b) => string.CompareOrdinal(a.id, b.id));
            return sorted = list.ToArray();
        }
        public static MapDocument[] Documents() => Array.ConvertAll(Menu(), doc => doc.Copy());
    }
}
