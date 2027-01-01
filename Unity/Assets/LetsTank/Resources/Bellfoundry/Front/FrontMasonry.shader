// Front FBX files carry linear paint on their vertices and a shared sRGB atlas.
Shader "LetsTank/Bellfoundry/Front Masonry"
{
    Properties
    {
        [MainTexture] _BaseMap ("Brick, timber and cinders", 2D) = "white" {}
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Cull Off
        Pass
        {
            Name "FrontForward"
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
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);
            struct Attributes
            {
                float3 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float2 uv : TEXCOORD0;
                half4 tint : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normalWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half3 tint : TEXCOORD3;
                half fog : TEXCOORD4;
                half3 firelight : TEXCOORD5;
            };
            Varyings Vert(Attributes input)
            {
                UNITY_SETUP_INSTANCE_ID(input);
                Varyings o;
                o.world = TransformObjectToWorld(input.positionOS);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normalWS = TransformObjectToWorldNormal(input.normalOS);
                o.uv = input.uv;
                o.tint = input.tint.rgb;
                #if defined(UNITY_COLORSPACE_GAMMA)
                    o.tint = LinearToSRGB(o.tint);
                #endif
                o.fog = ComputeFogFactor(o.positionCS.z);
                o.firelight = VertexLighting(o.world, o.normalWS);
                return o;
            }
            half4 Frag(Varyings input, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                half3 n = normalize(input.normalWS) * IS_FRONT_VFACE(face, 1.0h, -1.0h);
                half3 paint = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).rgb * input.tint;
                Light sun = GetMainLight(TransformWorldToShadowCoord(input.world));
                half3 light = max(SampleSH(n), half3(.21h, .22h, .23h)) + input.firelight;
                half diffuse = saturate(dot(n, sun.direction));
                half3 direct = sun.color * (sun.shadowAttenuation * sun.distanceAttenuation);
                light += direct * diffuse;
                #if defined(_ADDITIONAL_LIGHTS)
                    uint lights = GetAdditionalLightsCount();
                    for (uint i = 0u; i < lights; ++i)
                    {
                        Light lamp = GetAdditionalLight(i, input.world);
                        light += lamp.color * (saturate(dot(n, lamp.direction)) * lamp.distanceAttenuation);
                    }
                #endif
                // Rain gathers on broken horizontal ledges. Vertical soot stays matte.
                half3 view = GetWorldSpaceNormalizeViewDir(input.world);
                half wet = saturate(n.y);
                half shine = pow(saturate(dot(n, SafeNormalize(sun.direction + view))), 42.0h);
                half3 color = paint * light + direct * (shine * wet * diffuse * .075h);
                return half4(MixFog(color, input.fog), 1);
            }
            ENDHLSL
        }
        UsePass "LetsTank/Stock Paint/SHADOWCASTER"
        UsePass "LetsTank/Stock Paint/DEPTHONLY"
    }
}
