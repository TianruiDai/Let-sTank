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
        [TestCase("trial-yard")]
        [TestCase("dune-pass")]
        public void ShippedMapBuildsRunsAndSurvivesRoundTrips(string id)
        {
            var path = Path.Combine(TestContext.CurrentContext.TestDirectory, "Maps", id + ".json");
            var map = MapLibrary.Parse(File.ReadAllText(path));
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
    }
}
