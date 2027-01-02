using System;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace LetsTank.Editor
{
    // Runs during model import, including a fresh checkout. Prefab variants
    // inherit these bindings, so no runtime mesh assembly or editor startup task.
    public sealed class BellfoundryModelImporter : AssetPostprocessor
    {
        public override uint GetVersion() => 1;

        void OnPostprocessModel(GameObject root)
        {
            if (!assetPath.StartsWith(BellfoundryArtSetup.ModelsDir + "Buildings/", StringComparison.Ordinal))
                return;

            foreach (var t in root.GetComponentsInChildren<Transform>(true))
                t.gameObject.layer = BellfoundryArtSetup.VisualLayer;

            // Unity may already have grouped the named LOD meshes on a child.
            // Keep exactly one group on the root and set the exact thresholds.
            var parts = root.GetComponentsInChildren<MeshRenderer>(true)
                .OrderBy(r => r.name, StringComparer.Ordinal).ToArray();
            if (parts.Length < 2 || parts.Length > 3)
            {
                Debug.LogError("Expected 2 or 3 Bellfoundry detail meshes in " + assetPath);
                return;
            }
            var levels = new LOD[parts.Length];
            var thresholds = parts.Length == 3 ? new[] { .21f, .077f, .008f } : new[] { .105f, .008f };
            for (int i = 0; i < parts.Length; i++)
            {
                if (!parts[i].name.EndsWith("_lod" + i, StringComparison.OrdinalIgnoreCase))
                {
                    Debug.LogError("Unexpected detail mesh " + parts[i].name);
                    return;
                }
                levels[i] = new LOD(thresholds[i], new Renderer[] { parts[i] });
            }
            foreach (var child in root.GetComponentsInChildren<LODGroup>(true))
                if (child.gameObject != root) UnityEngine.Object.DestroyImmediate(child);

            var group = root.GetComponent<LODGroup>() ?? root.AddComponent<LODGroup>();
            group.SetLODs(levels);
            group.RecalculateBounds();
        }
    }
}
