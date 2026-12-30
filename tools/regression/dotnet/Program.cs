using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using UnityEngine;

namespace LetsTank
{
    internal static class Program
    {
        const float Dt = 1f / 60;
        static void Check(bool condition, string message)
        {
            if (!condition) throw new InvalidOperationException(message);
        }

        static void Startup()
        {
            Check(Quaternion.Euler(0, 90, 0) * Vector3.forward == Vector3.right, "Unity +Z forward convention");
            for (int mode = 0; mode < 4; mode++)
            {
                var w = Sim.Create(mode);
                for (int i = 0; i < 180; i++) Sim.Step(w, null, Dt);
                Check(w.mode == mode && Math.Abs(w.time - 3) < .001f, "Mode clock " + mode);
                Check(w.players.Count(p => p.active) == 1, "Host slot " + mode);
                Check(w.players[0].outside == (mode == 3), "Spawn position " + mode);
                Check(w.field.live == (mode >= 2), "Live fire selection " + mode);
                Check(w.field.units.Length > 0 == (mode != 0), "Field population " + mode);
                Check(w.field.units.All(a => float.IsFinite(a.position.sqrMagnitude)), "Finite actor position " + mode);
            }
        }

        static void SessionRules()
        {
            using var solo = CrewSession.Solo(0);
            Check(solo.IsSolo && solo.IsHost && !solo.IsNetworked && solo.Player == 0, "Solo session roles");
            Check(solo.Ready && !solo.Lost && solo.World.mode == 0, "Solo session state");
            solo.Submit(new InputFrame { dx = 3f, fire = true }, 0);
            solo.Advance(Dt, 0);
            solo.Submit(new InputFrame { dx = 2f, fire = true }, Dt);
            solo.Advance(Dt, Dt);
            Check(Math.Abs(solo.World.players[0].yaw - 5f) < .01f, "Session merges held input deltas");
            Check(Math.Abs(solo.World.time - 2f / 60f) < .001f, "Session advances fixed steps");

            using var held = CrewSession.Solo(3);
            int before = held.World.players[0].shotCount;
            held.Submit(new InputFrame { click = true, fire = true }, 0);
            held.ReleaseInput();
            held.Advance(Dt, 0);
            Check(held.World.players[0].shotCount == before, "ReleaseInput drops a pending click");

            using var reset = CrewSession.Solo(2);
            var oldWorld = reset.World;
            reset.Advance(Dt, 0);
            reset.ResetField();
            Check(!ReferenceEquals(oldWorld, reset.World) && reset.World.mode == 2 && reset.World.time == 0,
                "Solo ResetField owns a fresh world");

            bool rejected = false;
            try { using var invalid = CrewSession.Join("not-an-ip", "abcdefgh"); }
            catch (ArgumentException) { rejected = true; }
            Check(rejected, "LAN join rejects an invalid IPv4 address");
            rejected = false;
            try { using var invalid = CrewSession.Join("127.0.0.1", "short"); }
            catch (ArgumentException) { rejected = true; }
            Check(rejected, "LAN join rejects a room code that is not eight characters");
        }

        static void Armament()
        {
            var w = Sim.Create(3);
            var p = w.players[0];
            var input = new InputFrame[4];
            p.ammo[0] = 1;
            input[0].click = input[0].fire = true;
            Sim.Step(w, input, Dt);
            Check(p.shotCount == 1 && p.ammo[0] == 0 && p.reload > 0, "Empty magazine starts reload");
            input[0] = new InputFrame { melee = true };
            Sim.Step(w, input, Dt);
            Check(p.reload == 0 && p.melee > 0 && p.ammo[0] == 0, "Melee cancels reload before ammo transfer");
            for (int i = 0; i < 60; i++) Sim.Step(w, null, Dt);
            input[0] = new InputFrame { reload = true };
            Sim.Step(w, input, Dt);
            for (int i = 0; i < 100; i++) Sim.Step(w, null, Dt);
            Check(p.ammo[0] == Sim.Capacity[0] && p.reload == 0, "Manual reload after interruption");

            w = Sim.Create(0);
            Sim.Join(w, 1);
            w.players[1].position = w.players[0].position;
            input[0] = input[1] = new InputFrame { click = true, target = "round0" };
            Sim.Step(w, input, Dt);
            Check(w.tank.rack[0] == "" && w.players.Count(c => c.holding == "AP") == 1, "One shell, one owner");
            input[0] = new InputFrame { click = true, fire = true, target = "breech" };
            input[1] = default;
            Sim.Step(w, input, Dt);
            Check(w.players[0].work == "load", "Breech interaction");
            input[0].click = false;
            for (int i = 0; i < 75; ++i) Sim.Step(w, input, Dt);
            Check(w.tank.loaded == "AP" && w.players[0].holding == "", "Breech completes exactly once");
        }

        static void FieldDamage()
        {
            var practice = Sim.Create(3);
            Battlefield.Shoot(practice, 0, "rifle", new Vector3(0, 1.4f, 0), Vector3.forward);
            Check(practice.field.hp[0] == 0 && practice.field.kills == 1 && practice.field.hits == 1,
                "Rifle hit on first practice soldier");
            var w = Sim.Create(1);
            Check(w.field.hp[13] > 0 && w.field.hp[14] > 0, "Barrels start intact");
            for (int k = 0; k < 3; ++k)
                Battlefield.Shoot(w, 0, "smg", new Vector3(-5.18f, .6f, 9), Vector3.forward);
            Check(w.field.hp[13] == 0 && w.field.hp[14] == 0, "Barrel blast propagation");
        }

        static void Vehicle()
        {
            var w = Sim.Create(0);
            for (int i = 1; i < 4; ++i) Sim.Join(w, i);
            var inputs = new InputFrame[4];
            for (int i = 0; i < 4; i++)
            {
                w.players[i].seat = i + 1;
                inputs[i] = default;
            }
            w.tank.loaded = "HE";
            inputs[0].z = inputs[2].x = 1;
            inputs[1].fire = inputs[2].click = true;
            for (int i = 0; i < 60; i++)
            {
                Sim.Step(w, inputs, Dt);
                for (int j = 0; j < 4; j++) CrewInput.Consume(ref inputs[j]);
            }
            Check(w.tank.mainCount == 1 && w.tank.loaded == "", "Single shell consumption");
            Check(w.tank.turret > 0 && w.tank.position.z > 0 && w.tank.belt < 100, "Concurrent driver and gunners");
            Check(w.tank.fuel < 60, "Driver consumes fuel");
            Sim.DamagePart(w, 0, 150);
            for (int i = 0; i < 60; i++) Sim.Step(w, inputs, Dt);
            Check(w.tank.speed == 0 && w.tank.parts[0] == 0, "Broken track prevents driving");
        }

        static void Loopback()
        {
            // Time advances through the session interface. A short sleep also gives the local
            // UDP stack time to service real per-client sockets.
            using var host = CrewSession.Host(1);
            Check(host.IsNetworked && host.IsHost && !host.IsSolo && host.Player == 0 && host.Code.Length == 8,
                "Host session roles and room code");
            using var a = CrewSession.Join("127.0.0.1", host.Code);
            using var b = CrewSession.Join("127.0.0.1", host.Code);
            using var c = CrewSession.Join("127.0.0.1", host.Code);
            var clients = new[] { a, b, c };
            var queued = new InputFrame[3];
            int frame = 0;
            void Pump(int ticks)
            {
                for (int t = 0; t < ticks; ++t)
                {
                    double now = frame++ / 60.0;
                    for (int j = 0; j < clients.Length; ++j)
                    {
                        clients[j].Poll(now);
                        clients[j].Submit(queued[j], now);
                        queued[j] = default;
                    }
                    host.Poll(now);
                    host.Advance(Dt, now);
                    Thread.Sleep(1);
                }
            }
            Pump(90);
            Check(clients.Select(p => p.Player).Order().SequenceEqual(new[] { 1, 2, 3 }), "Distinct UDP player slots");
            Check(host.World.players.All(p => p.active), "Four connected players");
            for (int j = 0; j < clients.Length; ++j) queued[j] = new InputFrame { dx = (j + 1) * 11 };
            for (int k = 0; k < 3; ++k)
                Battlefield.Shoot(host.World, 0, "smg", new Vector3(-5.18f, .6f, 9), Vector3.forward);
            Pump(80);
            for (int j = 0; j < clients.Length; ++j)
            {
                int slot = clients[j].Player;
                Check(Math.Abs(host.World.players[slot].yaw - (j + 1) * 11) < .005f,
                    "Single consumption of input delta " + j);
                var r = clients[j].World;
                Check(!clients[j].Lost && host.World.time - r.time < .25f, "Snapshot freshness");
                Check(r.field.hp[13] == 0 && r.field.hp[14] == 0, "Authoritative damage replicated");
                Check(r.players.All(p => p.active), "Crew roster replicated");
                for (int i = 1; i <= 3; ++i)
                    Check(Math.Abs(host.World.players[i].yaw - r.players[i].yaw) < .005f, "Peer orientation replicated");
            }
        }

        // Script only packet delivery. CrewRoom still owns the handshake, input window,
        // compression, fragment reassembly and all timeout decisions once CrewSession hands
        // control to the transport seam.
        sealed class RelayLink : ICrewTransport
        {
            public readonly List<(object source, byte[] packet)> Inbox = new();
            public object Server { get; }
            public string Code => Server != null || Ready ? "ABC123" : "";
            public string Address => "Unity Relay";
            public bool IsRelay => true;
            public bool Ready { get; private set; }
            public bool Lost { get; set; }
            public bool Connected, Closed;
            public RelayLink(RelayLink server = null) => Server = server;
            public void Tick() => Ready = Connected && !Lost && !Closed;
            public bool TryReceive(out object peer, out byte[] packet)
            {
                if (Inbox.Count == 0) { peer = null; packet = null; return false; }
                (peer, packet) = Inbox[0];
                Inbox.RemoveAt(0);
                return true;
            }
            public void Send(object peer, byte[] data, int length)
            {
                Check(Ready && !Closed, "No relay traffic before readiness or after disposal");
                Check(length > 0 && length <= 1200, "Relay datagram size");
                var dest = (RelayLink)peer;
                Check(Server == null ? dest.Server == this : dest == Server, "Host-client relay routing");
                if (!dest.Closed) dest.Inbox.Add((this, data.AsSpan(0, length).ToArray()));
            }
            public void Dispose() => Closed = true;
        }

        static void MapSnapshots()
        {
            const string id = "snapshot-test";
            var map = MapLibrary.NewDocument(id, "快照一致性");
            map.sites = new[] { new MapSite { x = 12, z = 20, kind = "crate" } };
            try
            {
                MapLibrary.Register(map);
                var server = new RelayLink { Connected = true };
                var link = new RelayLink(server) { Connected = true };
                using var host = CrewSession.Host(id, server);
                using var client = CrewSession.Join(link);
                client.Poll(0);
                host.Poll(0);
                host.Advance(Dt, 0);
                client.Poll(.01);
                Check(client.Player > 0 && !client.Lost && client.World.mapId == id, "Map snapshot accepted");
                host.Advance(Dt, .1);
                var last = client.World;
                map.sites[0].x += 1;
                MapLibrary.Register(map);
                client.Poll(.11);
                Check(client.MapMismatch && client.Lost && ReferenceEquals(client.World, last), "Mismatched map rejected");
            }
            finally { MapLibrary.Remove(id); }
        }

        static void Relay()
        {
            var server = new RelayLink();
            var links = Enumerable.Range(0, 3).Select(_ => new RelayLink(server)).ToArray();
            using var host = CrewSession.Host(1, server);
            using var a = CrewSession.Join(links[0]);
            using var b = CrewSession.Join(links[1]);
            using var c = CrewSession.Join(links[2]);
            var clients = new[] { a, b, c };
            var queued = new InputFrame[3];
            void PollClients(double now)
            {
                for (int i = 0; i < clients.Length; ++i) clients[i].Poll(now);
            }
            void SubmitClients(double now)
            {
                for (int i = 0; i < clients.Length; ++i)
                {
                    clients[i].Submit(queued[i], now);
                    queued[i] = default;
                }
            }

            // Allocation takes longer than the in-game receive timeout.
            PollClients(0);
            host.Poll(0);
            PollClients(11);
            host.Poll(11);
            Check(!host.Ready && !host.Lost && clients.All(p => !p.Ready && !p.Lost), "Relay allocation gate");
            server.Connected = true;
            foreach (var link in links) link.Connected = true;
            host.Poll(11.1);
            PollClients(11.1);
            host.Poll(11.1);
            Check(host.IsRelay && host.IsHost && host.Ready && host.Code == "ABC123" &&
                clients.All(p => p.IsRelay && !p.IsHost && p.Ready && p.Code == host.Code), "Relay roles and room code");
            Check(host.World.players.All(p => p.active), "Four relay players");

            host.Advance(Dt, 11.1);
            foreach (var link in links)
            {
                Check(link.Inbox.Count > 1, "Exercise fragmented relay snapshots");
                link.Inbox.RemoveAt(0);
                link.Inbox.Add(link.Inbox[0]); // A duplicate cannot fill the hole.
            }
            PollClients(11.11);
            Check(clients.All(p => p.Player < 0), "No partial relay snapshot applied");
            host.Advance(Dt, 11.2);
            var stale = links[0].Inbox.ToArray();
            foreach (var link in links) link.Inbox.Reverse();
            PollClients(11.21);
            Check(clients.Select(p => p.Player).Order().SequenceEqual(new[] { 1, 2, 3 }) &&
                clients.All(p => p.World.players.All(q => q.active)), "Out-of-order snapshot restores roster");

            for (int pass = 0; pass < 2; pass++)
            {
                for (int i = 0; i < 3; i++)
                    queued[i] = new InputFrame { dx = pass == 0 ? 10 + i : -3, click = pass == 0 };
                SubmitClients(11.3 + pass * .05);
                if (pass == 0)
                {
                    Check(server.Inbox.Count == 3, "One initial command per guest");
                    server.Inbox.Clear(); // Drop the clicks, including their mouse deltas.
                }
            }
            server.Inbox.Reverse(); // New commands arrive before the missing commands.
            server.Inbox.AddRange(server.Inbox.ToArray());
            host.Poll(11.4);
            host.Advance(Dt, 11.4);
            host.Advance(Dt, 11.4 + Dt);
            host.Advance(Dt, 11.4 + 2 * Dt);
            for (int i = 0; i < clients.Length; ++i)
                Check(Math.Abs(host.World.players[clients[i].Player].yaw - (7 + i)) < .005f,
                    "Relay command order and exactly-once delivery " + i);
            host.Advance(0, 11.5);
            links[0].Inbox.AddRange(stale);
            PollClients(11.51);
            for (int i = 0; i < clients.Length; ++i)
                Check(clients.All(v => v.World.time == host.World.time &&
                    Math.Abs(v.World.players[clients[i].Player].yaw - (7 + i)) < .005f),
                    "Replicas keep the latest authoritative frame " + i);

            // Delay ACK snapshots: the newest command must still arrive while old gaps are repaired.
            int left = a.Player;
            for (int i = 0; i < 12; i++)
            {
                double t = 11.55 + i * .025;
                a.Submit(new InputFrame { dx = 1 }, t);
                Check(server.Inbox.Count <= 4, "Bounded input redundancy");
                host.Poll(t);
                float before = host.World.players[left].yaw;
                host.Advance(Dt, t);
                Check(Math.Abs(Mathf.DeltaAngle(before, host.World.players[left].yaw) - 1f) < .005f,
                    "Fresh input while waiting for WAN acknowledgements");
            }
            a.Dispose();
            host.Poll(11.9);
            Check(links[0].Closed && !host.World.players[left].joined,
                "Explicit relay leave releases the slot immediately");
            c.Poll(14.7); // Only C sends a heartbeat.
            host.Poll(14.7);
            Check(!host.World.players[b.Player].active && host.World.players[b.Player].joined &&
                host.World.players[c.Player].active, "Silent relay guest keeps only its reconnect reservation");
            links[2].Lost = server.Lost = true;
            c.Poll(14.8);
            host.Poll(14.8);
            Check(c.Lost && host.Lost, "Explicit relay transport loss is immediate on both ends");
            b.Poll(21.4); // Drains the snapshots queued while B stopped polling.
            Check(!b.Lost, "Receive timeout starts with the most recent complete snapshot");
            b.Poll(31.3);
            Check(!b.Lost, "Receive timeout counts from the polled snapshot");
            b.Poll(31.5);
            Check(b.Lost, "Guest times out without snapshots");

            using var stalled = CrewSession.Host(0, new RelayLink());
            stalled.Poll(22);
            stalled.Poll(37.1);
            Check(stalled.Lost && !stalled.Ready, "Stalled relay allocation times out");
        }

        static int Main()
        {
            try
            {
                foreach (Action test in new Action[] { Startup, SessionRules, Armament, FieldDamage, Vehicle, Loopback, Relay, MapSnapshots })
                {
                    test();
                    Console.WriteLine("PASS  " + test.Method.Name);
                }
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine(ex);
                return 1;
            }
        }
    }
}
