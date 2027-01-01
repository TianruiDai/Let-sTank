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
        public static readonly string[] Packs = {"sherman","cabin","crew","hands","guns","opposition","oasis","items"};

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
            // A clean clone only needs the editor, the package registry and the shared packs.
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
            if (Array.IndexOf(Environment.GetCommandLineArgs(),"-ltRequireRelay")>=0 &&
                (!Guid.TryParse(Application.cloudProjectId,out var project) || project==Guid.Empty))
            {
                Debug.LogError("LT_CLOUD_NOT_LINKED");
                throw new BuildFailedException("Link the Unity Cloud project before using -TestRelay.");
            }
            Debug.Log("LT_PROJECT_READY " + Application.unityVersion);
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
            const BuildTarget target=BuildTarget.StandaloneWindows64;
            if (!BuildPipeline.IsBuildTargetSupported(BuildTargetGroup.Standalone, target))
                throw new BuildFailedException("Install Windows Build Support for " + Application.unityVersion);
            Check();
            // Do not let an earlier EXE satisfy a failed automatic build.
            string destination = "Builds/Windows";
            string[] args = Environment.GetCommandLineArgs();
            int index = Array.IndexOf(args,"-ltBuildId");
            if (index >= 0)
            {
                if (index+1>=args.Length || !Guid.TryParseExact(args[index+1],"N",out var id))
                    throw new BuildFailedException("Invalid Windows run identifier");
                destination = "Builds/Runs/"+id.ToString("N")+"/Windows";
                if (Directory.Exists(destination)) throw new BuildFailedException("Use a fresh build identifier");
            }
            Directory.CreateDirectory(destination);
            var result = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes = new [] { Scene }, locationPathName = destination+"/LetsTank.exe",
                target = target, options = BuildOptions.StrictMode
            });
            if (result.summary.result != BuildResult.Succeeded || result.summary.totalErrors != 0)
                throw new BuildFailedException("Win64 build: " + result.summary.result + ", errors " + result.summary.totalErrors);
            Debug.Log("LT_WIN64_BUILT " + result.summary.totalSize + " bytes at " + destination);
        }
    }
}
