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
            var tank=Resources.Load<GameObject>("Stock/sherman").transform;
            foreach (var key in new[]{"Turret","Mantlet","Cannon","LongGun","BowGun","HeavyMG"})
                Assert.IsNotNull(Art.Find(tank,key),key);
            var cabin=Resources.Load<GameObject>("Stock/cabin").transform;
            for (int i=0;i<3;i++) Assert.IsNotNull(Art.Find(cabin,"Station_hatch_"+i));
            foreach(var key in new[]{"Hulldriversandenginebulkhead","Castturretringandrevolvingplatform"})
                Assert.IsNotNull(cabin.Find("Station_"+key+"_0/Liner-"+key)?.GetComponent<MeshRenderer>());
            foreach (var rig in new[]{crew,hands})
                foreach (var skin in rig.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                {
                    Assert.IsNotNull(skin.rootBone,skin.name);
                    Assert.AreEqual(skin.sharedMesh.bindposes.Length,skin.bones.Length,skin.name);
                }
        }

        [Test]
        public void RainbirdItemsAndMapPartsAreUsableIndependently()
        {
            ProjectSetup.Check();
            var items=Resources.Load<GameObject>("Stock/items").transform;
            var oasis=Resources.Load<GameObject>("Stock/oasis").transform;
            foreach (var key in new[]{"knife","wrench","AP","HE","canA","canB"})
                Assert.IsNotNull(items.Find(key)?.GetComponentInChildren<Renderer>(true),key);
            foreach (var key in new[]{"gate","truck","paper","palm","flak","wire"})
                Assert.IsNotNull(oasis.Find(key)?.GetComponentInChildren<Renderer>(true),key);
            var hinge=oasis.Find("gate/Pivot");
            Assert.IsNotNull(hinge);
            Assert.That(hinge.localPosition.x,Is.EqualTo(2.92f).Within(.001f));
            Assert.That(hinge.localPosition.y,Is.EqualTo(1.14f).Within(.001f));
        }
    }
}
#endif
