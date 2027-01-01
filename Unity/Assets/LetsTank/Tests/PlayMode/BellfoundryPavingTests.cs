using System.Collections;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class BellfoundryPavingTests
    {
        [UnityTest]
        public IEnumerator CityTracksAreVisualOnlyAndLeaveNoTexturesOnMapChange()
        {
            MapCatalog.EnsureLoaded();
            var parent = new GameObject("Paving test");
            var view = new FieldView(parent.transform);
            try
            {
                view.Draw(Sim.Create(BellfoundryDirector.MapId));
                var ground = parent.transform.Find("Field/地形与道路");
                Assert.IsNotNull(ground);
                var tracks = ground.Find("旧电车双轨");
                Assert.IsNotNull(tracks);
                Assert.IsNull(parent.transform.Find("Field/远景岩层"));
                Assert.IsNull(tracks.GetComponentInChildren<Collider>());
                var rails = tracks.GetComponent<MeshFilter>().sharedMesh;
                Assert.AreEqual(2, rails.subMeshCount);
                Assert.Greater(rails.bounds.size.z, 65f);
                Assert.Greater(rails.bounds.size.x, 60f);
                var map = MapLibrary.Find(BellfoundryDirector.MapId);
                var goal = MapSurface.World(map, map.goalX, map.goalZ);
                var vertices = rails.vertices;
                for (int k = 0; k < vertices.Length; k += 8)
                {
                    // Two strips of four vertices each, with a steel head in the middle.
                    var a = (vertices[k+1] + vertices[k+2]) / 2;
                    var b = (vertices[k+5] + vertices[k+6]) / 2;
                    Assert.AreEqual(1.435f, Vector3.Distance(a, b), .001f);
                    Assert.Greater(Vector3.Distance(a, goal), map.goalRadius);
                    Assert.Greater(Vector3.Distance(b, goal), map.goalRadius);
                }
                var surface = ground.GetComponent<MeshFilter>().sharedMesh;
                Assert.AreEqual(surface.vertexCount, surface.tangents.Length);
                var material = ground.GetComponent<MeshRenderer>().sharedMaterial;
                Assert.IsTrue(material.IsKeywordEnabled("_DETAIL_MULX2"));
                Assert.IsTrue(material.IsKeywordEnabled("_METALLICSPECGLOSSMAP"));
                var wet = material.GetTexture("_MetallicGlossMap");
                var normal = material.GetTexture("_DetailNormalMap");
                var slabs = material.GetTexture("_DetailAlbedoMap");
                Assert.AreEqual(material.GetTexture("_BaseMap").width, wet.width);
                Assert.AreEqual(slabs.width, normal.width);
                view.Draw(Sim.Create(BellfoundryDirector.MapId));
                Assert.AreSame(rails, tracks.GetComponent<MeshFilter>().sharedMesh);
                view.Draw(Sim.Create("dune-pass"));
                yield return null; // Destroy completes at the end of the frame.
                Assert.IsTrue(!wet && !normal && !slabs && !rails && !material);
                Assert.IsNotNull(parent.transform.Find("Field/远景岩层"));
                Assert.IsNull(parent.transform.Find("Field/地形与道路/旧电车双轨"));
            }
            finally
            {
                view.Dispose();
                Object.Destroy(parent);
            }
        }
    }
}
