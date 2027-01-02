using System.Collections;
using System.Reflection;
using System.Text.RegularExpressions;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class BellfoundryEnvironmentPlayTests
    {
        [UnityTest]
        public IEnumerator BellfoundryAppliesNightEnvironmentAndRestoresOnExit()
        {
            var stockPipeline = GraphicsSettings.defaultRenderPipeline;
            var profile = Resources.Load<BellfoundryEnvironmentProfile>("BellfoundryEnvironment");
            Assert.IsNotNull(profile, "Missing Resources/BellfoundryEnvironment profile");
            PlayerPrefs.SetString("lt.launchMap", "bellfoundry-street");
            PlayerPrefs.Save();
            yield return SceneManager.LoadSceneAsync("Hangar", LoadSceneMode.Single);
            yield return null;
            yield return null;
            var game = GameObject.Find("Rainbird").GetComponent<TankGame>();
            Assert.IsTrue(game.isActiveAndEnabled);
            var world = typeof(TankGame).GetProperty("world", BindingFlags.Instance | BindingFlags.NonPublic).GetValue(game) as WorldState;
            Assert.IsNotNull(world);
            Assert.AreEqual("bellfoundry-street", world.mapId);
            Assert.AreSame(profile.pipeline, GraphicsSettings.defaultRenderPipeline);
            var eye = Camera.main;
            Assert.IsNotNull(eye);
            Assert.AreEqual(CameraClearFlags.Skybox, eye.clearFlags);
            Assert.IsTrue(eye.GetUniversalAdditionalCameraData().renderPostProcessing);
            Assert.AreSame(profile.skybox, RenderSettings.skybox);
            Assert.AreEqual(profile.fogDensity, RenderSettings.fogDensity, 1e-4f);
            Assert.AreEqual(profile.fogColor, RenderSettings.fogColor);
            Assert.AreEqual(profile.sunColor, RenderSettings.sun.color);
            var environment = GameObject.Find(BellfoundryDirector.EnvironmentName);
            Assert.IsNotNull(environment);
            var volume = environment.GetComponent<Volume>();
            Assert.IsNotNull(volume);
            Assert.IsTrue(volume.isGlobal);
            Assert.AreSame(profile.volumeProfile, volume.sharedProfile);
            var probe = environment.GetComponentInChildren<ReflectionProbe>();
            Assert.IsNotNull(probe);
            Assert.AreEqual(ReflectionProbeMode.Realtime, probe.mode);
            for (int i = 0; i < 3; i++) yield return null;
            Assert.IsNotNull(probe.texture, "Realtime reflection probe did not render");

            // Capture the rendered night frame and check it is a cool-toned image
            // rather than an empty or pink error frame.
            var previousTarget = eye.targetTexture;
            var rt = new RenderTexture(480, 270, 24, RenderTextureFormat.ARGB32);
            eye.targetTexture = rt;
            // Batchmode does not raise WaitForEndOfFrame; wait two full frames instead.
            yield return null;
            yield return null;
            RenderTexture.active = rt;
            var shot = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            shot.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            shot.Apply();
            RenderTexture.active = null;
            eye.targetTexture = previousTarget;
            var pixels = shot.GetPixels();
            double r = 0, g = 0, b = 0;
            int lit = 0;
            foreach (var pixel in pixels)
            {
                r += pixel.r; g += pixel.g; b += pixel.b;
                if (pixel.maxColorComponent > 0.08f) lit++;
            }
            r /= pixels.Length; g /= pixels.Length; b /= pixels.Length;
            LogAssert.Expect(LogType.Log, new Regex(@"LT_M0_RENDER .*"));
            Debug.Log($"LT_M0_RENDER mean=({r:F3},{g:F3},{b:F3}) lit={lit}/{pixels.Length}");
            Assert.Greater(lit, pixels.Length * 0.2f, "Bellfoundry render is almost entirely black");
            Assert.Less(r + g + b, 3f * 0.65f, "Bellfoundry render is too bright for a night scene");
            Assert.Greater(b, r, "Night grade should be cool-toned");
            Object.Destroy(shot);
            eye.targetTexture = null;
            rt.Release();
            Object.Destroy(rt);

            // Measure a short editor-play baseline for both maps.
            float nightFrame = 0f;
            for (int i = 0; i < 20; i++) { yield return null; nightFrame += Time.unscaledDeltaTime; }
            nightFrame = nightFrame * 1000f / 20f;

            var returnHome = typeof(TankGame).GetMethod("ReturnHome", BindingFlags.Instance | BindingFlags.NonPublic);
            Assert.IsNotNull(returnHome);
            returnHome.Invoke(game, new object[] { "" });
            yield return null;
            yield return null;
            Assert.IsFalse(BellfoundryDirector.IsActive);
            Assert.IsNull(GameObject.Find(BellfoundryDirector.EnvironmentName));
            Assert.AreSame(stockPipeline, GraphicsSettings.defaultRenderPipeline);
            Assert.AreEqual(CameraClearFlags.SolidColor, eye.clearFlags);
            Assert.AreEqual(new Color(.52f, .69f, .79f), eye.backgroundColor);
            Assert.IsFalse(eye.GetUniversalAdditionalCameraData().renderPostProcessing);
            Assert.IsNull(RenderSettings.skybox);
            Assert.AreEqual(FogMode.ExponentialSquared, RenderSettings.fogMode);
            Assert.AreEqual(.0063f, RenderSettings.fogDensity, 1e-5f);
            Assert.AreEqual(new Color(.78f, .82f, .81f), RenderSettings.fogColor);
            Assert.AreEqual(new Color(1, .89f, .75f), RenderSettings.sun.color);
            Assert.AreEqual(1.7f, RenderSettings.sun.intensity, 1e-4f);
            Assert.That(Quaternion.Angle(RenderSettings.sun.transform.rotation, Quaternion.Euler(42, -41, 0)), Is.LessThan(0.05f));

            float stockFrame = 0f;
            for (int i = 0; i < 20; i++) { yield return null; stockFrame += Time.unscaledDeltaTime; }
            stockFrame = stockFrame * 1000f / 20f;
            LogAssert.Expect(LogType.Log, new Regex(@"LT_M0_FRAME .*"));
            Debug.Log($"LT_M0_FRAME stock_ms={stockFrame:F2} bellfoundry_ms={nightFrame:F2}");
            LogAssert.NoUnexpectedReceived();
        }
    }
}
