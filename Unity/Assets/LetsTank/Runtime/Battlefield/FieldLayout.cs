using UnityEngine;

namespace LetsTank
{
    // Coordinates match range.js and drillLayout.js in the v0.22 reference.
    // Authored yaw and Z are reflected once here. Only mutable state is replicated.
    internal sealed class Site
    {
        public readonly string kind, label, role;
        public readonly Vector3 origin, size;
        public readonly float yaw;
        public readonly int health, unit;
        public bool Masonry => kind == "house" || kind == "wall";
        public bool Wreck => kind == "tank" || kind == "plane";

        public Site(string kind, float x, float z, float angle, int unit = -1, string role = "", float elevation = 0)
        {
            this.kind = kind;
            this.unit = unit;
            this.role = role;
            origin = new Vector3(x, elevation, -z);
            yaw = 180f - angle * Mathf.Rad2Deg;
            switch (kind)
            {
                case "paper": label = "固定靶"; health = 1; size = new Vector3(1.54f, 2.23f, 0.12f); break;
                case "tank": label = "敌军坦克"; health = 160; size = new Vector3(3f, 2.6f, 5.8f); break;
                case "plane": label = "战斗机"; health = 100; size = new Vector3(10f, 2.8f, 9f); break;
                case "soldier": label = "敌军步兵"; health = 100; size = new Vector3(0.66f, 1.8f, 0.58f); break;
                case "palm": label = "椰枣树"; health = 48; size = new Vector3(0.58f, 6f, 0.58f); break;
                case "wall": label = "土墙"; health = 65; size = new Vector3(3.2f, 1.6f, 0.5f); break;
                case "crate": label = "木箱"; health = 25; size = new Vector3(1.2f, 1.2f, 1.2f); break;
                case "drum": label = "油桶"; health = 22; size = new Vector3(0.78f, 1.12f, 0.78f); break;
                case "sandbags": label = "沙袋"; health = 65; size = new Vector3(3.2f, 1f, 0.7f); break;
                case "tower": label = "哨塔"; health = 95; size = new Vector3(3f, 7.3f, 3f); break;
                case "truck": label = "补给卡车"; health = 85; size = new Vector3(2.35f, 2.6f, 5.6f); break;
                case "flak": label = "高射炮"; health = 72; size = new Vector3(2.8f, 2.2f, 3f); break;
                case "wire": label = "铁丝网"; health = 28; size = new Vector3(3.4f, 1.1f, 0.5f); break;
                case "cache": label = "军需物资"; health = 38; size = new Vector3(2f, 1.45f, 1.6f); break;
                case "house": label = "土屋"; health = 140; size = new Vector3(6f, 4.3f, 5f); break;
                case "tent": label = "军帐"; health = 38; size = new Vector3(5f, 2.7f, 4f); break;
                case "gate": label = "道闸"; health = 32; size = new Vector3(6f, 1.23f, 0.28f); break;
                default: throw new System.ArgumentException(kind);
            }
            if (role == "sniper") label = "敌军狙击手";
            if (role == "gunner") label = "敌军机枪手";
        }
    }

    internal static class FieldLayout
    {
        static readonly Site[] Empty = new Site[0];
        public static Site[] For(int mode) => mode == 0 ? Empty : mode == 3 ? Range : Africa;
        public static Site[] For(WorldState w) =>
            w == null ? Empty : w.mode == MapLibrary.CustomMode ? MapLibrary.Sites(w.mapId) : For(w.mode);

        static readonly Site[] Range = {
            new Site("soldier", 0f, -10f, 0f, 0, "rifle"),
            new Site("soldier", -5.8f, -22f, 0f, 1, "gunner"),
            new Site("soldier", 5.6f, -22f, 0f, 2, "rifle"),
            new Site("soldier", -3f, -44f, 0f, 3, "sniper"),
            new Site("paper", -6f, -7f, 0.708f),
            new Site("paper", 6f, -7f, -0.708f),
            new Site("sandbags", -4.45f, -2.6f, -0.13f),
            new Site("sandbags", 4.45f, -2.6f, 0.13f),
            new Site("crate", -6.86f, -2.16f, 0.17f),
            new Site("crate", 7.02f, -2.09f, -0.14f),
            new Site("tent", -13.72f, 0.58f, 1.58f),
            new Site("truck", 13.75f, 0.68f, -1.23f),
            new Site("sandbags", -13.8f, -7.34f, 0f),
            new Site("crate", 13.9f, -9.4f, 0.3f),
            new Site("palm", -14.42f, -13.23f, 0f),
            new Site("palm", 13.54f, -13.21f, 0f),
            new Site("tower", -13.73f, -17.35f, 0.27f),
            new Site("tent", 13.93f, -18.44f, -0.58f),
            new Site("sandbags", -13.8f, -24.02f, 0.24f),
            new Site("crate", 12.04f, -27.12f, -0.25f),
            new Site("truck", -13.77f, -30.76f, 0.43f),
            new Site("palm", 13.55f, -31.06f, 0f),
            new Site("tent", -13.58f, -41.26f, 0.39f),
            new Site("palm", -14.3f, -48.56f, 0f),
            new Site("sandbags", 13.33f, -43.72f, 0.18f),
            new Site("tower", 13.6f, -51.8f, -0.46f),
            new Site("crate", -9.7f, -54f, 0.65f),
            new Site("crate", -11.36f, -53.88f, -0.19f),
            new Site("sandbags", -3.45f, -55f, -0.05f),
            new Site("sandbags", 3.45f, -55f, 0.05f),
        };

        static readonly Site[] Africa = {
            new Site("tank", 0f, -34f, -0.53f, 0, "tank"),
            new Site("tank", -31f, -49f, 0.58f, 1, "tank"),
            new Site("plane", 23f, -36f, -0.48f, 2, "plane"),
            new Site("plane", 42f, -62f, 0.28f, 3, "plane"),
            new Site("soldier", -4.65f, -15f, 0.28f, 4, "rifle"),
            new Site("soldier", 4.2f, -19f, -0.45f, 5, "rifle"),
            new Site("soldier", -10f, -23f, 0.42f, 6, "rifle"),
            new Site("soldier", 9f, -30f, -0.51f, 7, "rifle"),
            new Site("soldier", 18f, -38f, -0.75f, 8, "rifle"),
            new Site("soldier", -24f, -37f, 0.2f, 9, "rifle"),
            new Site("soldier", -19f, 9f, 2.54f, 10, "rifle"),
            new Site("crate", -6.3f, -12f, 0.16f),
            new Site("crate", -7.8f, -12f, -0.25f),
            new Site("drum", -5.18f, -12.54f, 0f),
            new Site("drum", -6.35f, -13.16f, 0f),
            new Site("sandbags", -9.96f, -19f, 0.15f),
            new Site("wall", 4f, -16f, 0.12f),
            new Site("wall", 7.17f, -16.37f, 0.12f),
            new Site("crate", 6.5f, -15f, -0.2f),
            new Site("drum", 8.52f, -15.2f, 0f),
            new Site("tower", 11f, -24f, 0.15f),
            new Site("house", -15f, -27f, 0.25f),
            new Site("house", -21f, -30f, 0.25f),
            new Site("palm", -10.65f, -26f, 0f),
            new Site("palm", -16f, -22f, 0f),
            new Site("palm", -24f, -23f, 0f),
            new Site("wall", -24f, -25f, 0f),
            new Site("wall", -27.18f, -25f, 0f),
            new Site("house", -8.9f, -43f, 0.35f),
            new Site("house", -3.5f, -48f, 0.05f),
            new Site("palm", -6.5f, -38f, 0f),
            new Site("palm", -5f, -42f, 0f),
            new Site("house", 7f, -51f, -0.35f),
            new Site("gate", 10f, -7f, 0f),
            new Site("sandbags", 14.53f, -7f, 0f),
            new Site("crate", 6.25f, -7.13f, 0f),
            new Site("drum", 15.5f, -8.5f, 0f),
            new Site("tent", 13f, -39f, -0.37f),
            new Site("tent", 13f, -47f, -0.37f),
            new Site("crate", 16f, -34f, 0f),
            new Site("drum", 16.8f, -33f, 0f),
            new Site("tent", 34f, -27f, 0.55f),
            new Site("tent", 37f, -35f, 0.55f),
            new Site("tower", 34f, -49f, 0f),
            new Site("palm", -31f, -17f, 0f),
            new Site("house", -33f, -8f, 1.56f),
            new Site("house", -32f, -1f, 1.47f),
            new Site("wall", -27f, -4f, 1.55f),
            new Site("palm", -26f, 2f, 0f),
            new Site("tent", -22f, 10f, 2.38f),
            new Site("crate", -18f, 8f, 0f),
            new Site("drum", -17f, 8f, 0f),
            new Site("palm", -25f, 13f, 0f),
            new Site("sandbags", 3f, 18f, 0.2f),
            new Site("tower", -8f, 23f, 2.8f),
            new Site("tank", 5f, 32f, 2.8f, 11, "tank"),
            new Site("soldier", 2f, 20f, 3.05f, 12, "rifle"),
            new Site("tent", 35f, 18f, 3.3f),
            new Site("palm", 39f, 11f, 0f),
            new Site("palm", -48f, 24f, 0f),
            new Site("palm", -51f, 27f, 0f),
            new Site("house", -50f, -40f, 0.7f),
            new Site("palm", -43f, -42f, 0f),
            new Site("tower", -18f, -64f, -0.76f),
            new Site("house", -22f, -70f, 0.2f),
            new Site("soldier", -12f, -40f, 0.28f, 13, "sniper"),
            new Site("soldier", 33f, -54f, -0.55f, 14, "sniper"),
            new Site("soldier", 15f, -23f, -0.51f, 15, "gunner"),
            new Site("soldier", -19f, -24f, 0.67f, 16, "gunner"),
            new Site("truck", -13.7f, -10.4f, 0.49f),
            new Site("cache", -11.4f, -9.1f, -0.17f),
            new Site("drum", -12.3f, -7.15f, 0f),
            new Site("wire", -17f, -14f, 0.35f),
            new Site("wire", -20.8f, -12.75f, 0.28f),
            new Site("truck", -27.7f, -14.3f, -0.54f),
            new Site("crate", -28.3f, -10f, 0f),
            new Site("cache", -30.6f, -11f, 0.48f),
            new Site("wire", -35f, -19f, 0.3f),
            new Site("tent", -43.8f, -23f, 0.82f),
            new Site("flak", -39f, -27f, -0.46f),
            new Site("sandbags", -38f, -24f, -0.63f),
            new Site("drum", -42.6f, -27.7f, 0f),
            new Site("truck", -45f, -32f, 0.22f),
            new Site("wire", -48f, -30.3f, 0.74f),
            new Site("wall", -34f, -36f, -0.27f),
            new Site("wall", -37.14f, -36.9f, -0.27f),
            new Site("palm", -36f, -31f, 0f),
            new Site("wire", 8f, -10.9f, 0.08f),
            new Site("cache", 12.8f, -11f, 0.32f),
            new Site("truck", 16.8f, -15.1f, -0.32f),
            new Site("drum", 14.7f, -13.4f, 0f),
            new Site("flak", 14.8f, -28.7f, 0.74f),
            new Site("sandbags", 14.6f, -26.5f, -0.04f),
            new Site("cache", 12.2f, -28.3f, 0.6f),
            new Site("wire", 31.5f, -20f, -0.37f),
            new Site("wire", 34.86f, -18.8f, -0.3f),
            new Site("truck", 34f, -41f, 1.32f),
            new Site("cache", 38.3f, -42f, -0.37f),
            new Site("drum", 37f, -40.6f, 0f),
            new Site("flak", 43f, -47f, -0.46f),
            new Site("sandbags", 40.42f, -46f, 1.18f),
            new Site("drum", 45.1f, -46.2f, 0f),
            new Site("wire", 50f, -58f, 1.3f),
            new Site("cache", 34f, -58f, -0.34f),
            new Site("tent", 37f, -70f, 2.71f),
            new Site("sandbags", -7f, -33f, 0.49f),
            new Site("wire", -5f, -29f, 0.21f),
            new Site("cache", -9.3f, -34f, 0.32f),
            new Site("drum", -8.7f, -32.3f, 0f),
            new Site("sandbags", 7f, -35f, -0.7f),
            new Site("crate", 7.7f, -37f, 0f),
            new Site("tent", -5.3f, -63f, 1.45f),
            new Site("truck", 2.4f, -67f, -0.65f),
            new Site("wire", -3f, -59f, 0.25f),
            new Site("drum", 4.74f, -68f, 0f),
            new Site("cache", 3f, -63f, 0.5f),
            new Site("flak", 12f, -70f, 0.2f),
            new Site("wire", -8.6f, 12f, 0.42f),
            new Site("sandbags", -11.5f, 14f, 0.7f),
            new Site("tent", -15f, 19f, -0.84f),
            new Site("truck", -18.5f, 15.5f, -1.35f),
            new Site("cache", -21f, 17f, 0f),
            new Site("drum", -22f, 15.46f, 0f),
            new Site("truck", 13f, 17f, -0.72f),
            new Site("wire", 11f, 11f, 0.28f),
            new Site("crate", 14.9f, 13f, 0f),
            new Site("flak", 31f, 5f, 1.1f),
            new Site("sandbags", 29f, 7f, 0.8f),
            new Site("tent", 39f, 23f, 2.7f),
        };

    }
}
