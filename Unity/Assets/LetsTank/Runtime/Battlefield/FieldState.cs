using System;
using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    [Serializable]
    public sealed class FieldState
    {
        public bool live, gate;
        public bool goalReached;
        [NonSerialized] internal bool frontEngaged;
        // Host-owned, normalized progress. A value of 1 latches for this outing.
        public float bellProgress, boilerProgress;
        public int shots, hits, kills;
        public string feedback = "";
        public float until, clock;
        public int[] hp;
        public long[] holes;
        public FieldActor[] units;
        public List<FieldActor> allies = new List<FieldActor>();
        public List<FieldRound> rounds = new List<FieldRound>();
        public List<FieldFx> effects = new List<FieldFx>();
    }

    public static class BellfoundryLocks
    {
        public const string MapId = "bellfoundry-locks";
        public const string FrontId = "bellfoundry-front";
        public static bool Matches(string mapId) => mapId == MapId || mapId == FrontId;
        public static bool Frontline(WorldState w) =>
            w != null && w.mode == MapLibrary.CustomMode && w.mapId == FrontId;
        public const float Radius = 2.6f, PowerRange = 22f;

        public readonly struct Point
        {
            // As in MapDocument, map z is the negative of world z.
            public readonly string name;
            public readonly float x, z, seconds;
            public Point(string name, float x, float z, float seconds)
            {
                this.name = name;
                this.x = x;
                this.z = z;
                this.seconds = seconds;
            }

            public float DistanceSquared(Vector3 position)
            {
                float dx = position.x - x, dz = position.z + z;
                return dx * dx + dz * dz;
            }
        }

        public static readonly Point Bell = new Point("钟楼", -10.6f, -13f, 4f);
        public static readonly Point Boiler = new Point("锅炉房", 29.5f, -23.5f, 6f);
        public static bool AppliesTo(WorldState w) =>
            w != null && w.mode == MapLibrary.CustomMode && Matches(w.mapId);
        public static bool Unlocked(FieldState f) => f.bellProgress >= 1 && f.boilerProgress >= 1;

        [Flags]
        enum Missing { None = 0, Infantry = 1, Driver = 2, Cannon = 4, MG = 8, Power = 16, Stop = 32 }

        static Missing Check(WorldState w, Point point)
        {
            int count = 0;
            Missing need = Missing.Infantry;
            bool driver = false, cannon = false, mg = false;
            foreach (var p in w.players)
            {
                if (!p.active) continue;
                count++;
                if (p.hp <= 0 || p.work == "climb") continue;
                if (p.outside)
                {
                    if (p.seat == 0 && point.DistanceSquared(p.position) <= Radius * Radius)
                        need &= ~Missing.Infantry;
                    continue;
                }
                driver |= p.seat == 1;
                mg |= p.seat == 2;
                cannon |= p.seat == 3;
            }
            if (count >= 2 && !driver) need |= Missing.Driver;
            if (count >= 3 && !cannon) need |= Missing.Cannon;
            if (count >= 4 && !mg) need |= Missing.MG;
            if (point.DistanceSquared(w.tank.position) > PowerRange * PowerRange) need |= Missing.Power;
            if (Mathf.Abs(w.tank.speed) >= .5f) need |= Missing.Stop;
            return need;
        }

        static float Advance(WorldState w, Point point, float value, float dt)
        {
            if (value >= 1) return 1;
            if (Check(w, point) != Missing.None) return Mathf.Max(0, value - .12f * dt);
            value += dt / point.seconds;
            // Account for 60 Hz rounding at the final simulation tick.
            return value >= .99999f ? 1 : value;
        }

        internal static void Tick(WorldState w, float dt)
        {
            var f = w.field;
            f.bellProgress = Advance(w, Bell, f.bellProgress, dt);
            f.boilerProgress = Advance(w, Boiler, f.boilerProgress, dt);
            f.gate = Unlocked(f);
        }

        public static string Hint(WorldState w)
        {
            var f = w.field;
            if (f.goalReached) return "车组已抵达海关";
            if (Unlocked(f)) return "道闸已开启，驾车驶入海关";
            var bell = Check(w, Bell);
            var boiler = Check(w, Boiler);
            var tank = w.tank.position;
            // Prefer the objective an infantry player is actually working on.
            bool useBell = f.boilerProgress >= 1 || (f.bellProgress < 1 &&
                ((bell & Missing.Infantry) == 0 || ((boiler & Missing.Infantry) != 0 &&
                Bell.DistanceSquared(tank) <= Boiler.DistanceSquared(tank))));
            var point = useBell ? Bell : Boiler;
            var need = useBell ? bell : boiler;
            string area = point.name + " · ";
            if ((need & Missing.Power) != 0) return area + "坦克靠近至 22 米内供电";
            if ((need & Missing.Stop) != 0) return area + "请停车供电";
            if ((need & Missing.Driver) != 0) return area + "缺驾驶员";
            if ((need & Missing.Cannon) != 0) return area + "缺主炮手";
            if ((need & Missing.MG) != 0) return area + "缺车首机枪手";
            if ((need & Missing.Infantry) != 0) return area + "派步兵下车进入光圈";
            return area + "保持岗位，步兵驻留 " + point.seconds + " 秒";
        }
    }

    [Serializable]
    public sealed class FieldActor
    {
        public Vector3 position;
        public float yaw, turret, gait, pitch, roll;
        public bool aiming;
        public int[] parts;
        public int health;
        [NonSerialized] internal float next, secondary, think, phase, stride;
        [NonSerialized] internal Vector3 goal;
        [NonSerialized] internal int burst, fired;
        // Host-only sight checks are staggered across simulation ticks.
        [NonSerialized] internal Vector3 aim;
        [NonSerialized] internal float scan, alertUntil;
        [NonSerialized] internal bool visible;
    }

    [Serializable]
    public sealed class FieldRound
    {
        public string type;
        public Vector3 position, velocity;
        public float age;
        public int from;
    }

    [Serializable]
    public struct FieldFx
    {
        public const int Muzzle = 5, Cannon = 6, Ricochet = 7;
        public Vector3 a, b;
        public float born;
        public int kind; // 0 gold tracer, 1 incoming, 2 blast, 3 masonry, 4 paper hole
    }
}
