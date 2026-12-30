using System;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class CustomMapTests
    {
        [Test]
        public void CatalogLoadsTrialYardFromResources()
        {
            MapCatalog.Reset();
            int count = MapCatalog.Reload();
            Assert.GreaterOrEqual(count, 1);
            var doc = MapLibrary.Find("trial-yard");
            Assert.IsNotNull(doc);
            Assert.AreEqual("试炼场", doc.name);
            Assert.AreEqual(30, doc.sites.Length);
        }

        [Test]
        public void CustomMapBuildsModeFourWithoutTouchingLegacyLayouts()
        {
            MapCatalog.Reset();
            MapCatalog.Reload();
            int legacySites = Sim.Create(2).field.hp.Length;
            var w = Sim.Create("trial-yard");
            Assert.AreEqual(MapLibrary.CustomMode, w.mode);
            Assert.AreEqual("trial-yard", w.mapId);
            Assert.AreEqual("试炼场", w.mapName);
            Assert.AreEqual(30, w.field.hp.Length);
            Assert.AreEqual(7, w.field.units.Length);
            Assert.IsTrue(w.field.live);
            Assert.AreEqual(legacySites, Sim.Create(2).field.hp.Length);
            Assert.Throws<ArgumentException>(() => Sim.Create("no-such-map"));
        }

        [Test]
        public void CustomMapSurvivesSnapshotJsonAndReinitializes()
        {
            MapCatalog.Reset();
            MapCatalog.Reload();
            var w = Sim.Create("trial-yard");
            var copy = JsonUtility.FromJson<WorldState>(JsonUtility.ToJson(w));
            Assert.AreEqual(MapLibrary.CustomMode, copy.mode);
            Assert.AreEqual("trial-yard", copy.mapId);
            Assert.AreEqual(w.field.hp.Length, copy.field.hp.Length);
            Battlefield.Init(copy);
            Assert.AreEqual(w.field.hp.Length, copy.field.hp.Length);
            Assert.AreEqual(w.field.units.Length, copy.field.units.Length);
        }

        [Test]
        public void ValidationRejectsBadDocuments()
        {
            Assert.Throws<ArgumentException>(() => MapLibrary.Parse("{\"version\":1,\"id\":\"Bad ID\",\"name\":\"x\",\"sites\":[]}"));
            Assert.Throws<ArgumentException>(() => MapLibrary.Parse("{\"version\":1,\"id\":\"ok\",\"name\":\"x\",\"sites\":[{\"kind\":\"ufo\",\"x\":0,\"z\":0,\"angle\":0,\"role\":\"\"}]}"));
            Assert.Throws<ArgumentException>(() => MapLibrary.Parse("{\"version\":1,\"id\":\"ok\",\"name\":\"x\",\"sites\":[{\"kind\":\"crate\",\"x\":999,\"z\":0,\"angle\":0,\"role\":\"\"}]}"));
            Assert.Throws<FormatException>(() => MapLibrary.Parse(""));
        }
    }
}
