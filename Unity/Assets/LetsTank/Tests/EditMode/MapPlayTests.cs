using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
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
