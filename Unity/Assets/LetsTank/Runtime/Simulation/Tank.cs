using System;
using UnityEngine;

namespace LetsTank
{
    public static partial class Sim
    {
        public static readonly Vector3[] Stations = {
            new Vector3(-99,0,92), new Vector3(-20,0,110), new Vector3(75,0,99), new Vector3(19,0,34),
            new Vector3(91,0,16), new Vector3(101,0,-81), new Vector3(27,0,-111), new Vector3(-77,0,-96),
            new Vector3(-108,0,-8), new Vector3(-37,0,-28)
        };
        public static readonly string[] CallSigns = {"灯塔","山雀","松针","红狐","猎犬","灰鸽","白桦","野牛","橡树","隼鸟"};
        public static readonly float[] Radius = {50, 51, 50, 44, 55, 54, 51, 50, 54, 48};
        static readonly Vector3[] Seats = {
            Vector3.zero, new Vector3(-.625f,0,1.573f), new Vector3(.625f,0,1.573f),
            new Vector3(.56f,0,.26f), new Vector3(.46f,0,-.43f)
        };
        static readonly float[] SeatHeight = {0, 1.115f, 1.105f, 1.36f, 1.72f};
        static int MaxHP(TankState t, int part) => t.plus[part] ? 150 : 100;
        static float Cond(TankState t, int part) => (float)t.parts[part] / MaxHP(t, part);

        static void Hull(TankState t)
        {
            float sum = Cond(t, 0) + Cond(t, 1) + Cond(t, 2) + Cond(t, 3);
            t.hp = sum >= 4 ? 100 : sum <= 0 ? 0 : Mathf.Clamp(Mathf.RoundToInt(25 * sum), 1, 99);
        }

        public static void Fit(WorldState w, int part, bool plus)
        {
            TankState t = w.tank;
            if (part < 0 || part >= 6 || t.engine || Mathf.Abs(t.speed) > .01f || Cond(t, part) < 1) return;
            t.plus[part] = plus;
            t.parts[part] = MaxHP(t, part);
            Hull(t);
        }

        public static void DamagePart(WorldState w, int part, int amount)
        {
            TankState t = w.tank;
            if (part < 0 || part >= 6 || amount <= 0 || t.parts[part] <= 0) return;
            t.parts[part] = Mathf.Max(0, t.parts[part] - amount);
            Hull(t);
            for (int i = 0; i < w.players.Length; i++)
            {
                var p = w.players[i];
                if (p.work == "repair" && p.focus == Services[part + 1]) Cancel(p);
                if (part == 3 && t.parts[part] == 0 && p.active && !p.outside && p.work != "climb")
                    DamageCrew(w, i, t.plus[3] ? 10 : 25);
            }
            if (t.parts[2] == 0) t.engine = false;
            if (t.parts[5] == 0) t.mgReload = 0;
        }

        public static void DamageCrew(WorldState w, int player, int amount)
        {
            if (player < 0 || player >= w.players.Length || amount <= 0) return;
            CrewState p = w.players[player];
            if (!p.active || p.hp == 0 || p.work == "climb") return;
            p.hp = Mathf.Max(0, p.hp - amount);
            p.hurt = 1;
            if (p.work == "bandage") Cancel(p);
            if (p.hp == 0)
            {
                if (p.seat != 0) Stand(w, p);
                Cancel(p);
                p.respawn = 2;
                Tell(p, w.mode == 3 ? "倒地 · 即将回到起点" : "倒地 · 请包扎自救");
            }
        }

        static bool Busy(WorldState w, string job)
        {
            foreach (CrewState p in w.players) if (p.active && p.work == job) return true;
            return false;
        }

        static void TickTank(WorldState w, InputFrame[] frames, float dt)
        {
            var t = w.tank;
            bool locked = Busy(w, "refuel") || Busy(w, "climb");
            float power = 0, turn = 0;
            bool brake = true;
            for (int i = 0; i < w.players.Length; i++)
            {
                CrewState p = w.players[i];
                if (locked || !p.active || p.seat != 1 || p.hp <= 0 ||
                    frames == null || i >= frames.Length || frames[i].leave) continue;
                InputFrame f = frames[i];
                power = Axis(f.z);
                turn = Axis(f.x);
                if (f.use) t.engine = !t.engine;
                else if (power != 0 || turn != 0) t.engine = true;
                brake = f.brake || f.jump;
            }
            if (t.parts[2] == 0 || t.fuel <= 0) t.engine = false;
            if (t.engine)
            {
                float burn = .04f + .14f * Mathf.Min(1, Mathf.Abs(t.speed) / 11)
                           + .18f * Mathf.Abs(power) + .08f * Mathf.Abs(turn);
                t.fuel = Mathf.Max(0, t.fuel - burn * dt * (t.plus[2] ? 1.15f : 1));
                if (t.fuel == 0) t.engine = false;
            }
            float traction = Mathf.Min(Cond(t, 0), Cond(t, 1));
            if (brake || !t.engine || traction <= 0)
            {
                t.speed = Mathf.MoveTowards(t.speed, 0, dt * 14f);
                t.turnRate = 0;
            }
            else
            {
                float output = (t.plus[2] ? 1.2f : 1) * (.5f + .5f * Cond(t, 2)) * (.7f + .3f * traction);
                float target = power * (power >= 0 ? 11 : 4) * output;
                float accel = power == 0 ? 2.4f : power * t.speed < 0 ? 7 : 3.3f * output;
                t.speed = Mathf.MoveTowards(t.speed, target, dt * accel);
                float grip = (1 + (t.plus[0] ? .1f : 0) + (t.plus[1] ? .1f : 0)) * (.4f + .6f * traction);
                float rate = turn * grip * (.44f - .013f * Mathf.Min(14, Mathf.Abs(t.speed)));
                float impulse = turn * t.turnRate < 0 ? 2.85f : turn != 0 ? 1.24f : 2.2f;
                t.turnRate = Mathf.MoveTowards(t.turnRate, rate, dt * grip * impulse);
            }
            Vector3 center = t.position;
            float yaw = Angle(t.yaw + dt * t.turnRate * Mathf.Rad2Deg);
            Vector3 front = Rotate(Vector3.forward, yaw);
            Vector3 next = center + front * (dt * t.speed);
            if (t.speed != 0 || yaw != t.yaw)
            {
                bool stop = Battlefield.OutsideMap(w, next) ||
                            Battlefield.Blocked(w, next, 1.75f) ||
                            Battlefield.Blocked(w, next + front * 1.72f, 1.75f) ||
                            Battlefield.Blocked(w, next - front * 1.72f, 1.75f);
                foreach (var p in w.players)
                {
                    if (!p.active || !p.outside || p.work == "climb") continue;
                    var q = Rotate(p.position - next, -yaw);
                    if (Mathf.Abs(q.x) < 1.91f && Mathf.Abs(q.z) < 3.52f) stop = true;
                }
                if (!stop)
                {
                    if (w.mode == MapLibrary.CustomMode) next.y = MapLibrary.Ground(w, next);
                    t.position = next;
                    t.yaw = yaw;
                }
                else t.speed = t.turnRate = 0;
            }
            t.recoil = Count(t.recoil, dt * 2.6f);
            t.gunDelay = Count(t.gunDelay, dt);
            t.mgDelay = Count(t.mgDelay, dt);
            t.mgHeat = Count(t.mgHeat, dt * 1.05f);
            if (t.mgReload > 0)
            {
                t.mgReload = Count(t.mgReload, dt);
                if (t.mgReload == 0) { t.belt = 100; t.beltOwner = -1; }
            }
            if (t.radio && t.listen > 0)
            {
                t.listen = Count(t.listen, dt);
                if (t.listen == 0) t.known |= 1 << t.channel;
            }
            if (t.eta > 0)
            {
                t.eta = Count(t.eta, dt);
                if (t.eta == 0) Battlefield.Support(w, t.rally);
            }
            if (!locked) Traverse(w, frames, dt);
        }

        static float Slew(float value, float goal, ref float rate, float top, float accel, float drag, float dt)
        {
            float error = Mathf.DeltaAngle(value, goal);
            float desired = Mathf.Sign(error) * Mathf.Min(top, Mathf.Sqrt(2 * drag * Mathf.Abs(error)));
            float next = Mathf.MoveTowards(rate, desired, dt * ((desired - rate) * rate < 0 ? drag : accel));
            float step = (rate + next) * .5f * dt;
            if (Mathf.Abs(error) < .0006f || (error - step) * error <= 0)
            {
                rate = 0;
                return goal;
            }
            rate = next;
            return Angle(value + step);
        }

        static float Demand(float value, float goal, float delta, float limit)
        {
            float error = Mathf.DeltaAngle(value, goal);
            if (error * delta < 0) error = 0;
            return Angle(value + Mathf.Clamp(error + delta, -limit, limit));
        }

        static void Traverse(WorldState w, InputFrame[] frames, float dt)
        {
            var t = w.tank;
            float prev = t.turret;
            for (int i = 0; i < w.players.Length; i++)
            {
                CrewState p = w.players[i];
                if (!p.active || p.seat != 3 || frames == null || frames.Length <= i || frames[i].leave) continue;
                var f = frames[i];
                float dx = Look(f.dx) + Axis(f.x) * 43f * dt;
                float dy = Look(f.dy) + Axis(f.z) * 24f * dt;
                if (dx != 0) t.azimuthGoal = Demand(t.turret, t.azimuthGoal, dx, 6.59f);
                if (dy != 0) t.elevationGoal = Mathf.Clamp(Demand(t.pitch, t.elevationGoal, dy, 3.67f), -10, 24);
            }
            for (int n = 0; n < 4; n++)
            {
                t.turret = Slew(t.turret, t.azimuthGoal, ref t.azimuthRate, 49.27f, 257.8f, 492.7f, dt / 4);
                t.pitch = Slew(t.pitch, t.elevationGoal, ref t.elevationRate, 24.64f, 166.2f, 309.4f, dt / 4);
            }
            float delta = Mathf.DeltaAngle(prev, t.turret);
            if (delta == 0) return;
            // Rotate only passengers on the basket. Neither a person on the
            // ground nor the front seats inherit a turret-space displacement.
            foreach (var p in w.players)
            {
                if (p.outside || !p.joined || p.seat == 1 || p.seat == 2) continue;
                if (p.seat == 0 && (Low(p.position) || Planar(p.position) > 1.07f)) continue;
                p.position = Rotate(p.position, delta);
                p.velocity = Rotate(p.velocity, delta);
                if (p.seat != 4) p.yaw = Angle(p.yaw + delta);
            }
        }

        static void Sit(WorldState w, CrewState p, int seat)
        {
            foreach (var other in w.players)
                if (other.active && other.seat == seat) { Tell(p, "工位已占用"); return; }
            if (p.holding != "") { Tell(p, "先收好手中的物品"); return; }
            Cancel(p);
            var t = w.tank;
            p.seat = seat;
            p.position = seat >= 3 ? Rotate(Seats[seat], t.turret) : Seats[seat];
            p.velocity = Vector3.zero;
            p.vertical = 0;
            p.eye = SeatHeight[seat];
            p.yaw = seat == 2 ? t.mgYaw : seat >= 3 ? t.turret : 0;
            p.pitch = seat == 2 ? t.mgPitch : seat == 3 ? t.pitch : 0;
            p.running = p.crouched = false;
            if (seat == 4) { t.radio = true; Tune(t); }
        }

        static void Stand(WorldState w, CrewState p)
        {
            var t = w.tank;
            if (p.seat == 1) t.speed = t.turnRate = 0;
            if (p.seat == 2 && t.beltOwner >= 0) { t.mgReload = 0; t.beltOwner = -1; }
            if (p.seat == 3)
            {
                t.azimuthRate = t.elevationRate = 0;
                t.azimuthGoal = t.turret;
                t.elevationGoal = t.pitch;
            }
            if (p.seat == 4) p.position = Rotate(new Vector3(.015f, 0, -.37f), t.turret);
            if (p.seat == 3) p.position = Rotate(new Vector3(.56f, 0, -.1f), t.turret);
            p.crouched = p.seat < 3;
            p.eye = p.crouched ? .79f : 1.36f;
            p.aiming = false;
            p.seat = 0;
        }

        static void Tune(TankState t) => t.listen = t.radio && (t.known & (1 << t.channel)) == 0 ? 1.15f : 0;

        static void Operate(WorldState w, int id, CrewState p, InputFrame f)
        {
            TankState t = w.tank;
            p.aiming = f.aim;
            if (p.seat == 3)
            {
                p.pitch = t.pitch; p.yaw = t.turret;
                if ((f.reload || f.melee) && w.mode != 0 && t.loaded == "" && !Busy(w, "load") && t.parts[4] > 0)
                {
                    string wanted = f.reload ? "AP" : "HE";
                    int index = Array.IndexOf(t.rack, wanted);
                    if (index >= 0)
                    {
                        t.rack[index] = "";
                        t.loaded = wanted;
                        t.gunDelay = Mathf.Max(.56f, t.gunDelay);
                    }
                    else Tell(p, "弹架缺弹");
                }
                if (!f.click && !f.jump) return;
                if (t.parts[4] == 0 || t.hp == 0) { Tell(p, "主炮故障 · 请检修"); return; }
                if (t.loaded == "") { Tell(p, "空膛 · 请装弹"); return; }
                if (t.gunDelay > 0 || Busy(w, "load")) return;
                Vector3 dir = Aim(w, id);
                string round = t.loaded;
                t.loaded = "";
                t.mainCount++;
                t.gunDelay = .6f;
                t.recoil = 1;
                p.kick = 1;
                p.recoilPitch = (round == "AP" ? 4.75f : 4.1f) * (t.plus[4] ? .65f : 1f);
                Battlefield.Shoot(w, id, round, t.position + Vector3.up * 2.64f + dir * (t.plus[4] ? 4.7f : 4.2f), dir);
            }
            else if (p.seat == 2)
            {
                t.mgYaw = p.yaw = Mathf.Clamp(p.yaw + f.dx, -65f, 65f);
                t.mgPitch = p.pitch = Mathf.Clamp(p.pitch + f.dy, -28f, 36f);
                if (t.parts[5] == 0 || t.hp == 0) return;
                if (f.click && t.belt > 0 && t.beltOwner == id) t.mgReload = 0;
                if (t.mgReload > 0) return;
                if (f.reload && t.belt < 100 || (f.fire || f.click || f.jump) && t.belt == 0)
                {
                    t.beltOwner = id; t.mgReload = 1.4f;
                    return;
                }
                if ((!f.fire && !f.click && !f.jump) || t.mgDelay > 0) return;
                t.belt--;
                t.mgDelay = (t.plus[5] ? .084f : .105f) * (1 + .6f * (1 - Cond(t, 5)));
                if (t.belt == 0) { t.beltOwner = id; t.mgReload = 1.4f; }
                float angle = t.mgCount * 2.399963f;
                float spread = (.16f + 1.96f * t.mgHeat) * Mathf.Sqrt(Mathf.Repeat((++t.mgCount) * .7548777f, 1));
                Vector3 dir = Quaternion.Euler(-spread * Mathf.Sin(angle), spread * Mathf.Cos(angle), 0) * Aim(w, id);
                p.kick = 1; p.recoilPitch = Mathf.Min(2f, p.recoilPitch + .39f);
                t.mgHeat = Mathf.Min(1, t.mgHeat + .19f);
                Battlefield.Shoot(w, id, "mg", t.position + Rotate(new Vector3(.78f, 1.51f, 2.98f), t.yaw), dir);
            }
            else if (p.seat == 4)
            {
                p.yaw = Angle(p.yaw + f.dx);
                p.pitch = Mathf.Clamp(p.pitch + f.dy, -24, 24);
                if (f.use) { t.radio = !t.radio; Tune(t); }
                int delta = f.channel != 0 ? Math.Sign(f.channel) : f.reload ? 1 : 0;
                if (delta != 0) { t.channel = (t.channel + delta + 10) % 10; Tune(t); }
                if (!f.jump && !f.click) return;
                if (!t.radio) { t.radio = true; Tune(t); }
                if (t.listen > 0) { Tell(p, "正在接收情报"); return; }
                if (t.eta > 0) { Tell(p, "增援正在赶来"); return; }
                t.support = t.channel;
                t.rally = t.position;
                t.eta = t.supportTime = Mathf.Max(2, (Planar(t.position - Stations[t.channel]) - 5.8f) / 4.8f);
                Tell(p, CallSigns[t.channel] + "班已出发");
            }
            else
            {
                p.yaw = Mathf.Clamp(p.yaw + f.dx, -63, 63);
                p.pitch = Mathf.Clamp(p.pitch + f.dy, -58, 24);
                if (f.x != 0 || f.z != 0)
                {
                    if (t.fuel <= 0) Tell(p, "燃油耗尽");
                    else if (t.parts[0] * t.parts[1] * t.parts[2] == 0) Tell(p, "动力故障 · 请到车外检修");
                }
            }
        }
    }
}
