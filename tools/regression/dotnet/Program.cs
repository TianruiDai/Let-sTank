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
                for (int j = 0; j < 4; j++) CrewRoom.Consume(ref inputs[j]);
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
            // Time advances in deterministic simulation ticks. A short sleep also
            // gives the local UDP stack time to service real per-client sockets.
            using var host = new CrewRoom();
            using var a = new CrewRoom("127.0.0.1", host.Code);
            using var b = new CrewRoom("127.0.0.1", host.Code);
            using var c = new CrewRoom("127.0.0.1", host.Code);
            var clients = new[] { a, b, c };
            var replicas = new WorldState[3];
            var outgoing = new InputFrame[3];
            var inputs = new InputFrame[4];
            var w = Sim.Create(1);
            int frame = 0;
            void Pump(int ticks)
            {
                for (int t = 0; t < ticks; ++t)
                {
                    double now = frame++ / 60.0;
                    for (int j = 0; j < clients.Length; ++j)
                    {
                        clients[j].Poll(ref replicas[j], now);
                        clients[j].Submit(ref outgoing[j], now);
                    }
                    host.Poll(ref w, now);
                    host.BeforeTick(inputs, now);
                    Sim.Step(w, inputs, Dt);
                    for (int i = 0; i < 4; i++) CrewRoom.Consume(ref inputs[i]);
                    host.Broadcast(w, now);
                    Thread.Sleep(1);
                }
            }
            Pump(90);
            Check(clients.Select(p => p.Player).Order().SequenceEqual(new[] { 1, 2, 3 }), "Distinct UDP player slots");
            Check(w.players.All(p => p.active), "Four connected players");
            for (int j = 0; j < clients.Length; ++j)
                outgoing[j] = new InputFrame { dx = (j + 1) * 11 };
            for (int k = 0; k < 3; ++k)
                Battlefield.Shoot(w, 0, "smg", new Vector3(-5.18f, .6f, 9), Vector3.forward);
            Pump(80);
            for (int j = 0; j < clients.Length; ++j)
            {
                int slot = clients[j].Player;
                Check(Math.Abs(w.players[slot].yaw - (j + 1) * 11) < .005f, "Single consumption of input delta " + j);
                var r = replicas[j];
                Check(r != null && r.players.Length == 4 && !clients[j].Lost && w.time - r.time < .25f, "Snapshot freshness");
                Check(r.field.hp[13] == 0 && r.field.hp[14] == 0, "Authoritative damage replicated");
                Check(r.players.All(p => p.active), "Crew roster replicated");
                for (int i = 1; i <= 3; ++i)
                    Check(Math.Abs(w.players[i].yaw - r.players[i].yaw) < .005f, "Peer orientation replicated");
            }
        }

        // Script only packet delivery. CrewRoom still owns the handshake, input
        // window, compression, fragment reassembly and all timeout decisions.
        sealed class RelayLink : ICrewRelay
        {
            public readonly List<(object source, byte[] packet)> Inbox = new();
            public object Server { get; }
            public string Code => Server != null || Ready ? "ABC123" : "";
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

        static void Relay()
        {
            var server = new RelayLink();
            var links = Enumerable.Range(0, 3).Select(_ => new RelayLink(server)).ToArray();
            using var host = new CrewRoom(server);
            using var a = new CrewRoom(links[0]);
            using var b = new CrewRoom(links[1]);
            using var c = new CrewRoom(links[2]);
            var clients = new[] { a, b, c };
            var views = new WorldState[3];
            var w = Sim.Create(1);
            void PollClients(double now)
            {
                for (int i = 0; i < 3; ++i) clients[i].Poll(ref views[i], now);
            }

            // Allocation takes longer than the in-game receive timeout.
            host.Poll(ref w, 0);
            PollClients(0);
            host.Poll(ref w, 11);
            PollClients(11);
            Check(!host.Ready && !host.Lost && clients.All(p => !p.Ready && !p.Lost), "Relay allocation gate");
            server.Connected = true;
            foreach (var link in links) link.Connected = true;
            host.Poll(ref w, 11.1);
            PollClients(11.1);
            host.Poll(ref w, 11.1);
            Check(host.IsRelay && host.IsHost && host.Ready && host.Code == "ABC123" &&
                clients.All(p => p.IsRelay && !p.IsHost && p.Ready && p.Code == host.Code), "Relay roles and room code");
            Check(w.players.All(p => p.active), "Four relay players");

            host.Broadcast(w, 11.1);
            foreach (var link in links)
            {
                Check(link.Inbox.Count > 1, "Exercise fragmented relay snapshots");
                link.Inbox.RemoveAt(0);
                link.Inbox.Add(link.Inbox[0]); // A duplicate cannot fill the hole.
            }
            PollClients(11.11);
            Check(views.All(v => v == null), "No partial relay snapshot applied");
            host.Broadcast(w, 11.2);
            var stale = links[0].Inbox.ToArray();
            foreach (var link in links) link.Inbox.Reverse();
            PollClients(11.21);
            Check(clients.Select(p => p.Player).Order().SequenceEqual(new[] { 1, 2, 3 }) &&
                views.All(v => v.players.All(p => p.active)), "Out-of-order snapshot restores roster");

            for (int pass = 0; pass < 2; pass++)
            {
                for (int i = 0; i < 3; i++)
                {
                    var f = new InputFrame { dx = pass == 0 ? 10 + i : -3, click = pass == 0 };
                    clients[i].Submit(ref f, 11.3 + pass * .05);
                }
                if (pass == 0)
                {
                    Check(server.Inbox.Count == 3, "One initial command per guest");
                    server.Inbox.Clear(); // Drop the clicks, including their mouse deltas.
                }
            }
            server.Inbox.Reverse(); // New commands arrive before the missing commands.
            server.Inbox.AddRange(server.Inbox.ToArray());
            host.Poll(ref w, 11.4);
            var inputs = new InputFrame[4];
            for (int tick = 0; tick < 3; tick++)
            {
                host.BeforeTick(inputs, 11.4 + tick * Dt);
                for (int i = 0; i < 3; i++)
                {
                    var f = inputs[clients[i].Player];
                    Check(f.click == (tick == 0) && f.dx == (tick == 0 ? 10 + i : tick == 1 ? -3 : 0),
                        "Relay command order and exactly-once delivery");
                }
                Sim.Step(w, inputs, Dt);
                for (int i = 0; i < 4; i++) CrewRoom.Consume(ref inputs[i]);
            }
            host.Broadcast(w, 11.5);
            links[0].Inbox.AddRange(stale);
            PollClients(11.51);
            for (int i = 0; i < 3; i++)
                Check(views.All(v => v.time == w.time && Math.Abs(v.players[clients[i].Player].yaw - (7 + i)) < .005f),
                    "Replicas keep the latest authoritative frame");

            // Delay ACKs for 300 ms. The newest command still needs to arrive.
            for (int i = 0; i < 12; i++)
            {
                var f = new InputFrame { dx = 1 };
                a.Submit(ref f, 11.55 + i * .025);
                Check(server.Inbox.Count <= 4, "Bounded input redundancy");
                host.Poll(ref w, 11.55 + i * .025);
                host.BeforeTick(inputs, 11.55 + i * .025);
                Check(inputs[a.Player].dx == 1, "Fresh input while waiting for WAN acknowledgements");
                CrewRoom.Consume(ref inputs[a.Player]);
            }
            int left = a.Player;
            a.Dispose();
            host.Poll(ref w, 11.9);
            Check(links[0].Closed && !w.players[left].joined, "Explicit relay leave releases the slot immediately");
            c.Poll(ref views[2], 14.7); // Only C sends a heartbeat.
            host.Poll(ref w, 14.7);
            Check(!w.players[b.Player].active && w.players[b.Player].joined && w.players[c.Player].active,
                "Silent relay guest keeps only its reconnect reservation");
            links[2].Lost = server.Lost = true;
            c.Poll(ref views[2], 14.8);
            host.Poll(ref w, 14.8);
            Check(c.Lost && host.Lost, "Explicit relay transport loss is immediate on both ends");
            b.Poll(ref views[1], 21.4);
            Check(!b.Lost, "Receive timeout starts with the most recent complete snapshot");
            b.Poll(ref views[1], 21.6);
            Check(b.Lost, "Guest times out without snapshots");

            using var stalled = new CrewRoom(new RelayLink());
            stalled.Poll(ref w, 22);
            stalled.Poll(ref w, 37.1);
            Check(stalled.Lost && !stalled.Ready, "Stalled relay allocation times out");
        }

        static int Main()
        {
            try
            {
                foreach (Action test in new Action[] { Startup, Armament, FieldDamage, Vehicle, Loopback, Relay })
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
