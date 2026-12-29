#if UNITY_EDITOR
using LetsTank.Editor;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class ProjectImportTests
    {
        [Test]
        public void StockPrefabsUseResolvedShadersAndRigClips()
        {
            ProjectSetup.Check();
            foreach (var id in ProjectSetup.Packs)
            {
                var prefab=Resources.Load<GameObject>("Stock/"+id);
                foreach (var renderer in prefab.GetComponentsInChildren<Renderer>(true))
                    foreach (var mat in renderer.sharedMaterials)
                    {
                        Assert.IsNotNull(mat, id);
                        Assert.IsFalse(ShaderUtil.ShaderHasError(mat.shader),id);
                    }
            }
            var crew=Resources.Load<GameObject>("Stock/crew");
            var hands=Resources.Load<GameObject>("Stock/hands");
            Assert.AreEqual(6,crew.GetComponent<Animation>().GetClipCount());
            Assert.AreEqual(2,hands.GetComponent<Animation>().GetClipCount());
            Assert.IsNotNull(Art.Find(Resources.Load<GameObject>("Stock/sherman").transform,"Cannon"));
            Assert.IsNotNull(Art.Find(Resources.Load<GameObject>("Stock/cabin").transform,"Station_hatch_0"));
        }
    }
}
#endif
