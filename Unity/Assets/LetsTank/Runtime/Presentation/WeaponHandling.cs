using UnityEngine;

namespace LetsTank
{
    // Evaluate the mechanism from the same reload and shot timers used by the
    // host. Sampling a late snapshot never replays the entire animation.
    internal readonly struct WeaponHandling
    {
        public readonly float exchange, slide, lift, pull, handOff, seat;
        public readonly Vector3 magazine, support, trigger;

        static float Ramp(float t, float a, float b) =>
            Mathf.SmoothStep(0, 1, Mathf.InverseLerp(a, b, t));

        static float Window(float t, float a, float b, float c, float d) =>
            Ramp(t, a, b) - Ramp(t, c, d);

        public static float Inspect(float phase) => Window(phase,0,.19f,.81f,1);

        public WeaponHandling(CrewState p, int gun)
        {
            float t = p.reload > 0 ? Mathf.Clamp01(1 - p.reload / Sim.ReloadTime[gun]) : 0;
            float age = Sim.ShotAge(p, gun);
            bool scout = gun == 2, smg = gun == 1;
            exchange = Window(t,0,.2f,.78f,1);
            seat = Window(t,.65f,.70f,.71f,.78f);
            float open = Window(t,.17f,.36f,.55f,.71f);
            float stow = Window(t,.28f,.45f,.48f,.63f);
            float stroke = smg ? .043f : gun == 3 ? .041f : .034f;
            float cycle = Window(age,-.01f,.019f,.023f,smg ? .081f : .105f);
            // A pistol stays open on the last round until the new magazine seats.
            if (!smg && !scout && p.ammo[gun] == 0)
                cycle = Mathf.Max(cycle, 1 - Ramp(t,.76f,.82f));
            slide = stroke * cycle;
            lift = scout ? Mathf.Max(Window(age,.11f,.21f,.65f,.76f), Window(t,.06f,.14f,.8f,.89f)) : 0;
            pull = scout ? Mathf.Max(Window(age,.19f,.32f,.47f,.64f), Window(t,.12f,.21f,.7f,.83f)) : 0;
            magazine = new Vector3(-.075f*stow, -(smg ? .21f : .141f)*open-.055f*stow, -.023f*open);
            handOff = Window(t,.045f,.18f,.735f,.93f);
            var fore = smg || scout ? new Vector3(-.03f,-.052f,.254f) : new Vector3(-.059f,-.067f,.019f);
            var mag = smg ? new Vector3(-.032f,-.149f,.176f) : new Vector3(-.025f,-.115f,-.013f);
            support = Vector3.Lerp(fore, scout ? new Vector3(-.074f,.04f,.13f) : mag+magazine, handOff);
            float boltHand = scout ? Mathf.Max(Window(age,.075f,.18f,.71f,.89f),Window(t,.02f,.11f,.86f,.97f)) : 0;
            trigger = Vector3.Lerp(new Vector3(.008f,-.061f,-.012f),
                new Vector3(-.064f,.037f+.026f*lift,.042f-.091f*pull),boltHand);
        }
    }

    // Capture rest transforms once per instance. Missing parts (legacy
    // Thompson) and user overrides remain untouched.
    internal sealed class GunMechanism
    {
        readonly Transform magazine, slide, bolt;
        readonly Vector3 magBase, slideBase, boltBase;
        readonly Quaternion boltRotation;
        readonly int gun;
        // The frontline Thompson adds both this bolt and a reflex sight.
        public bool Reflex => gun==1 && bolt!=null;

        public GunMechanism(Transform root, int index)
        {
            gun=index;
            string prefix=root.name;
            magazine=Art.Find(root,prefix+"_magazine");
            slide=Art.Find(root,prefix+"_slide");
            bolt=Art.Find(root,prefix+"_bolt");
            if (magazine) magBase=magazine.localPosition;
            if (slide) slideBase=slide.localPosition;
            if (bolt) { boltBase=bolt.localPosition; boltRotation=bolt.localRotation; }
        }

        public void Apply(WeaponHandling pose)
        {
            if (magazine) magazine.localPosition=magBase+pose.magazine;
            if (slide) slide.localPosition=slideBase-Vector3.forward*pose.slide;
            if (bolt)
            {
                bolt.localPosition=boltBase-Vector3.forward*(gun==1 ? pose.slide : .091f*pose.pull);
                bolt.localRotation=boltRotation*Quaternion.Euler(0,0,-53*pose.lift);
            }
        }
    }
}
