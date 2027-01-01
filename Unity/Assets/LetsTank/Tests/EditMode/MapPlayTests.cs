using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    [NonParallelizable]
    public sealed class CooperativeMapTests
    {
        const float Dt = 1f / 60;
        static readonly Vector3 Bell = new Vector3(-10.6f, 0, 13);
        static readonly Vector3 Boiler = new Vector3(29.5f, 0, 23.5f);
        static readonly Vector3 Goal = new Vector3(40, 0, 56);
        MapDocument previous;

        [SetUp]
        public void RegisterTestField()
        {
            previous = MapLibrary.Find(BellfoundryLocks.MapId);
            var map = MapLibrary.NewDocument(BellfoundryLocks.MapId, "开闸测试");
            map.goalX = Goal.x;
            map.goalZ = -Goal.z;
            map.goalRadius = 3;
            map.sites = new[] { new MapSite { kind = "gate", x = 40, z = -51 } };
            MapLibrary.Register(map);
        }

        [TearDown]
        public void RestoreMap()
        {
            if (previous != null) MapLibrary.Register(previous);
            else MapLibrary.Remove(BellfoundryLocks.MapId);
        }

        static WorldState Crew(int count)
        {
            var w = Sim.Create(BellfoundryLocks.MapId);
            w.tank.position = Bell + Vector3.forward * 10;
            w.players[0].outside = true;
            w.players[0].position = Bell;
            int[] seats = { 0, 1, 3, 2 };
            for (int i = 1; i < count; ++i)
            {
                Sim.Join(w, i);
                w.players[i].seat = seats[i];
            }
            return w;
        }

        static void Tick(WorldState w, int frames)
        {
            for (int i = 0; i < frames; ++i) Battlefield.Tick(w, Dt);
        }

        [TestCase(1)]
        [TestCase(2)]
        [TestCase(3)]
        [TestCase(4)]
        public void EveryOnlineMemberHasARequiredRole(int count)
        {
            var w = Crew(count);
            for (int i = 0; i < count; ++i)
            {
                w.players[i].hp = 0;
                Tick(w, 1);
                Assert.AreEqual(0f, w.field.bellProgress);
                w.players[i].hp = 100;
            }
            Tick(w, 239);
            Assert.Less(w.field.bellProgress, 1);
            Tick(w, 1);
            Assert.AreEqual(1f, w.field.bellProgress);
            Assert.IsFalse(w.field.gate);
            Assert.AreEqual(0f, w.field.boilerProgress);
        }

        [Test]
        public void SeatsAreDistinctAndRequirementsFollowDisconnects()
        {
            var w = Crew(4);
            w.players[3].seat = 4;
            StringAssert.Contains("车首机枪", BellfoundryLocks.Hint(w));
            Tick(w, 60);
            Assert.AreEqual(0f, w.field.bellProgress);
            Sim.Leave(w, 3);
            w.players[2].seat = 2;
            StringAssert.Contains("主炮", BellfoundryLocks.Hint(w));
            Tick(w, 60);
            Assert.AreEqual(0f, w.field.bellProgress);
            Sim.Leave(w, 2);
            Tick(w, 60);
            Assert.AreEqual(.25f, w.field.bellProgress, .0001f);
            w.players[1].seat = 0;
            StringAssert.Contains("驾驶", BellfoundryLocks.Hint(w));
            Tick(w, 60);
            Assert.AreEqual(.13f, w.field.bellProgress, .0001f);
        }

        [Test]
        public void TankPowerAndDismountedInfantryMustBothStayInRange()
        {
            var w = Crew(1);
            w.tank.position = Bell + Vector3.forward * 22.1f;
            Tick(w, 1);
            Assert.AreEqual(0f, w.field.bellProgress);
            w.tank.position = Bell + Vector3.forward * 22;
            w.tank.speed = -.5f;
            Tick(w, 1);
            Assert.AreEqual(0f, w.field.bellProgress);
            w.tank.speed = .49f;
            var p = w.players[0];
            p.outside = false;
            Tick(w, 1);
            p.outside = true;
            p.work = "climb";
            Tick(w, 1);
            p.work = "";
            p.position = Bell + Vector3.forward * 2.61f;
            Tick(w, 1);
            Assert.AreEqual(0f, w.field.bellProgress);
            p.position = Bell + Vector3.forward * 2.59f;
            Tick(w, 120);
            Assert.AreEqual(.5f, w.field.bellProgress, .0001f);
            p.position = Boiler;
            Tick(w, 60);
            Assert.AreEqual(.38f, w.field.bellProgress, .0001f);
            Tick(w, 300);
            Assert.AreEqual(0f, w.field.bellProgress);
        }

        [Test]
        public void BoilerFirstGateIsProtectedAndOnlyTheTankCanFinish()
        {
            var w = Crew(4);
            w.tank.position = Goal;
            Tick(w, 1);
            Assert.IsFalse(w.field.goalReached);
            Assert.IsFalse(w.field.gate);
            var gate = new Vector3(40, 0, 51);
            Battlefield.Shoot(w, 0, "rifle", gate + Vector3.up * 1.14f - Vector3.forward * 4, Vector3.forward);
            Assert.IsTrue(Battlefield.Blocked(w, gate, .3f));
            w.players[0].position = Boiler;
            w.tank.position = Boiler + Vector3.forward * 8;
            Tick(w, 359);
            Assert.Less(w.field.boilerProgress, 1);
            Tick(w, 1);
            Assert.AreEqual(1f, w.field.boilerProgress);
            Assert.IsFalse(w.field.gate);
            w.tank.position = Bell + Vector3.forward * 8;
            w.players[0].position = Bell;
            Tick(w, 240);
            Assert.IsTrue(w.field.gate);
            Assert.IsFalse(Battlefield.Blocked(w, gate, .3f));
            w.players[0].position = Goal;
            Tick(w, 1);
            Assert.IsFalse(w.field.goalReached);
            w.tank.position = Goal;
            Tick(w, 1);
            Assert.IsTrue(w.field.goalReached);
            var snapshot = JsonUtility.FromJson<WorldState>(JsonUtility.ToJson(w));
            Assert.IsTrue(BellfoundryLocks.Unlocked(snapshot.field));
            Assert.IsTrue(snapshot.field.gate && snapshot.field.goalReached);
            Battlefield.Init(w);
            Assert.IsFalse(w.field.gate || w.field.goalReached);
            Assert.AreEqual(0f, w.field.bellProgress + w.field.boilerProgress);
        }
    }

    [NonParallelizable]
    public sealed class FrontlineFireTests
    {
        MapDocument previous;
        const float Dt = 1f / 60;

        [SetUp]
        public void SaveMap() => previous = MapLibrary.Find(BellfoundryLocks.FrontId);

        [TearDown]
        public void RestoreMap()
        {
            if (previous == null) MapLibrary.Remove(BellfoundryLocks.FrontId);
            else MapLibrary.Register(previous);
        }

        static WorldState Lane(params MapSite[] sites)
        {
            var map = MapLibrary.NewDocument(BellfoundryLocks.FrontId, "射界测试");
            map.sites = sites;
            MapLibrary.Register(map);
            var w = Sim.Create(map.id);
            w.tank.position = Vector3.forward * 10;
            return w;
        }

        static void Step(WorldState w)
        {
            w.time += Dt;
            Battlefield.Tick(w, Dt);
        }

        [Test]
        public void GunnerFiresThreeBurstsThenReloadsWithoutGrindingDownTheHull()
        {
            var w = Lane(new MapSite { kind = "soldier", role = "gunner", z = -30 });
            int shots = 0;
            bool sparks = false;
            for (int frame = 0; frame < 720; ++frame)
            {
                Step(w);
                foreach (var r in w.field.rounds) if (r.age == 0 && r.type == "mg") ++shots;
                sparks |= w.field.effects.Exists(f => f.kind == FieldFx.Ricochet);
                if (frame == 300) Assert.AreEqual(4, shots);
            }
            Assert.AreEqual(12, shots);
            Assert.IsTrue(sparks);
            foreach (int health in w.tank.parts) Assert.AreEqual(100, health);
        }

        [TestCase(1, 22)]
        [TestCase(2, 25)]
        [TestCase(3, 28)]
        [TestCase(4, 31)]
        public void ArmorDamageScalesWithAvailableCrew(int crew, int expected)
        {
            var w = Lane(new MapSite { kind = "tank", z = -48 });
            for (int i = 1; i < crew; ++i) Sim.Join(w, i);
            w.field.rounds.Add(new FieldRound {
                from = 0, type = "shell", position = new Vector3(0, 1, 16), velocity = new Vector3(0, 0, -48)
            });
            for (int i = 0; i < 12; ++i) Step(w);
            int damage = 0;
            foreach (var part in w.tank.parts) damage += 100 - part;
            Assert.AreEqual(expected, damage);
        }

        [TestCase(-48, 180)]
        [TestCase(-65, 0)]
        public void ArmorIgnoresTargetsBehindItOrBeyondItsSector(float z, float angle)
        {
            var w = Lane(new MapSite { kind = "tank", z = z, angle = angle });
            for (int i = 0; i < 720; ++i)
            {
                Step(w);
                Assert.IsEmpty(w.field.rounds);
            }
        }

        [Test]
        public void TankHoldsItsRecessAndOnlyFiresAfterTheViewOpens()
        {
            var w = Lane(new MapSite { kind = "tank", z = -48 },
                         new MapSite { kind = "house", z = -30 });
            var tank = w.field.units[0];
            var start = tank.position;
            for (int i = 0; i < 600; ++i)
            {
                Step(w);
                Assert.IsEmpty(w.field.rounds);
            }
            w.field.hp[1] = 0;
            for (int i = 0; i < 150; ++i)
            {
                Step(w);
                Assert.IsEmpty(w.field.rounds);
            }
            bool shell = false;
            for (int i = 0; i < 150; ++i)
            {
                Step(w);
                shell |= w.field.rounds.Exists(r => r.type == "shell");
            }
            Assert.IsTrue(shell);
            Assert.AreEqual(start, tank.position);
        }
    }

    // The same tests run in EditMode and against the .NET simulation adapter.
    public sealed class MapPlayTests
    {
        const string Id = "map-play-test";
        const float Dt = 1f / 60;

        static MapDocument Plateau(int dm)
        {
            var map = MapLibrary.NewDocument(Id, "高地测试");
            map.version = 2;
            map.heightsDm = new int[MapSurface.Cols * MapSurface.Rows];
            for (int k = 0; k < map.heightsDm.Length; k++) map.heightsDm[k] = dm;
            return map;
        }

        static WorldState Start(MapDocument map)
        {
            MapLibrary.Register(map);
            return Sim.Create(Id);
        }

        [TearDown]
        public void RemoveMap() => MapLibrary.Remove(Id);

        [Test]
        public void SpawnAndDriveOverSlopeThenReachGoalOnlyOnce()
        {
            var map = Plateau(0);
            map.spawnX = -12;
            map.spawnZ = 8;
            map.spawnYaw = 90;
            map.goalX = -4;
            map.goalZ = 8;
            map.goalRadius = 2;
            for (int k = 0; k < map.heightsDm.Length; k++)
                map.heightsDm[k] = 2 * (k % MapSurface.Cols) - 10;
            var w = Start(map);
            Assert.AreEqual(-12, w.tank.position.x);
            Assert.AreEqual(-8, w.tank.position.z);
            Assert.AreEqual(1.6f, w.tank.position.y, .0001f);
            Assert.AreEqual(90, w.tank.yaw, .0001f);
            Assert.IsFalse(w.field.goalReached);
            w.players[0].seat = 1;
            var drive = new[] { new InputFrame { z = 1 } };
            for (int i = 0; i < 180; ++i) Sim.Step(w, drive, Dt);
            Assert.Greater(w.tank.position.x, map.goalX + map.goalRadius);
            Assert.AreEqual(MapSurface.Height(map,w.tank.position.x,-w.tank.position.z), w.tank.position.y, .0001f);
            Assert.IsTrue(w.field.goalReached);
            Assert.IsTrue(JsonUtility.FromJson<WorldState>(JsonUtility.ToJson(w)).field.goalReached);
            Assert.IsFalse(Sim.Create(Id).field.goalReached);
        }

        [TestCase(40)]
        [TestCase(-20)]
        public void UnitsAndCollisionUseLocalGroundBothAboveAndBelowZero(int dm)
        {
            var map = Plateau(dm);
            map.sites = new[] {
                new MapSite { kind = "crate", x = 9, z = -8 },
                new MapSite { kind = "soldier", x = 15, z = -9 }
            };
            var w = Start(map);
            float y = dm * .1f;
            Assert.IsTrue(Battlefield.Blocked(w, new Vector3(9,y,8),.3f));
            Battlefield.Shoot(w,0,"rifle",new Vector3(9,y+.6f,4),new Vector3(0,-.02f,1));
            Assert.AreEqual(0,w.field.hp[0]);
            Sim.Step(w,null,Dt);
            Assert.AreEqual(y,w.field.units[0].position.y,.001f);
            var p = w.players[0];
            p.outside = true;
            p.position = new Vector3(6,y,0);
            Sim.Step(w,new[] {new InputFrame {jump=true}},Dt);
            Assert.Greater(p.position.y,y);
            for (int i = 0; i < 45; i++) Sim.Step(w,null,Dt);
            Assert.AreEqual(y,p.position.y,.001f);
        }

        [Test]
        public void HillStopsHitscanAndTravellingShellBeforeTarget()
        {
            var map = Plateau(0);
            int row = (-12 - (int)MapRules.MinZ) / MapSurface.Step;
            for (int i = 0; i < MapSurface.Cols; ++i) map.heightsDm[row * MapSurface.Cols + i] = 40;
            map.sites = new[] { new MapSite { kind = "crate", x = 0, z = -20 } };
            var w = Start(map);
            var origin = new Vector3(0,.6f,4);
            int hp = w.field.hp[0];
            Battlefield.Shoot(w,0,"rifle",origin,Vector3.forward);
            Battlefield.Shoot(w,0,"AP",origin,Vector3.forward);
            for (int i = 0; i < 12; ++i) Sim.Step(w,null,Dt);
            Assert.AreEqual(0,w.field.rounds.Count);
            Assert.AreEqual(hp,w.field.hp[0]);
        }
    }
}
