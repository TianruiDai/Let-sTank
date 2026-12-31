using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank.Editor
{
    // Builds the independent Bellfoundry render pipeline, SSAO renderer, night
    // volume profile, sky material and environment profile wired to them.
    // Run from the menu or with -executeMethod LetsTank.Editor.BellfoundryAssets.Build.
    public static class BellfoundryAssets
    {
        const string Settings = "Assets/LetsTank/Art/Bellfoundry/Settings/";
        const string PipelinePath = Settings + "BellfoundryPipeline.asset";
        const string RendererPath = Settings + "BellfoundryRenderer.asset";
        const string VolumePath = Settings + "BellfoundryVolume.asset";
        const string SkyPath = Settings + "BellfoundrySky.mat";
        const string ProfilePath = "Assets/LetsTank/Art/Bellfoundry/Resources/BellfoundryEnvironment.asset";
        const string PostProcessPath = "Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset";

        [MenuItem("Lets Tank/Bellfoundry/Build M0 environment assets")]
        public static void Build()
        {
            EnsureFolder("Assets/LetsTank/Art/Bellfoundry");
            EnsureFolder("Assets/LetsTank/Art/Bellfoundry/Settings");
            EnsureFolder("Assets/LetsTank/Art/Bellfoundry/Resources");
            foreach (var path in new[] { PipelinePath, RendererPath, VolumePath, SkyPath, ProfilePath })
                if (AssetDatabase.LoadMainAssetAtPath(path) != null) AssetDatabase.DeleteAsset(path);

            var renderer = BuildRenderer();
            var pipeline = BuildPipeline(renderer);
            var volume = BuildVolume();
            var sky = BuildSky();
            BuildProfile(pipeline, volume, sky);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("LT_BELLFOUNDRY_ASSETS_READY");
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

        static UniversalRendererData BuildRenderer()
        {
            var renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(renderer, RendererPath);
            ResourceReloader.ReloadAllNullIn(renderer, "Packages/com.unity.render-pipelines.universal");
            var postProcess = AssetDatabase.LoadAssetAtPath<PostProcessData>(PostProcessPath);
            if (postProcess == null) throw new System.InvalidOperationException("Missing URP PostProcessData");
            renderer.postProcessData = postProcess;

            var feature = ScriptableObject.CreateInstance<ScreenSpaceAmbientOcclusion>();
            feature.name = "ScreenSpaceAmbientOcclusion";
            AssetDatabase.AddObjectToAsset(feature, renderer);
            renderer.rendererFeatures.Add(feature);

            var featureData = new SerializedObject(feature);
            featureData.FindProperty("m_Settings.AOMethod").intValue = 0; // Blue noise
            featureData.FindProperty("m_Settings.Downsample").boolValue = false;
            featureData.FindProperty("m_Settings.AfterOpaque").boolValue = false;
            featureData.FindProperty("m_Settings.Source").intValue = 1; // Depth normals
            featureData.FindProperty("m_Settings.NormalSamples").intValue = 1; // Medium
            featureData.FindProperty("m_Settings.Intensity").floatValue = .82f;
            featureData.FindProperty("m_Settings.DirectLightingStrength").floatValue = .3f;
            featureData.FindProperty("m_Settings.Radius").floatValue = .45f;
            featureData.FindProperty("m_Settings.Samples").intValue = 1; // Medium (8 samples)
            featureData.FindProperty("m_Settings.BlurQuality").intValue = 0; // High
            featureData.FindProperty("m_Settings.Falloff").floatValue = 100f;
            featureData.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(feature);

            var rendererData = new SerializedObject(renderer);
            var map = rendererData.FindProperty("m_RendererFeatureMap");
            map.arraySize = 1;
            if (!AssetDatabase.TryGetGUIDAndLocalFileIdentifier(feature, out _, out long localId))
                throw new System.InvalidOperationException("Could not resolve SSAO sub asset id");
            map.GetArrayElementAtIndex(0).longValue = localId;
            rendererData.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(renderer);
            return renderer;
        }

        static UniversalRenderPipelineAsset BuildPipeline(UniversalRendererData renderer)
        {
            var pipeline = UniversalRenderPipelineAsset.Create(renderer);
            AssetDatabase.CreateAsset(pipeline, PipelinePath);
            pipeline.supportsCameraDepthTexture = true;
            pipeline.supportsHDR = true;
            pipeline.msaaSampleCount = 2;
            pipeline.maxAdditionalLightsCount = 8;
            pipeline.mainLightShadowmapResolution = 2048;
            pipeline.shadowDistance = 70f;
            pipeline.shadowCascadeCount = 4;
            pipeline.useSRPBatcher = true;

            var data = new SerializedObject(pipeline);
            data.FindProperty("m_MainLightShadowsSupported").boolValue = true;
            data.FindProperty("m_AdditionalLightShadowsSupported").boolValue = false;
            data.FindProperty("m_AnyShadowsSupported").boolValue = true;
            data.FindProperty("m_ReflectionProbeBlending").boolValue = true;
            data.FindProperty("m_ReflectionProbeBoxProjection").boolValue = true;
            data.FindProperty("m_AdditionalLightsRenderingMode").intValue = (int)LightRenderingMode.PerPixel;
            data.FindProperty("m_SoftShadowsSupported").boolValue = true;
            data.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(pipeline);
            return pipeline;
        }

        static VolumeProfile BuildVolume()
        {
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            profile.name = "BellfoundryVolume";
            AssetDatabase.CreateAsset(profile, VolumePath);
            var tone = profile.Add<Tonemapping>(true);
            tone.mode.Override(TonemappingMode.ACES);
            AssetDatabase.AddObjectToAsset(tone, profile);

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(.92f);
            bloom.intensity.Override(.55f);
            bloom.scatter.Override(.62f);
            bloom.clamp.Override(65472f);
            bloom.highQualityFiltering.Override(true);
            AssetDatabase.AddObjectToAsset(bloom, profile);

            var grade = profile.Add<ColorAdjustments>(true);
            grade.postExposure.Override(.12f);
            grade.contrast.Override(8f);
            grade.saturation.Override(-6f);
            grade.colorFilter.Override(new Color(.95f, .98f, 1f, 1f));
            AssetDatabase.AddObjectToAsset(grade, profile);

            var split = profile.Add<ShadowsMidtonesHighlights>(true);
            split.shadows.Override(new Vector4(.92f, .98f, 1.10f, 0f));
            split.midtones.Override(new Vector4(1f, 1f, 1f, 0f));
            split.highlights.Override(new Vector4(1.10f, 1.0f, .90f, 0f));
            split.shadowsStart.Override(0f);
            split.shadowsEnd.Override(.3f);
            split.highlightsStart.Override(.55f);
            split.highlightsEnd.Override(1f);
            AssetDatabase.AddObjectToAsset(split, profile);

            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(.22f);
            vignette.smoothness.Override(.45f);
            vignette.color.Override(new Color(.02f, .03f, .06f, 1f));
            AssetDatabase.AddObjectToAsset(vignette, profile);

            AssetDatabase.SaveAssets();
            // Re-open the on-disk profile so the returned object is the saved asset.
            return AssetDatabase.LoadAssetAtPath<VolumeProfile>(VolumePath);
        }

        static Material BuildSky()
        {
            var shader = Shader.Find("LetsTank/Bellfoundry/Night Sky");
            if (shader == null) throw new System.InvalidOperationException("Missing Bellfoundry night sky shader");
            var material = new Material(shader);
            Vector3 sunEuler = new Vector3(38f, -52f, 0f);
            Vector3 moon = -(Quaternion.Euler(sunEuler) * Vector3.forward);
            material.SetVector("_MoonDirection", new Vector4(moon.x, moon.y, moon.z, 0f));
            AssetDatabase.CreateAsset(material, SkyPath);
            return material;
        }

        static void BuildProfile(UniversalRenderPipelineAsset pipeline, VolumeProfile volume, Material sky)
        {
            var profile = ScriptableObject.CreateInstance<BellfoundryEnvironmentProfile>();
            profile.pipeline = pipeline;
            profile.volumeProfile = volume;
            profile.skybox = sky;
            profile.fogDensity = .009f;
            profile.sunIntensity = 1.15f;
            profile.sunColor = new Color(.52f, .68f, .95f, 1f);
            profile.sunEuler = new Vector3(38f, -52f, 0f);
            profile.ambientSky = new Color(.13f, .19f, .32f, 1f);
            profile.ambientEquator = new Color(.09f, .13f, .22f, 1f);
            profile.ambientGround = new Color(.045f, .06f, .10f, 1f);
            profile.cameraBackground = new Color(.03f, .05f, .09f, 1f);
            profile.fogColor = new Color(.11f, .16f, .24f, 1f);
            profile.enableReflectionProbe = true;
            profile.probeResolution = 512;
            AssetDatabase.CreateAsset(profile, ProfilePath);
            EditorUtility.SetDirty(profile);
        }
    }
}
