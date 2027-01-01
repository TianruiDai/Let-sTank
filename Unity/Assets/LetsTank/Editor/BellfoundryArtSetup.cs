using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Editor
{
    // Configures import settings for the generated Bellfoundry textures and FBX
    // modules, builds the eight shared URP Lit slot materials and module prefabs.
    // Run with -executeMethod LetsTank.Editor.BellfoundryArtSetup.SetupAll.
    public static class BellfoundryArtSetup
    {
        public const string Root = "Assets/LetsTank/Art/Bellfoundry/";
        public const string TexturesDir = Root + "Textures/";
        public const string ModelsDir = Root + "Models/";
        public const string MaterialsDir = Root + "Materials/";
        public const string PrefabsDir = Root + "Prefabs/Modules/";
        public const string ManifestPath = Root + "Settings/BellfoundryArtManifest.json";

        public const int VisualLayer = 2; // Ignore Raycast

        static readonly string[] Furniture = { "gas_lamp", "signal", "tram", "tram_wire", "brick_wall" };

        public static readonly string[] Slots =
        {
            "brick", "stone", "wood", "metal",
            "glass_warm", "glass_cold", "glass_dark", "signage",
        };

        public static readonly string[] TextureSets =
        {
            "brick", "stone", "wood_roof", "metal", "glass_emission", "signage",
        };

        static readonly Dictionary<string, string> SlotTexture = new Dictionary<string, string>
        {
            { "brick", "brick" }, { "stone", "stone" }, { "wood", "wood_roof" },
            { "metal", "metal" }, { "glass_warm", "glass_emission" },
            { "glass_cold", "glass_emission" }, { "glass_dark", "glass_emission" },
            { "signage", "signage" },
        };

        // Emission tint (sRGB) and strength for the lit glass variants.
        static readonly Dictionary<string, Color> EmissionTint = new Dictionary<string, Color>
        {
            { "glass_warm", new Color(.96f, .69f, .42f, 1f) },
            { "glass_cold", new Color(.86f, .92f, 1f, 1f) },
        };
        static readonly Dictionary<string, float> EmissionStrength = new Dictionary<string, float>
        {
            { "glass_warm", 2.6f }, { "glass_cold", 2.0f },
        };

        [Serializable]
        public class ModuleEntry
        {
            public string name;
            public int tris;
            public float[] bounds;
            public string[] materials;
            public int colliders;
        }

        [Serializable]
        public class BuildingEntry
        {
            public string name;
            public ModuleEntry[] lods;
        }

        [Serializable]
        public class ArtManifest
        {
            public ModuleEntry[] modules;
            public BuildingEntry[] buildings;
        }

        public static string MaterialPath(string slot) => MaterialsDir + "BF_" + slot + ".mat";
        public static string ModelPath(string name) => ModelsDir + name + ".fbx";
        public static string PrefabPath(string name) => PrefabsDir + name + ".prefab";
        public static string TexturePath(string set, string kind) => TexturesDir + set + "_" + kind + ".png";

        [MenuItem("Lets Tank/Bellfoundry/Build street art assets")]
        public static void SetupAll()
        {
            var manifest = LoadManifest();
            if (manifest == null || manifest.modules == null || manifest.modules.Length == 0)
                throw new InvalidOperationException("Missing or empty Bellfoundry art manifest at " + ManifestPath);

            EnsureFolder("Assets/LetsTank/Art/Bellfoundry");
            EnsureFolder(MaterialsDir.TrimEnd('/'));
            EnsureFolder(Root + "Prefabs");
            EnsureFolder(PrefabsDir.TrimEnd('/'));

            if (manifest.buildings == null || manifest.buildings.Length == 0)
                throw new InvalidOperationException("Missing Bellfoundry buildings. Run tools/bellfoundry/rebuild.py first.");
            EnsureFolder(Root + "Resources/BellfoundryBuildings");
            ConfigureTextures();
            foreach (var slot in Slots)
            {
                var material = BuildMaterial(slot);
                if (material == null) throw new InvalidOperationException("Could not build material for " + slot);
            }
            AssetDatabase.SaveAssets();

            foreach (var module in manifest.modules)
                ConfigureModel(module.name);
            foreach (var building in manifest.buildings)
                ConfigureModel("Buildings/" + building.name);
            foreach (var name in Furniture) ConfigureModel("Street/" + name);
            AssetDatabase.Refresh();

            foreach (var module in manifest.modules)
                BuildPrefab(module.name, PrefabPath(module.name));
            foreach (var building in manifest.buildings)
                BuildPrefab("Buildings/" + building.name, Root + "Resources/BellfoundryBuildings/" + building.name + ".prefab");
            foreach (var name in Furniture)
                BuildPrefab("Street/" + name, Root + "Resources/BellfoundryBuildings/" + name + ".prefab");
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("LT_BELLFOUNDRY_ART_SETUP_READY modules=" + manifest.modules.Length);
        }

        static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            int slash = path.LastIndexOf('/');
            string parent = path.Substring(0, slash);
            string leaf = path.Substring(slash + 1);
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, leaf);
        }

        public static ArtManifest LoadManifest()
        {
            var text = AssetDatabase.LoadAssetAtPath<TextAsset>(ManifestPath);
            return text == null ? null : JsonUtility.FromJson<ArtManifest>(text.text);
        }

        static void ConfigureTextures()
        {
            foreach (var set in TextureSets)
            {
                foreach (var kind in new[] { "albedo", "normal", "mask" })
                {
                    string path = TexturePath(set, kind);
                    var importer = AssetImporter.GetAtPath(path) as TextureImporter;
                    if (importer == null)
                        throw new InvalidOperationException("Missing texture asset " + path);
                    bool normal = kind == "normal";
                    bool albedo = kind == "albedo";
                    importer.textureType = normal ? TextureImporterType.NormalMap : TextureImporterType.Default;
                    importer.sRGBTexture = albedo;
                    importer.alphaSource = (kind == "mask")
                        ? TextureImporterAlphaSource.FromInput
                        : TextureImporterAlphaSource.None;
                    importer.alphaIsTransparency = false;
                    importer.mipmapEnabled = true;
                    importer.wrapMode = set == "signage" ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
                    importer.filterMode = FilterMode.Trilinear;
                    importer.anisoLevel = 4;
                    importer.maxTextureSize = 2048;
                    importer.textureCompression = TextureImporterCompression.Uncompressed;
                    importer.isReadable = false;
                    importer.SaveAndReimport();
                }
            }
        }

        static Material BuildMaterial(string slot)
        {
            string tex = SlotTexture[slot];
            var shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) throw new InvalidOperationException("Missing URP Lit shader");
            string path = MaterialPath(slot);
            var material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material == null)
            {
                material = new Material(shader);
                AssetDatabase.CreateAsset(material, path);
            }
            material.shader = shader;
            material.enableInstancing = true;

            var albedo = AssetDatabase.LoadAssetAtPath<Texture2D>(TexturePath(tex, "albedo"));
            var normal = AssetDatabase.LoadAssetAtPath<Texture2D>(TexturePath(tex, "normal"));
            var mask = AssetDatabase.LoadAssetAtPath<Texture2D>(TexturePath(tex, "mask"));
            if (albedo == null || normal == null || mask == null)
                throw new InvalidOperationException("Missing texture set " + tex);

            material.SetTexture("_BaseMap", albedo);
            material.SetTexture("_BumpMap", normal);
            material.SetTexture("_MetallicGlossMap", mask);
            material.SetTexture("_OcclusionMap", mask);
            material.SetFloat("_BumpScale", 1f);
            material.SetFloat("_Metallic", 1f);
            material.SetFloat("_Smoothness", 1f);
            material.SetFloat("_OcclusionStrength", 1f);
            material.SetFloat("_Surface", 0f);
            material.SetFloat("_AlphaClip", 0f);
            material.SetColor("_BaseColor", Color.white);

            material.EnableKeyword("_NORMALMAP");
            material.EnableKeyword("_METALLICSPECGLOSSMAP");
            material.EnableKeyword("_OCCLUSIONMAP");

            if (EmissionTint.TryGetValue(slot, out var tint))
            {
                float strength = EmissionStrength[slot];
                material.SetTexture("_EmissionMap", albedo);
                material.SetColor("_EmissionColor", new Color(tint.r * strength, tint.g * strength, tint.b * strength, 1f));
                material.EnableKeyword("_EMISSION");
                material.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
            }
            else
            {
                material.SetTexture("_EmissionMap", null);
                material.SetColor("_EmissionColor", Color.black);
                material.DisableKeyword("_EMISSION");
                material.globalIlluminationFlags = MaterialGlobalIlluminationFlags.EmissiveIsBlack;
                if (slot == "glass_dark")
                    material.SetColor("_BaseColor", new Color(.32f, .36f, .44f, 1f));
            }
            EditorUtility.SetDirty(material);
            return material;
        }

        static void ConfigureModel(string name)
        {
            string path = ModelPath(name);
            var importer = AssetImporter.GetAtPath(path) as ModelImporter;
            if (importer == null)
                throw new InvalidOperationException("Missing model asset " + path);
            importer.importAnimation = false;
            importer.animationType = ModelImporterAnimationType.None;
            importer.importCameras = false;
            importer.importLights = false;
            importer.importBlendShapes = false;
            importer.importVisibility = false;
            importer.meshCompression = ModelImporterMeshCompression.Off;
            importer.isReadable = false;
            importer.useFileScale = true;
            importer.globalScale = 1f;
            importer.importNormals = ModelImporterNormals.Import;
            importer.importTangents = ModelImporterTangents.CalculateMikk;
            importer.generateSecondaryUV = false;
            importer.materialImportMode = ModelImporterMaterialImportMode.ImportStandard;
            importer.materialLocation = ModelImporterMaterialLocation.InPrefab;
            importer.materialName = ModelImporterMaterialName.BasedOnMaterialName;
            importer.materialSearch = ModelImporterMaterialSearch.Everywhere;
            foreach (var slot in Slots)
            {
                var material = AssetDatabase.LoadAssetAtPath<Material>(MaterialPath(slot));
                if (material != null)
                    importer.AddRemap(new AssetImporter.SourceAssetIdentifier(typeof(Material), "BF_" + slot), material);
            }
            importer.SaveAndReimport();
        }

        static void BuildPrefab(string name, string destination)
        {
            string modelPath = ModelPath(name);
            var model = AssetDatabase.LoadAssetAtPath<GameObject>(modelPath);
            if (model == null)
                throw new InvalidOperationException("Missing model asset " + modelPath);
            var instance = (GameObject)PrefabUtility.InstantiatePrefab(model);
            if (instance == null)
                throw new InvalidOperationException("Could not instantiate " + modelPath);
            try
            {
                foreach (var collider in instance.GetComponentsInChildren<Collider>(true))
                    UnityEngine.Object.DestroyImmediate(collider);
                foreach (var transform in instance.GetComponentsInChildren<Transform>(true))
                    transform.gameObject.layer = VisualLayer;
                foreach (var renderer in instance.GetComponentsInChildren<Renderer>(true))
                {
                    renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                    renderer.receiveShadows = true;
                }
                if (!PrefabUtility.SaveAsPrefabAsset(instance, destination))
                    throw new InvalidOperationException("Cannot save " + destination);
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(instance);
            }
        }
    }
}
