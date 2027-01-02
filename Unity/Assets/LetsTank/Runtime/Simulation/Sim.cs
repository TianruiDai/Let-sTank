using System;
using UnityEngine;

namespace LetsTank
{
    // Continuous controls may be repeated. Consume all other fields once,
    // even when the client sends input at a lower rate than the fixed tick.
    [Serializable]
    public struct InputFrame
    {
        public float x, z, dx, dy;
        public bool fire, aim, run, crouch, brake;
        public bool click, leave, jump, reload, melee, use, heal;
        public int slot, channel, emote;
        public string target;
    }

    [Serializable]
    public sealed class WorldState
    {
        public int mode;
        public string mapId = "", mapName = "";
        public string mapRevision = "";
        public float time;
        public TankState tank = new TankState();
        public CrewState[] players = new CrewState[4];
        public FieldState field;
    }

    [Serializable]
    public sealed class TankState
    {
        public Vector3 position, rally;
        public float yaw, speed, turret, pitch = -2f, mgYaw, mgPitch, fuel = 60f;
        public float recoil, gunDelay, mgDelay, mgReload, mgHeat, turnRate;
        public float azimuthGoal, elevationGoal = -2f, azimuthRate, elevationRate;
        public bool engine, hatch, radio;
        public int spareAP, spareHE;
        public int hp = 100, belt = 100, beltOwner = -1, mgCount, mainCount;
        public int[] magazines = {7, 30, 5, 7};
        public int[] parts = {100, 100, 100, 100, 100, 100};
        public bool[] plus = new bool[6];
        public string[] rack = {"AP", "HE", "AP", "HE"};
        public string loaded = "";
        public float[] cans = {20f, 20f};
        public int channel = 3, known, support = -1;
        public float listen, eta, supportTime;
    }

    [Serializable]
    public sealed class CrewState
    {
        public bool active, outside, crouched, running, aiming, joined;
        public Vector3 position, velocity, destination, origin;
        public float yaw, pitch, eye = 1.36f, reload, cooldown, kick, recoilPitch, melee;
        // Include spring state in snapshots so replay and the next tick agree.
        public float handRecovery, handVelocity;
        public float hitUntil, fireBuffer;
        public int queuedGun = -1;
        public bool lethalHit;
        public float emoteTime, hurt, progress, period, noticeTime, vertical, respawn, away;
        public int hp = 100, seat, emote, selected = -1, shotCount;
        public string notice = "", work = "", holding = "", focus = "";
        public string[] slots = {"", "", "", ""};
        // Pistol 0 and pistol 3 use a shared reserve. Timers stay with
        // the gun, so switching cannot shorten a rifle's bolt cycle.
        public int[] ammo = {7, 30, 5, 7}, reserve = {14, 90, 20, 14};
        public float[] delays = new float[4];
        public bool previousAim, climbingBack;
        [NonSerialized] internal float enemyHitAllowedAt;
    }

    public static partial class Sim
    {
        public static WorldState Create(int mode) => Build(Mathf.Clamp(mode, 0, 3), "", "");

        // Used only for new solo sessions. Never move an existing crew.
        internal static WorldState CreateAtStation(int seat, string mapId = null)
        {
            if (seat!=1 && seat!=2) throw new ArgumentOutOfRangeException(nameof(seat));
            var world=mapId==null ? Create(1) : Create(mapId);
            Sit(world,world.players[0],seat);
            return world;
        }

        public static WorldState Create(string mapId)
        {
            var doc = MapLibrary.Find(mapId);
            if (doc == null) throw new ArgumentException("未知地图：" + mapId);
            return Build(MapLibrary.CustomMode, doc.id, doc.name);
        }

        static WorldState Build(int mode, string mapId, string mapName)
        {
            var w = new WorldState {mode = mode, mapId = mapId, mapName = mapName};
            if (mode == MapLibrary.CustomMode) w.mapRevision = MapLibrary.Revision(mapId);
            for (int i = 0; i < 4; i++) w.players[i] = new CrewState();
            if (w.mode == 3) w.tank.position = new Vector3(-10, 0, -6);
            var map = MapLibrary.For(w);
            if (map != null && map.version >= 2)
            {
                w.tank.position = MapSurface.World(map, map.spawnX, map.spawnZ);
                w.tank.yaw = Angle(map.spawnYaw);
            }
            Join(w, 0);
            Battlefield.Init(w);
            return w;
        }

        public static void Join(WorldState w, int id)
        {
            if (id < 0 || id >= w.players.Length) return;
            CrewState p = w.players[id];
            p.active = true;
            p.away = 0;
            if (p.joined) return;
            p.joined = true;
            if (w.mode == 3)
            {
                p.outside = true;
                p.eye = 1.59f;
                p.position = new Vector3(1.2f * id, 0, 0);
                p.slots = (string[])Guns.Clone();
                Select(w, p, 0);
            }
            else
            {
                p.position = Rotate(new Vector3(id % 2 == 0 ? -.41f : .46f, 0, id < 2 ? -.74f : -.34f), w.tank.turret);
                p.yaw = w.tank.turret;
                p.pitch = -16f;
            }
        }

        public static void Leave(WorldState w, int id)
        {
            if (id < 0 || id >= w.players.Length) return;
            CrewState p = w.players[id];
            if (p.seat != 0) Stand(w, p);
            Cancel(p);
            p.active = false;
            p.away = 15f;
            p.velocity = Vector3.zero;
        }

        // Timed-out peers keep their ownership during the reconnect grace
        // period. Return every item exactly once on permanent departure.
        public static void Retire(WorldState w, int id)
        {
            if (id < 0 || id >= w.players.Length) return;
            CrewState p = w.players[id];
            if (!p.joined) return;
            Leave(w, id);
            if (w.mode != 3)
            {
                for (int slot = -1; slot < p.slots.Length; slot++)
                {
                    if (slot == -1 && p.selected >= 0) continue;
                    string item = slot == -1 ? p.holding : p.slots[slot];
                    if (item == "AP") w.tank.spareAP++;
                    else if (item == "HE") w.tank.spareHE++;
                    int g = Array.IndexOf(Guns, item);
                    if (g >= 0) w.tank.magazines[g] = p.ammo[g];
                }
                ReturnShells(w.tank);
            }
            w.players[id] = new CrewState();
        }

        static void ReturnShells(TankState t)
        {
            // A resupply may have filled every rack slot before a carrier
            // leaves. Keep overflow in shared cargo until a slot opens.
            for (int i = 0; i < t.rack.Length; i++)
            {
                if (t.rack[i] != "") continue;
                if (t.spareAP > 0) { t.rack[i] = "AP"; t.spareAP--; }
                else if (t.spareHE > 0) { t.rack[i] = "HE"; t.spareHE--; }
            }
        }

        static void Tell(CrewState p, string text)
        {
            p.notice = text;
            p.noticeTime = 1.7f;
        }

        static float Count(float v, float dt) => v <= dt + .00001f ? 0f : v - dt;
        static float Axis(float x) => float.IsNaN(x) ? 0 : Mathf.Clamp(x, -1, 1);
        static float Angle(float yaw) => Mathf.DeltaAngle(0, yaw);
        static float Look(float x) => float.IsNaN(x) ? 0 : Mathf.Clamp(x, -180, 180);

        // One driver and a single shared hull tick, irrespective of crew size.
        public static void Step(WorldState w, InputFrame[] inputs, float dt)
        {
            if (!(dt > 0)) return;
            w.time += dt;
            TickTank(w, inputs, dt);
            for (int i = 0; i < w.players.Length; i++)
            {
                CrewState p = w.players[i];
                if (!p.active)
                {
                    if (p.joined && p.away > 0)
                    {
                        p.away = Count(p.away, dt);
                        if (p.away <= 0) Retire(w, i);
                    }
                    continue;
                }
                var f = inputs != null && i < inputs.Length ? inputs[i] : default;
                f.x = Axis(f.x); f.z = Axis(f.z);
                f.dx = Look(f.dx); f.dy = Look(f.dy);
                p.noticeTime = Count(p.noticeTime, dt);
                RecoverSight(p, dt);
                p.fireBuffer = Count(p.fireBuffer, dt);
                if (f.use || p.hp <= 0 || p.seat != 0 || !p.outside) DropTrigger(p);
                p.hurt = Count(p.hurt, dt * 1.7f);
                p.emoteTime = Count(p.emoteTime, dt);
                for (int g = 0; g < p.delays.Length; g++) p.delays[g] = Count(p.delays[g], dt);
                if (p.emoteTime == 0) p.emote = 0;
                Player(w, i, p, f, dt);
                p.previousAim = f.aim;
                int gun = SelectedGun(p);
                p.cooldown = gun >= 0 ? p.delays[gun] : 0f;
            }
            if (w.tank.spareAP > 0 || w.tank.spareHE > 0) ReturnShells(w.tank);
            Battlefield.Tick(w, dt);
        }

        static void Player(WorldState w, int id, CrewState p, InputFrame f, float dt)
        {
            if (p.work == "climb")
            {
                AdvanceWork(w, id, p, f, dt);
                return;
            }
            if (w.mode == 3 && p.hp == 0)
            {
                p.respawn = Count(p.respawn, dt);
                if (p.respawn == 0)
                {
                    p.hp = 100;
                    p.position = new Vector3(id * 1.2f, 0, 0);
                    p.velocity = Vector3.zero;
                    p.vertical = p.pitch = p.yaw = 0;
                    Array.Copy(Capacity, p.ammo, 4);
                }
                return;
            }
            if (p.seat != 0)
            {
                if (f.leave) Stand(w, p);
                else Operate(w, id, p, f);
                return;
            }
            if (f.heal && p.hp < 100 && p.work == "" && p.melee == 0)
                StartWork(p, "bandage", "", 2f);
            if (p.work != "")
            {
                AdvanceWork(w, id, p, f, dt);
                return;
            }
            if (p.hp == 0) return;

            if (f.click || f.x != 0 || f.z != 0 || f.jump || f.melee || f.slot > 0 || f.reload)
            {
                p.emote = 0;
                p.emoteTime = 0;
            }
            else if (f.emote > 0 && f.emote <= 6 && p.melee == 0 && FootClearance(w,p) <= .001f)
            {
                Cancel(p);
                p.emote = f.emote;
                p.emoteTime = 3f;
                p.velocity = Vector3.zero;
            }
            if (p.emoteTime > 0) return;
            p.yaw = Angle(p.yaw + f.dx);
            p.pitch = Mathf.Clamp(p.pitch + f.dy, -85f, 87f);
            Walk(w, p, f, dt);
            if (p.melee == 0)
            {
                if (f.slot >= 1 && f.slot <= 4) Select(w, p, f.slot - 1);
                string key = f.target;
                if (f.use && string.IsNullOrEmpty(key)) key = p.outside ? "enter" : "hatch";
                if ((f.click || f.use) && Near(w, id, key))
                {
                    // A gun's trigger is still active while looking at an exterior socket.
                    if (!p.outside || f.use || key == "enter" || p.holding == "wrench")
                    {
                        Interact(w, id, p, key);
                        return;
                    }
                }
            }
            if (p.outside) Weapon(w, id, p, f, dt);
        }
    }
}
