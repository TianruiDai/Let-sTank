#if UNITY_EDITOR
using System;
using System.IO;
using LetsTank.Editor;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class WorkbenchEditorTests
    {
        MapWorkbench window;

        [SetUp]
        public void OpenDraft()
        {
            window = ScriptableObject.CreateInstance<MapWorkbench>();
            window.BeginDocument(new MapDocument {version = 1, id = "test", name = "测试"}, "test");
        }

        [TearDown]
        public void CloseDraft()
        {
            window.DiscardChanges();
            UnityEngine.Object.DestroyImmediate(window);
        }

        [Test]
        public void PlacementAndHistoryTraverseTheVersionBoundary()
        {
            Assert.IsFalse(window.hasUnsavedChanges);
            window.AddSite("crate", 4.19f, -12.28f, 15, "");
            Assert.AreEqual(2, window.Current.version);
            Assert.IsTrue(window.hasUnsavedChanges);
            Assert.AreEqual(4f, window.Current.sites[0].x);
            Assert.AreEqual(-12.5f, window.Current.sites[0].z);
            window.StepHistory(false);
            Assert.AreEqual(1, window.Current.version);
            Assert.IsFalse(window.hasUnsavedChanges);
            window.StepHistory(true);
            Assert.AreEqual(15f, window.Current.sites[0].angle);
            window.StepHistory(false);
            window.Stamp(Vector2.zero, false);
            window.StepHistory(true);
            Assert.AreEqual(0, window.Current.sites.Length, "A fresh edit must clear the redo stack.");
            Assert.Greater(MapSurface.Height(window.Current, 0, 0), 0);
        }

        [Test]
        public void RoadsBecomeSerializableAtTheSecondDistinctPoint()
        {
            window.RoadPoint(new Vector2(0, -10));
            window.RoadPoint(new Vector2(0, -10.1f));
            Assert.IsEmpty(window.Current.roads);
            window.RoadPoint(new Vector2(5, -25));
            window.RoadPoint(new Vector2(6, -33));
            var saved = MapLibrary.Parse(JsonUtility.ToJson(window.Current));
            Assert.AreEqual(3, saved.roads[0].points.Length);
            Assert.AreEqual(-33, saved.roads[0].points[2].z);
            window.StepHistory(false);
            Assert.AreEqual(2, window.Current.roads[0].points.Length);
        }

        [Test]
        public void PickRespectsRotationTerrainAndOcclusion()
        {
            window.Stamp(new Vector2(8, -4), false);
            window.AddSite("wall", 8, -4, 90, "");
            var center = MapSurface.World(window.Current, 8, -4);
            Assert.Greater(center.y, 0);
            var hit = new Ray(center + new Vector3(0, 10, 1), Vector3.down);
            var miss = new Ray(center + new Vector3(1, 10, 0), Vector3.down);
            Assert.AreEqual(0, window.PickSite(hit, 10));
            Assert.AreEqual(-1, window.PickSite(miss, 10));
            Assert.AreEqual(-1, window.PickSite(hit, 2));
        }

        [Test]
        public void SaveAsAndStaleEditsCannotOverwriteWork()
        {
            string folder = Path.Combine(Path.GetTempPath(), "lt-map-" + Guid.NewGuid().ToString("N"));
            string path = Path.Combine(folder, "map.json");
            Directory.CreateDirectory(folder);
            try
            {
                MapWorkbench.CommitFile(path, null, "original");
                Assert.Throws<IOException>(() => MapWorkbench.CommitFile(path, null, "collision"));
                MapWorkbench.CommitFile(path, "original", "outside");
                Assert.Throws<IOException>(() => MapWorkbench.CommitFile(path, "original", "stale"));
                Assert.AreEqual("outside", File.ReadAllText(path));
                Assert.AreEqual(1, Directory.GetFiles(folder).Length);
            }
            finally { Directory.Delete(folder, true); }
        }
    }
}
#endif
