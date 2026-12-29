using System.Collections;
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
    }
}
