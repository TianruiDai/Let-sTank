using UnityEngine;

namespace LetsTank
{
    public static partial class Sim
    {
        public const float Floor = .72f;
        public static readonly string[] Targets = {
            "drive", "mg", "scope", "radio", "hatch", "round0", "round1", "round2", "round3",
            "breech", "wrench", "canA", "canB", "filler", "armory", "belt", "supply", "mag"
        };
        public static readonly string[] GunKeys = {"gun0", "gun1", "gun2", "gun3"};
        public static readonly string[] Services = {"enter", "fix0", "fix1", "fix2", "fix3", "fix4", "fix5"};
        static readonly Vector3[] CabinPoints = {
            new Vector3(-.625f, .99f, 1.87f), new Vector3(.625f, 1.09f, 1.87f),
            new Vector3(.56f, 1.534f, .77f), new Vector3(0, 1.031f, -.972f),
            new Vector3(.46f, 2.02f, -.43f),
            new Vector3(-.95f, .55f, -.34f), new Vector3(-.95f, .55f, -.14f),
            new Vector3(-.95f, .55f, .06f), new Vector3(-.95f, .55f, .26f),
            new Vector3(0, 1.24f, -.09f), new Vector3(-.78f, .45f, -.56f),
            new Vector3(.165f, .70f, -1.007f), new Vector3(-.115f, .70f, -1.007f),
            new Vector3(.433f, .735f, -.984f), new Vector3(1.02f, 1.46f, -.19f),
            new Vector3(.73f, .56f, 1.73f), new Vector3(-.84f, .90f, -.16f),
            new Vector3(.96f, 1.28f, -.52f)
        };
        static readonly Vector3[] GunPoints = {
            new Vector3(1.05f, 1.256f, .123f), new Vector3(1.01f, 1.46f, -.19f),
            new Vector3(1.01f, 1.665f, -.19f), new Vector3(1.01f, 1.256f, -.17f)
        };
        static readonly Vector3[] ServicePoints = {
            new Vector3(1.56f, 1.54f, 0),
            new Vector3(-1.53f, .72f, 0), new Vector3(1.53f, .72f, 0),
            new Vector3(0, 1.19f, -2.85f), new Vector3(0, .87f, 2.96f),
            new Vector3(-.616f, 1.48f, 2.67f), new Vector3(.675f, 1.316f, 2.69f)
        };
        static Vector3 Rotate(Vector3 value, float yaw) => Quaternion.Euler(0, yaw, 0) * value;
        public static Vector3 ToWorld(TankState t, Vector3 cabin)
            => t.position + Vector3.up * Floor + Rotate(cabin, t.yaw);
        static readonly Vector3[] DefaultCabin=(Vector3[])CabinPoints.Clone();
        static readonly Vector3[] DefaultGuns=(Vector3[])GunPoints.Clone();
        public static void ResetAnchors()
        {
            DefaultCabin.CopyTo(CabinPoints,0);
            DefaultGuns.CopyTo(GunPoints,0);
        }
        public static void SetAnchor(string key,Vector3 local)
        {
            int k=System.Array.IndexOf(Targets,key);
            if (k>=0) CabinPoints[k]=local;
            k=System.Array.IndexOf(GunKeys,key);
            if (k>=0) GunPoints[k]=local;
        }
        public static Vector3 Marker(TankState t, string key)
        {
            int k = System.Array.IndexOf(Services, key);
            if (k >= 0) return t.position + Rotate(ServicePoints[k] * 1.15f, t.yaw);
            k = System.Array.IndexOf(GunKeys, key);
            if (k >= 0) return ToWorld(t, Rotate(GunPoints[k], t.turret));
            k = System.Array.IndexOf(Targets, key);
            if (k < 0) return t.position;
            Vector3 v = CabinPoints[k];
            return ToWorld(t, k < 2 || key == "belt" ? v : Rotate(v, t.turret));
        }

        static Vector3 Cap(TankState t) => Rotate(new Vector3(CabinPoints[4].x, 0, CabinPoints[4].z), t.turret);
        public static Vector3 Feet(WorldState w, int i)
        {
            var p = w.players[i];
            if (p.work != "climb") return p.outside ? p.position : ToWorld(w.tank, p.position);
            float phase = p.climbingBack ? 1 - p.progress : p.progress;
            Vector3 a = p.climbingBack ? p.destination : p.origin;
            Vector3 b = p.climbingBack ? p.origin : p.destination;
            Vector3 rim = Marker(w.tank, "hatch") + Vector3.up * .35f;
            Vector3 edge = new Vector3(b.x, rim.y, b.z);
            if (phase < .4f) return Vector3.Lerp(a, rim, Mathf.SmoothStep(0, 1, phase / .4f));
            if (phase < .7f) return Vector3.Lerp(rim, edge, Mathf.SmoothStep(0, 1, (phase - .4f) / .3f));
            return Vector3.Lerp(edge, b, Mathf.SmoothStep(0, 1, (phase - .7f) / .3f));
        }
        public static Vector3 Eye(WorldState w, int i)
            => Feet(w, i) + Vector3.up * w.players[i].eye;

        // Occupants use cabin-local metres. Outside, clearance is measured
        // from the terrain triangle under the crew member's feet.
        internal static float FootClearance(WorldState w, CrewState p) =>
            p.position.y - (p.outside ? MapLibrary.Ground(w, p.position) : 0);

        public static Vector3 Aim(WorldState w, int i)
        {
            var p = w.players[i];
            float yaw = p.yaw + (p.outside ? 0f : w.tank.yaw);
            float pitch = p.pitch + p.recoilPitch;
            if (p.seat == 3)
            {
                float moving = Mathf.Min(1, Mathf.Abs(w.tank.speed) * .1f);
                yaw += moving * .4f * Mathf.Sin(w.time * 5);
                pitch += moving * (.745f * Mathf.Sin(w.time * 7) + .23f * Mathf.Sin(w.time * 15));
            }
            return Quaternion.Euler(-pitch, yaw, 0) * Vector3.forward;
        }

        static float Planar(Vector3 p) => Mathf.Sqrt(p.x * p.x + p.z * p.z);
        static bool Low(Vector3 p) => p.z > .62f && Planar(p) >= .925f;

        // Port of v0.22's passage test. Mirror the Z coordinate at the old
        // model boundary. The front hull is fixed and the basket rotates.
        public static bool ClearPath(Vector3 v, float turret)
        {
            const float pad = -.0195652f;
            float d = Planar(v);
            bool cab = v.z > .62f + pad && v.z <= 1.755f - pad && Mathf.Abs(v.x) < .893f - pad;
            if (d > 1.05f - pad && !cab) return false;
            if (d > 1.42f + pad) return true;
            Vector3 q = Rotate(v, -turret);
            float x = q.x, z = -q.z, u = Mathf.Abs(x), a = Mathf.Abs(z);
            if (Mathf.Pow(u - 1.033f, 2) + Mathf.Pow(a - .44f, 2) < (.103f + pad) * (.103f + pad)) return false;
            if (x < -.79f + pad && x > -1.21f - pad && a < .49f + pad) return false;
            if (Mathf.Abs(.8f * (x + .86f) - .6f * (z - .62f) + .04f) < .15f + pad &&
                Mathf.Abs(.6f * (x + .86f) + .8f * (z - .62f)) < .25f + pad) return false;
            if (x > .2f - pad && x < 1 + pad && z < -.69f + pad && z > -1.12f - pad) return false;
            if (d >= 1.05f + pad) return true;
            if (x > .30f - pad && x < .44f + pad && Mathf.Abs(z - .11f) < .105f + pad) return false;
            if (u < .39f + pad && z < -.65f + pad) return false;
            if (u < .34f + pad && z < .31f + pad) return false;
            if (x > .25f - pad && z < -.405f + pad) return false;
            if (x < -.715f + pad && z > -.48f - pad && z < .48f + pad) return false;
            if (x < -.65f + pad && z >= .48f - pad) return false;
            return !(z > .92f - pad && u < .64f + pad);
        }

        public static bool Near(WorldState w, int i, string key)
        {
            if (string.IsNullOrEmpty(key) || i < 0 || i >= w.players.Length) return false;
            var p = w.players[i];
            var t = w.tank;
            if (!p.active || p.seat != 0 || p.hp <= 0 || p.work == "climb") return false;
            Vector3 point = Marker(t, key);
            if (!p.outside)
            {
                if (System.Array.IndexOf(Targets, key) < 0 && System.Array.IndexOf(GunKeys, key) < 0) return false;
                if (key == "hatch") return Planar(p.position - Cap(t)) <= .44f;
                if ((key == "drive" || key == "mg" || key == "belt") && !Low(p.position)) return false;
                return Vector3.Distance(Eye(w, i), point) <= 1.38f;
            }
            int k = System.Array.IndexOf(Services, key);
            if (k < 0 || w.mode == 3) return false;
            Vector3 local = Rotate(p.position - t.position, -t.yaw);
            if (k == 0) return Mathf.Abs(local.x) >= 1.7f && Mathf.Abs(local.x) < 3.68f && Mathf.Abs(local.z) < 1.96f;
            Vector3 diff = local - ServicePoints[k] * 1.15f;
            if (Planar(diff) > 1.16f) return false;
            return k == 1 ? diff.x < 0 : k == 2 ? diff.x > 0 : k == 3 ? diff.z < 0 : diff.z > 0;
        }

        static bool Pass(WorldState w, CrewState p, Vector3 pos)
        {
            if (!p.outside)
                return ClearPath(pos, w.tank.turret) && (!Low(pos) || (p.crouched && pos.y < .04f));
            var q = Rotate(pos - w.tank.position, -w.tank.yaw);
            if (Mathf.Abs(q.x) < 1.93f && Mathf.Abs(q.z) < 3.54f) return false;
            return !Battlefield.OutsideMap(w, pos) && !Battlefield.Blocked(w, pos, .23f);
        }

        static void Walk(WorldState w, CrewState p, InputFrame f, float dt)
        {
            bool low = !p.outside && Low(p.position);
            p.crouched = f.crouch || low;
            float speed = p.outside ? (p.crouched ? 1.72f : f.run ? 4.75f : 2.67f)
                                    : (p.crouched ? .84f : f.run ? 2.06f : 1.24f) / 1.15f;
            Vector3 wish = Rotate(Vector3.ClampMagnitude(new Vector3(f.x, 0, f.z), 1), p.yaw) * speed;
            p.velocity = Vector3.MoveTowards(p.velocity, wish, (wish.sqrMagnitude > 0 ? 24 : 42) * dt);
            Vector3 at = p.position;
            Vector3 next = at + Vector3.right * (p.velocity.x * dt);
            if (Pass(w, p, next)) at = next;
            else p.velocity.x = 0;
            next = at + Vector3.forward * (p.velocity.z * dt);
            if (Pass(w, p, next)) at = next;
            else
            {
                p.velocity.z = 0;
                if (!p.outside && Low(next) && !p.crouched) Tell(p, "前舱低矮 · 蹲下通过");
            }
            p.running = f.run && !p.crouched && Planar(at - p.position) > .0001f;
            float ground = p.outside ? MapLibrary.Ground(w, at) : 0;
            if (p.vertical == 0 && FootClearance(w, p) <= .001f)
            {
                at.y = ground;
                if (f.jump && !low) p.vertical = p.outside ? 4.25f : 3.22f;
            }
            at.y += p.vertical * dt - 8 * dt * dt;
            p.vertical -= 16 * dt;
            if (at.y <= ground) { at.y = ground; p.vertical = 0; }
            p.eye = Mathf.MoveTowards(p.eye, p.outside ? (p.crouched ? .96f : 1.59f)
                                                      : (p.crouched ? .79f : 1.36f), 5f * dt);
            if (!p.outside)
            {
                Vector3 q = Rotate(at, -w.tank.turret);
                float limit = Low(at) ? .92f : -q.z > .74f && q.x > .19f && q.x < .68f
                    ? 1.47f : 1.66f - .27f * Mathf.Clamp01((Planar(at) - .88f) / .14f);
                p.eye = Mathf.Min(limit, p.eye);
                if (at.y + p.eye > limit) { at.y = limit - p.eye; p.vertical = Mathf.Min(p.vertical, 0); }
            }
            p.position = at;
        }
    }
}
