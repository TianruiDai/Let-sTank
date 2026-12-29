using System;
using System.IO;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace LetsTank.Editor
{
    // Generated assets have local GUIDs. A teammate needs the real meshes,
    // clips and materials, not a reference to another machine's import cache.
    public static class TeamAssets
    {
        public const string Overrides = "Assets/LetsTank/Resources/Overrides/";
        const string ArtRoot = "Assets/LetsTank/Art/";
        const string Cache = "Assets/LetsTank/Generated/";
        const string Stock = Cache + "Resources/Stock/";

        [MenuItem("Lets Tank/Show stock prefabs")]
        public static void Show()
        {
            ProjectSetup.Setup();
            Selection.activeObject=AssetDatabase.LoadAssetAtPath<GameObject>(Stock+"sherman.prefab");
            EditorGUIUtility.PingObject(Selection.activeObject);
        }

        [MenuItem("Lets Tank/Make editable copy of selected prefab")]
        public static void CopySelected()
        {
            string path=AssetDatabase.GetAssetPath(Selection.activeObject);
            if (!path.StartsWith(Stock,StringComparison.Ordinal) || !path.EndsWith(".prefab",StringComparison.Ordinal))
                throw new ArgumentException("Select a prefab from Lets Tank > Show stock prefabs.");
            var name=Path.GetFileNameWithoutExtension(path);
            string target=Overrides+name+".prefab";
            if (File.Exists(target))
            {
                Selection.activeObject=AssetDatabase.LoadAssetAtPath<GameObject>(target);
                EditorGUIUtility.PingObject(Selection.activeObject);
                return;
            }
            string folder=ArtRoot+name+"-Source";
            if (!AssetDatabase.IsValidFolder(folder)) AssetDatabase.CreateFolder(ArtRoot.TrimEnd('/'),name+"-Source");
            var copies=new Dictionary<Object,Object>();
            T Local<T>(T obj) where T:Object
            {
                if (!obj) return null;
                string original=AssetDatabase.GetAssetPath(obj);
                if (!original.StartsWith(Cache,StringComparison.Ordinal)) return obj;
                if (copies.TryGetValue(obj,out var saved)) return (T)saved;
                var dest=AssetDatabase.GenerateUniqueAssetPath(folder+"/"+Path.GetFileName(original));
                if (!AssetDatabase.CopyAsset(original,dest)) throw new IOException("Cannot copy "+original);
                var copy=AssetDatabase.LoadAssetAtPath<T>(dest);
                if (!copy) throw new IOException("Cannot read "+dest);
                copies.Add(obj,copy);
                return copy;
            }
            var root=PrefabUtility.LoadPrefabContents(path);
            try
            {
                foreach (var mf in root.GetComponentsInChildren<MeshFilter>(true))
                    mf.sharedMesh=Local(mf.sharedMesh);
                foreach (var sm in root.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                    sm.sharedMesh=Local(sm.sharedMesh);
                foreach (var renderer in root.GetComponentsInChildren<Renderer>(true))
                {
                    var mats=renderer.sharedMaterials;
                    for (int i=0;i<mats.Length;i++) mats[i]=Local(mats[i]);
                    renderer.sharedMaterials=mats;
                }
                foreach (var player in root.GetComponentsInChildren<Animation>(true))
                {
                    var clips=AnimationUtility.GetAnimationClips(player.gameObject);
                    var first=Local(player.clip);
                    for (int i=0;i<clips.Length;i++) clips[i]=Local(clips[i]);
                    AnimationUtility.SetAnimationClips(player,clips);
                    player.clip=first;
                }
                var prefab=PrefabUtility.SaveAsPrefabAsset(root,target);
                if (!prefab) throw new IOException("Cannot save "+target);
                CheckDependencies();
                Selection.activeObject=prefab;
                EditorGUIUtility.PingObject(prefab);
            }
            finally { PrefabUtility.UnloadPrefabContents(root); }
        }

        [MenuItem("Lets Tank/Validate shared assets")]
        public static void CheckDependencies()
        {
            var ids=AssetDatabase.FindAssets("t:Prefab",new[]{Overrides.TrimEnd('/')});
            foreach (var id in ids)
            {
                var path=AssetDatabase.GUIDToAssetPath(id);
                foreach (string dep in AssetDatabase.GetDependencies(path,true))
                    if (dep.StartsWith(Cache,StringComparison.Ordinal) || dep.StartsWith("Assets/LocalOnly/",StringComparison.Ordinal))
                        throw new InvalidDataException(path+" references a local-only asset: "+dep);
                var obj=AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (!obj || obj.GetComponentInChildren<Renderer>(true)==null)
                    throw new InvalidDataException("Missing model or renderer: "+path);
            }
            Debug.Log("Verified "+ids.Length+" shared prefabs.");
        }
    }
}
