// The stock Blender exports paint surfaces in linear COLOR_0, without UVs.
// Keep skinned and rigid pieces on the same double-sided palette.
Shader "LetsTank/Stock Paint"
{
    Properties
    {
        [MainColor] _BaseColor ("Tint", Color) = (1, 1, 1, 1)
        [HideInInspector] _CabinClip ("Near cabin cutaway", Float) = 0
        _Smoothness ("Smoothness", Range(0,1)) = 0.28
        _Metallic ("Metallic", Range(0,1)) = 0.08
        _IndicatorLight ("Indicator emission", Range(0,3)) = 0
        [HideInInspector] _FieldKit ("Field material codes", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" "RenderPipeline"="UniversalPipeline" }
        Cull Off
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half4 _BaseColor;
            float _CabinClip;
            half _Smoothness;
            half _Metallic;
            half _IndicatorLight;
            half _FieldKit;
        CBUFFER_END
        struct Attributes
        {
            float3 positionOS : POSITION;
            half3 normalOS : NORMAL;
            half4 color : COLOR;
            float4 surface : TEXCOORD1;
            UNITY_VERTEX_INPUT_INSTANCE_ID
        };
        ENDHLSL

        Pass
        {
            Name "StockForward"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_instancing
            #pragma multi_compile_fog
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                half3 normalWS : TEXCOORD1;
                half4 tint : TEXCOORD2;
                half fog : TEXCOORD3;
                half3 localLights : TEXCOORD4;
                float4 kit : TEXCOORD5;
            };
            Varyings Vert(Attributes input)
            {
                UNITY_SETUP_INSTANCE_ID(input);
                Varyings output;
                output.positionWS = TransformObjectToWorld(input.positionOS);
                // Skinned leather keeps its undeformed coordinates in UV2.yzw.
                float3 rest = _FieldKit > 1.5h ? input.surface.yzw : input.positionOS;
                output.kit = float4(rest, input.surface.x);
                output.positionCS = TransformWorldToHClip(output.positionWS);
                output.normalWS = TransformObjectToWorldNormal(input.normalOS);
                // The baked Rainbird palette reserves saturated cyan, amber
                // and red for lamps. Classify linear colours before tint/gamma.
                half cool = step(0.94h, input.color.b) * step(0.55h, input.color.g);
                half warm = step(0.99h, input.color.r) * step(input.color.b, 0.20h);
                output.tint = half4(input.color.rgb * _BaseColor.rgb, max(cool, warm) * _IndicatorLight);
                #if defined(UNITY_COLORSPACE_GAMMA)
                    output.tint.rgb = LinearToSRGB(output.tint.rgb);
                #endif
                output.fog = ComputeFogFactor(output.positionCS.z);
                output.localLights = VertexLighting(output.positionWS, output.normalWS);
                return output;
            }
            half4 Frag(Varyings input, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                clip(LinearEyeDepth(input.positionCS.z, _ZBufferParams) - _CabinClip);
                half3 n = normalize(input.normalWS) * IS_FRONT_VFACE(face, 1.0h, -1.0h);
                half3 v = GetWorldSpaceNormalizeViewDir(input.positionWS);
                Light sun = GetMainLight(TransformWorldToShadowCoord(input.positionWS));
                half3 sky = max(SampleSH(n), half3(0.24h, 0.23h, 0.245h));
                half diffuse = saturate(dot(n, sun.direction));
                // A soft break in the midtones keeps the hand-painted material
                // readable in the turret while retaining a crisp desert silhouette.
                half band = lerp(diffuse, smoothstep(0.24h, 0.37h, diffuse), 0.27h);
                half3 direct = sun.color * (sun.shadowAttenuation * sun.distanceAttenuation);
                half3 extra = input.localLights;
                #if defined(_ADDITIONAL_LIGHTS)
                    uint count = GetAdditionalLightsCount();
                    for (uint i = 0u; i < count; ++i)
                    {
                        Light lamp = GetAdditionalLight(i, input.positionWS);
                        extra += lamp.color * (saturate(dot(n, lamp.direction)) * lamp.distanceAttenuation);
                    }
                #endif
                half3 paint = input.tint.rgb;
                half smoothness = _Smoothness, metal = _Metallic;
                half3 reflection = 0;
                if (_FieldKit > .5h)
                {
                    // Evaluate small fibres in bind space, fading before they alias.
                    float code = floor(input.kit.w + .5);
                    float3 p = input.kit.xyz;
                    float footprint = length(fwidth(p));
                    float detail = saturate(1 - footprint * 130);
                    float grain = sin(dot(p, float3(1130, -840, 467))) * sin(dot(p, float3(397, 829, 1173)));
                    if (code == 5) grain = sin(148 * p.y + 3 * sin(27 * p.x + 4 * p.z));
                    bool cloth = code < .5 || code == 7 || code == 9;
                    paint *= 1 + grain * detail * (cloth ? .15 : .065);
                    smoothness = cloth ? .11h : .36h;
                    metal = .03h;
                    half edge = pow(1.0h-saturate(dot(v,n)),3.0h);
                    if (code == 9)
                    {
                        // Irregular pigment on the waxed cover and matching roll.
                        // Two scales follow the cloth, never the world or camera.
                        float3 q = p * 74;
                        float3 dye = sin(q + 1.7 * sin(q.zxy * .61));
                        float pigment = dot(dye, float3(.43, .31, .26));
                        float fade = saturate(1 - footprint * 23);
                        paint *= 1 + fade * (.34 * smoothstep(.26,.36,pigment)
                                          - .52 * (1 - smoothstep(-.25,-.15,pigment)));
                        smoothness = .29h;
                    }
                    else if (code == 1 || code == 10)
                    {
                        // Oiled hide and hard, less absorbent knuckle inserts.
                        smoothness = (code == 10 ? .54h : .43h) + .095h * grain * detail;
                        reflection = sky * edge * .024h;
                    }
                    else if (code == 3) smoothness = .19h;
                    else if (code == 4)
                    {
                        half3 ray = reflect(-v,n);
                        smoothness = .86h;
                        reflection = half3(.44h,.55h,.59h) * (.28h * edge +
                            .08h * smoothstep(-.04h,.08h,ray.y) + .12h * pow(saturate(dot(ray,sun.direction)),24.0h));
                    }
                    else if (code == 8)
                    {
                        smoothness = .34h;
                        metal = .13h;
                        reflection = sky * edge * .042h;
                    }
                    else if (code == 2 || code == 6 || code == 11)
                    {
                        // Brass, blued receivers and polished working edges.
                        smoothness = code == 11 ? .72h : code == 2 ? .59h : .47h;
                        metal = code == 11 ? .67h : .47h;
                        reflection = sky * edge * (code == 11 ? .094h : .055h);
                    }
                }
                half3 lit = paint * (sky + direct * band + extra + input.tint.a) + reflection;
                half spec = pow(saturate(dot(n, SafeNormalize(sun.direction + v))), 24.0h + 52.0h * smoothness);
                lit += direct * spec * diffuse * (0.12h * smoothness + 0.4h * metal);
                return half4(MixFog(lit, input.fog), 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            ZWrite On
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex ShadowPosition
            #pragma fragment NoColour
            #pragma multi_compile_instancing
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
            float3 _LightDirection;
            float3 _LightPosition;
            float4 ShadowPosition(Attributes input) : SV_POSITION
            {
                UNITY_SETUP_INSTANCE_ID(input);
                float3 p = TransformObjectToWorld(input.positionOS);
                float3 n = TransformObjectToWorldNormal(input.normalOS);
                #if defined(_CASTING_PUNCTUAL_LIGHT_SHADOW)
                    float3 light = normalize(_LightPosition - p);
                #else
                    float3 light = _LightDirection;
                #endif
                float4 pos = TransformWorldToHClip(ApplyShadowBias(p, n, light));
                #if UNITY_REVERSED_Z
                    pos.z = min(pos.z, pos.w * UNITY_NEAR_CLIP_VALUE);
                #else
                    pos.z = max(pos.z, pos.w * UNITY_NEAR_CLIP_VALUE);
                #endif
                return pos;
            }
            half4 NoColour() : SV_Target { return 0; }
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode"="DepthOnly" }
            ColorMask R
            ZWrite On
            HLSLPROGRAM
            #pragma vertex DepthPosition
            #pragma fragment DepthFragment
            #pragma multi_compile_instancing
            float4 DepthPosition(Attributes input) : SV_POSITION
            {
                UNITY_SETUP_INSTANCE_ID(input);
                return TransformObjectToHClip(input.positionOS);
            }
            half DepthFragment(float4 positionCS : SV_POSITION) : SV_Target
            {
                clip(LinearEyeDepth(positionCS.z, _ZBufferParams) - _CabinClip);
                return positionCS.z;
            }
            ENDHLSL
        }
    }
    FallBack "Hidden/Universal Render Pipeline/FallbackError"
}
