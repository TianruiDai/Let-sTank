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

    [Serializable]
    public sealed class FieldActor
    {
        public Vector3 position;
        public float yaw, turret, gait, pitch, roll;
        public int[] parts;
        public int health;
        [NonSerialized] internal float next, secondary, think, phase, stride;
        [NonSerialized] internal Vector3 goal;
        [NonSerialized] internal int burst, fired;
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
        public Vector3 a, b;
        public float born;
        public int kind; // 0 gold tracer, 1 incoming, 2 blast, 3 masonry, 4 paper hole
    }
}
