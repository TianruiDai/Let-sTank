using UnityEngine;

namespace LetsTank
{
    // Cache short mono transients once. The mixer handles overlap and resampling.
    internal sealed class Foley
    {
        const int Rate = 22050;
        readonly AudioSource motor, events;
        readonly AudioClip cannon, burst, pistol, rifle, bolt, boots, impact, knife;
        readonly System.Random noise = new System.Random(702);
        readonly int[] shots = new int[4];
        int main, mg, hp, hull, seat;
        bool reloading, slashing, listening;
        float clock, stride, previousReload, previousBolt;
        string held, chamber;

        public Foley(GameObject root)
        {
            motor = root.AddComponent<AudioSource>();
            events = root.AddComponent<AudioSource>();
            events.playOnAwake = motor.playOnAwake = false;
            motor.loop = true;
            motor.volume = 0;
            motor.clip = Bake("Idle", 1, 0, 0);
            cannon = Bake("75 mm", 1.08f, 144, .28f);
            burst = Bake("Burst", .16f, 217, .81f);
            pistol = Bake("Sidearm", .27f, 255, .92f);
            rifle = Bake("Heavy", .54f, 189, .65f);
            bolt = Bake("Breech", .105f, 772, .92f);
            boots = Bake("Boot", .13f, 97, .26f);
            impact = Bake("Armor", .30f, 370, .38f);
            knife = Bake("Swipe", .21f, 0, .62f);
        }

        AudioClip Bake(string name, float length, float hz, float brightness)
        {
            float[] samples = new float[(int)(Rate * length)];
            float phase = 0, hiss = 0;
            for (int i = 0; i < samples.Length; i++)
            {
                float t = i / (float)Rate, u = t / length;
                if (brightness == 0)
                {
                    // Integer cycles in the one-second loop avoid a seam.
                    float a = 2 * Mathf.PI * t;
                    samples[i] = (.46f * Mathf.Sin(53*a) + .25f * Mathf.Sin(106*a) +
                        .14f * Mathf.Sin(161*a)) * (.71f + .28f * Mathf.Cos(17*a));
                    continue;
                }
                phase += hz * (2 * Mathf.PI / Rate) * (.23f + .77f * Mathf.Exp(-13*u));
                hiss += ((float)noise.NextDouble() * 2 - 1 - hiss) * brightness;
                float attack = Mathf.Min(1, t * (hz == 0 ? 16 : 650));
                float sample = hz == 0 ? hiss : .49f * Mathf.Sin(phase) + .73f * hiss;
                samples[i] = Mathf.Clamp(sample * attack * Mathf.Exp(-5*u), -1, 1);
            }
            var clip = AudioClip.Create(name, samples.Length, 1, Rate, false);
            clip.SetData(samples, 0);
            return clip;
        }

        void StreetFire(WorldState w, Vector3 ear)
        {
            // A snapshot can carry several shots. Keep the nearest of each kind
            // and play each timestamp once, including on a remote crew station.
            float shell = 0, small = 0, spark = 0;
            foreach (var fx in w.field.effects)
            {
                if (fx.born <= clock || fx.born > w.time) continue;
                float distance = Vector3.Distance(ear, fx.a);
                if (fx.kind == FieldFx.Cannon) shell = Mathf.Max(shell, .8f / (1 + distance * .055f));
                if (fx.kind == FieldFx.Muzzle) small = Mathf.Max(small, .42f / (1 + distance * .075f));
                if (fx.kind == FieldFx.Ricochet) spark = Mathf.Max(spark, .17f / (1 + distance * .18f));
            }
            const float period = FrontlineEffects.SalvoPeriod;
            if (Mathf.FloorToInt((w.time - .21f) / period) > Mathf.FloorToInt((clock - .21f) / period))
                shell = Mathf.Max(shell, .14f);
            if (shell > 0) events.PlayOneShot(cannon, shell);
            if (small > 0) events.PlayOneShot(burst, small);
            if (spark > 0) events.PlayOneShot(impact, spark);
        }

        public void Update(WorldState w, int local, bool audible)
        {
            var p = w.players[local];
            var tank = w.tank;
            float dt = Mathf.Clamp(w.time - clock, 0, .12f);
            bool play = audible && listening && clock <= w.time;
            if (play && BellfoundryLocks.Frontline(w)) StreetFire(w, p.outside ? p.position : tank.position);
            clock = w.time;
            if (!audible && listening) events.Stop();
            listening = audible;
            float range = p.outside ? 1 / (1 + .1f * Vector3.Distance(tank.position, p.position)) : 1;
            if (audible && tank.engine)
            {
                if (!motor.isPlaying) motor.Play();
                motor.pitch = .93f + .079f * Mathf.Abs(tank.speed);
                motor.volume = Mathf.MoveTowards(motor.volume, .24f * range, dt);
            }
            else if (motor.isPlaying) { motor.Stop(); motor.volume = 0; }

            int gun = Sim.SelectedGun(p);
            float exchange = gun >= 0 && p.reload > 0 ? 1 - p.reload / Sim.ReloadTime[gun] : 0;
            float action = gun == 2 ? Sim.ShotAge(p,gun) : 10;
            if (play && p.holding == held && p.seat == 0)
            {
                // Each cue belongs to a mechanical threshold, not a render frame.
                if (previousReload < .19f && exchange >= .19f) events.PlayOneShot(bolt,.12f);
                if (previousReload < .70f && exchange >= .70f) events.PlayOneShot(bolt,.28f);
                if (action < 1 && exchange == 0)
                {
                    if (previousBolt < .20f && action >= .20f) events.PlayOneShot(bolt,.15f);
                    if (previousBolt < .65f && action >= .65f) events.PlayOneShot(bolt,.24f);
                }
            }
            previousReload = exchange;
            previousBolt = action;
            bool reload = p.reload > 0 || p.work == "load" || (p.seat == 2 && tank.mgReload > 0);
            if (play)
            {
                if (tank.mainCount > main) events.PlayOneShot(cannon, .93f * range);
                if (tank.mgCount > mg) events.PlayOneShot(burst, .44f * range);
                if (hp > p.hp || hull > tank.hp) events.PlayOneShot(impact, .42f);
                if (p.melee > 0 && !slashing) events.PlayOneShot(knife, .49f);
                if (p.seat != seat || p.holding != held || reload != reloading ||
                    (tank.loaded != "" && chamber != tank.loaded)) events.PlayOneShot(bolt, .23f);
                if (p.seat == 0 && Sim.FootClearance(w,p) <= .01f && p.work != "climb")
                {
                    stride += dt * p.velocity.magnitude;
                    float step = CrewMotion.StepLength(p);
                    if (stride >= step)
                    {
                        events.PlayOneShot(boots, p.crouched ? .08f : p.running ? .23f : .17f);
                        stride %= step;
                    }
                }
            }
            else stride = 0;
            for (int i = 0; i < shots.Length; ++i)
            {
                var q = w.players[i];
                if (play && q.active && q.shotCount > shots[i])
                {
                    var clip = q.holding == "smg" ? burst : q.holding == "pistol" ? pistol : rifle;
                    float distance = Vector3.Distance(Sim.Feet(w, local), Sim.Feet(w, i));
                    events.PlayOneShot(clip, .55f / (1 + .21f * distance));
                }
                shots[i] = q.shotCount;
            }
            hp = p.hp; hull = tank.hp; seat = p.seat; main = tank.mainCount; mg = tank.mgCount;
            held = p.holding; chamber = tank.loaded; slashing = p.melee > 0; reloading = reload;
        }

        public void Dispose()
        {
            if (motor) { motor.Stop(); Object.Destroy(motor.clip); Object.Destroy(motor); }
            if (events) { events.Stop(); Object.Destroy(events); }
            foreach (var clip in new[] { cannon, burst, pistol, rifle, bolt, boots, impact, knife })
                Object.Destroy(clip);
        }
    }
}
