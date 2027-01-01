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
        public void HangarShowsOnlySettingsRangeAndStreetTrial()
        {
            CollectionAssert.AreEqual(new[] {"设置","射击场","国王大道试玩"},TankGame.HangarLabels);
        }

        [TestCase(null,"雨燕号")]
        [TestCase("  \n\u200b\t ","雨燕号")]
        [TestCase("  白鲸\t07  ","白鲸07")]
        [TestCase("<b>青\u202e空</b>","b青空/b")]
        [TestCase("12345678901🚀Z","12345678901🚀")]
        [TestCase("12345678901a\u0301Z","12345678901á")]
        [TestCase("12345678901👩‍🚀Z","12345678901👩‍🚀")]
        [TestCase("12345678901👋🏿Z","12345678901👋🏿")]
        [TestCase("白鲸   07","白鲸 07")]
        public void VehiclePlateIsSingleLineAndUnicodeSafe(string raw,string expected)
        {
            Assert.AreEqual(expected,TankGame.SanitizeVehicleName(raw));
        }

        [TestCase(1)]
        [TestCase(2)]
        public void RangeShortcutStartsASeatedSoloPlayer(int seat)
        {
            using (var session=CrewSession.SoloRange(seat))
            {
                Assert.IsTrue(session.IsSolo);
                Assert.AreEqual(1,session.World.mode);
                Assert.AreEqual(seat,session.World.players[0].seat);
                Assert.AreEqual(0f,session.World.time);
                Assert.AreEqual(100,session.World.tank.belt);
                session.Submit(new InputFrame {leave=true},0);
                session.Advance(.02,.02);
                Assert.AreEqual(0,session.World.players[0].seat);
            }
            Assert.Throws<System.ArgumentOutOfRangeException>(()=>CrewSession.SoloRange(3));
        }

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
            var uniform=Resources.Load<GameObject>("Stock/fieldCrew");
            if (uniform)
            {
                foreach (string prefix in new[] {"patrol","sentinel"})
                    foreach (string part in new[] {"Head","Jacket","Belt","Thigh","Sleeve","Cuff"})
                        Assert.IsNotNull(Art.Find(uniform.transform,prefix+part));
                foreach (var filter in uniform.GetComponentsInChildren<MeshFilter>())
                {
                    var mesh = filter.sharedMesh;
                    Assert.AreEqual(mesh.vertexCount, mesh.uv2.Length);
                    Assert.AreEqual(1f,mesh.colors[0].a);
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
