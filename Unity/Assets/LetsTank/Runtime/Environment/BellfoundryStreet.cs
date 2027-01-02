using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace LetsTank
{
    // The set dressing never becomes a Site. Damage, line of sight and map
    // revisions remain entirely owned by the original battlefield document.
    internal sealed class BellfoundryStreet : IDisposable
    {
        [Serializable] sealed class Placement
        {
            public string model, extra;
            public float x, z, yaw, scale;
            public bool flip;
        }

        [Serializable] sealed class Layout
        {
            public Placement[] facades, props;
        }

        const string Library = "BellfoundryBuildings/";
        const string FrontLibrary = "Bellfoundry/Front/";
        static readonly string[] Ruins = { "ruin_a", "ruin_b", "ruin_c", "ruin_d" };
        readonly Material masonry;
        readonly Dictionary<Vector2, Placement> facades = new Dictionary<Vector2, Placement>();
        readonly Dictionary<string, GameObject> sources = new Dictionary<string, GameObject>();
        readonly List<Light> lamps = new List<Light>();
        readonly List<Vector3> embers = new List<Vector3>();
        public IReadOnlyList<Vector3> Embers => embers;
        readonly Transform scene;
        readonly ParticleSystem rain;
        readonly Material droplets;
        readonly MeshRenderer bellRing, boilerRing;
        readonly Mesh bellMesh, boilerMesh;
        readonly Material waiting, powered;
        Vector3 lastFocus = Vector3.positiveInfinity;

        // HUD copy only. Gate activation and completion use the shared simulation.
        public static string Objective(Vector3 tank, bool arrived)
        {
            if (arrived) return "雾港  /  车组已抵达海关";
            if (tank.z > 45 && tank.x > 30) return "海关闸口  /  驶入北侧标记区";
            if (tank.x > 17 && tank.z < 31) return "锅炉房  /  整备后原路返回";
            if (tank.z > 32 && tank.x > 9) return "海关横街  /  留意东侧来车";
            if (tank.z > 23) return "铸钟厂  /  向东驶往海关";
            if (tank.x < -19 && tank.z > 3) return "后街  /  向北绕过钟楼";
            if (tank.x < -21 && tank.z > -11) return "分岔口  /  北走后街，东走正街";
            if (tank.z < -10) return "电车总站  /  驾车前往海关";
            return "铸钟街  /  沿电车轨道向北";
        }

        public BellfoundryStreet(Transform parent, MapDocument map)
        {
            scene = Art.Group("铸钟街街景", parent);
            var data = Resources.Load<TextAsset>("BellfoundryStreet");
            if (!data) { Debug.LogWarning("BellfoundryStreet layout is missing"); return; }
            var layout = JsonUtility.FromJson<Layout>(data.text);
            foreach (var f in layout.facades) facades[new Vector2(f.x, f.z)] = f;
            bool locks = BellfoundryLocks.Matches(map.id);
            if (map.id == BellfoundryLocks.FrontId)
            {
                var frontShader = Resources.Load<Shader>(FrontLibrary + "FrontMasonry");
                var atlas = Resources.Load<Texture2D>(FrontLibrary + "FrontAtlas");
                if (frontShader && atlas)
                    masonry = new Material(frontShader) { name = "湿砖与焦木", mainTexture = atlas, enableInstancing = true };
            }
            if (locks)
            {
                var extra = Resources.Load<TextAsset>("BellfoundryLocks");
                if (extra)
                {
                    var additions = JsonUtility.FromJson<Layout>(extra.text);
                    foreach (var f in additions.facades)
                    {
                        var socket = new Vector2(f.x, f.z);
                        if (!facades.ContainsKey(socket)) facades.Add(socket, f);
                    }
                }
                waiting = MarkerMaterial(masonry ? new Color(.69f,.52f,.24f) : new Color(1f,.46f,.08f));
                powered = MarkerMaterial(masonry ? new Color(.24f,.65f,.46f) : new Color(.14f,.94f,.62f));
                bellRing = Marker(map, BellfoundryLocks.Bell, out bellMesh);
                boilerRing = Marker(map, BellfoundryLocks.Boiler, out boilerMesh);
            }
            if (masonry)
            {
                var dress = Resources.Load<TextAsset>("FrontDress");
                int piles = 0;
                if (dress) foreach (var item in JsonUtility.FromJson<Layout>(dress.text).props)
                {
                    var position = MapSurface.World(map, item.x, item.z);
                    var prop = Ruin(scene, item.model, position, item.yaw, item.scale);
                    if (prop && item.model == "wreck_heap" && piles++ % 4 == 0)
                        embers.Add(position + Vector3.up * (.57f * item.scale));
                }
            }
            else foreach (var p in layout.props)
            {
                // Keep the new breach lane clear without moving the original street lamp.
                var position = locks && p.model == "gas_lamp" && p.x == 12 && p.z == -25
                    ? MapSurface.World(map,11.2f,-19.1f) : MapSurface.World(map,p.x,p.z);
                var item = Place(scene, p.model, position, p.yaw);
                if (!item) continue;
                if (p.model == "gas_lamp") Lamp(item, 3.45f, new Color(1f,.62f,.29f), 11f, 13f);
                if (p.model == "signal") Lamp(item, 3f, new Color(.26f,1f,.78f), 6f, 6f);
            }
            var shader = Resources.Load<Shader>("BellfoundryDrizzle");
            if (!shader) return;
            droplets = new Material(shader) { name = "雾港细雨" };
            rain = Drizzle();
        }

        static Material MarkerMaterial(Color tint)
        {
            var mat = new Material(Art.Paint(tint));
            mat.EnableKeyword("_EMISSION");
            mat.SetColor("_EmissionColor", tint * 1.6f);
            return mat;
        }

        // The radius extends partly under the two houses flanking the narrow
        // alley. A smaller centre ring stays fully visible on the paving.
        MeshRenderer Marker(MapDocument map, BellfoundryLocks.Point point, out Mesh mesh)
        {
            var root = Art.Group(point.name + "供电区", scene);
            root.localPosition = MapSurface.World(map, point.x, point.z);
            const int segments = 64;
            var vertices = new Vector3[segments * 4];
            var indices = new int[segments * 12];
            for (int band = 0; band < 2; ++band)
            for (int i = 0; i < segments; ++i)
            {
                float angle = i * 2 * Mathf.PI / segments;
                int a = 2 * (band * segments + i), b = 2 * (band * segments + (i+1) % segments), k = a * 3;
                float outer = band == 0 ? BellfoundryLocks.Radius : .76f;
                float width = band == 1 ? .08f : i % 8 == 0 ? .4f : .12f;
                for (int edge = 0; edge < 2; edge++)
                {
                    float radius = edge == 0 ? outer - width : outer;
                    var p = MapSurface.World(map, point.x + Mathf.Sin(angle) * radius, point.z - Mathf.Cos(angle) * radius);
                    vertices[a + edge] = p - root.localPosition + Vector3.up * .055f;
                }
                indices[k] = a; indices[k+1] = a+1; indices[k+2] = b;
                indices[k+3] = b; indices[k+4] = a+1; indices[k+5] = b+1;
            }
            mesh = new Mesh { name = root.name, vertices = vertices, triangles = indices };
            mesh.RecalculateNormals();
            root.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = root.gameObject.AddComponent<MeshRenderer>();
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            renderer.sharedMaterial = waiting;
            return renderer;
        }

        Transform Place(Transform parent, string name, Vector3 offset, float yaw)
        {
            if (!sources.TryGetValue(name, out var prefab))
            {
                sources[name] = prefab = Resources.Load<GameObject>(Library + name);
                if (!prefab) Debug.LogWarning("Missing street model " + name);
            }
            if (!prefab) return null;
            var t = Object.Instantiate(prefab,parent,false).transform;
            t.name = name;
            t.localPosition = offset;
            t.localRotation = Quaternion.Euler(0,yaw,0);
            return t;
        }

        Transform Ruin(Transform parent, string name, Vector3 position, float yaw, float scale = 1)
        {
            if (!sources.TryGetValue(name, out var prefab))
                sources[name] = prefab = Resources.Load<GameObject>(FrontLibrary + name);
            if (!prefab) return null;
            var instance = Object.Instantiate(prefab, parent, false).transform;
            instance.name = name;
            instance.localPosition = position;
            instance.localRotation = Quaternion.Euler(0, yaw, 0) * instance.localRotation;
            instance.localScale *= scale > 0 ? scale : 1;
            foreach (var renderer in instance.GetComponentsInChildren<MeshRenderer>(true))
            {
                renderer.sharedMaterial = masonry;
                if (name == "shell_crater" || name == "barbed_wire")
                    renderer.shadowCastingMode = ShadowCastingMode.Off;
            }
            return instance;
        }

        public Transform Bind(Site site, Transform parent)
        {
            if (masonry)
            {
                if (site.kind == "wire") return Ruin(parent, "barbed_wire", Vector3.zero, 0);
                if (site.kind == "palm") return Ruin(parent, "dead_ash", Vector3.zero, 0);
                if (site.kind == "wall") return Ruin(parent, "broken_wall", Vector3.zero, 0);
            }
            if (site.kind == "wall") return Place(parent, "brick_wall", Vector3.zero, 0);
            if (site.kind != "house" && site.kind != "tower") return null;
            // Match by authored socket, never by index. Reordering the workbench
            // list or inserting another actor cannot turn a house into a tower.
            facades.TryGetValue(new Vector2(site.origin.x, -site.origin.z), out var p);
            string model = p?.model;
            bool tower = site.kind == "tower";
            if (model == null || tower != (model == "clocktower" || model == "chimney_stack"))
            {
                model = tower ? "clocktower" : "house_narrow";
                p = null;
            }
            if (masonry)
            {
                if (tower) return model == "chimney_stack"
                    ? Ruin(parent, "ruin_stack", Vector3.zero, 0)
                    : Ruin(parent, "ruin_spire", Vector3.zero, 0, .4f);
                int key = Mathf.RoundToInt(site.origin.x * 13 + site.origin.z * 7);
                return Ruin(parent, Ruins[Mathf.Abs(key) % Ruins.Length], Vector3.zero, p != null && p.flip ? 180 : 0);
            }
            var facade = Place(parent, model, Vector3.zero, p != null && p.flip ? 180 : 0);
            if (facade && !string.IsNullOrEmpty(p?.extra))
            {
                var ledge = p.extra == "arch_porch" ? new Vector3(0,0,2.97f) : new Vector3(0,2.72f,2.72f);
                Place(facade,p.extra,ledge,0);
            }
            return facade;
        }

        void Lamp(Transform parent, float height, Color color, float range, float power)
        {
            var t = Art.Group("灯芯",parent);
            t.localPosition = Vector3.up * height;
            var light = t.gameObject.AddComponent<Light>();
            light.type = LightType.Point;
            light.color = color;
            light.intensity = power;
            light.range = range;
            light.shadows = LightShadows.None;
            light.enabled = false;
            lamps.Add(light);
        }

        ParticleSystem Drizzle()
        {
            var root = Art.Group("细雨",scene);
            var system = root.gameObject.AddComponent<ParticleSystem>();
            system.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = system.main;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.loop = true;
            main.startSpeed = 0;
            main.startLifetime = 1.2f;
            main.startSize = .016f;
            main.maxParticles = 900;
            main.startColor = masonry ? new Color(.86f,.88f,.88f,.34f) : new Color(.73f,.83f,1f,.24f);
            var shape = system.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(28,1,28);
            var velocity = system.velocityOverLifetime;
            velocity.enabled = true;
            velocity.space = ParticleSystemSimulationSpace.World;
            velocity.x = 1.6f; velocity.y = -12; velocity.z = .5f;
            var emission = system.emission;
            emission.rateOverTime = 680;
            var renderer = root.GetComponent<ParticleSystemRenderer>();
            renderer.renderMode = ParticleSystemRenderMode.Stretch;
            renderer.velocityScale = .016f;
            renderer.lengthScale = 1;
            renderer.sharedMaterial = droplets;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            return system;
        }

        public void Follow(Vector3 focus, FieldState field)
        {
            if (bellRing)
            {
                bellRing.sharedMaterial = field.bellProgress >= 1 ? powered : waiting;
                boilerRing.sharedMaterial = field.boilerProgress >= 1 ? powered : waiting;
            }
            if (rain)
            {
                rain.transform.position = focus + Vector3.up * 11;
                if (!rain.isPlaying) rain.Play();
            }
            if ((focus-lastFocus).sqrMagnitude < 2.25f) return;
            lastFocus = focus;
            // Cap realtime lights for the project's forward renderer. Emissive
            // glass remains visible far beyond the active lighting radius.
            foreach (var lamp in lamps)
            {
                float d = (lamp.transform.position-focus).sqrMagnitude;
                int closer = 0;
                if (d < 26*26)
                    foreach (var other in lamps)
                    {
                        if (other == lamp) continue;
                        float d2 = (other.transform.position-focus).sqrMagnitude;
                        if (d2 < d || (d2 == d && other.GetInstanceID() < lamp.GetInstanceID()))
                            if (++closer == 6) break;
                    }
                lamp.enabled = d < 26*26 && closer < 6;
            }
        }

        public void Dispose()
        {
            if (bellMesh) Object.Destroy(bellMesh);
            if (boilerMesh) Object.Destroy(boilerMesh);
            if (waiting) Object.Destroy(waiting);
            if (powered) Object.Destroy(powered);
            if (droplets) Object.Destroy(droplets);
            if (masonry) Object.Destroy(masonry);
            // FieldView owns the scene root and all instances attached to it.
        }
    }
}
