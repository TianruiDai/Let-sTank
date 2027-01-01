Shader "LetsTank/Bellfoundry/Drizzle"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent" }
        Pass
        {
            ZWrite Off Cull Off
            Blend SrcAlpha OneMinusSrcAlpha
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            struct In { float3 position : POSITION; half4 tint : COLOR; float2 uv : TEXCOORD0; };
            struct Out { float4 clipPos : SV_POSITION; half4 tint : COLOR; float2 uv : TEXCOORD0; };
            Out Vert(In v)
            {
                Out o;
                float3 world = TransformObjectToWorld(v.position);
                o.clipPos = TransformWorldToHClip(world);
                o.uv = v.uv;
                o.tint = v.tint;
                // Keep rain streaks out of the cabin and below street level.
                o.tint.a *= smoothstep(3.8,6.0,distance(world,GetCameraPositionWS())) * saturate(world.y * 4);
                return o;
            }
            half4 Frag(Out i) : SV_Target
            {
                half2 edge = 1 - abs(i.uv * 2 - 1);
                return half4(i.tint.rgb, i.tint.a * edge.x * edge.y);
            }
            ENDHLSL
        }
    }
}
