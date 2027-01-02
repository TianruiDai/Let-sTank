using System.Collections.Generic;
using System.Linq;
using LetsTank.Editor;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Tests
{
    // Validates the M1 generated art set: shared texture sets, the eight URP Lit
    // slot materials, model import remaps and the visual-only module prefabs.
    public sealed class BellfoundryArtTests
    {
        const string ManifestPath = BellfoundryArtSetup.ManifestPath;

        static readonly string[] SlotNames =
        {
            "brick", "stone", "wood", "metal",
            "glass_warm", "glass_cold", "glass_dark", "signage",
        };

        static readonly Dictionary<string, string> SlotTextures = new Dictionary<string, string>
        {
            { "brick", "brick" }, { "stone", "stone" }, { "wood", "wood_roof" },
            { "metal", "metal" }, { "glass_warm", "glass_emission" },
            { "glass_cold", "glass_emission" }, { "glass_dark", "glass_emission" },
            { "signage", "signage" },
        };

        static readonly string[] EmissiveSlots = { "glass_warm", "glass_cold" };

        static BellfoundryArtSetup.ArtManifest LoadManifest()
        {
            var manifest = BellfoundryArtSetup.LoadManifest();
            Assert.IsNotNull(manifest, "Missing Bellfoundry art manifest at " + ManifestPath);
            Assert.IsNotNull(manifest.modules, "Manifest has no modules array");
            return manifest;
        }

        [Test]
        public void ManifestCoversEverySharedModuleWithinBudget()
        {
            var manifest = LoadManifest();
            Assert.AreEqual(23, manifest.modules.Length);
            var names = manifest.modules.Select(m => m.name).ToList();
            Assert.AreEqual(names.Count, names.Distinct().Count(), "Duplicate module names");
            foreach (var required in new[]
            {
                "door_single", "door_double", "door_industrial", "door_roller",
                "window_sash", "window_arch", "window_factory",
                "cornice_2m", "cornice_3m", "cornice_4m", "cornice_6m",
                "chimney_res_a", "chimney_res_b", "chimney_industrial",
                "pipe_straight", "pipe_elbow", "pipe_hopper",
                "sill_stone", "sill_brick",
                "sign_tavern", "sign_fascia", "sign_blade", "clock_face",
            })
                Assert.Contains(required, names);

            foreach (var module in manifest.modules)
            {
                Assert.That(module.tris, Is.InRange(1, 400), module.name + " tris");
                Assert.AreEqual(0, module.colliders, module.name + " colliders");
                Assert.AreEqual(3, module.bounds.Length, module.name + " bounds");
                Assert.IsTrue(module.bounds.All(b => b > 0f), module.name + " bounds must be positive");
                Assert.GreaterOrEqual(module.materials.Length, 1, module.name + " materials");
                foreach (var slot in module.materials)
                    Assert.Contains(slot, SlotNames, module.name + " material");
            }
        }

        [Test]
        public void SlotMaterialsUseSharedUrpLitTextureSets()
        {
            foreach (var slot in SlotNames)
            {
                string path = BellfoundryArtSetup.MaterialPath(slot);
                var material = AssetDatabase.LoadAssetAtPath<Material>(path);
                Assert.IsNotNull(material, "Missing material " + path);
                Assert.AreEqual("Universal Render Pipeline/Lit", material.shader.name, path);
                Assert.IsFalse(ShaderUtil.ShaderHasError(material.shader), path);
                Assert.IsTrue(material.enableInstancing, path + " must enable instancing");

                string set = SlotTextures[slot];
                var albedo = AssetDatabase.LoadAssetAtPath<Texture2D>(BellfoundryArtSetup.TexturePath(set, "albedo"));
                var normal = AssetDatabase.LoadAssetAtPath<Texture2D>(BellfoundryArtSetup.TexturePath(set, "normal"));
                var mask = AssetDatabase.LoadAssetAtPath<Texture2D>(BellfoundryArtSetup.TexturePath(set, "mask"));
                Assert.IsNotNull(albedo, set + " albedo");
                Assert.IsNotNull(normal, set + " normal");
                Assert.IsNotNull(mask, set + " mask");

                Assert.AreSame(albedo, material.GetTexture("_BaseMap"), path + " _BaseMap");
                Assert.AreSame(normal, material.GetTexture("_BumpMap"), path + " _BumpMap");
                Assert.AreSame(mask, material.GetTexture("_MetallicGlossMap"), path + " _MetallicGlossMap");
                Assert.AreSame(mask, material.GetTexture("_OcclusionMap"), path + " _OcclusionMap");
                Assert.IsTrue(material.IsKeywordEnabled("_NORMALMAP"), path + " _NORMALMAP");
                Assert.IsTrue(material.IsKeywordEnabled("_METALLICSPECGLOSSMAP"), path + " _METALLICSPECGLOSSMAP");
                Assert.IsTrue(material.IsKeywordEnabled("_OCCLUSIONMAP"), path + " _OCCLUSIONMAP");

                if (EmissiveSlots.Contains(slot))
                {
                    Assert.IsTrue(material.IsKeywordEnabled("_EMISSION"), path + " _EMISSION");
                    Assert.AreSame(albedo, material.GetTexture("_EmissionMap"), path + " _EmissionMap");
                    Assert.Greater(material.GetColor("_EmissionColor").maxColorComponent, 1f, path + " HDR emission");
                }
                else
                {
                    Assert.IsFalse(material.IsKeywordEnabled("_EMISSION"), path + " must not emit");
                    Assert.AreEqual(Color.black, material.GetColor("_EmissionColor"), path + " emission");
                }
            }
        }

        [Test]
        public void TexturesImportAsPaintReadyTextureSets()
        {
            foreach (var set in BellfoundryArtSetup.TextureSets)
            {
                foreach (var kind in new[] { "albedo", "normal", "mask" })
                {
                    string path = BellfoundryArtSetup.TexturePath(set, kind);
                    var importer = AssetImporter.GetAtPath(path) as TextureImporter;
                    Assert.IsNotNull(importer, "Missing texture importer " + path);
                    var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
                    Assert.IsNotNull(texture, "Missing texture " + path);
                    Assert.AreEqual(TextureImporterType.NormalMap == importer.textureType, kind == "normal", path + " type");
                    Assert.AreEqual(kind == "albedo", importer.sRGBTexture, path + " sRGB");
                    Assert.AreEqual(kind == "mask" ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None,
                        importer.alphaSource, path + " alpha source");
                    Assert.AreEqual(set == "signage" ? TextureWrapMode.Clamp : TextureWrapMode.Repeat,
                        importer.wrapMode, path + " wrap");
                    Assert.GreaterOrEqual(importer.maxTextureSize, 1024, path + " max size");
                }
            }
        }

        [Test]
        public void ModelImportersRemapSlotsToSharedMaterials()
        {
            var manifest = LoadManifest();
            foreach (var module in manifest.modules)
            {
                string path = BellfoundryArtSetup.ModelPath(module.name);
                var importer = AssetImporter.GetAtPath(path) as ModelImporter;
                Assert.IsNotNull(importer, "Missing model importer " + path);
                Assert.IsFalse(importer.importAnimation, path + " animation");
                Assert.IsFalse(importer.importCameras, path + " cameras");
                Assert.IsFalse(importer.importLights, path + " lights");
                Assert.AreEqual(ModelImporterMaterialImportMode.ImportStandard, importer.materialImportMode, path);
                var remaps = importer.GetExternalObjectMap();
                foreach (var slot in module.materials)
                {
                    var match = remaps.FirstOrDefault(kv =>
                        kv.Key.type == typeof(Material) && kv.Key.name == "BF_" + slot);
                    Assert.AreEqual("BF_" + slot, match.Key.name, path + " remap " + slot);
                    Assert.AreEqual(BellfoundryArtSetup.MaterialPath(slot),
                        AssetDatabase.GetAssetPath(match.Value), path + " remap target " + slot);
                }
            }
        }

        [Test]
        public void ModulePrefabsAreVisualOnlyAndMatchManifestBounds()
        {
            var manifest = LoadManifest();
            foreach (var module in manifest.modules)
            {
                string path = BellfoundryArtSetup.PrefabPath(module.name);
                var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                Assert.IsNotNull(prefab, "Missing prefab " + path);
                var instance = Object.Instantiate(prefab);
                try
                {
                    Assert.IsEmpty(instance.GetComponentsInChildren<Collider>(true), path + " colliders");
                    foreach (var transform in instance.GetComponentsInChildren<Transform>(true))
                        Assert.AreEqual(BellfoundryArtSetup.VisualLayer, transform.gameObject.layer, path + " layer");

                    var renderers = instance.GetComponentsInChildren<MeshRenderer>(true);
                    var filters = instance.GetComponentsInChildren<MeshFilter>(true);
                    Assert.GreaterOrEqual(renderers.Length, 1, path + " renderers");
                    Assert.AreEqual(renderers.Length, filters.Length, path + " mesh filters");

                    var foundSlots = new HashSet<string>();
                    var bounds = new Bounds();
                    bool first = true;
                    int tris = 0;
                    foreach (var renderer in renderers)
                    {
                        var materials = renderer.sharedMaterials;
                        Assert.GreaterOrEqual(materials.Length, 1, path + " shared materials");
                        foreach (var material in materials)
                        {
                            Assert.IsNotNull(material, path + " has an empty material slot");
                            string materialPath = AssetDatabase.GetAssetPath(material);
                            StringAssert.StartsWith(BellfoundryArtSetup.MaterialsDir, materialPath, path + " material path");
                            StringAssert.EndsWith(".mat", materialPath);
                            string file = System.IO.Path.GetFileNameWithoutExtension(materialPath);
                            StringAssert.StartsWith("BF_", file, path + " material name");
                            foundSlots.Add(file.Substring(3));
                        }
                        if (first) { bounds = renderer.bounds; first = false; }
                        else bounds.Encapsulate(renderer.bounds);
                    }
                    Assert.IsTrue(foundSlots.SetEquals(module.materials), path + " materials: " + string.Join(",", foundSlots));

                    foreach (var filter in filters)
                    {
                        Assert.IsNotNull(filter.sharedMesh, path + " mesh");
                        Assert.Greater(filter.sharedMesh.vertexCount, 0, path + " vertices");
                        tris += filter.sharedMesh.triangles.Length / 3;
                    }
                    Assert.AreEqual(module.tris, tris, path + " triangles");
                    Assert.AreEqual(module.bounds[0], bounds.size.x, 0.02f, path + " width");
                    Assert.AreEqual(module.bounds[2], bounds.size.y, 0.02f, path + " height");
                    Assert.AreEqual(module.bounds[1], bounds.size.z, 0.02f, path + " depth");
                    Assert.AreEqual(0f, bounds.min.y, 0.02f, path + " sits on ground");
                    Assert.AreEqual(0f, bounds.center.x, 0.02f, path + " centred x");
                    Assert.AreEqual(0f, bounds.center.z, 0.02f, path + " centred z");
                }
                finally
                {
                    Object.DestroyImmediate(instance);
                }
            }
        }
    }
}
