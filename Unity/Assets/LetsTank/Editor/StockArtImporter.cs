using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace LetsTank.Editor
{
    /// <summary>
    /// Converts the versioned Blender exports to native, editable Unity assets.
    /// This is deliberately a reader for our export profile, not a general glTF loader.
    /// New teammate art belongs in Assets, outside the regenerated directory.
    /// </summary>
    public static class StockArtImporter
    {
        const string Generated = "Assets/LetsTank/Generated";
        const string Output = Generated + "/Resources/Stock";
        const string PaintPath = "Assets/LetsTank/Art/StockPaint.shader";
        const string Version = "6";
        static bool importing;

        // ProjectSetup calls Ensure() after package import and before builds.
        [MenuItem("Lets Tank/Rebuild stock art")]
        public static void Rebuild() => Import(true);

        public static void Ensure() => Import(false);

        static void Import(bool force)
        {
            if (importing) return;
            importing = true;
            try
            {
                string source = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "art", "runtime", "rainbird07"));
                var shader = AssetDatabase.LoadAssetAtPath<Shader>(PaintPath);
                if (!shader) throw new FileNotFoundException("Missing stock art shader", PaintPath);
                Folder(Output);
                // The rigid infantry parts are additive. They never replace the
                // editable skinned crew or change the required stock pack list.
                foreach (string pack in ProjectSetup.Packs.Concat(new[] { "fieldCrew" }))
                {
                    string path = Path.Combine(source, pack + ".glb.gz");
                    // Retain the original rigs and fallback packs for old projects.
                    if (pack=="sherman" || pack=="opposition" || pack=="fieldCrew" ||
                        pack=="guns" || pack=="hands" || pack=="cabin" || pack=="items")
                    {
                        string field = Path.GetFullPath(Path.Combine(source, "..", "frontline", pack + ".glb.gz"));
                        if (File.Exists(field)) path=field;
                        else if (pack=="fieldCrew") continue;
                    }
                    if (!File.Exists(path))
                        throw new FileNotFoundException("Open Unity/ inside the full Let-sTank repository, including art/runtime/rainbird07.", path);
                    string stampPath = "Library/LetsTank-" + pack + ".stamp";
                    string stamp;
                    string liner = pack=="cabin" ? File.ReadAllText(Path.GetFullPath(
                        Path.Combine(source, "..", "..", "rainbird07", "liner.json"))) : null;
                    using (var sha = SHA256.Create())
                    using (var input = File.OpenRead(path))
                        stamp = Version + "-" + Convert.ToBase64String(sha.ComputeHash(input));
                    if (pack=="fieldCrew" || pack=="guns" || pack=="hands")
                        stamp += "-surface3";
                    if (liner != null)
                        using (var digest = SHA256.Create())
                            stamp += "-" + Convert.ToBase64String(digest.ComputeHash(Encoding.UTF8.GetBytes(liner)));
                    string prefab = Output + "/" + pack + ".prefab";
                    if (!force && File.Exists(stampPath) && File.ReadAllText(stampPath) == stamp &&
                        AssetDatabase.LoadAssetAtPath<GameObject>(prefab)) continue;

                    string dir = Generated + "/Stock/" + pack;
                    Folder(dir);
                    var scene = EditorSceneManager.NewPreviewScene();
                    try
                    {
                        new StockGlb(path, dir).Build(pack, scene, shader, prefab, liner);
                        File.WriteAllText(stampPath, stamp);
                    }
                    catch (Exception e)
                    {
                        throw new InvalidDataException("Unable to import the " + pack + " stock export. " + e.Message, e);
                    }
                    finally { EditorSceneManager.ClosePreviewScene(scene); }
                }
            }
            finally { importing = false; }
        }

        static void Folder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            int slash = path.LastIndexOf('/');
            if (slash == -1) throw new IOException("Invalid asset folder " + path);
            string parent = path.Substring(0, slash);
            Folder(parent);
            if (string.IsNullOrEmpty(AssetDatabase.CreateFolder(parent, path.Substring(slash + 1))))
                throw new IOException("Could not create " + path);
        }
    }

    sealed class StockGlb
    {
        readonly JObject doc;
        readonly byte[] bin;
        readonly string dir;
        readonly bool frontlineSource;
        bool kitSurfaces, gloveSurfaces, weaponSurfaces;
        // Translate each exporter into the surface IDs used by StockPaint.
        // Crew IDs already match. Glove rubber must not inherit visor glass.
        // Glove order matches makeForgeHands. Slot 6 is reserved.
        static readonly int[] GloveCodes = { 1, 0, 2, 7, 3, 7, 7, 7, 10 };
        // Forge order is steel, rubber, wood, cloth, glass, brass, polished, coated.
        static readonly int[] WeaponCodes = { 6, 3, 5, 7, 4, 2, 11, 8 };
        Transform[] nodes;
        Material[] materials;
        Mesh[] meshes;

        public StockGlb(string path, string output)
        {
            dir = output;
            frontlineSource = Path.GetFileName(Path.GetDirectoryName(path)) == "frontline";
            using (var file = File.OpenRead(path))
            using (var stream = new GZipStream(file, CompressionMode.Decompress))
            using (var input = new BinaryReader(stream))
            {
                if (input.ReadUInt32() != 0x46546C67 || input.ReadUInt32() != 2)
                    throw new InvalidDataException("Expected glTF binary version 2.");
                int size = input.ReadInt32();
                var json = ReadChunk(input, 0x4E4F534A, 8 << 20);
                bin = ReadChunk(input, 0x004E4942, 64 << 20);
                if (size != 28 + json.Length + bin.Length || stream.ReadByte() != -1)
                    throw new InvalidDataException("Invalid GLB byte count.");
                doc = JObject.Parse(Encoding.UTF8.GetString(json));
            }
            if (doc["extensionsRequired"] != null || doc["images"] != null ||
                ((JArray)doc["buffers"]).Count != 1 || doc["buffers"][0]["uri"] != null)
                throw new InvalidDataException("Stock packs must be self-contained vertex-colour exports.");
        }

        static byte[] ReadChunk(BinaryReader reader, uint kind, int limit)
        {
            int length = reader.ReadInt32();
            if (length < 1 || length > limit || reader.ReadUInt32() != kind)
                throw new InvalidDataException("Unexpected GLB chunk.");
            var data = reader.ReadBytes(length);
            if (data.Length != length) throw new EndOfStreamException();
            return data;
        }

        // Keep asset GUIDs on re-import so existing prefab variants stay connected.
        T Save<T>(T value, string file) where T : Object
        {
            string path = dir + "/" + file;
            var existing = AssetDatabase.LoadAssetAtPath<T>(path);
            if (!existing)
            {
                AssetDatabase.CreateAsset(value, path);
                return value;
            }
            EditorUtility.CopySerialized(value, existing);
            EditorUtility.SetDirty(existing);
#if UNITY_2021_2_OR_NEWER
            AssetDatabase.SaveAssetIfDirty(existing);
#else
            AssetDatabase.SaveAssets();
#endif
            Object.DestroyImmediate(value);
            return existing;
        }

        public void Build(string pack, Scene scene, Shader shader, string prefab, string liner)
        {
            kitSurfaces = frontlineSource && (pack == "fieldCrew" || pack == "guns" || pack == "hands");
            gloveSurfaces = kitSurfaces && pack == "hands";
            weaponSurfaces = kitSurfaces && pack == "guns";
            var root = new GameObject(pack);
            SceneManager.MoveGameObjectToScene(root, scene);
            var raw = (JArray)doc["nodes"];
            nodes = new Transform[raw.Count];
            meshes = new Mesh[((JArray)doc["meshes"]).Count];
            var sources = (JArray)doc["materials"];
            materials = new Material[sources.Count];
            for (int i = 0; i < materials.Length; i++)
            {
                var mat = new Material(shader) { name = (string)sources[i]["name"] ?? pack, enableInstancing = true };
                var pbr = sources[i]["pbrMetallicRoughness"];
                mat.SetFloat("_Smoothness", 1 - ((float?)pbr?["roughnessFactor"] ?? .75f));
                mat.SetFloat("_Metallic", (float?)pbr?["metallicFactor"] ?? 0);
                mat.SetFloat("_IndicatorLight", kitSurfaces ? 0 : 1.15f);
                mat.SetFloat("_FieldKit", gloveSurfaces ? 2 : kitSurfaces ? 1 : 0);
                materials[i] = Save(mat, "Paint-" + i + ".mat");
            }

            for (int i = 0; i < raw.Count; i++)
            {
                var n = raw[i];
                if (n["matrix"] != null) throw new InvalidDataException("Blender must export decomposed TRS.");
                var child = new GameObject((string)n["name"]);
                SceneManager.MoveGameObjectToScene(child, scene);
                var t = nodes[i] = child.transform;
                t.SetParent(root.transform, false);
                // Mirror Z for the Unity coordinate system. A quaternion changes
                // as an axial vector, and mesh winding must reverse exactly once.
                var p = n["translation"];
                if (p != null) t.localPosition = new Vector3((float)p[0], (float)p[1], -(float)p[2]);
                var r = n["rotation"];
                if (r != null) t.localRotation = new Quaternion(-(float)r[0], -(float)r[1], (float)r[2], (float)r[3]);
                var s = n["scale"];
                if (s != null) t.localScale = new Vector3((float)s[0], (float)s[1], (float)s[2]);
            }
            for (int i = 0; i < raw.Count; i++)
                if (raw[i]["children"] is JArray children)
                    foreach (var id in children) nodes[(int)id].SetParent(nodes[i], false);

            for (int i = 0; i < raw.Count; i++)
                if (raw[i]["mesh"] != null)
                    AddMesh(nodes[i].gameObject, (int)raw[i]["mesh"], (int?)raw[i]["skin"] ?? -1);
            if (doc["animations"] is JArray animations) AddAnimations(root, animations);
            if (pack=="cabin")
            {
                AddLiner(root.transform, JObject.Parse(liner));
                AddCabinHandles(root.transform);
            }
            if (!PrefabUtility.SaveAsPrefabAsset(root, prefab))
                throw new IOException("Could not save prefab " + prefab);
        }

        // The removable walls are omitted from the review cutaway. The two
        // liners ride with the hull and basket respectively. No new colliders.
        void AddLiner(Transform cabin, JObject data)
        {
            foreach (string key in new[]{"Hulldriversandenginebulkhead","Castturretringandrevolvingplatform"})
            {
                var station=Art.Find(cabin,"Station_"+key+"_0");
                var panels=(JArray)data[key];
                if (!station || panels==null || panels.Count==0 || panels.Count>16000)
                    throw new InvalidDataException("Invalid interior liner "+key);
                var v=new Vector3[4*panels.Count];
                var c=new Color[v.Length];
                var index=new int[6*panels.Count];
                for(int i=0;i<panels.Count;i++)
                {
                    var p=(JArray)panels[i];
                    if (p.Count!=13 || !ColorUtility.TryParseHtmlString("#"+(string)p[0],out var tint))
                        throw new InvalidDataException("Invalid liner panel "+i);
                    int a=4*i, b=6*i;
                    for(int n=0;n<4;n++)
                    {
                        int j=3*n+1;
                        v[a+n]=new Vector3((float)p[j], (float)p[j+1], -(float)p[j+2]);
                        c[a+n]=tint.linear;
                    }
                    index[b]=index[b+3]=a; index[b+1]=index[b+5]=a+2;
                    index[b+2]=a+1; index[b+4]=a+3;
                }
                var mesh=new Mesh { name="Liner-"+key, vertices=v, colors=c, triangles=index };
                mesh.RecalculateNormals();
                mesh.RecalculateBounds();
                var panel=Art.Group("Liner-"+key,station).gameObject;
                panel.AddComponent<MeshFilter>().sharedMesh=Save(mesh,"Liner-"+key+".asset");
                panel.AddComponent<MeshRenderer>().sharedMaterial=materials[0];
            }
        }

        static void AddCabinHandles(Transform cabin)
        {
            var mounts=new[]{"drive","mg","scope","radio","hatch","slot0","slot1","slot2","slot3",
                "breech","wrench","canA","canB","filler","armory","belt","rack","mag"};
            var tank=new TankState();
            Sim.ResetAnchors();
            void Handle(string key,string mount)
            {
                Transform part=Art.Find(cabin,"Station_"+mount+"_0");
                if (!part) throw new InvalidDataException("Missing cabin station "+mount);
                var t=Art.Group("Use "+key,part);
                t.position=cabin.TransformPoint(Sim.Marker(tank,key)-Vector3.up*Sim.Floor);
                var anchor=t.gameObject.AddComponent<InteractionAnchor>();
                anchor.key=key;
                var c=t.GetComponent<SphereCollider>();
                c.isTrigger=true;
                c.radius=(key=="hatch"?.22f:key=="drive"||key=="mg"?.17f:.073f)/Mathf.Max(.001f,t.lossyScale.x);
            }
            for (int i=0;i<Sim.Targets.Length;i++) Handle(Sim.Targets[i],mounts[i]);
            foreach (string key in Sim.GunKeys) Handle(key,"armory");
        }

        // Typed views over little-endian binary data. Resolve offsets and ranges
        // once per accessor instead of boxing each component through the JSON DOM.
        readonly struct View
        {
            readonly byte[] data;
            readonly int start, stride, type;
            readonly bool normalized;
            public readonly int Count, Width;

            public View(JObject doc, byte[] bytes, int index, int width)
            {
                var a = doc["accessors"][index];
                var v = doc["bufferViews"][(int)a["bufferView"]];
                data = bytes;
                type = (int)a["componentType"];
                normalized = (bool?)a["normalized"] ?? false;
                Count = (int)a["count"];
                switch ((string)a["type"])
                {
                    case "SCALAR": Width = 1; break;
                    case "VEC3": Width = 3; break;
                    case "VEC4": Width = 4; break;
                    case "MAT4": Width = 16; break;
                    default: throw new InvalidDataException("Unexpected stock accessor type.");
                }
                int unit = type == 5121 ? 1 : type == 5123 ? 2 : type == 5126 ? 4 : 0;
                int offset = (int?)v["byteOffset"] ?? 0, sub = (int?)a["byteOffset"] ?? 0;
                stride = (int?)v["byteStride"] ?? Width * unit;
                start = checked(offset + sub);
                long end = sub + ((long)Count - 1) * stride + Width * unit;
                if (!BitConverter.IsLittleEndian || a["sparse"] != null || (int)v["buffer"] != 0 ||
                    (width != 0 && width != Width) || unit == 0 || Count < 1 || stride < Width * unit ||
                    offset < 0 || sub < 0 || end > (int)v["byteLength"] || end + offset > data.Length)
                    throw new InvalidDataException("Invalid or unsupported stock accessor " + index);
            }

            public float this[int row, int column]
            {
                get
                {
                    int offset = start + stride * row;
                    switch (type)
                    {
                        case 5126: return BitConverter.ToSingle(data, offset + 4 * column);
                        case 5123:
                            ushort u = BitConverter.ToUInt16(data, offset + 2 * column);
                            return normalized ? u / 65535f : u;
                        default:
                            byte b = data[offset + column];
                            return normalized ? b / 255f : b;
                    }
                }
            }
            public Vector3 Reflected(int i) => new Vector3(this[i, 0], this[i, 1], -this[i, 2]);
        }

        View Read(JToken id, int width) => new View(doc, bin, (int)id, width);

        void AddMesh(GameObject obj, int index, int skin)
        {
            var item = doc["meshes"][index];
            var primitives = (JArray)item["primitives"];
            var primitive = primitives[0];
            if (primitives.Count != 1 || ((int?)primitive["mode"] ?? 4) != 4)
                throw new InvalidDataException("Export one triangle primitive per named part.");
            var mesh = meshes[index];
            if (mesh == null)
            {
                mesh = Geometry((string)item["name"] ?? obj.name, primitive);
                if (skin >= 0) Bind(mesh, primitive["attributes"], doc["skins"][skin]);
                meshes[index] = mesh = Save(mesh, "Mesh-" + index + ".asset");
            }
            Renderer renderer;
            if (skin < 0)
            {
                obj.AddComponent<MeshFilter>().sharedMesh = mesh;
                renderer = obj.AddComponent<MeshRenderer>();
            }
            else
            {
                var joints = (JArray)doc["skins"][skin]["joints"];
                var bones = new Transform[joints.Count];
                for (int j = 0; j < bones.Length; j++) bones[j] = nodes[(int)joints[j]];
                var skinned = obj.AddComponent<SkinnedMeshRenderer>();
                skinned.sharedMesh = mesh;
                skinned.bones = bones;
                skinned.rootBone = bones[0];
                skinned.localBounds = new Bounds(Vector3.zero, Vector3.one * 4.5f);
                renderer = skinned;
            }
            renderer.sharedMaterial = materials[(int)primitive["material"]];
        }

        Mesh Geometry(string name, JToken primitive)
        {
            var attr = primitive["attributes"];
            var positions = Read(attr["POSITION"], 3);
            var normals = Read(attr["NORMAL"], 3);
            var tint = Read(attr["COLOR_0"], 0);
            if (positions.Count != normals.Count || positions.Count != tint.Count ||
                (tint.Width != 3 && tint.Width != 4))
                throw new InvalidDataException("Invalid normals or vertex colours in " + name);
            var verts = new Vector3[positions.Count];
            var dirs = new Vector3[positions.Count];
            var colors = new Color[positions.Count];
            // Older weapon packs store IDs in COLOR_0. A tagged Forge
            // export instead carries a non-normalized scalar per vertex.
            var tag = weaponSurfaces ? (attr["_treatment"] ?? attr["_TREATMENT"]) : null;
            var treatment = tag != null ? Read(tag, 1) : default;
            if (tag != null && treatment.Count != positions.Count)
                throw new InvalidDataException("Invalid treatment count in " + name);
            bool hasIds = kitSurfaces && (tint.Width == 4 || tag != null);
            var surfaces = hasIds && !gloveSurfaces ? new Vector2[positions.Count] : null;
            var bind = gloveSurfaces && hasIds ? new List<Vector4>(positions.Count) : null;
            for (int i = 0; i < verts.Length; i++)
            {
                verts[i] = positions.Reflected(i);
                dirs[i] = normals.Reflected(i);
                colors[i] = new Color(tint[i, 0], tint[i, 1], tint[i, 2], 1);
                // FieldCrew uses vertex alpha for surface IDs, never transparency.
                if (!hasIds) continue;
                int code = tint.Width == 4 ? Mathf.RoundToInt((1 - tint[i, 3]) * 32) : 0;
                if (tag != null)
                {
                    int id = Mathf.RoundToInt(treatment[i, 0]);
                    if (id < 0 || id >= WeaponCodes.Length)
                        throw new InvalidDataException("Invalid weapon surface in " + name);
                    code = WeaponCodes[id];
                }
                if (bind != null)
                {
                    if (code < 0 || code >= GloveCodes.Length)
                        throw new InvalidDataException("Invalid glove surface in " + name);
                    // Unity supplies deformed positions to the vertex shader.
                    // Carry bind coordinates to keep the grain attached on flex.
                    var p = verts[i];
                    bind.Add(new Vector4(GloveCodes[code], p.x, p.y, p.z));
                }
                else surfaces[i] = new Vector2(code, 0);
            }

            bool indexed = primitive["indices"] != null;
            var indices = indexed ? Read(primitive["indices"], 1) : default;
            int count = indexed ? indices.Count : verts.Length;
            if (count % 3 != 0) throw new InvalidDataException("Incomplete triangle in " + name);
            var triangles = new int[count];
            for (int k = 0; k < count; k += 3)
            {
                triangles[k] = indexed ? (int)indices[k, 0] : k;
                triangles[k + 1] = indexed ? (int)indices[k + 2, 0] : k + 2;
                triangles[k + 2] = indexed ? (int)indices[k + 1, 0] : k + 1;
            }
            var mesh = new Mesh { name = name, indexFormat = verts.Length > 65535 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            mesh.vertices = verts;
            mesh.normals = dirs;
            mesh.colors = colors;
            if (bind != null) mesh.SetUVs(1, bind);
            else if (surfaces != null) mesh.uv2 = surfaces;
            mesh.triangles = triangles;
            mesh.RecalculateBounds();
            return mesh;
        }

        void Bind(Mesh mesh, JToken attr, JToken skin)
        {
            var joints = Read(attr["JOINTS_0"], 4);
            var weights = Read(attr["WEIGHTS_0"], 4);
            var src = Read(skin["inverseBindMatrices"], 16);
            if (joints.Count != mesh.vertexCount || weights.Count != joints.Count ||
                src.Count != ((JArray)skin["joints"]).Count)
                throw new InvalidDataException("Invalid skin in " + mesh.name);
            var poses = new Matrix4x4[src.Count];
            for (int i = 0; i < poses.Length; i++)
            {
                // GLB and Unity both use column-major storage. Reflect both
                // the mesh and bone spaces: S * inverseBindMatrix * S.
                for (int k = 0; k < 16; k++)
                    poses[i][k] = (k % 4 == 2 ^ k / 4 == 2) ? -src[i, k] : src[i, k];
            }
            var influences = new BoneWeight[joints.Count];
            for (int i = 0; i < influences.Length; i++)
                influences[i] = new BoneWeight
                {
                    boneIndex0 = (int)joints[i, 0], weight0 = weights[i, 0],
                    boneIndex1 = (int)joints[i, 1], weight1 = weights[i, 1],
                    boneIndex2 = (int)joints[i, 2], weight2 = weights[i, 2],
                    boneIndex3 = (int)joints[i, 3], weight3 = weights[i, 3]
                };
            mesh.bindposes = poses;
            mesh.boneWeights = influences;
        }

        void AddAnimations(GameObject root, JArray animations)
        {
            var clips = new AnimationClip[animations.Count];
            for (int i = 0; i < clips.Length; i++)
            {
                var source = animations[i];
                var clip = new AnimationClip
                {
                    name = (string)source["name"], legacy = true, frameRate = 30,
                    wrapMode = WrapMode.ClampForever
                };
                foreach (var channel in source["channels"])
                {
                    var target = channel["target"];
                    string path = AnimationUtility.CalculateTransformPath(nodes[(int)target["node"]], root.transform);
                    var sampler = source["samplers"][(int)channel["sampler"]];
                    string interpolation = (string)sampler["interpolation"] ?? "LINEAR";
                    if (interpolation != "LINEAR" && interpolation != "STEP")
                        throw new InvalidDataException("Unsupported interpolation " + interpolation);
                    AddChannel(clip, path, (string)target["path"], sampler, interpolation == "STEP");
                }
                clip.EnsureQuaternionContinuity();
                // Unity may derive a standalone .anim name from its filename.
                // Runtime pose lookup uses the original clip key in both cases.
                foreach (char c in clip.name)
                    if (!char.IsLetterOrDigit(c) && c != '_') throw new InvalidDataException("Invalid motion key.");
                clips[i] = Save(clip, clip.name + ".anim");
            }
            var player = root.AddComponent<Animation>();
            player.playAutomatically = false;
            AnimationUtility.SetAnimationClips(player, clips);
            player.clip = clips[0];
        }

        void AddChannel(AnimationClip clip, string path, string channel, JToken sampler, bool step)
        {
            var times = Read(sampler["input"], 1);
            var values = Read(sampler["output"], channel == "rotation" ? 4 : 3);
            if (times.Count != values.Count) throw new InvalidDataException("Key count mismatch.");
            string property;
            switch (channel)
            {
                case "translation": property = "localPosition"; break;
                case "rotation": property = "localRotation"; break;
                case "scale": property = "localScale"; break;
                default: throw new InvalidDataException("Unsupported animation target " + channel);
            }

            // q and -q describe the same rotation. Pick a continuous hemisphere
            // before calculating tangents, so a wrist never spins on a sign change.
            var signs = new float[times.Count];
            signs[0] = 1;
            for (int i = 1; i < signs.Length; ++i)
            {
                if (times[i, 0] <= times[i - 1, 0]) throw new InvalidDataException("Unordered animation keys.");
                signs[i] = signs[i - 1];
                if (channel != "rotation") continue;
                float dot = 0;
                for (int j = 0; j < 4; j++) dot += values[i - 1, j] * values[i, j];
                if (dot < 0) signs[i] *= -1;
            }
            for (int j = 0; j < values.Width; j++)
            {
                float mirror = (channel == "rotation" && j < 2) || (channel == "translation" && j == 2) ? -1 : 1;
                var keys = new Keyframe[times.Count];
                for (int k = 0; k < keys.Length; k++)
                {
                    keys[k] = new Keyframe(times[k, 0], mirror * signs[k] * values[k, j]);
                    if (k == 0) continue;
                    float slope = step ? float.PositiveInfinity :
                        (keys[k].value - keys[k - 1].value) / (keys[k].time - keys[k - 1].time);
                    keys[k - 1].outTangent = slope;
                    keys[k].inTangent = slope;
                }
                clip.SetCurve(path, typeof(Transform), property + "." + "xyzw"[j], new AnimationCurve(keys));
            }
        }
    }
}
