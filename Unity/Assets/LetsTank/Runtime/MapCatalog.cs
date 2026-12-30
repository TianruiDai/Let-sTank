using System;
using UnityEngine;

namespace LetsTank
{
    // Loads authored map JSON files from Resources/Maps into MapLibrary once per
    // play session. The editor workbench writes the same folder, so a saved map
    // enters the hangar without extra wiring.
    public static class MapCatalog
    {
        public const string Folder = "Maps";
        static bool loaded;

        public static int Reload()
        {
            MapLibrary.Clear();
            int count = 0;
            foreach (var asset in Resources.LoadAll<TextAsset>(Folder))
            {
                try
                {
                    MapLibrary.Load(asset.text);
                    count++;
                }
                catch (Exception error)
                {
                    Debug.LogError("地图加载失败 " + asset.name + "：" + error.Message);
                }
            }
            loaded = true;
            return count;
        }

        public static void EnsureLoaded()
        {
            if (!loaded) Reload();
        }

        public static void Reset()
        {
            loaded = false;
        }
    }
}
