using System;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class MapGeometryTests
    {
        MapDocument map;

        [SetUp]
        public void Prepare()
        {
            map = MapLibrary.NewDocument("geometry-test", "几何");
            map.heightsDm = new int[MapSurface.Cols * MapSurface.Rows];
        }

        [TearDown]
        public void Cleanup() => MapLibrary.Remove("geometry-test");

        [Test]
        public void TwoTrianglesAndBordersAgreeWithWorldConversion()
        {
            map.heightsDm[1] = 20;
            map.heightsDm[MapSurface.Cols] = 40;
            map.heightsDm[MapSurface.Cols + 1] = 10;
            Assert.AreEqual(1.5f, MapSurface.Height(map, -63, -75), .0001f);
            Assert.AreEqual(2, MapSurface.Height(map, -61, -73), .0001f);
            Assert.AreEqual(3, MapSurface.Height(map, -62, -74), .0001f);
            Assert.AreEqual(4, MapSurface.Height(map, -100, -72), .0001f);
            map.heightsDm[map.heightsDm.Length - 1] = -12;
            Assert.AreEqual(-1.2f, MapSurface.World(map, 64, 40).y, .0001f);
            Assert.AreEqual(-40, MapSurface.World(map, 64, 40).z);
        }

        [Test]
        public void StrokeUsesSnapshotAndDoesNotMutateOldDocument()
        {
            var before = map.heightsDm;
            Assert.IsTrue(MapSurface.Brush(map, "raise", 0, 0, 8, 4));
            int i = 19 * 33 + 16;
            Assert.AreEqual(0, before[i]);
            Assert.AreEqual(40, map.heightsDm[i]);
            Assert.AreEqual(22, map.heightsDm[i + 1]);
            Assert.AreEqual(0, map.heightsDm[i + 2]);
            Assert.IsTrue(MapSurface.Brush(map, "smooth", 0, 0, 12, 4));
            Assert.AreEqual(map.heightsDm[i - 1], map.heightsDm[i + 1]);
            Assert.IsTrue(MapSurface.Brush(map, "lower", 0, 0, 8, 25));
            Assert.AreEqual(-40, map.heightsDm[i]);
            Assert.IsTrue(MapSurface.Brush(map, "level", 0, 0, 8, 12, 1));
            Assert.AreEqual(10, map.heightsDm[i]);
        }

        [Test]
        public void PicksFirstTriangleEvenAcrossACrest()
        {
            MapSurface.Brush(map, "raise", 0, 0, 4, 4);
            Assert.True(MapSurface.Segment(map, new Vector3(-10,2,0), new Vector3(10,2,0), out float fraction));
            Assert.AreEqual(.4f, fraction, .00001f);
            Assert.True(MapSurface.Raycast(map, new Ray(new Vector3(0,200,0), -Vector3.up), out var hit));
            Assert.AreEqual(4, hit.y, .0001f);
            Assert.False(MapSurface.Raycast(map, new Ray(new Vector3(90,20,0), -Vector3.up), out _));
            Assert.False(MapSurface.Segment(map, new Vector3(-10,5,0), new Vector3(10,5,0), out _));
            Assert.False(MapSurface.Segment(map, Vector3.zero + Vector3.up * 4, Vector3.up * 6, out _));
        }

        [Test]
        public void RegisterIsAtomicAndVersioned()
        {
            map.roads = new[] { new MapRoad {points = new[] {new MapPoint(0, 0),new MapPoint(0, 5)}} };
            MapLibrary.Register(map);
            string rev = MapLibrary.Revision(map.id);
            map.roads[0].points[0].z = 5;
            Assert.Throws<ArgumentException>(() => MapLibrary.Register(map));
            Assert.AreEqual(rev, MapLibrary.Revision(map.id));
            var copy = MapLibrary.Find(map.id);
            Assert.AreEqual(0, copy.roads[0].points[0].z);
            copy.heightsDm[22] = 9;
            Assert.AreEqual(0, MapLibrary.Find(map.id).heightsDm[22]);
            MapLibrary.Register(copy);
            Assert.AreNotEqual(rev, MapLibrary.Revision(map.id));
        }

        [Test]
        public void RefuseBrokenMapData()
        {
            Assert.False(MapRules.IsValidId("con"));
            map.spawnZ = float.NaN;
            Assert.Throws<ArgumentException>(() => MapRules.Validate(map));
            map.spawnZ = 0;
            map.goalRadius = .5f;
            Assert.Throws<ArgumentException>(() => MapRules.Validate(map));
            map.goalRadius = 0;
            map.heightsDm = new int[42];
            Assert.Throws<ArgumentException>(() => MapRules.Validate(map));
            map.heightsDm = Array.Empty<int>();
            map.sites = new MapSite[33];
            for (int i = 0; i < 33; i++) map.sites[i] = new MapSite {kind = "soldier"};
            Assert.Throws<ArgumentException>(() => MapRules.Validate(map));
        }
    }
}
