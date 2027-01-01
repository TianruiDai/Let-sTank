using System.Linq;
using LetsTank.Editor;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class BellfoundryBuildingsTests
    {
        [Test]
        public void ImportedBuildingsRetainLodsMaterialsAndBoundsWithoutPhysics()
        {
            var manifest = BellfoundryArtSetup.LoadManifest();
            Assert.AreEqual(33, manifest.buildings.Length);
            foreach (var entry in manifest.buildings)
            {
                var prefab = Resources.Load<GameObject>("BellfoundryBuildings/" + entry.name);
                Assert.IsNotNull(prefab, entry.name);
                Assert.IsEmpty(prefab.GetComponentsInChildren<Collider>(true), entry.name);
                Assert.IsTrue(prefab.GetComponentsInChildren<Transform>(true).All(t => t.gameObject.layer == 2), entry.name);
                var group = prefab.GetComponent<LODGroup>();
                Assert.IsNotNull(group, entry.name);
                Assert.AreEqual(1, prefab.GetComponentsInChildren<LODGroup>(true).Length);
                var levels = group.GetLODs();
                Assert.AreEqual(entry.lods.Length, levels.Length, entry.name);
                float last = 1f;
                for (int i = 0; i < levels.Length; i++)
                {
                    var expected = entry.lods[i];
                    Assert.Less(levels[i].screenRelativeTransitionHeight, last);
                    last = levels[i].screenRelativeTransitionHeight;
                    Assert.AreEqual(1, levels[i].renderers.Length, entry.name);
                    var r = levels[i].renderers[0];
                    var mesh = r.GetComponent<MeshFilter>().sharedMesh;
                    Assert.AreEqual(expected.name, mesh.name);
                    long indices = 0;
                    for (int k = 0; k < mesh.subMeshCount; k++) indices += mesh.GetIndexCount(k);
                    Assert.AreEqual(expected.tris * 3L, indices, entry.name);
                    var size = mesh.bounds.size;
                    Assert.That(size.x, Is.EqualTo(expected.bounds[0]).Within(.04f), entry.name);
                    Assert.That(size.z, Is.EqualTo(expected.bounds[1]).Within(.04f), entry.name);
                    Assert.That(size.y, Is.EqualTo(expected.bounds[2]).Within(.04f), entry.name);
                    foreach (var material in r.sharedMaterials)
                    {
                        Assert.IsNotNull(material, entry.name);
                        Assert.IsTrue(AssetDatabase.GetAssetPath(material).StartsWith(BellfoundryArtSetup.MaterialsDir), entry.name);
                    }
                    CollectionAssert.AreEquivalent(expected.materials.Select(slot => "BF_" + slot).ToArray(),
                        r.sharedMaterials.Select(m => m.name).ToArray(), expected.name);
                }
            }
        }
    }
}
