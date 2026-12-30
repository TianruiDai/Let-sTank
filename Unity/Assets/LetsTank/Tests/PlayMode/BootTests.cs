using System.Collections;
using System.Reflection;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class BootTests
    {
        [UnityTest]
        public IEnumerator NativeSceneEntersHangar()
        {
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            yield return null;
            Assert.IsTrue(GameObject.Find("Rainbird").GetComponent<TankGame>().isActiveAndEnabled);
            Assert.IsNotNull(Camera.main);
            Assert.IsNotNull(GameObject.Find("Turret"));
            Assert.IsNotNull(GameObject.Find("Field"));
            LogAssert.NoUnexpectedReceived();
        }

        [UnityTest]
        public IEnumerator LaunchMapPreferenceEntersCustomMap()
        {
            PlayerPrefs.SetString("lt.launchMap","trial-yard");
            PlayerPrefs.Save();
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            yield return null;
            var game=GameObject.Find("Rainbird").GetComponent<TankGame>();
            Assert.IsTrue(game.isActiveAndEnabled);
            Assert.AreEqual("",PlayerPrefs.GetString("lt.launchMap",""));
            var world=typeof(TankGame).GetProperty("world",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(game) as WorldState;
            Assert.IsNotNull(world);
            Assert.AreEqual(MapLibrary.CustomMode,world.mode);
            Assert.AreEqual("trial-yard",world.mapId);
            Assert.IsNotNull(GameObject.Find("Field"));
            LogAssert.NoUnexpectedReceived();
        }
    }
}
