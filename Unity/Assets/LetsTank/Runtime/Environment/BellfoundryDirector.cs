using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank
{
    // Own both the prewar night scene and the overcast front, including transitions.
    // Only the authored Bellfoundry maps switch pipelines; every other map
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
        static Material rainSky;
        public static bool IsActive { get; private set; }

        public static bool Matches(string mapId) => mapId == MapId || BellfoundryLocks.Matches(mapId);

        public static bool AppliesTo(WorldState world)
        {
            return world != null && world.mode == MapLibrary.CustomMode && Matches(world.mapId);
        }

        public static void Sync(WorldState world, Camera camera)
        {
            if (AppliesTo(world))
            {
                bool front = BellfoundryLocks.Frontline(world);
                if (!IsActive || appliedCamera != camera || (rainSky != null) != front)
                {
                    if (IsActive) Restore();
                    Apply(camera, front);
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

        public static bool Apply(Camera camera) => Apply(camera, false);

        static bool Apply(Camera camera, bool front)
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
            if (front) Overcast(camera, profile.skybox, sun);
            baseline = snapshot;
            appliedCamera = camera;
            appliedFrame = Time.frameCount;
            probeRequested = false;
            IsActive = true;
            return true;
        }

        static void Overcast(Camera camera, Material original, Light sun)
        {
            // The source sky and volume are shared with the older night maps.
            // Clone only for this outing and never write into their assets.
            var horizon = new Color(.74f, .75f, .75f);
            rainSky = new Material(original) { name = "低云与硝烟" };
            rainSky.SetColor("_HorizonColor", horizon);
            rainSky.SetColor("_ZenithColor", new Color(.44f, .48f, .51f));
            rainSky.SetColor("_GroundColor", new Color(.36f, .36f, .34f));
            rainSky.SetColor("_CloudColor", new Color(.35f, .37f, .39f));
            rainSky.SetFloat("_CloudCoverage", .94f);
            rainSky.SetFloat("_CloudScale", 2.1f);
            rainSky.SetFloat("_Exposure", 1.1f);
            rainSky.SetColor("_MoonColor", Color.black);
            rainSky.SetVector("_MoonDirection", new Vector4(0, -1, 0, 0));
            rainSky.SetFloat("_StarBrightness", 0);
            RenderSettings.skybox = rainSky;
            camera.backgroundColor = RenderSettings.fogColor = horizon;
            RenderSettings.fogDensity = .014f;
            RenderSettings.ambientSkyColor = new Color(.68f, .71f, .74f);
            RenderSettings.ambientEquatorColor = new Color(.49f, .49f, .48f);
            RenderSettings.ambientGroundColor = new Color(.29f, .27f, .24f);
            if (sun)
            {
                sun.color = new Color(.99f, .98f, .95f);
                sun.transform.rotation = Quaternion.Euler(54, -39, 0);
                sun.intensity = .98f;
                sun.shadows = LightShadows.Soft;
                sun.shadowStrength = .42f;
            }
            var grades = environment.GetComponent<Volume>().profile;
            if (grades.TryGet<ColorAdjustments>(out var grade))
            {
                grade.colorFilter.Override(Color.white);
                grade.saturation.Override(-39);
                grade.contrast.Override(12);
                grade.postExposure.Override(.09f);
            }
            if (grades.TryGet<ShadowsMidtonesHighlights>(out var split)) split.active = false;
            if (grades.TryGet<Bloom>(out var bloom)) bloom.intensity.Override(.12f);
            if (grades.TryGet<Vignette>(out var vignette)) vignette.intensity.Override(.15f);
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
                environment.SetActive(false);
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
            if (rainSky)
            {
                if (Application.isPlaying) Object.Destroy(rainSky);
                else Object.DestroyImmediate(rainSky);
                rainSky = null;
            }
            appliedCamera = null;
            IsActive = false;
        }
    }
}
