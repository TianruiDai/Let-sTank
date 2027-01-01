using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank
{
    // Snapshot of the global rendering state the stock maps expect. Captured
    // before Bellfoundry applies its night setup and replayed on exit.
    public sealed class EnvironmentBaseline
    {
        public bool Captured { get; private set; }
        Camera camera;
        CameraClearFlags clearFlags;
        Color backgroundColor;
        bool postProcessing;
        RenderPipelineAsset defaultPipeline, qualityPipeline;
        Material skybox;
        bool fog;
        FogMode fogMode;
        float fogDensity;
        Color fogColor;
        AmbientMode ambientMode;
        Color ambientSky, ambientEquator, ambientGround;
        Light sun;
        Color sunColor;
        float sunIntensity, sunShadowStrength;
        Quaternion sunRotation;
        bool sunEnabled;
        LightShadows sunShadows;

        public static EnvironmentBaseline Capture(Camera camera)
        {
            var baseline = new EnvironmentBaseline { Captured = true };
            baseline.defaultPipeline = GraphicsSettings.defaultRenderPipeline;
            baseline.qualityPipeline = QualitySettings.renderPipeline;
            baseline.camera = camera;
            if (camera != null)
            {
                baseline.clearFlags = camera.clearFlags;
                baseline.backgroundColor = camera.backgroundColor;
                baseline.postProcessing = camera.GetUniversalAdditionalCameraData().renderPostProcessing;
            }
            baseline.skybox = RenderSettings.skybox;
            baseline.fog = RenderSettings.fog;
            baseline.fogMode = RenderSettings.fogMode;
            baseline.fogDensity = RenderSettings.fogDensity;
            baseline.fogColor = RenderSettings.fogColor;
            baseline.ambientMode = RenderSettings.ambientMode;
            baseline.ambientSky = RenderSettings.ambientSkyColor;
            baseline.ambientEquator = RenderSettings.ambientEquatorColor;
            baseline.ambientGround = RenderSettings.ambientGroundColor;
            baseline.sun = RenderSettings.sun;
            if (baseline.sun != null)
            {
                baseline.sunColor = baseline.sun.color;
                baseline.sunIntensity = baseline.sun.intensity;
                baseline.sunRotation = baseline.sun.transform.rotation;
                baseline.sunEnabled = baseline.sun.enabled;
                baseline.sunShadows = baseline.sun.shadows;
                baseline.sunShadowStrength = baseline.sun.shadowStrength;
            }
            return baseline;
        }

        public void Restore()
        {
            if (!Captured) return;
            Captured = false;
            GraphicsSettings.defaultRenderPipeline = defaultPipeline;
            QualitySettings.renderPipeline = qualityPipeline;
            if (camera != null)
            {
                camera.clearFlags = clearFlags;
                camera.backgroundColor = backgroundColor;
                camera.GetUniversalAdditionalCameraData().renderPostProcessing = postProcessing;
            }
            RenderSettings.skybox = skybox;
            RenderSettings.fog = fog;
            RenderSettings.fogMode = fogMode;
            RenderSettings.fogDensity = fogDensity;
            RenderSettings.fogColor = fogColor;
            RenderSettings.ambientMode = ambientMode;
            RenderSettings.ambientSkyColor = ambientSky;
            RenderSettings.ambientEquatorColor = ambientEquator;
            RenderSettings.ambientGroundColor = ambientGround;
            RenderSettings.sun = sun;
            if (sun != null)
            {
                sun.color = sunColor;
                sun.intensity = sunIntensity;
                sun.transform.rotation = sunRotation;
                sun.enabled = sunEnabled;
                sun.shadows = sunShadows;
                sun.shadowStrength = sunShadowStrength;
            }
        }
    }
}
