using System.Linq;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank.Tests
{
    public sealed class BellfoundryEnvironmentTests
    {
        const string Settings = "Assets/LetsTank/Art/Bellfoundry/Settings/";
        public const string PipelinePath = Settings + "BellfoundryPipeline.asset";
        public const string RendererPath = Settings + "BellfoundryRenderer.asset";
        public const string VolumePath = Settings + "BellfoundryVolume.asset";
        public const string ProfilePath = "Assets/LetsTank/Art/Bellfoundry/Resources/BellfoundryEnvironment.asset";
        public const string SkyPath = Settings + "BellfoundrySky.mat";

        [Test]
        public void IndependentPipelineHasNightGradeAndSsao()
        {
            var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(PipelinePath);
            Assert.IsNotNull(pipeline, "Bellfoundry pipeline asset missing");
            var desert = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>("Assets/LetsTank/Settings/Desert.asset");
            Assert.AreNotSame(desert, pipeline, "Bellfoundry must not edit the stock pipeline");
            Assert.IsTrue(pipeline.supportsCameraDepthTexture);
            Assert.IsTrue(pipeline.supportsHDR);
            Assert.AreEqual(2, pipeline.msaaSampleCount);
            Assert.AreEqual(8, pipeline.maxAdditionalLightsCount);
            Assert.IsFalse(pipeline.supportsAdditionalLightShadows);
            Assert.IsTrue(pipeline.supportsMainLightShadows);
            Assert.AreEqual(2048, pipeline.mainLightShadowmapResolution);
            Assert.That(pipeline.shadowDistance, Is.InRange(60f, 80f));
            Assert.AreEqual(4, pipeline.shadowCascadeCount);
            Assert.IsTrue(pipeline.useSRPBatcher);
            var serialized = new SerializedObject(pipeline);
            Assert.IsTrue(serialized.FindProperty("m_ReflectionProbeBlending").boolValue);
            Assert.IsTrue(serialized.FindProperty("m_ReflectionProbeBoxProjection").boolValue);
            Assert.AreEqual((int)LightRenderingMode.PerPixel, serialized.FindProperty("m_AdditionalLightsRenderingMode").intValue, "Additional lights must be per pixel");
            Assert.IsTrue(serialized.FindProperty("m_SoftShadowsSupported").boolValue);

            Assert.AreEqual(1, pipeline.rendererDataList.Length);
            var renderer = pipeline.rendererDataList[0] as UniversalRendererData;
            Assert.IsNotNull(renderer);
            Assert.AreEqual(RendererPath, AssetDatabase.GetAssetPath(renderer));
            var ssao = renderer.rendererFeatures.OfType<ScreenSpaceAmbientOcclusion>().SingleOrDefault();
            Assert.IsNotNull(ssao, "SSAO feature missing");
            Assert.IsTrue(ssao.isActive);
            var feature = new SerializedObject(ssao);
            Assert.That(feature.FindProperty("m_Settings.Intensity").floatValue, Is.InRange(0.6f, 1.0f));
            Assert.That(feature.FindProperty("m_Settings.Radius").floatValue, Is.InRange(0.35f, 0.6f));
            Assert.AreEqual(1, feature.FindProperty("m_Settings.Samples").intValue, "SSAO samples should be medium");
            Assert.AreEqual(1, feature.FindProperty("m_Settings.Source").intValue, "SSAO should read depth normals");
            var map = new SerializedObject(renderer).FindProperty("m_RendererFeatureMap");
            Assert.AreEqual(1, map.arraySize, "Renderer feature map must reference the SSAO sub asset");
        }

        [Test]
        public void FrontlineMeshesProvideTheAtlasAndLinearPaintChannels()
        {
            const string path = "Bellfoundry/Front/";
            var shader = Resources.Load<Shader>(path + "FrontMasonry");
            Assert.IsNotNull(shader);
            Assert.IsFalse(UnityEditor.ShaderUtil.ShaderHasError(shader));
            Assert.IsNotNull(Resources.Load<Texture2D>(path + "FrontAtlas"));
            Assert.IsNotNull(Resources.Load<TextAsset>("FrontDress"));
            foreach (var name in new[] { "ruin_a", "ruin_b", "ruin_c", "ruin_d", "ruin_spire",
                "ruin_stack", "dead_oak", "dead_ash", "shell_crater", "wreck_heap", "barbed_wire", "broken_wall" })
            {
                var model = Resources.Load<GameObject>(path + name);
                Assert.IsNotNull(model, name);
                var mesh = model.GetComponentInChildren<MeshFilter>().sharedMesh;
                Assert.IsTrue(mesh.HasVertexAttribute(VertexAttribute.Color), name);
                Assert.IsTrue(mesh.HasVertexAttribute(VertexAttribute.TexCoord0), name);
            }
        }

        [Test]
        public void NightVolumeProfileMatchesArtDirection()
        {
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(VolumePath);
            Assert.IsNotNull(profile);
            foreach (var component in profile.components)
                Assert.IsNotNull(component, "Volume profile has a missing component script");
            Assert.AreEqual(TonemappingMode.ACES, profile.components.OfType<Tonemapping>().Single().mode.value);
            var bloom = profile.components.OfType<Bloom>().Single();
            Assert.That(bloom.threshold.value, Is.InRange(0.85f, 1.0f));
            Assert.That(bloom.intensity.value, Is.InRange(0.45f, 0.65f));
            Assert.That(bloom.scatter.value, Is.InRange(0.55f, 0.7f));
            var grade = profile.components.OfType<ColorAdjustments>().Single();
            Assert.That(grade.contrast.value, Is.InRange(5f, 12f));
            var split = profile.components.OfType<ShadowsMidtonesHighlights>().Single();
            Assert.Greater(split.shadows.value.z, split.shadows.value.x, "Shadows should lean cool");
            Assert.Greater(split.highlights.value.x, split.highlights.value.z, "Highlights should lean warm");
            var vignette = profile.components.OfType<Vignette>().Single();
            Assert.That(vignette.intensity.value, Is.InRange(0.1f, 0.3f));
        }

        [Test]
        public void EnvironmentProfileWiresPipelineVolumeSkyAndNightSettings()
        {
            var profile = AssetDatabase.LoadAssetAtPath<BellfoundryEnvironmentProfile>(ProfilePath);
            Assert.IsNotNull(profile);
            Assert.IsNotNull(profile.pipeline);
            Assert.IsNotNull(profile.volumeProfile);
            Assert.IsNotNull(profile.skybox);
            Assert.AreEqual(PipelinePath, AssetDatabase.GetAssetPath(profile.pipeline));
            Assert.AreEqual(VolumePath, AssetDatabase.GetAssetPath(profile.volumeProfile));
            Assert.AreEqual(SkyPath, AssetDatabase.GetAssetPath(profile.skybox));
            Assert.AreEqual("LetsTank/Bellfoundry/Night Sky", profile.skybox.shader.name);
            Assert.IsFalse(UnityEditor.ShaderUtil.ShaderHasError(profile.skybox.shader));
            Assert.That(profile.fogDensity, Is.InRange(0.007f, 0.012f));
            Assert.Less(profile.sunIntensity, 1.7f);
            Assert.Greater(profile.sunColor.b, profile.sunColor.r, "Moon light should be cool");
            Assert.Less(profile.ambientSky.b, 0.6f, "Ambient should be dark");
            Assert.Greater(profile.ambientSky.b, profile.ambientGround.b);
            Assert.IsTrue(profile.enableReflectionProbe);
            Assert.That(profile.probeResolution, Is.InRange(256, 1024));
        }

        [Test]
        public void DirectorAppliesBellfoundryOnlyAndRestoresTheExactBaseline()
        {
            Assert.IsTrue(BellfoundryDirector.AppliesTo(new WorldState { mode = MapLibrary.CustomMode, mapId = BellfoundryDirector.MapId }));
            Assert.IsFalse(BellfoundryDirector.AppliesTo(new WorldState { mode = MapLibrary.CustomMode, mapId = "trial-yard" }));
            Assert.IsFalse(BellfoundryDirector.AppliesTo(new WorldState { mode = 1, mapId = BellfoundryDirector.MapId }));
            Assert.IsFalse(BellfoundryDirector.AppliesTo(null));

            var cameraObject = new GameObject("Bellfoundry Test Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = new Color(.52f, .69f, .79f);
            var sunObject = new GameObject("Bellfoundry Test Sun");
            var sun = sunObject.AddComponent<Light>();
            sun.type = LightType.Directional; sun.shadows = LightShadows.Soft;
            sun.color = new Color(1, .89f, .75f); sun.intensity = 1.7f;
            sun.transform.rotation = Quaternion.Euler(42, -41, 0);
            var previousSun = RenderSettings.sun;
            var previousFog = RenderSettings.fog;
            var previousFogMode = RenderSettings.fogMode;
            var previousFogDensity = RenderSettings.fogDensity;
            var previousFogColor = RenderSettings.fogColor;
            var previousSkybox = RenderSettings.skybox;
            var previousAmbientMode = RenderSettings.ambientMode;
            var previousSky = RenderSettings.ambientSkyColor;
            var previousEquator = RenderSettings.ambientEquatorColor;
            var previousGround = RenderSettings.ambientGroundColor;
            var previousPipeline = GraphicsSettings.defaultRenderPipeline;
            var previousQuality = QualitySettings.renderPipeline;
            try
            {
                RenderSettings.sun = sun;
                RenderSettings.skybox = null;
                RenderSettings.fog = true; RenderSettings.fogMode = FogMode.ExponentialSquared;
                RenderSettings.fogDensity = .0063f; RenderSettings.fogColor = new Color(.78f, .82f, .81f);
                RenderSettings.ambientMode = AmbientMode.Trilight;
                RenderSettings.ambientSkyColor = new Color(.79f, .85f, .96f);
                RenderSettings.ambientEquatorColor = new Color(.57f, .55f, .50f);
                RenderSettings.ambientGroundColor = new Color(.48f, .36f, .32f);

                var baseline = EnvironmentBaseline.Capture(camera);
                Assert.IsTrue(baseline.Captured);
                Assert.IsTrue(BellfoundryDirector.Apply(camera));
                Assert.IsTrue(BellfoundryDirector.IsActive);

                var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(PipelinePath);
                var profile = AssetDatabase.LoadAssetAtPath<BellfoundryEnvironmentProfile>(ProfilePath);
                var sky = AssetDatabase.LoadAssetAtPath<Material>(SkyPath);
                Assert.AreSame(pipeline, GraphicsSettings.defaultRenderPipeline);
                Assert.AreEqual(CameraClearFlags.Skybox, camera.clearFlags);
                Assert.AreEqual(profile.cameraBackground, camera.backgroundColor);
                Assert.IsTrue(camera.GetUniversalAdditionalCameraData().renderPostProcessing);
                Assert.AreSame(sky, RenderSettings.skybox);
                Assert.AreEqual(FogMode.ExponentialSquared, RenderSettings.fogMode);
                Assert.AreEqual(profile.fogDensity, RenderSettings.fogDensity, 1e-5f);
                Assert.AreEqual(profile.fogColor, RenderSettings.fogColor);
                Assert.AreEqual(AmbientMode.Trilight, RenderSettings.ambientMode);
                Assert.AreEqual(profile.ambientSky, RenderSettings.ambientSkyColor);
                Assert.AreEqual(profile.ambientEquator, RenderSettings.ambientEquatorColor);
                Assert.AreEqual(profile.ambientGround, RenderSettings.ambientGroundColor);
                Assert.AreSame(sun, RenderSettings.sun);
                Assert.AreEqual(profile.sunColor, sun.color);
                Assert.AreEqual(profile.sunIntensity, sun.intensity, 1e-4f);
                Assert.That(Quaternion.Angle(sun.transform.rotation, Quaternion.Euler(profile.sunEuler)), Is.LessThan(0.05f));

                var environment = GameObject.Find(BellfoundryDirector.EnvironmentName);
                Assert.IsNotNull(environment);
                var volume = environment.GetComponent<Volume>();
                Assert.IsNotNull(volume);
                Assert.IsTrue(volume.isGlobal);
                Assert.AreSame(profile.volumeProfile, volume.sharedProfile);
                var probe = environment.GetComponentInChildren<ReflectionProbe>();
                Assert.IsNotNull(probe);
                Assert.AreEqual(ReflectionProbeMode.Realtime, probe.mode);
                Assert.IsTrue(probe.boxProjection);

                var street = new WorldState { mode = MapLibrary.CustomMode, mapId = BellfoundryLocks.FrontId };
                BellfoundryDirector.Sync(street, camera);
                var rain = RenderSettings.skybox;
                Assert.AreNotSame(sky, rain);
                Assert.AreEqual(0, rain.GetFloat("_StarBrightness"));
                Assert.Greater(RenderSettings.fogColor.r, .65f);
                Assert.Greater(RenderSettings.ambientSkyColor.b, profile.ambientSky.b);
                Assert.Less(sun.shadowStrength, .5f);
                street.mapId = BellfoundryLocks.MapId;
                BellfoundryDirector.Sync(street, camera);
                Assert.IsTrue(!rain);
                Assert.AreSame(sky, RenderSettings.skybox);
                Assert.AreEqual(profile.fogDensity, RenderSettings.fogDensity);
                BellfoundryDirector.Restore();
                Assert.IsFalse(BellfoundryDirector.IsActive);
                Assert.IsNull(GameObject.Find(BellfoundryDirector.EnvironmentName));
                Assert.AreSame(previousPipeline, GraphicsSettings.defaultRenderPipeline);
                Assert.AreSame(previousQuality, QualitySettings.renderPipeline);
                Assert.AreEqual(CameraClearFlags.SolidColor, camera.clearFlags);
                Assert.AreEqual(new Color(.52f, .69f, .79f), camera.backgroundColor);
                Assert.IsFalse(camera.GetUniversalAdditionalCameraData().renderPostProcessing);
                Assert.IsNull(RenderSettings.skybox);
                Assert.IsTrue(RenderSettings.fog);
                Assert.AreEqual(FogMode.ExponentialSquared, RenderSettings.fogMode);
                Assert.AreEqual(.0063f, RenderSettings.fogDensity);
                Assert.AreEqual(new Color(.78f, .82f, .81f), RenderSettings.fogColor);
                Assert.AreEqual(AmbientMode.Trilight, RenderSettings.ambientMode);
                Assert.AreEqual(new Color(.79f, .85f, .96f), RenderSettings.ambientSkyColor);
                Assert.AreEqual(new Color(.57f, .55f, .50f), RenderSettings.ambientEquatorColor);
                Assert.AreEqual(new Color(.48f, .36f, .32f), RenderSettings.ambientGroundColor);
                Assert.AreSame(sun, RenderSettings.sun);
                Assert.AreEqual(new Color(1, .89f, .75f), sun.color);
                Assert.AreEqual(1.7f, sun.intensity, 1e-5f);
                Assert.That(Quaternion.Angle(sun.transform.rotation, Quaternion.Euler(42, -41, 0)), Is.LessThan(0.05f));
                Assert.IsTrue(sun.enabled);
                Assert.AreEqual(LightShadows.Soft, sun.shadows);
            }
            finally
            {
                BellfoundryDirector.Restore();
                RenderSettings.sun = previousSun;
                RenderSettings.fog = previousFog;
                RenderSettings.fogMode = previousFogMode;
                RenderSettings.fogDensity = previousFogDensity;
                RenderSettings.fogColor = previousFogColor;
                RenderSettings.skybox = previousSkybox;
                RenderSettings.ambientMode = previousAmbientMode;
                RenderSettings.ambientSkyColor = previousSky;
                RenderSettings.ambientEquatorColor = previousEquator;
                RenderSettings.ambientGroundColor = previousGround;
                GraphicsSettings.defaultRenderPipeline = previousPipeline;
                QualitySettings.renderPipeline = previousQuality;
                Object.DestroyImmediate(cameraObject);
                Object.DestroyImmediate(sunObject);
            }
        }
    }
}
