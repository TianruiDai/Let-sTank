using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    // Drive production state transitions with the same 60 Hz input as a host.
    // Positions at the beginning of each interaction stand in for a mouse aim.
    public class CrewRulesTests
    {
        static InputFrame Grab(string key) => new InputFrame {click = true, fire = true, target = key};
        static InputFrame Hold(string key) => new InputFrame {fire = true, target = key};
        static void Tick(WorldState w, int count, params InputFrame[] frames)
        {
            for (int n = 0; n < count; n++) Sim.Step(w, frames, 1f / 60);
        }

        [Test]
        public void FourOperatorsAdvanceOneWorldClock()
        {
            var w = Sim.Create(0);
            for (int i = 1; i < 4; i++) Sim.Join(w, i);
            w.players[0].position = new Vector3(-.625f, 0, 1.46f);
            w.players[1].position = new Vector3(.625f, 0, 1.46f);
            w.players[2].position = new Vector3(.56f, 0, -.10f);
            w.players[3].position = new Vector3(0, 0, -.37f);
            Tick(w, 1, Grab("drive"), Grab("mg"), Grab("scope"), Grab("radio"));
            for (int i = 0; i < 4; i++) Assert.AreEqual(i + 1, w.players[i].seat);
            var drive = new InputFrame {z = 1};
            var aim = new InputFrame {dx = .75f};
            Tick(w, 1, drive, Hold(""), aim, new InputFrame {channel = 1});
            Tick(w, 75, drive, Hold(""), aim);
            Assert.AreEqual(77 / 60f, w.time, 1e-4f);
            Assert.Greater(w.tank.position.z, 0);
            Assert.Less(w.tank.fuel, 60);
            Assert.Greater(w.tank.turret, 15);
            Assert.Less(w.tank.belt, 100);
            Assert.AreEqual(4, w.tank.channel);
            Assert.AreEqual(1 << 4, w.tank.known);
            Tick(w, 1, default, default, default, new InputFrame {click = true});
            Assert.AreEqual(4, w.tank.support);
            Assert.Greater(w.tank.eta, 0);
            Tick(w, 1, default, default, default, new InputFrame {channel = -1});
            Tick(w, 75);
            Assert.AreEqual((1 << 4) | (1 << 3), w.tank.known);
            Assert.AreEqual(4, w.tank.support);
        }

        [Test]
        public void SeatRaceAndDistanceAreAdjudicatedOnHost()
        {
            var w = Sim.Create(0);
            Sim.Join(w, 1);
            Tick(w, 1, Grab("drive"));
            Assert.AreEqual(0, w.players[0].seat);
            foreach (var p in w.players) p.position = new Vector3(-.625f, 0, 1.42f);
            Tick(w, 1, Grab("drive"), Grab("drive"));
            Assert.AreEqual(1, w.players[0].seat);
            Assert.AreEqual(0, w.players[1].seat);
            Sim.Leave(w, 0);
            Tick(w, 1, default, Grab("drive"));
            Assert.AreEqual(1, w.players[1].seat);
            Sim.Join(w, 0);
            Assert.AreEqual(0, w.players[0].seat);
        }

        [Test]
        public void AbsentPeerReturnsWrenchAndOneStowedRoundAfterGracePeriod()
        {
            var w = Sim.Create(0);
            Sim.Join(w, 1);
            w.players[1].position = w.players[0].position;
            Tick(w, 1, default, Grab("wrench"));
            Tick(w, 1, default, new InputFrame {slot = 1});
            Tick(w, 1, default, Grab("round0"));
            Tick(w, 1, default, new InputFrame {slot = 2});
            Tick(w, 1, default, new InputFrame {slot = 2});
            Sim.Leave(w, 1);
            Tick(w, 60);
            Assert.IsFalse(Sim.OnRack(w, "wrench"));
            Assert.AreEqual("", w.tank.rack[0]);
            Tick(w, 850);
            Assert.IsTrue(Sim.OnRack(w, "wrench"));
            Assert.AreEqual("AP", w.tank.rack[0]);
            Assert.AreEqual(0, w.tank.spareAP);
            Sim.Join(w, 1);
            Assert.AreEqual("", w.players[1].holding);
        }

        [Test]
        public void ReachableCabinStationsAtTwentyFourTurretAngles()
        {
            // Flood only valid 4 cm cells from the crew spawn. A socket
            // is reachable if a connected cell satisfies the host reach test.
            var w = Sim.Create(0);
            var p = w.players[0];
            Vector3 entry = p.position;
            for (int yaw = 0; yaw < 360; yaw += 15)
            {
                w.tank.turret = yaw;
                Vector3 start = Quaternion.Euler(0, yaw, 0) * entry;
                var missing = new HashSet<string>(Sim.Targets);
                missing.UnionWith(Sim.GunKeys);
                var visited = new HashSet<(int, int)>();
                var open = new Queue<(int, int)>();
                open.Enqueue((0, 0));
                while (open.Count != 0 && missing.Count != 0)
                {
                    var (x, z) = open.Dequeue();
                    if (!visited.Add((x, z))) continue;
                    p.position = start + new Vector3(.04f * x, 0, .04f * z);
                    if (!Sim.ClearPath(p.position, yaw)) continue;
                    p.eye = p.position.z > .62f ? .79f : 1.36f;
                    missing.RemoveWhere(key => Sim.Near(w, 0, key));
                    open.Enqueue((x + 1, z));
                    open.Enqueue((x - 1, z));
                    open.Enqueue((x, z + 1));
                    open.Enqueue((x, z - 1));
                }
                Assert.IsEmpty(missing, "Unreachable at " + yaw + " degrees " + string.Join(", ", missing));
            }
        }

        [Test]
        public void LowBowRequiresCrouchAndSprintStopsAtWall()
        {
            var w = Sim.Create(0);
            var p = w.players[0];
            p.position = new Vector3(-.55f, 0, .58f);
            p.yaw = 0;
            Tick(w, 60, new InputFrame {z = 1, run = true});
            Assert.Less(p.position.z, .93f);
            Tick(w, 90, new InputFrame {z = 1, crouch = true});
            Assert.Greater(p.position.z, 1.4f);
            Assert.Less(p.position.z, 1.8f);
            Tick(w, 1, new InputFrame {jump = true});
            Assert.IsTrue(p.crouched);
            Assert.AreEqual(0f, p.position.y);
            Tick(w, 1, Grab("drive"));
            Assert.AreEqual(1, p.seat);
        }

        [Test]
        public void RackToChamberIsAnExclusiveTransferEvenAfterReconnect()
        {
            var w = Sim.Create(0);
            Sim.Join(w, 1);
            foreach (var p in w.players) p.position = new Vector3(-.41f, 0, -.44f);
            Tick(w, 1, Grab("round0"), Grab("round0"));
            Assert.AreEqual("AP", w.players[0].holding);
            Assert.AreEqual("", w.players[1].holding);
            Assert.AreEqual("", w.tank.rack[0]);
            Tick(w, 1, new InputFrame {slot = 2});
            Sim.Leave(w, 0);
            Sim.Join(w, 0);
            Assert.AreEqual("AP", w.players[0].slots[1]);
            Tick(w, 1, new InputFrame {slot = 2}, Grab("round1"));
            Tick(w, 1, Grab("breech"), Grab("breech"));
            Assert.AreEqual("load", w.players[0].work);
            Assert.AreEqual("", w.players[1].work);
            Tick(w, 15, Hold("breech"));
            Tick(w, 1);
            Assert.AreEqual("", w.tank.loaded);
            Assert.AreEqual("AP", w.players[0].holding);
            Tick(w, 1, Grab("breech"));
            Tick(w, 68, Hold("breech"));
            Assert.AreEqual("AP", w.tank.loaded);
            Assert.AreEqual("", w.players[0].slots[1]);
            Assert.AreEqual("", w.players[0].holding);
            Assert.AreEqual("HE", w.players[1].holding);
            w.players[0].position = new Vector3(.56f, 0, -.10f);
            Tick(w, 1, Grab("scope"));
            Tick(w, 2, new InputFrame {click = true});
            Assert.AreEqual(1, w.tank.mainCount);
            Assert.AreEqual("", w.tank.loaded);
        }

        [Test]
        public void HatchExitKeepsWorldPositionAndRepairNeedsStowedTool()
        {
            var w = Sim.Create(0);
            var p = w.players[0];
            Sim.DamagePart(w, 1, 100);
            Assert.AreEqual(75, w.tank.hp);
            Tick(w, 1, Grab("wrench"));
            Assert.AreEqual("wrench", p.holding);
            p.position = new Vector3(.46f, 0, -.43f);
            Tick(w, 1, Grab("hatch"));
            Assert.IsFalse(w.tank.hatch);
            Tick(w, 1, new InputFrame {slot = 3});
            Tick(w, 1, Grab("hatch"));
            Assert.IsTrue(w.tank.hatch);
            Tick(w, 1, Grab("hatch"));
            Tick(w, 120);
            Assert.IsTrue(p.outside);
            Vector3 landing = p.position;
            w.tank.position += Vector3.forward;
            Tick(w, 1);
            Assert.Less(Vector3.Distance(Sim.Feet(w, 0), landing), .0001f);
            p.position = w.tank.position + new Vector3(2.36f, 0, 0);
            Tick(w, 1, Grab("fix1"));
            Assert.AreEqual("", p.work);
            Tick(w, 1, new InputFrame {slot = 3});
            Tick(w, 1, Grab("fix0"));
            Assert.AreEqual("", p.work);
            Tick(w, 1, Grab("fix1"));
            Tick(w, 170, Hold("fix1"));
            Tick(w, 1);
            Assert.AreEqual(0, w.tank.parts[1]);
            Tick(w, 1, Grab("fix1"));
            Tick(w, 180, Hold("fix1"));
            Assert.AreEqual(100, w.tank.hp);
            Tick(w, 1, new InputFrame {use = true});
            Tick(w, 120);
            Assert.IsFalse(p.outside);
            Assert.AreEqual("wrench", p.slots[2]);
        }

        [Test]
        public void RefuelConservesLitresAndLocksDriverDuringPour()
        {
            var w = Sim.Create(0);
            Sim.Join(w, 1);
            var p = w.players[0];
            p.position = new Vector3(.135f, 0, -.46f);
            w.players[1].position = new Vector3(-.625f, 0, 1.42f);
            Tick(w, 1, Grab("canA"), Grab("drive"));
            Tick(w, 1, Grab("filler"));
            Tick(w, 80, Hold("filler"), new InputFrame {z = 1});
            Assert.AreEqual(0f, w.tank.speed);
            Assert.Greater(w.tank.fuel, 60);
            Assert.AreEqual(80, w.tank.fuel + w.tank.cans[0], .001f);
            Tick(w, 1);
            Assert.AreEqual("", p.work);
            Tick(w, 1, Grab("filler"));
            Tick(w, 200, Hold("filler"));
            Assert.AreEqual(80f, w.tank.fuel, .001f);
            Assert.AreEqual(0f, w.tank.cans[0], .001f);
        }

        static WorldState ShootOnce(int gun, bool ads, bool duck = false)
        {
            var w = Sim.Create(3);
            w.field.live = false;
            if (gun != 0) Tick(w, 1, new InputFrame { slot = gun + 1 });
            Tick(w, 1, new InputFrame { click = true, aim = ads, crouch = duck });
            Assert.AreEqual(1, w.players[0].shotCount);
            return w;
        }

        [TestCase(0)]
        [TestCase(1)]
        [TestCase(2)]
        [TestCase(3)]
        public void HandgunRecoilRisesThenSettlesOnThePlayersAim(int gun)
        {
            var w = ShootOnce(gun, false);
            var p = w.players[0];
            float initial = p.recoilPitch;
            Assert.Greater(initial, 0);
            Tick(w, 2);
            Assert.Greater(p.recoilPitch, initial);
            Tick(w, 6, new InputFrame { dy = .5f });
            float earlier = p.recoilPitch;
            Tick(w, 8);
            Assert.Less(p.recoilPitch, earlier);
            Tick(w, 56);
            Assert.AreEqual(3f, p.pitch, .0001f);
            Assert.AreEqual(0f, p.recoilPitch);
            Assert.AreEqual(0f, p.kick);
            Assert.AreEqual(Sim.Capacity[gun] - 1, p.ammo[gun]);
        }

        [Test]
        public void AimingAndBracingReduceKickAndSpringRecoveryIsFrameRateIndependent()
        {
            var hip = ShootOnce(2, false);
            var sight = ShootOnce(2, true);
            var braced = ShootOnce(2, true, true);
            var copy = JsonUtility.FromJson<WorldState>(JsonUtility.ToJson(braced));
            Tick(hip, 4);
            Tick(sight, 4);
            Tick(braced, 4);
            Sim.Step(copy, null, 4f / 60);
            Assert.Greater(hip.players[0].recoilPitch, sight.players[0].recoilPitch);
            Assert.Greater(sight.players[0].recoilPitch, braced.players[0].recoilPitch);
            Assert.AreEqual(braced.players[0].recoilPitch, copy.players[0].recoilPitch, .0001f);
            Assert.AreEqual(braced.players[0].kick, copy.players[0].kick, .0001f);
        }

        [Test]
        public void AutomaticFireKeepsItsCadenceAndReturnsToZero()
        {
            var w = Sim.Create(3);
            w.field.live = false;
            Tick(w, 1, new InputFrame { slot = 2 });
            Tick(w, 60, new InputFrame { fire = true });
            Assert.AreEqual(10, w.players[0].shotCount);
            Assert.That(w.players[0].recoilPitch, Is.InRange(.01f, 3f));
            Tick(w, 60);
            Assert.AreEqual(0f, w.players[0].recoilPitch);
        }

        [Test]
        public void LastTenthOfCooldownAcceptsOneTapWithoutShorteningTheCycle()
        {
            var w = ShootOnce(0, false);
            var p = w.players[0];
            Tick(w, 3);
            Tick(w, 1, new InputFrame { click = true }); // 153 ms early
            Tick(w, 3);
            Assert.AreEqual(0f, p.fireBuffer);
            Tick(w, 1, new InputFrame { click = true }); // 87 ms early
            Tick(w, 5);
            Assert.AreEqual(1, p.shotCount);
            Tick(w, 1);
            Assert.AreEqual(2, p.shotCount);
            Tick(w, 30);
            Assert.AreEqual(2, p.shotCount);
        }

        [TestCase("switch")]
        [TestCase("sprint")]
        [TestCase("melee")]
        [TestCase("reload")]
        public void OtherActionsDiscardThePendingTrigger(string action)
        {
            var w = ShootOnce(0, false);
            Tick(w, 8);
            Tick(w, 1, new InputFrame { click = true });
            Assert.Greater(w.players[0].fireBuffer, 0);
            Tick(w, 1, new InputFrame { slot = action == "switch" ? 2 : 0,
                melee = action == "melee", reload = action == "reload", run = action == "sprint", z = 1 });
            Assert.AreEqual(0, w.players[0].fireBuffer);
            Tick(w, 120);
            Assert.AreEqual(1, w.players[0].shotCount);
        }

        [Test]
        public void EmptyMagazineRemembersATapOnlyAtTheEndOfReload()
        {
            var w = Sim.Create(3);
            w.field.live = false;
            var p = w.players[0];
            p.ammo[0] = 1;
            Tick(w, 1, new InputFrame { click = true });
            Tick(w, 70);
            Tick(w, 1, new InputFrame { click = true });
            Assert.AreEqual(0, p.ammo[0]);
            Tick(w, 4);
            Assert.AreEqual(2, p.shotCount);
            Assert.AreEqual(Sim.Capacity[0]-1, p.ammo[0]);
        }

        [Test]
        public void LastRoundReloadCanBeInterruptedAndHeldTriggerResumes()
        {
            var w = Sim.Create(3);
            var p = w.players[0];
            Tick(w, 1, new InputFrame {slot = 2});
            p.ammo[1] = 1;
            Tick(w, 1, new InputFrame {click = true, fire = true});
            Assert.AreEqual(0, p.ammo[1]);
            Assert.AreEqual(1.75f, p.reload, .001f);
            int spare = p.reserve[1];
            Tick(w, 1, new InputFrame {melee = true});
            Assert.AreEqual(0f, p.reload);
            Assert.AreEqual(spare, p.reserve[1]);
            Tick(w, 40);
            Tick(w, 1, new InputFrame {reload = true});
            Tick(w, 105, Hold(""));
            Assert.AreEqual(29, p.ammo[1]);
            Assert.AreEqual(2, p.shotCount);
            Assert.AreEqual(spare, p.reserve[1]);
        }

        [Test]
        public void GunnerBeltChangeIsCancelledByLeavingButBoxRefillIsShared()
        {
            var w = Sim.Create(0);
            w.players[0].position = new Vector3(.625f, 0, 1.42f);
            w.tank.belt = 1;
            Tick(w, 1, Grab("mg"));
            Tick(w, 1, Hold(""));
            Assert.AreEqual(0, w.tank.belt);
            Assert.Greater(w.tank.mgReload, 0);
            Tick(w, 1, new InputFrame {leave = true});
            Assert.AreEqual(0, w.tank.mgReload);
            Tick(w, 1, Grab("belt"));
            Tick(w, 1, Grab("mg"));
            Tick(w, 1, new InputFrame {leave = true});
            Tick(w, 84);
            Assert.AreEqual(100, w.tank.belt);
        }

        [Test]
        public void ArmorFailureHurtsInsideCrewOnlyAndBandageInterruptsOnHit()
        {
            var w = Sim.Create(0);
            Sim.Join(w, 1);
            w.players[1].outside = true;
            Sim.Fit(w, 3, true);
            Sim.DamagePart(w, 3, 150);
            Assert.AreEqual(90, w.players[0].hp);
            Assert.AreEqual(100, w.players[1].hp);
            Tick(w, 1, new InputFrame {heal = true});
            Tick(w, 70);
            Sim.DamageCrew(w, 0, 1);
            Tick(w, 70);
            Assert.AreEqual(89, w.players[0].hp);
            Tick(w, 1, new InputFrame {heal = true});
            Tick(w, 120);
            Assert.AreEqual(100, w.players[0].hp);
        }
    }
}
