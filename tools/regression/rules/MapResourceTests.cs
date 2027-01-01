using System;
using System.IO;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    // Exercise the shipped JSON via the production parser and simulation.
    // Only Resources.LoadAll and the Unity-specific JSON implementation are absent.
    [NonParallelizable]
    public sealed class MapResourceTests
    {
        const string Street = "bellfoundry-street";

        static MapDocument ReadShipped(string id)
        {
            var path = Path.Combine(TestContext.CurrentContext.TestDirectory, "Maps", id + ".json");
            return MapLibrary.Parse(File.ReadAllText(path));
        }

        [TestCase("trial-yard")]
        [TestCase("dune-pass")]
        [TestCase(Street)]
        public void ShippedMapBuildsRunsAndSurvivesRoundTrips(string id)
        {
            var map = ReadShipped(id);
            Assert.AreEqual(id, map.id);
            var previous = MapLibrary.Find(id);
            try
            {
                MapLibrary.Register(map);
                var world = Sim.Create(id);
                Assert.AreEqual(MapLibrary.CustomMode, world.mode);
                Assert.AreEqual(map.name, world.mapName);
                Assert.IsNotEmpty(world.mapRevision);
                Assert.AreEqual(map.sites.Length, world.field.hp.Length);
                Assert.AreEqual(map.sites.Count(s => s.kind == "tank" || s.kind == "plane" || s.kind == "soldier"),
                    world.field.units.Length);
                Assert.AreEqual(MapSurface.World(map, map.spawnX, map.spawnZ), world.tank.position);
                Assert.AreEqual(Mathf.DeltaAngle(0, map.spawnYaw), world.tank.yaw, .001f);
                var layout = FieldLayout.For(world);
                Assert.AreEqual(map.sites.Length, layout.Length);
                for (int i = 0; i < map.sites.Length; i++)
                {
                    var s = map.sites[i];
                    Assert.AreEqual(s.kind, layout[i].kind);
                    Assert.AreEqual(MapSurface.World(map, s.x, s.z), layout[i].origin);
                }

                // Use the original file's decimetres as an oracle, independently of
                // the production interpolation function. Flat files have no samples.
                for (int k = 0; k < map.heightsDm.Length; k++)
                {
                    float x = MapRules.MinX + (k % MapSurface.Cols) * MapSurface.Step;
                    float z = MapRules.MinZ + (k / MapSurface.Cols) * MapSurface.Step;
                    Assert.AreEqual(map.heightsDm[k] / 10f, MapLibrary.Ground(world, new Vector3(x, 0, -z)), .0001f);
                }

                world.players[0].seat = 1;
                var drive = new[] { new InputFrame { z = 1 } };
                for (int tick = 0; tick < 120; tick++)
                {
                    Sim.Step(world, drive, 1f / 60);
                    var p = world.tank.position;
                    Assert.IsTrue(float.IsFinite(p.sqrMagnitude));
                    Assert.AreEqual(MapSurface.Height(map, p.x, -p.z), p.y, .0001f);
                }
                Assert.AreEqual(2f, world.time, .0001f);
                Assert.IsTrue(world.field.units.All(actor => float.IsFinite(actor.position.sqrMagnitude)));

                var canonical = MapLibrary.Serialize(map);
                var snapshot = JsonUtility.ToJson(world);
                MapLibrary.Remove(id);
                Assert.IsFalse(MapLibrary.Accepts(world));
                var reloaded = MapLibrary.Load(canonical);
                Assert.AreEqual(canonical, MapLibrary.Serialize(reloaded));
                var restored = JsonUtility.FromJson<WorldState>(snapshot);
                Assert.IsTrue(MapLibrary.Accepts(restored));
                Assert.AreEqual(world.tank.position, restored.tank.position);
                Assert.AreEqual(world.field.hp, restored.field.hp);
                Assert.AreEqual(world.field.goalReached, restored.field.goalReached);
            }
            finally
            {
                MapLibrary.Remove(id);
                if (previous != null) MapLibrary.Register(previous);
            }
        }

        [Test]
        public void BellfoundryOpensTheCustomsGateAndReportsArrival()
        {
            var previous = MapLibrary.Find(Street);
            try
            {
                var map = ReadShipped(Street);
                MapLibrary.Register(map);
                var world = Sim.Create(Street);
                Assert.IsTrue(world.field.live);
                Assert.AreEqual(9, world.field.units.Length);
                // Isolate the last approach from moving combatants. The gate,
                // vehicle collision and objective still run on the normal tick.
                world.field.live = false;
                var gate = map.sites.Single(s => s.kind == "gate");
                var barrier = MapSurface.World(map, gate.x, gate.z);
                world.tank.position = MapSurface.World(map, gate.x, gate.z + 10);
                world.tank.yaw = 0;
                world.players[0].seat = 1;
                Assert.IsFalse(world.field.goalReached);
                Assert.IsTrue(Battlefield.Blocked(world, barrier, 1.75f));
                var drive = new[] { new InputFrame { z = 1 } };
                bool open = false;
                for (int tick = 0; tick < 240 && !world.field.goalReached; ++tick)
                {
                    Sim.Step(world, drive, 1f / 60);
                    if (!open && world.field.gate)
                    {
                        Assert.Less(world.tank.position.z, barrier.z);
                        Assert.IsFalse(Battlefield.Blocked(world, barrier, 1.75f));
                        open = true;
                    }
                }
                Assert.IsTrue(open, "Gate did not open on approach");
                Assert.IsTrue(world.field.goalReached);
                Assert.Greater(world.tank.position.z, barrier.z);
                Assert.IsFalse(Sim.Create(Street).field.goalReached);
            }
            finally
            {
                MapLibrary.Remove(Street);
                if (previous != null) MapLibrary.Register(previous);
            }
        }
    }
}
