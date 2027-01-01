// Procedural rainy-night sky for Bellfoundry Street: layered blue gradient,
// moon disc with halo, sparse stars and soft cloud bands. No textures required.
Shader "LetsTank/Bellfoundry/Night Sky"
{
    Properties
    {
        [HDR] _ZenithColor ("Zenith", Color) = (0.035, 0.06, 0.12, 1)
        [HDR] _HorizonColor ("Horizon", Color) = (0.14, 0.20, 0.29, 1)
        [HDR] _GroundColor ("Ground", Color) = (0.04, 0.055, 0.08, 1)
        [HDR] _MoonColor ("Moon", Color) = (0.78, 0.87, 1.0, 1)
        _MoonDirection ("Moon Direction", Vector) = (0.38, 0.46, 0.55, 0)
        _MoonSize ("Moon Size", Range(0.005, 0.2)) = 0.045
        _MoonHalo ("Moon Halo", Range(0, 4)) = 0.9
        _StarDensity ("Star Density", Range(0, 1)) = 0.4
        _StarBrightness ("Star Brightness", Range(0, 4)) = 1.1
        _CloudColor ("Cloud Color", Color) = (0.12, 0.17, 0.24, 1)
        _CloudScale ("Cloud Scale", Range(0.5, 8)) = 2.4
        _CloudCoverage ("Cloud Coverage", Range(0, 1)) = 0.52
        _Exposure ("Exposure", Range(0, 3)) = 1
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" "RenderPipeline"="UniversalPipeline" }
        Cull Off
        ZWrite Off

        Pass
        {
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _ZenithColor;
                half4 _HorizonColor;
                half4 _GroundColor;
                half4 _MoonColor;
                float4 _MoonDirection;
                half4 _CloudColor;
                half _MoonSize;
                half _MoonHalo;
                half _StarDensity;
                half _StarBrightness;
                half _CloudScale;
                half _CloudCoverage;
                half _Exposure;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 direction : TEXCOORD0;
            };

            Varyings Vert(Attributes input)
            {
                Varyings output;
                output.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                output.direction = input.positionOS.xyz;
                return output;
            }

            float Hash13(float3 p)
            {
                p = frac(p * 0.1031);
                p += dot(p, p.yzx + 33.33);
                return frac((p.x + p.y) * p.z);
            }

            float Hash12(float2 p)
            {
                float3 p3 = frac(float3(p.xyx) * 0.1031);
                p3 += dot(p3, p3.yzx + 33.33);
                return frac((p3.x + p3.y) * p3.z);
            }

            float ValueNoise(float3 p)
            {
                float3 i = floor(p);
                float3 f = frac(p);
                f = f * f * (3.0 - 2.0 * f);
                float n000 = Hash13(i);
                float n100 = Hash13(i + float3(1, 0, 0));
                float n010 = Hash13(i + float3(0, 1, 0));
                float n110 = Hash13(i + float3(1, 1, 0));
                float n001 = Hash13(i + float3(0, 0, 1));
                float n101 = Hash13(i + float3(1, 0, 1));
                float n011 = Hash13(i + float3(0, 1, 1));
                float n111 = Hash13(i + float3(1, 1, 1));
                float nx00 = lerp(n000, n100, f.x);
                float nx10 = lerp(n010, n110, f.x);
                float nx01 = lerp(n001, n101, f.x);
                float nx11 = lerp(n011, n111, f.x);
                return lerp(lerp(nx00, nx10, f.y), lerp(nx01, nx11, f.y), f.z);
            }

            float Fbm(float3 p)
            {
                float total = 0.0;
                float amplitude = 0.5;
                for (int octave = 0; octave < 4; octave++)
                {
                    total += ValueNoise(p) * amplitude;
                    p = p * 2.03 + float3(11.7, 3.1, 7.3);
                    amplitude *= 0.5;
                }
                return total;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                float3 dir = normalize(input.direction);
                float up = saturate(dir.y);
                float3 moonDir = normalize(_MoonDirection.xyz);
                float moonDot = dot(dir, moonDir);
                float moonDisc = smoothstep(1.0 - _MoonSize, 1.0 - _MoonSize * 0.55, moonDot);
                float moonHalo = pow(saturate(moonDot), 48.0);

                // Vertical gradient: cool horizon haze into deep midnight blue.
                float3 col = lerp(_HorizonColor.rgb, _ZenithColor.rgb, pow(up, 0.55));
                col = lerp(col, _GroundColor.rgb, saturate(-dir.y * 6.0));

                // Moon disc and soft atmospheric halo.
                col += _MoonColor.rgb * (moonDisc * 2.2 + moonHalo * _MoonHalo);

                // Sparse stars, kept away from the lower horizon and moon disc.
                if (dir.y > 0.04)
                {
                    float2 sky = dir.xz / (dir.y + 0.35) * 58.0;
                    float2 cell = floor(sky);
                    float2 offset = frac(sky) - 0.5;
                    float2 jitter = float2(Hash12(cell), Hash12(cell + 17.3)) - 0.5;
                    float rnd = Hash12(cell + 3.7);
                    float threshold = 1.0 - 0.035 * _StarDensity * 2.2;
                    float star = step(threshold, rnd) * smoothstep(0.24, 0.02, length(offset + jitter * 0.35));
                    col += star * _StarBrightness * smoothstep(0.04, 0.22, dir.y) * (1.0 - moonDisc);
                }

                // Drifting cloud bands, faintly lit by the moon.
                if (dir.y > -0.02)
                {
                    float3 cloudPos = float3(dir.x * 300.0, dir.z * 300.0, _Time.y * 1.5) * 0.01 * _CloudScale;
                    float cloud = Fbm(cloudPos);
                    float mask = smoothstep(1.0 - _CloudCoverage, 1.0, cloud) * smoothstep(-0.02, 0.22, dir.y);
                    float3 cloudTint = _CloudColor.rgb * (0.8 + moonHalo * 1.5 + moonDisc * 1.2);
                    col = lerp(col, cloudTint, saturate(mask * 0.6));
                }

                col *= _Exposure;
                return half4(col, 1.0);
            }
            ENDHLSL
        }
    }
    FallBack Off
}
