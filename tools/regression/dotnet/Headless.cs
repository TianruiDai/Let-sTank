// Test harness only. Unity never imports this directory. These small adapters
// let us run production simulation ticks and the actual datagram protocol on
// .NET. Unity EditMode tests remain the authority for engine maths and JSON.
using System;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using System.Reflection;
using N = System.Numerics;

namespace UnityEngine
{
    public static class JsonUtility
    {
        static readonly JsonSerializerOptions Options = new JsonSerializerOptions
        {
            IncludeFields = true,
            TypeInfoResolver = new DefaultJsonTypeInfoResolver
            {
                Modifiers = { info =>
                {
                    // Ignore e.g. Vector3.normalized, which returns another Vector3.
                    if (info.Kind != JsonTypeInfoKind.Object) return;
                    for (int i = info.Properties.Count - 1; i >= 0; --i)
                        if (info.Properties[i].AttributeProvider is not FieldInfo field ||
                            field.IsDefined(typeof(NonSerializedAttribute), false))
                            info.Properties.RemoveAt(i);
                }}
            }
        };
        public static string ToJson<T>(T data) => JsonSerializer.Serialize(data, Options);
        public static T FromJson<T>(string text) => JsonSerializer.Deserialize<T>(text, Options);
    }

    public static class Mathf
    {
        public const float Deg2Rad = MathF.PI / 180f;
        public const float Rad2Deg = 180f / MathF.PI;
        public static float Abs(float x) => MathF.Abs(x);
        public static float Sign(float x) => x >= 0 ? 1f : -1f;
        public static float Sin(float x) => MathF.Sin(x);
        public static float Cos(float x) => MathF.Cos(x);
        public static float Sqrt(float x) => MathF.Sqrt(x);
        public static float Pow(float x, float y) => MathF.Pow(x, y);
        public static float Exp(float x) => MathF.Exp(x);
        public static float Atan2(float y, float x) => MathF.Atan2(y, x);
        public static float Min(float x, float y) => MathF.Min(x, y);
        public static float Max(float x, float y) => MathF.Max(x, y);
        public static int Min(int x, int y) => Math.Min(x, y);
        public static int Max(int x, int y) => Math.Max(x, y);
        public static int Clamp(int x, int min, int max) => Math.Clamp(x, min, max);
        public static float Clamp(float x, float min, float max) => Math.Clamp(x, min, max);
        public static float Clamp01(float x) => Math.Clamp(x, 0, 1);
        public static int FloorToInt(float x) => (int)MathF.Floor(x);
        public static int RoundToInt(float x) => (int)MathF.Round(x);
        public static float Repeat(float x, float period) => Clamp(x - MathF.Floor(x / period) * period, 0, period);
        public static float SmoothStep(float a, float b, float t)
        {
            t = Clamp01(t);
            t = t * t * (3 - 2 * t);
            return b * t + a * (1 - t);
        }
        public static float DeltaAngle(float value, float target)
        {
            var delta = Repeat(target - value, 360);
            return delta > 180 ? delta - 360 : delta;
        }
        public static float MoveTowards(float value, float target, float step) =>
            Abs(target - value) <= step ? target : value + Sign(target - value) * step;
        public static float MoveTowardsAngle(float value, float target, float step)
        {
            float delta = DeltaAngle(value, target);
            return Abs(delta) < step ? target : MoveTowards(value, value + delta, step);
        }
    }

    public readonly struct Ray
    {
        public readonly Vector3 origin, direction;
        public Ray(Vector3 start, Vector3 dir) { origin = start; direction = dir.normalized; }
    }

    public struct Vector3
    {
        public float x, y, z;
        public Vector3(float x, float y, float z) => (this.x, this.y, this.z) = (x, y, z);
        public static Vector3 zero => default;
        public static Vector3 forward => new(0, 0, 1);
        public static Vector3 right => new(1, 0, 0);
        public static Vector3 up => new(0, 1, 0);
        public float sqrMagnitude => x * x + y * y + z * z;
        public float magnitude => MathF.Sqrt(sqrMagnitude);
        public Vector3 normalized => magnitude > .00001f ? this / magnitude : zero;
        public static bool operator ==(Vector3 a, Vector3 b) => (a - b).sqrMagnitude < 1e-10f;
        public static bool operator !=(Vector3 a, Vector3 b) => !(a == b);
        public override bool Equals(object obj) => obj is Vector3 v && x == v.x && y == v.y && z == v.z;
        public override int GetHashCode() => HashCode.Combine(x, y, z);
        public static Vector3 operator +(Vector3 a, Vector3 b) => new(a.x + b.x, a.y + b.y, a.z + b.z);
        public static Vector3 operator -(Vector3 a, Vector3 b) => new(a.x - b.x, a.y - b.y, a.z - b.z);
        public static Vector3 operator -(Vector3 v) => new(-v.x, -v.y, -v.z);
        public static Vector3 operator *(Vector3 a, float s) => new(a.x * s, a.y * s, a.z * s);
        public static Vector3 operator *(float s, Vector3 a) => a * s;
        public static Vector3 operator /(Vector3 a, float s) => new(a.x / s, a.y / s, a.z / s);
        public static Vector3 ClampMagnitude(Vector3 a, float max) =>
            a.sqrMagnitude > max * max ? a / a.magnitude * max : a;
        public static float Distance(Vector3 a, Vector3 b) => (b - a).magnitude;
        public static Vector3 Lerp(Vector3 a, Vector3 b, float t) => a + (b - a) * Mathf.Clamp01(t);
        public static Vector3 MoveTowards(Vector3 a, Vector3 b, float step)
        {
            var d = b - a;
            return d.sqrMagnitude == 0 || d.magnitude <= step ? b : a + d / d.magnitude * step;
        }
    }

    public readonly struct Quaternion
    {
        readonly N.Quaternion rotation;
        Quaternion(N.Quaternion rotation) => this.rotation = rotation;
        public static Quaternion Inverse(Quaternion q) => new(N.Quaternion.Inverse(q.rotation));
        // Euler in Unity applies Z, then X, then Y. CreateFromYawPitchRoll
        // composes those same rotations (Y * X * Z) in radians.
        public static Quaternion Euler(float x, float y, float z) => new(
            N.Quaternion.CreateFromYawPitchRoll(y * Mathf.Deg2Rad, x * Mathf.Deg2Rad, z * Mathf.Deg2Rad));
        public static Vector3 operator *(Quaternion q, Vector3 v)
        {
            var p = N.Vector3.Transform(new N.Vector3(v.x, v.y, v.z), q.rotation);
            return new(p.X, p.Y, p.Z);
        }
    }
}
