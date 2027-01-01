using System.Collections;
using System.Linq;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class BellfoundryStreetTests
    {
        [UnityTest]
        public IEnumerator FrontlineBatchesSmokeAndWreckFiresAndReleasesThemOnExit()
        {
            MapCatalog.EnsureLoaded();
            var parent = new GameObject("Frontline FX test");
            var view = new FieldView(parent.transform);
            try
            {
                var world = Sim.Create(BellfoundryLocks.FrontId);
                var map = MapLibrary.Find(world.mapId);
                world.time = 2;
                view.Draw(world);
                Assert.IsNotNull(parent.transform.Find("Field/铸钟街街景/钟楼供电区"));
                if (Resources.Load<GameObject>("Stock/fieldCrew") && !Resources.Load<GameObject>("Overrides/opposition"))
                {
                    var sentries = parent.GetComponentsInChildren<Transform>().Where(t => t.name == "Sentinel").ToArray();
                    Assert.AreEqual(28, sentries.Length);
                    var gun = Art.Find(sentries[0], "arm_rifle");
                    Assert.IsNotNull(gun);
                    Quaternion resting = gun.localRotation;
                    world.field.units[0].aiming = true;
                    world.time += .2f;
                    view.Draw(world);
                    Assert.Greater(Quaternion.Angle(resting, gun.localRotation), 25);
                    Assert.IsEmpty(sentries[0].GetComponentsInChildren<Collider>());
                }
                var street = parent.transform.Find("Field/铸钟街街景");
                Assert.IsNull(street.Find("tram"));
                Assert.IsEmpty(street.GetComponentsInChildren<Collider>(true));
                var tree = street.Find("dead_oak").GetComponentInChildren<MeshRenderer>();
                var stone = tree.sharedMaterial;
                Assert.AreEqual("LetsTank/Bellfoundry/Front Masonry", stone.shader.name);
                var spire = street.Find("ruin_spire").GetComponentInChildren<MeshRenderer>();
                Assert.AreSame(stone, spire.sharedMaterial);
                var road = parent.transform.Find("Field/地形与道路").GetComponent<MeshRenderer>().sharedMaterial;
                var mud = road.GetTexture("_DetailMask");
                Assert.IsNotNull(mud);
                var smoke = parent.transform.Find("Field/前线烟尘").GetComponent<ParticleSystem>();
                var material = smoke.GetComponent<ParticleSystemRenderer>().sharedMaterial;
                var light = parent.transform.Find("Field/炮火反光").GetComponent<Light>();
                Assert.Greater(smoke.particleCount, 0);
                Assert.IsFalse(light.enabled);
                int nearest = System.Array.FindIndex(map.sites, s => s.kind == "tank" && s.x == 7);
                Assert.GreaterOrEqual(nearest, 0);
                int before = smoke.particleCount;
                world.field.hp[nearest] = 0;
                view.Draw(world);
                Assert.Greater(smoke.particleCount, before);
                Assert.IsTrue(light.enabled);
                view.Draw(Sim.Create(3));
                yield return null;
                Assert.IsTrue(!material && !light && !smoke && !mud && !stone);
                Assert.IsNull(parent.transform.Find("Field/前线烟尘"));
            }
            finally
            {
                view.Dispose();
                Object.Destroy(parent);
            }
        }

        [UnityTest]
        public IEnumerator LocksReuseStreetPavingFacadesAndReleaseObjectiveMeshes()
        {
            MapCatalog.EnsureLoaded();
            var parent = new GameObject("Coop field test");
            var view = new FieldView(parent.transform);
            try
            {
                var world = Sim.Create(BellfoundryLocks.MapId);
                view.Draw(world);
                var street = parent.transform.Find("Field/铸钟街街景");
                Assert.IsNotNull(street.Find("tram"));
                Assert.IsNotNull(parent.transform.Find("Field/地形与道路/旧电车双轨"));
                Assert.IsEmpty(street.GetComponentsInChildren<Collider>(true));
                var models = parent.GetComponentsInChildren<LODGroup>();
                Assert.IsTrue(models.Any(m => m.name == "tavern" && Vector3.Distance(m.transform.position,
                    new Vector3(-10,0,-10)) < .1f));
                Assert.IsTrue(models.Any(m => m.name == "chimney_stack" && Vector3.Distance(m.transform.position,
                    new Vector3(14.88f,0,29.63f)) < .1f));
                var bell = street.Find("钟楼供电区").GetComponent<MeshRenderer>();
                var boiler = street.Find("锅炉房供电区").GetComponent<MeshRenderer>();
                var mesh = bell.GetComponent<MeshFilter>().sharedMesh;
                var waiting = bell.sharedMaterial;
                Assert.AreSame(waiting, boiler.sharedMaterial);
                world.field.bellProgress = 1;
                view.Draw(world);
                var powered = bell.sharedMaterial;
                Assert.AreNotSame(waiting, powered);
                Assert.AreSame(waiting, boiler.sharedMaterial);
                view.Draw(Sim.Create(BellfoundryDirector.MapId));
                yield return null;
                Assert.IsTrue(!mesh && !powered && !waiting && !street);
                Assert.IsNull(parent.transform.Find("Field/铸钟街街景/钟楼供电区"));
            }
            finally
            {
                view.Dispose();
                Object.Destroy(parent);
            }
        }

        [UnityTest]
        public IEnumerator StreetUsesRealPrefabsRespondsToBreachAndLeavesNoLightsBehind()
        {
            MapCatalog.EnsureLoaded();
            var parent = new GameObject("Bellfoundry field test");
            var view = new FieldView(parent.transform);
            try
            {
                var world = Sim.Create(BellfoundryDirector.MapId);
                var map = MapLibrary.Find(BellfoundryDirector.MapId);
                view.Draw(world);
                var street = parent.transform.Find("Field/铸钟街街景");
                Assert.IsNotNull(street);
                Assert.IsNotNull(street.Find("tram"));
                Assert.IsNotNull(street.Find("tram_wire"));
                var lights = street.GetComponentsInChildren<Light>();
                Assert.AreEqual(19, lights.Length);
                Assert.That(lights.Count(l => l.enabled), Is.InRange(1,6));
                var rain = street.GetComponentInChildren<ParticleSystem>();
                Assert.IsNotNull(rain);
                var drops = rain.GetComponent<ParticleSystemRenderer>().sharedMaterial;
                if (SystemInfo.graphicsDeviceType != UnityEngine.Rendering.GraphicsDeviceType.Null)
                    Assert.IsTrue(drops.shader.isSupported);
                Assert.IsEmpty(street.GetComponentsInChildren<Collider>(true));

                var pub = parent.GetComponentsInChildren<LODGroup>()
                    .Single(g => g.name == "tavern" && Vector3.Distance(g.transform.position,new Vector3(-10,0,-10)) < .1f);
                var site = System.Array.FindIndex(map.sites,s => s.x == -10 && s.z == 10);
                Assert.GreaterOrEqual(site,0);
                world.field.holes[site] = 1L;
                view.Draw(world);
                Assert.IsFalse(pub.gameObject.activeSelf);
                Assert.IsTrue(pub.transform.parent.gameObject.activeSelf);
                world.field.holes[site] = 0;
                view.Draw(world);
                Assert.IsTrue(pub.gameObject.activeSelf);

                view.Draw(Sim.Create("trial-yard"));
                Assert.IsFalse(street.gameObject.activeInHierarchy);
                yield return null;
                Assert.IsTrue(!street && !pub && !rain && !drops);
                Assert.IsTrue(lights.All(l => !l));
            }
            finally
            {
                view.Dispose();
                Object.Destroy(parent);
            }
        }
    }
}
