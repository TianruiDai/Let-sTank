using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank
{
    // Single entry point for entering and leaving the Bellfoundry night look.
    // Only the authored Bellfoundry map switches pipelines; every other map
    // keeps the stock baseline untouched.
    public static class BellfoundryDirector
    {
        public const string MapId = "bellfoundry-street";
        public const string EnvironmentName = "Bellfoundry Environment";
        const string ProfileResource = "BellfoundryEnvironment";
        static EnvironmentBaseline baseline;
        static GameObject environment;
        static Camera appliedCamera;
        static ReflectionProbe activeProbe;
        static int appliedFrame;
        static bool probeRequested;
        public static bool IsActive { get; private set; }

        public static bool AppliesTo(WorldState world)
        {
            return world != null && world.mode == MapLibrary.CustomMode && world.mapId == MapId;
        }

        public static void Sync(WorldState world, Camera camera)
        {
            if (AppliesTo(world))
            {
                if (!IsActive || appliedCamera != camera)
                {
                    if (IsActive) Restore();
                    Apply(camera);
                }
                TickProbe();
            }
            else if (IsActive) Restore();
        }

        static void TickProbe()
        {
            if (!IsActive || activeProbe == null || probeRequested || !Application.isPlaying) return;
            if (Time.frameCount <= appliedFrame) return;
            probeRequested = true;
            activeProbe.RenderProbe();
        }

        public static bool Apply(Camera camera)
        {
            if (IsActive) return true;
            if (camera == null) return false;
            var profile = Resources.Load<BellfoundryEnvironmentProfile>(ProfileResource);
            if (profile == null || profile.pipeline == null || profile.volumeProfile == null || profile.skybox == null)
                return false;
            var snapshot = EnvironmentBaseline.Capture(camera);
            if (!snapshot.Captured) return false;

            GraphicsSettings.defaultRenderPipeline = profile.pipeline;
            QualitySettings.renderPipeline = profile.pipeline;
            camera.clearFlags = CameraClearFlags.Skybox;
            camera.backgroundColor = profile.cameraBackground;
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = true;
            RenderSettings.skybox = profile.skybox;
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogDensity = profile.fogDensity;
            RenderSettings.fogColor = profile.fogColor;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = profile.ambientSky;
            RenderSettings.ambientEquatorColor = profile.ambientEquator;
            RenderSettings.ambientGroundColor = profile.ambientGround;
            var sun = RenderSettings.sun;
            if (sun != null)
            {
                sun.color = profile.sunColor;
                sun.intensity = profile.sunIntensity;
                sun.transform.rotation = Quaternion.Euler(profile.sunEuler);
                sun.enabled = true;
            }
            BuildEnvironment(profile);
            baseline = snapshot;
            appliedCamera = camera;
            appliedFrame = Time.frameCount;
            probeRequested = false;
            IsActive = true;
            return true;
        }

        static void BuildEnvironment(BellfoundryEnvironmentProfile profile)
        {
            environment = new GameObject(EnvironmentName);
            var volume = environment.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 10f;
            volume.weight = 1f;
            volume.sharedProfile = profile.volumeProfile;
            if (!profile.enableReflectionProbe) return;
            var probeObject = new GameObject("Street Reflection Probe");
            probeObject.transform.SetParent(environment.transform, false);
            probeObject.transform.position = new Vector3(4f, 9f, -19f);
            var probe = probeObject.AddComponent<ReflectionProbe>();
            probe.mode = ReflectionProbeMode.Realtime;
            probe.refreshMode = ReflectionProbeRefreshMode.ViaScripting;
            probe.timeSlicingMode = ReflectionProbeTimeSlicingMode.AllFacesAtOnce;
            probe.boxProjection = true;
            probe.resolution = profile.probeResolution;
            probe.size = new Vector3(190f, 80f, 230f);
            probe.hdr = true;
            probe.clearFlags = ReflectionProbeClearFlags.Skybox;
            probe.nearClipPlane = .5f;
            probe.farClipPlane = 260f;
            activeProbe = probe;
        }

        public static void Restore()
        {
            if (environment != null)
            {
                if (Application.isPlaying) Object.Destroy(environment);
                else Object.DestroyImmediate(environment);
            }
            environment = null;
            activeProbe = null;
            probeRequested = false;
            if (baseline != null)
            {
                baseline.Restore();
                baseline = null;
            }
            appliedCamera = null;
            IsActive = false;
        }
    }
}
