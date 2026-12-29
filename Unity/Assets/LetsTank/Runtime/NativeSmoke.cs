#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace LetsTank
{
    // Exercise the real Hangar and input pipeline in the extracted player.
    public sealed partial class TankGame
    {
        static bool smokeError;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        static void CheckSmokeRequest()
        {
            if (Array.IndexOf(Environment.GetCommandLineArgs(), "-ltWindowsSmoke") < 0) return;
            Application.logMessageReceived += (message, stack, type) =>
            {
                if (type == LogType.Error || type == LogType.Exception || type == LogType.Assert)
                    smokeError = true;
            };
            SceneManager.sceneLoaded += SmokeScene;
        }

        static void SmokeScene(Scene scene, LoadSceneMode mode)
        {
            SceneManager.sceneLoaded -= SmokeScene;
            GameObject root = GameObject.Find("Rainbird");
            var game = root ? root.GetComponent<TankGame>() : null;
            if (scene.name != "Hangar" || !game || !game.isActiveAndEnabled || !Environment.Is64BitProcess)
            {
                Debug.LogError("LT_SMOKE_FAILED Hangar startup");
                Application.Quit(31);
                return;
            }
            game.StartCoroutine(game.SmokeGuard());
        }

        IEnumerator SmokeGuard()
        {
            IEnumerator test = SmokeSteps();
            while (true)
            {
                bool more;
                try
                {
                    more = test.MoveNext();
                    if (smokeError) throw new InvalidOperationException("Unity emitted an error");
                }
                catch (Exception error)
                {
                    Debug.LogError("LT_SMOKE_FAILED " + error);
                    Application.Quit(32);
                    yield break;
                }
                if (!more) break;
                yield return test.Current;
            }
            Debug.Log("LT_SMOKE_PASSED " + Application.version);
            Application.Quit(0);
        }

        IEnumerator SmokeSteps()
        {
            yield return null;
            yield return new WaitForEndOfFrame();
            if (panel != Panel.Hangar || !eye || !eye.isActiveAndEnabled || !GameObject.Find("Turret"))
                throw new InvalidOperationException("Hangar did not render");
            CheckFrame("Hangar");

            chosen = 0;
            third = false;
            StartSession(false);
            yield return null;
            float start = world.time, yaw = Me.yaw;
            session.Submit(new InputFrame { dx = 12f }, Time.realtimeSinceStartupAsDouble);
            while (world.time < start + .15f && Playing) yield return null;
            yield return new WaitForEndOfFrame();
            if (!Playing || Me.outside || Me.seat != 0 || !GameObject.Find("Station_breech_0") ||
                Mathf.Abs(Mathf.DeltaAngle(yaw, Me.yaw)) < 1f)
                throw new InvalidOperationException("Cabin, camera control or simulation failed");
            CheckFrame("Cabin");

            ReturnHome();
            chosen = 3;
            StartSession(false);
            yield return null;
            int shots = Me.shotCount;
            session.Submit(new InputFrame { click = true, fire = true }, Time.realtimeSinceStartupAsDouble);
            start = world.time;
            while (world.time < start + .15f && Playing) yield return null;
            yield return new WaitForEndOfFrame();
            if (!Playing || !Me.outside || Me.shotCount != shots + 1)
                throw new InvalidOperationException("Range did not fire exactly one round");
            CheckFrame("Range");
        }

        static void CheckFrame(string name)
        {
            int w = Screen.width, h = Screen.height;
            if (w < 320 || h < 240) throw new InvalidOperationException("Missing display surface");
            var frame = new Texture2D(w, h, TextureFormat.RGB24, false);
            try
            {
                frame.ReadPixels(new Rect(0, 0, w, h), 0, 0);
                frame.Apply();
                var samples = frame.GetPixels32();
                int n = 0, pink = 0, white = 0, black = 0;
                var colors = new HashSet<int>();
                // Sample the scene past the menu panel to catch blank frames and bad shaders.
                for (int y = h / 4; y < h * 3 / 4; y += 5)
                    for (int x = w / 2; x < w * 9 / 10; x += 5)
                    {
                        var c = samples[y * w + x];
                        colors.Add((c.r >> 3) | (c.g >> 3) << 5 | (c.b >> 3) << 10);
                        if (c.r > 202 && c.g < 65 && c.b > 202) pink++;
                        if (c.r > 247 && c.g > 247 && c.b > 247) white++;
                        if (c.r < 8 && c.g < 8 && c.b < 8) black++;
                        n++;
                    }
                string path = Path.Combine(Path.GetDirectoryName(Application.consoleLogPath), name + ".png");
                File.WriteAllBytes(path, frame.EncodeToPNG());
                Debug.Log("LT_FRAME " + name + " colors=" + colors.Count + " magenta=" + pink + "/" + n);
                if (colors.Count < 16 || pink * 20 > n || Mathf.Max(white, black) > n * .96f)
                    throw new InvalidOperationException("Bad frame " + name);
            }
            finally { Destroy(frame); }
        }
    }
}
#endif
