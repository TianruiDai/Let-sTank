using System.Collections;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class MapGroundTests
    {
        [UnityTest]
        public IEnumerator DunePassUsesAuthoredSurfaceAndReleasesItsGeneratedAssets()
        {
            MapCatalog.EnsureLoaded();
            var map = MapLibrary.Find("dune-pass");
            Assert.IsNotNull(map);
            Assert.Greater(map.roads.Length, 0);
            var w = Sim.Create(map.id);
            var parent = new GameObject("MapGroundTests");
            var view = new FieldView(parent.transform);
            try
            {
                view.Draw(w);
                var ground = parent.transform.Find("Field/地形与道路");
                Assert.IsNotNull(ground);
                var mesh = ground.GetComponent<MeshFilter>().sharedMesh;
                var material = ground.GetComponent<MeshRenderer>().sharedMaterial;
                var paint = material.GetTexture("_BaseMap");
                Assert.IsNotNull(paint);
                Assert.AreEqual("道路和终点标识", paint.name);
                Assert.Greater(mesh.bounds.size.y, 0f);
                var vertices = mesh.vertices;
                for (int j = 0; j < MapSurface.Rows; ++j)
                for (int i = 0; i < MapSurface.Cols; ++i)
                {
                    var expected = MapSurface.World(map, MapRules.MinX + i * MapSurface.Step,
                        MapRules.MinZ + j * MapSurface.Step);
                    Assert.AreEqual(expected, vertices[(j + 1) * (MapSurface.Cols + 2) + i + 1]);
                }

                // Replaying the same map should reuse its mesh. Returning
                // to a different field should release the native resources.
                view.Draw(Sim.Create(map.id));
                Assert.AreSame(mesh,ground.GetComponent<MeshFilter>().sharedMesh);
                view.Draw(Sim.Create(0));
                yield return null;
                Assert.IsTrue(mesh == null && material == null && paint == null);
                LogAssert.NoUnexpectedReceived();
            }
            finally
            {
                view.Dispose();
                Object.Destroy(parent);
            }
        }
    }
}
