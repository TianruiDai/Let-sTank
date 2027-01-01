using System;
using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class CustomMapTests
    {
        // Keep the real room handshake, compression and fragment reassembly.
        // Only delivery is in memory, so this works without a network service.
        sealed class Link : ICrewTransport
        {
            readonly Queue<(object, byte[])> inbox = new Queue<(object, byte[])>();
            public object Server { get; }
            public string Code => "ABC123";
            public string Address => "memory";
            public bool IsRelay => true;
            public bool Ready => true;
            public bool Lost => false;
            public Link(Link server = null) => Server = server;
            public void Tick() { }
            public void Dispose() { }
            public bool TryReceive(out object peer, out byte[] packet)
            {
                if (inbox.Count == 0) { peer = null; packet = null; return false; }
                (peer, packet) = inbox.Dequeue();
                return true;
            }
            public void Send(object peer, byte[] data, int length)
            {
                var bytes = new byte[length];
                Array.Copy(data, bytes, length);
                ((Link)peer).inbox.Enqueue((this, bytes));
            }
        }

        [Test]
        public void FrontlineHasFourArmoredPositionsAndWaitsForTheCrew()
        {
            MapCatalog.Reload();
            var map = MapLibrary.Find(BellfoundryLocks.FrontId);
            var w = Sim.Create(map.id);
            Assert.IsTrue(BellfoundryLocks.AppliesTo(w));
            Assert.IsTrue(BellfoundryDirector.AppliesTo(w));
            Assert.IsFalse(BellfoundryLocks.Frontline(Sim.Create(BellfoundryLocks.MapId)));
            Assert.IsFalse(BellfoundryLocks.Frontline(Sim.Create(3)));
            Assert.AreEqual(32, w.field.units.Length);
            Assert.AreEqual(4, Array.FindAll(map.sites, s => s.kind == "tank").Length);
            Assert.AreEqual(10, Array.FindAll(map.sites, s => s.role == "gunner").Length);
            var origins = Array.ConvertAll(w.field.units, a => a.position);
            for (int i = 0; i < 720; ++i)
            {
                Battlefield.Tick(w, 1f/60);
                Assert.IsEmpty(w.field.rounds);
            }
            CollectionAssert.AreEqual(origins, Array.ConvertAll(w.field.units, a => a.position));
        }

        [TestCase(BellfoundryLocks.MapId)]
        [TestCase(BellfoundryLocks.FrontId)]
        public void FourCrewMembersShareOnlyHostProgressOnTheShippedStreet(string mapId)
        {
            MapCatalog.Reload();
            var server = new Link();
            using var host = CrewSession.Host(mapId, server);
            using var cannon = CrewSession.Join(new Link(server));
            using var mg = CrewSession.Join(new Link(server));
            using var infantry = CrewSession.Join(new Link(server));
            var clients = new[] { cannon, mg, infantry };
            foreach (var client in clients) client.Poll(0);
            host.Poll(0);
            var w = host.World;
            Assert.AreEqual(1, w.players[0].seat);
            w.field.live = false;
            w.tank.position = new Vector3(-24, 0, 13.94f);
            w.players[1].seat = 3;
            w.players[2].seat = 2;
            w.players[3].outside = true;
            w.players[3].position = new Vector3(-10.6f, 0, 13);
            host.Advance(.1, 0);
            Assert.Greater(w.field.bellProgress, 0f);
            foreach (var client in clients)
            {
                client.Poll(.01);
                Assert.Greater(client.Player, 0);
                Assert.AreEqual(mapId, client.World.mapId);
                client.Advance(.1, .02);
                Assert.AreEqual(w.field.bellProgress, client.World.field.bellProgress, .0001f);
                Assert.IsFalse(client.World.field.gate);
            }
            for (int i = 0; i < 240; ++i) Battlefield.Tick(w, 1f/60);
            w.tank.position = new Vector3(23.8f, 0, 25.2f);
            w.tank.yaw = 90;
            w.players[3].position = new Vector3(29.5f, 0, 23.5f);
            for (int i = 0; i < 360; ++i) Battlefield.Tick(w, 1f/60);
            host.Advance(0, .2);
            foreach (var client in clients)
            {
                client.Poll(.21);
                Assert.IsTrue(BellfoundryLocks.Unlocked(client.World.field));
                Assert.IsTrue(client.World.field.gate);
            }
        }

        [Test]
        public void StreetShortcutStopsFullSpeedHullUntilCannonBreach()
        {
            MapCatalog.Reload();
            var map = MapLibrary.Find(BellfoundryLocks.MapId);
            int wall = Array.FindIndex(map.sites, s => s.kind == "wall" && s.x == 13.5f && s.z == -24);
            Assert.GreaterOrEqual(wall, 0);
            var w = Sim.Create(map.id);
            w.field.live = false;
            int hp = w.field.hp[wall];
            var approach = new Vector3(5.5f, 0, 23.6f);
            w.tank.position = approach;
            w.tank.yaw = 90;
            w.tank.speed = 11;
            w.players[0].seat = 1;
            var drive = new[] { new InputFrame { z = 1 } };
            for (int i = 0; i < 60; ++i) Sim.Step(w, drive, 1f/60);
            Assert.That(w.tank.position.x, Is.InRange(9.5f, 9.8f));
            Assert.AreEqual(hp, w.field.hp[wall]);
            for (int i = 0; i < 24; ++i)
                Battlefield.Shoot(w, 0, "mg", new Vector3(11, 1, 24), Vector3.right);
            for (int i = 0; i < 4; ++i) Battlefield.Tick(w, 1f/60);
            Assert.AreEqual(hp, w.field.hp[wall]);
            Assert.IsTrue(Battlefield.Blocked(w, new Vector3(13.5f, 0, 24), 1.75f));
            // Back far enough away for the gun to depress onto the low wall.
            w.tank.position = approach;
            w.tank.speed = 0;
            w.tank.pitch = w.tank.elevationGoal = -10;
            w.tank.loaded = "HE";
            w.players[0].seat = 3;
            Sim.Step(w, new[] { new InputFrame { click = true } }, 1f/60);
            for (int i = 0; i < 5; ++i) Sim.Step(w, null, 1f/60);
            Assert.AreEqual(0, w.field.hp[wall]);
            w.players[0].seat = 1;
            for (int i = 0; i < 160; ++i) Sim.Step(w, drive, 1f/60);
            Assert.Greater(w.tank.position.x, 16);
            Assert.IsFalse(w.field.gate);
        }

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
