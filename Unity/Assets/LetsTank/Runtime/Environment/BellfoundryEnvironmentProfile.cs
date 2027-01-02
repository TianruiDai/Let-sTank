using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank
{
    // Night environment description for Bellfoundry Street. M0 keeps the data in
    // a plain profile so the runtime switch can be restored pixel-identically.
    public sealed class BellfoundryEnvironmentProfile : ScriptableObject
    {
        public UniversalRenderPipelineAsset pipeline;
        public VolumeProfile volumeProfile;
        public Material skybox;
        public float fogDensity = .009f;
        public float sunIntensity = 1.15f;
        public Color sunColor = new Color(.52f, .68f, .95f);
        public Vector3 sunEuler = new Vector3(38f, -52f, 0f);
        public Color ambientSky = new Color(.13f, .19f, .32f);
        public Color ambientEquator = new Color(.09f, .13f, .22f);
        public Color ambientGround = new Color(.045f, .06f, .10f);
        public Color cameraBackground = new Color(.03f, .05f, .09f);
        public Color fogColor = new Color(.11f, .16f, .24f);
        public bool enableReflectionProbe = true;
        public int probeResolution = 512;
    }
}
