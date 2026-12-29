using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LetsTank.Editor
{
    [InitializeOnLoad]
    public sealed class ProjectSetup : IPreprocessBuildWithReport
    {
        public const string Scene = "Assets/LetsTank/Scenes/Hangar.unity";
        const string Settings = "Assets/LetsTank/Settings/";
        public static readonly string[] Packs = {"sherman","cabin","crew","hands","guns","opposition","oasis"};

        static ProjectSetup() { EditorApplication.delayCall += Prepare; }

        static void Prepare()
        {
            if (EditorApplication.isCompiling || EditorApplication.isUpdating)
            {
                EditorApplication.delayCall += Prepare;
                return;
            }
            if (EditorApplication.isPlayingOrWillChangePlaymode || AssetDatabase.IsAssetImportWorkerProcess()) return;
            Setup();
        }

        [MenuItem("Lets Tank/Prepare project")]
        public static void Setup()
        {
            // A clean clone only needs the editor, the package registry and the seven shared packs.
            var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(Settings + "Desert.asset");
            if (pipeline == null)
            {
                if (!AssetDatabase.IsValidFolder("Assets/LetsTank/Settings"))
                    AssetDatabase.CreateFolder("Assets/LetsTank","Settings");
                var renderer = AssetDatabase.LoadAssetAtPath<UniversalRendererData>(Settings+"Forward.asset");
                if (renderer == null)
                {
                    renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
                    AssetDatabase.CreateAsset(renderer, Settings+"Forward.asset");
                    ResourceReloader.ReloadAllNullIn(renderer,"Packages/com.unity.render-pipelines.universal");
                    EditorUtility.SetDirty(renderer);
                }
                pipeline = UniversalRenderPipelineAsset.Create(renderer);
                pipeline.shadowDistance = 75f;
                pipeline.msaaSampleCount = 2;
                AssetDatabase.CreateAsset(pipeline, Settings+"Desert.asset");
                AssetDatabase.SaveAssets();
            }
            if (GraphicsSettings.defaultRenderPipeline != pipeline) GraphicsSettings.defaultRenderPipeline = pipeline;
            if (QualitySettings.renderPipeline != null && QualitySettings.renderPipeline != pipeline)
                QualitySettings.renderPipeline = pipeline;
            StockArtImporter.Ensure();
            const string surface="Assets/LetsTank/Generated/Resources/TankSurface.mat";
            if (!AssetDatabase.LoadAssetAtPath<Material>(surface))
                AssetDatabase.CreateAsset(new Material(Shader.Find("Universal Render Pipeline/Lit")),surface);
        }

        [MenuItem("Lets Tank/Open Hangar")]
        public static void Open()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Setup();
            EditorSceneManager.OpenScene(Scene);
        }

        [MenuItem("Lets Tank/Check stock assets")]
        public static void Check()
        {
            Setup();
            foreach (var pack in Packs)
            {
                var obj = Resources.Load<GameObject>("Stock/"+pack);
                if (obj == null || obj.GetComponentInChildren<Renderer>(true) == null)
                    throw new BuildFailedException("Incomplete stock prefab " + pack);
                foreach (var renderer in obj.GetComponentsInChildren<Renderer>(true))
                    if (renderer.sharedMaterial == null || renderer.sharedMaterial.shader == null)
                        throw new BuildFailedException(pack + " is missing a material");
            }
            TeamAssets.CheckDependencies();
            Debug.Log("Lets Tank: seven stock packs present.");
        }

        public int callbackOrder => 0;
        public void OnPreprocessBuild(BuildReport report)
        {
            if (Directory.Exists("Assets/LocalOnly"))
                throw new BuildFailedException("Move the private test assets out of Assets/LocalOnly before a shared build.");
            Check();
        }

        [MenuItem("Lets Tank/Build Windows x64")]
        public static void BuildWindows()
        {
            Check();
            Directory.CreateDirectory("Builds/Windows");
            var result = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes = new [] { Scene }, locationPathName = "Builds/Windows/LetsTank.exe",
                target = BuildTarget.StandaloneWindows64, options = BuildOptions.None
            });
            if (result.summary.result != BuildResult.Succeeded)
                throw new BuildFailedException(result.summary.result.ToString());
        }
    }
}
