using System;
using UnityEngine;

namespace LetsTank
{
    public static partial class Sim
    {
        public static readonly string[] Guns = {"pistol", "smg", "rifle", "pistol2"};
        public static readonly int[] Capacity = {7, 30, 5, 7};
        public static readonly float[] ReloadTime = {1.25f, 1.75f, 2.2f, 1.5f};
        static readonly float[] Interval = {.22f, .10f, 1.1f, .43f};
        static readonly float[] Kick = {2.55f, 1.18f, 4.25f, 7.8f};
        const float BufferWindow = .105f;
        internal static float ShotAge(CrewState p, int g) =>
            g >= 0 && p.delays[g] > 0 ? Interval[g]-p.delays[g] : 10f;

        internal static void DropTrigger(CrewState p)
        {
            p.queuedGun = -1;
            p.fireBuffer = 0;
        }

        static readonly float[] Recovery = {28f, 38f, 21f, 18f};

        static void Recoil(CrewState p, int gun)
        {
            // The first bullet uses the pre-shot ray. Only the following shots
            // see muzzle rise, leaving the player's mouse pitch independent.
            float impulse = Kick[gun] * (p.aiming ? .68f : 1) * (p.crouched ? .86f : 1);
            p.handRecovery = Recovery[gun];
            p.handVelocity += 1.97f * p.handRecovery * impulse;
            p.recoilPitch = Mathf.Min(12f, p.recoilPitch + .28f * impulse);
            p.kick = 1;
        }

        static void RecoverSight(CrewState p, float dt)
        {
            if (p.handRecovery <= 0 || p.seat != 0)
            {
                p.handVelocity = p.handRecovery = 0;
                p.kick = Count(p.kick, dt * 4.5f);
                p.recoilPitch *= Mathf.Exp(-dt * (p.seat == 3 ? 5.25f : 10f));
                return;
            }
            // Exact critically damped solution, in degrees and seconds.
            float rate = p.handRecovery;
            float decay = Mathf.Exp(-dt * rate);
            float travel = (p.handVelocity + rate * p.recoilPitch) * dt;
            p.recoilPitch = Mathf.Clamp((p.recoilPitch + travel) * decay, 0, 12);
            p.handVelocity = (p.handVelocity - rate * travel) * decay;
            p.kick = Count(p.kick, dt * rate / 5f);
            if (p.recoilPitch < .0005f && Mathf.Abs(p.handVelocity) < .01f)
                p.handRecovery = p.handVelocity = p.recoilPitch = p.kick = 0;
        }

        public static int SelectedGun(CrewState p) => Array.IndexOf(Guns, p.holding);

        public static bool OnRack(WorldState w, string item)
        {
            foreach (var p in w.players)
                if (p.holding == item || Array.IndexOf(p.slots, item) >= 0) return false;
            return true;
        }

        public static bool Available(WorldState w, string key)
        {
            int g = Array.IndexOf(GunKeys, key);
            if (g >= 0) key = Guns[g];
            int n = Array.IndexOf(Targets, key);
            if (n >= 5 && n <= 8) return w.tank.rack[n - 5] != "";
            int m = Array.IndexOf(Services, key);
            if (m > 0) return Cond(w.tank, m - 1) < 1;
            return OnRack(w, key);
        }

        static void Cancel(CrewState p)
        {
            DropTrigger(p);
            p.work = p.focus = "";
            p.progress = p.period = p.reload = p.melee = p.emoteTime = 0;
            p.emote = 0;
            p.aiming = p.running = false;
        }

        static void StartWork(CrewState p, string work, string key, float seconds)
        {
            Cancel(p);
            p.velocity = Vector3.zero;
            p.work = work;
            p.focus = key;
            p.period = seconds;
        }

        static void Select(WorldState w, CrewState p, int index)
        {
            Cancel(p);
            if (p.holding != "" && p.selected == -1)
            {
                if (p.slots[index] != "") { Tell(p, "选择空格收纳"); return; }
                p.slots[index] = p.holding;
                p.holding = "";
                return;
            }
            p.selected = index == p.selected || p.slots[index] == "" ? -1 : index;
            p.holding = p.selected >= 0 ? p.slots[p.selected] : "";
            int g = SelectedGun(p);
            if (p.outside && g >= 0 && p.ammo[g] == 0) Reload(w, p, g);
        }

        static void Release(CrewState p)
        {
            DropTrigger(p);
            if (p.selected >= 0) p.slots[p.selected] = "";
            p.selected = -1;
            p.holding = "";
        }

        static void GunRack(WorldState w, CrewState p, int index)
        {
            if (index < 0)
            {
                for (int i = 0; i < Guns.Length; i++)
                    if (OnRack(w, Guns[i])) { index = i; break; }
            }
            if (index < 0) { Tell(p, "暂无空闲枪械"); return; }
            int existing = Array.IndexOf(p.slots, Guns[index]);
            if (existing >= 0)
            {
                if (p.selected == existing) Release(p);
                else p.slots[existing] = "";
                w.tank.magazines[index] = p.ammo[index];
                return;
            }
            if (!OnRack(w, Guns[index])) { Tell(p, "队友已取走"); return; }
            int empty = Array.IndexOf(p.slots, "");
            if (empty < 0) { Tell(p, "四格已满"); return; }
            p.slots[empty] = Guns[index];
            p.ammo[index] = w.tank.magazines[index];
        }

        static void Interact(WorldState w, int id, CrewState p, string key)
        {
            if (FootClearance(w,p) > .01f) return;
            TankState t = w.tank;
            int n = Array.IndexOf(Targets, key);
            if (key == "hatch" || key == "enter")
            {
                if (Mathf.Abs(t.speed) >= .01f || Busy(w, "climb")) { Tell(p, "请先停稳并等待舱口空闲"); return; }
                if (!p.outside && p.holding != "") { Tell(p, "按数字键收好物品再攀爬"); return; }
                if (!t.hatch && !p.outside) { t.hatch = true; Tell(p, "舱盖已开启 · 再次操作爬出"); return; }
                t.hatch = true;
                Vector3 dest = ToWorld(t, Cap(t));
                if (!p.outside)
                {
                    float side = Cap(t).x < 0 ? -1 : 1;
                    dest = t.position + Rotate(new Vector3(2.83f * side, 0, -.94f), t.yaw);
                    if (Battlefield.OutsideMap(w,dest) || Battlefield.Blocked(w, dest, .24f))
                    {
                        dest = t.position + Rotate(new Vector3(-2.83f * side, 0, -.94f), t.yaw);
                        if (Battlefield.OutsideMap(w,dest) || Battlefield.Blocked(w, dest, .24f))
                        { Tell(p, "两侧落脚点被挡住"); return; }
                    }
                    dest.y = MapLibrary.Ground(w, dest);
                }
                p.selected = -1; p.holding = "";
                p.climbingBack = p.outside;
                p.origin = Feet(w, id);
                p.destination = dest;
                StartWork(p, "climb", key, 2f);
                return;
            }
            if (p.outside)
            {
                if (p.holding != "wrench" || Mathf.Abs(t.speed) >= .01f) { Tell(p, "停车并手持扳手"); return; }
                if (Available(w, key)) StartWork(p, "repair", key, 3f);
                return;
            }
            if (n >= 0 && n <= 3) { Sit(w, p, n + 1); return; }
            if (n >= 5 && n <= 8)
            {
                int slot = n - 5;
                if (p.holding == "")
                {
                    p.holding = t.rack[slot];
                    t.rack[slot] = "";
                }
                else if (t.rack[slot] == "" && (p.holding == "AP" || p.holding == "HE"))
                {
                    t.rack[slot] = p.holding;
                    Release(p);
                }
                return;
            }
            if (key == "breech")
            {
                if (Busy(w, "load")) { Tell(p, "炮尾正在操作"); return; }
                if (t.loaded != "" && p.holding == "")
                {
                    p.holding = t.loaded;
                    t.loaded = "";
                }
                else if (t.loaded == "" && (p.holding == "AP" || p.holding == "HE"))
                    StartWork(p, "load", key, 1.12f);
                else Tell(p, t.loaded == "" ? "先从左侧取炮弹" : "炮膛已有弹");
                return;
            }
            if (key == "wrench" || key == "canA" || key == "canB")
            {
                if (p.holding == key) Release(p);
                else if (p.holding == "" && OnRack(w, key)) p.holding = key;
                else Tell(p, "检查手中物品和物品栏");
                return;
            }
            if (key == "filler")
            {
                if (p.holding != "canA" && p.holding != "canB") { Tell(p, "请先取油桶"); return; }
                float litres = Mathf.Min(100 - t.fuel, t.cans[p.holding == "canA" ? 0 : 1]);
                if (Mathf.Abs(t.speed) >= .01f || litres <= 0 || Busy(w, "refuel")) { Tell(p, "检查停车状态和油量"); return; }
                t.engine = false;
                StartWork(p, "refuel", key, .32f + litres * .15f);
                return;
            }
            if (key == "armory" || Array.IndexOf(GunKeys, key) >= 0) GunRack(w, p, Array.IndexOf(GunKeys, key));
            if (key == "mag") { p.reserve[0] = p.reserve[3] = 14; p.reserve[1] = 90; p.reserve[2] = 20; Tell(p, "备弹已补充"); }
            if (key == "supply" && !Busy(w, "refill")) StartWork(p, "refill", key, 1.2f);
            if (key == "belt" && t.belt < 100 && t.mgReload == 0) { t.beltOwner = -1; t.mgReload = 1.4f; }
        }

        static void AdvanceWork(WorldState w, int id, CrewState p, InputFrame f, float dt)
        {
            TankState t = w.tank;
            int part = Array.IndexOf(Services, p.focus) - 1;
            bool abort = f.x != 0 || f.z != 0 || f.jump || f.melee || f.slot != 0 || f.leave;
            if (p.work == "repair")
                abort |= part < 0 || !f.fire || f.target != p.focus || p.holding != "wrench" ||
                         Mathf.Abs(t.speed) >= .01f || !Near(w, id, p.focus) || !Available(w, p.focus);
            if (p.work == "refuel" || p.work == "load") abort |= !f.fire;
            if (abort && p.work != "climb") { Cancel(p); return; }
            float elapsed = p.progress * p.period;
            if (p.work == "refuel")
            {
                int c = p.holding == "canA" ? 0 : 1;
                float pour = Mathf.Max(0, elapsed + dt - Mathf.Max(.32f, elapsed)) / .15f;
                float moved = Mathf.Min(Mathf.Min(pour, t.cans[c]), 100 - t.fuel);
                t.cans[c] -= moved;
                t.fuel += moved;
            }
            p.progress = Mathf.Min(1, (elapsed + dt) / p.period);
            if (p.progress < .99999f) return;
            switch (p.work)
            {
                case "climb":
                    p.outside = !p.climbingBack;
                    if (p.outside && BellfoundryLocks.Frontline(w)) p.enemyHitAllowedAt = w.time + 4;
                    p.position = p.outside ? p.destination : Cap(t);
                    p.yaw = p.outside ? t.yaw + 15f : t.turret;
                    p.eye = p.outside ? 1.59f : 1.36f;
                    p.pitch = -5f;
                    p.vertical = 0;
                    p.crouched = false;
                    break;
                case "repair":
                    t.parts[part] = MaxHP(t, part);
                    Hull(t);
                    Tell(p, "检修完成");
                    break;
                case "load":
                    if (t.loaded == "") { t.loaded = p.holding; Release(p); }
                    break;
                case "bandage": p.hp = Mathf.Min(100, p.hp + 50); break;
                case "refill":
                    for (int n = 0; n < 4; n++) if (t.rack[n] == "") t.rack[n] = n % 2 == 0 ? "AP" : "HE";
                    if (OnRack(w, "canA")) t.cans[0] = 20;
                    if (OnRack(w, "canB")) t.cans[1] = 20;
                    Tell(p, "弹架和归位的油桶已补给");
                    break;
            }
            Cancel(p);
        }

        static void Reload(WorldState w, CrewState p, int g)
        {
            if (p.reload == 0 && p.ammo[g] < Capacity[g] && (w.mode == 3 || p.reserve[g] > 0))
            {
                p.aiming = false;
                p.reload = ReloadTime[g];
            }
        }

        static void Weapon(WorldState w, int id, CrewState p, InputFrame f, float dt)
        {
            if (f.melee && p.melee == 0 && (p.holding == "" || p.holding == "wrench" || SelectedGun(p) >= 0))
            {
                Cancel(p);
                p.melee = .56f;
            }
            if (p.melee > 0)
            {
                float old = p.melee;
                p.melee = Count(old, dt);
                if (old > .36f && p.melee <= .36f)
                    Battlefield.Shoot(w, id, "knife", Eye(w, id) - Vector3.up * .4f, Aim(w, id));
                return;
            }
            int g = SelectedGun(p);
            if (g < 0) return;
            bool aimTap = f.aim && !p.previousAim;
            bool blocked = p.running || f.jump;
            if (blocked || aimTap || (f.click && p.ammo[g] > 0)) p.reload = 0;
            p.aiming = f.aim && !blocked && p.reload == 0;
            if (blocked || f.reload || p.queuedGun != g) DropTrigger(p);
            if (blocked) return;
            // Capture at most one rising edge near readiness. A held SMG
            // trigger is still sampled normally, never queued on release.
            float wait = Mathf.Max(p.delays[g], p.reload);
            if (f.click && !f.reload && wait > 0 && wait <= BufferWindow)
            {
                p.queuedGun = g;
                p.fireBuffer = BufferWindow + dt;
            }
            if (p.reload > 0)
            {
                p.reload = Count(p.reload, dt);
                if (p.reload > 0) return;
                int n = Capacity[g] - p.ammo[g];
                if (w.mode != 3)
                {
                    n = Mathf.Min(n, p.reserve[g]);
                    p.reserve[g] -= n;
                    if (g == 0 || g == 3) p.reserve[3 - g] = p.reserve[g];
                }
                p.ammo[g] += n;
            }
            if (f.reload) { Reload(w, p, g); return; }
            if (!f.click && !(g == 1 && f.fire) && !(p.queuedGun == g && p.fireBuffer > 0)) return;
            if (p.ammo[g] == 0) { if (f.click) Reload(w, p, g); return; }
            if (p.delays[g] > 0) return;
            DropTrigger(p);
            Vector3 dir = Aim(w, id);
            p.ammo[g]--;
            p.delays[g] = Interval[g];
            p.shotCount++;
            Recoil(p, g);
            if (p.ammo[g] == 0) Reload(w, p, g);
            Battlefield.Shoot(w, id, Guns[g], Eye(w, id), dir);
        }
    }
}
