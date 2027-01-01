using System;
using System.IO;
using System.Text;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using System.Collections.Generic;

namespace LetsTank.Editor
{
    public sealed partial class MapWorkbench
    {
        readonly List<FileEntry> entries = new List<FileEntry>();
        // Keep the in-memory draft across script recompiles, even mid-edit with an
        // incomplete ID. Do not allow hot reload to invent null inline objects.
        [SerializeField] string draft = "", saved = "", sourceText = "", sourceId = "";
        [NonSerialized] MapDocument doc;
        readonly List<string> past = new List<string>(), future = new List<string>();
        bool grouped;

        internal MapDocument Current => doc;
        bool dirty => hasUnsavedChanges;

        internal void BeginDocument(MapDocument next, string id = "", string original = "")
        {
            doc = next;
            sourceId = id;
            sourceText = original;
            if (doc != null && doc.sites == null) doc.sites = Array.Empty<MapSite>();
            draft = doc == null ? "" : JsonUtility.ToJson(doc);
            saved = id.Length == 0 ? "" : draft;
            past.Clear();
            future.Clear();
            ResetSelection();
            UpdateDraft();
        }

        void UpdateDraft()
        {
            hasUnsavedChanges = draft != saved;
            saveChangesMessage = "是否保存当前地图的更改？";
            RepaintViews();
        }

        void MarkDirty()
        {
            doc.version = MapRules.Version;
            string next = JsonUtility.ToJson(doc);
            if (next == draft) return;
            if (!grouped)
            {
                if (past.Count == 64) past.RemoveAt(0);
                past.Add(draft);
            }
            grouped = dragging; // One history entry per brush stroke or object drag.
            draft = next;
            future.Clear();
            UpdateDraft();
        }

        internal void StepHistory(bool redo)
        {
            var from = redo ? future : past;
            var to = redo ? past : future;
            if (from.Count == 0) return;
            to.Add(draft);
            draft = from[from.Count - 1];
            from.RemoveAt(from.Count - 1);
            doc = JsonUtility.FromJson<MapDocument>(draft);
            ResetSelection();
            UpdateDraft();
            SetStatus(redo ? "已重做。" : "已撤销。", false);
        }

        public override void SaveChanges()
        {
            if (Save()) base.SaveChanges();
            else EditorUtility.DisplayDialog("地图未保存", status, "返回工作台");
        }

        bool MaySwitch()
        {
            if (!dirty) return true;
            int choice = EditorUtility.DisplayDialogComplex("尚未保存", "是否保存当前地图的更改？",
                "保存", "取消", "放弃更改");
            return choice == 2 || (choice == 0 && Save());
        }

        sealed class FileEntry
        {
            public string path, id, title;
            public bool valid;
        }

        void RefreshFiles()
        {
            entries.Clear();
            try
            {
                if (Directory.Exists(MapFolder))
                {
                    var paths = Directory.GetFiles(MapFolder, "*.json", SearchOption.TopDirectoryOnly);
                    Array.Sort(paths, StringComparer.Ordinal);
                    foreach (var path in paths)
                    {
                        var entry = new FileEntry {path = path, id = Path.GetFileNameWithoutExtension(path)};
                        try
                        {
                            var parsed = MapLibrary.Parse(File.ReadAllText(path));
                            if (parsed.id != entry.id) throw new FormatException("文件名需与地图 ID 相同");
                            entry.title = parsed.name + "  ·  " + parsed.id;
                            entry.valid = true;
                        }
                        catch (Exception error)
                        {
                            entry.title = entry.id + "  （读取失败：" + error.Message + "）";
                        }
                        entries.Add(entry);
                    }
                }
            }
            catch (Exception error)
            {
                SetStatus("读取地图目录失败：" + error.Message, true);
            }
            if (File.Exists(MapFolder + "/" + newId + ".json") || (doc != null && doc.id == newId) ||
                entries.Exists(item => item.id == newId))
                newId = SuggestId();
        }

        void OpenEntry(FileEntry entry)
        {
            try
            {
                if (!MaySwitch()) return;
                string original = File.ReadAllText(entry.path);
                var parsed = MapLibrary.Parse(original);
                if (parsed.id != entry.id) throw new FormatException("文件名需与地图 ID 相同");
                BeginDocument(parsed, entry.id, original);
                SetStatus("已打开 " + entry.path + "。", false);
            }
            catch (Exception error)
            {
                SetStatus("无法打开地图：" + error.Message, true);
            }
        }

        void Reload()
        {
            if (sourceId == "")
            {
                SetStatus("当前地图尚未保存，没有可重新载入的文件。", false);
                return;
            }
            RefreshFiles();
            var entry = entries.Find(item => item.id == sourceId);
            if (entry != null && entry.valid) OpenEntry(entry);
            else SetStatus("找不到可载入的地图文件：" + sourceId + ".json", true);
        }

        string SuggestId()
        {
            for (int n = 1; n < 100; n++)
            {
                string candidate = "map-" + n.ToString("00");
                if (File.Exists(MapFolder + "/" + candidate + ".json")) continue;
                if (doc != null && doc.id == candidate) continue;
                if (entries.Exists(item => item.id == candidate)) continue;
                return candidate;
            }
            return "map-new";
        }

        void CreateNew()
        {
            string id = (newId ?? "").Trim();
            string name = (newName ?? "").Trim();
            if (!MapRules.IsValidId(id))
            {
                SetStatus("ID 只能使用小写字母、数字、- 和 _，且以字母或数字开头（最长 32 位）。", true);
                return;
            }
            if (name == "")
            {
                SetStatus("地图名称不能为空。", true);
                return;
            }
            if (entries.Exists(item => item.id == id) || File.Exists(MapFolder + "/" + id + ".json"))
            {
                SetStatus("已存在 ID 为 " + id + " 的地图文件，请换一个 ID 或直接打开。", true);
                return;
            }
            if (doc != null && doc.id == id)
            {
                SetStatus("当前正在编辑 " + id + "，请换一个 ID。", true);
                return;
            }
            if (!MaySwitch()) return;
            BeginDocument(MapLibrary.NewDocument(id, name));
            RefreshFiles();
            newId = SuggestId();
            SetStatus("已新建空地图 " + id + "，摆放物件后保存。", false);
        }

        // expected is null for Save As. Never replace another map with a
        // matching ID or overwrite changes the local harness made after loading.
        internal static void CommitFile(string target, string expected, string json)
        {
            string temp = target + "." + Guid.NewGuid().ToString("N") + "~";
            try
            {
                File.WriteAllText(temp, json, new UTF8Encoding(false));
                if (expected == null)
                {
                    if (File.Exists(target)) throw new IOException("该 ID 已存在，请另取 ID。");
                    File.Move(temp, target);
                }
                else
                {
                    if (!File.Exists(target) || File.ReadAllText(target) != expected)
                        throw new IOException("文件已被外部修改。请重载或更换 ID 另存。");
                    File.Replace(temp, target, null);
                }
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }

        bool Save()
        {
            if (doc == null) return false;
            if (firstPoint)
            {
                SetStatus("道路只有一个起点。请再点一处或按 Esc 取消后保存。", true);
                return false;
            }
            doc.name = (doc.name ?? "").Trim();
            doc.version = MapRules.Version;
            doc.sites = doc.sites ?? new MapSite[0];
            try { MapRules.Validate(doc); }
            catch (Exception error)
            {
                SetStatus("无法保存：" + error.Message, true);
                return false;
            }
            string target = MapFolder + "/" + doc.id + ".json";
            try
            {
                Directory.CreateDirectory(MapFolder);
                string json = JsonUtility.ToJson(doc, true) + "\n";
                CommitFile(target, doc.id == sourceId ? sourceText : null, json);
                sourceId = doc.id;
                sourceText = json;
                AssetDatabase.ImportAsset(target, ImportAssetOptions.ForceSynchronousImport | ImportAssetOptions.ForceUpdate);
                MapCatalog.Reset();
                saved = draft = JsonUtility.ToJson(doc);
                UpdateDraft();
                RefreshFiles();
                SetStatus("已保存 " + target + "，重启游戏或再次试玩即可载入。", false);
                return true;
            }
            catch (Exception error)
            {
                SetStatus("保存失败：" + error.Message, true);
                return false;
            }
        }

        void SaveAndPlay()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode || !Save()) return;
            if (PlaySavedMap(doc.id))
                SetStatus("正在进入 Play 模式：" + doc.name + "（" + doc.id + "）", false);
        }

        const string StreetPlay = "Lets Tank/Bellfoundry/试玩雾港·铸钟街";

        [MenuItem(StreetPlay, true)]
        static bool CanPlayStreet() => !EditorApplication.isPlayingOrWillChangePlaymode &&
            !EditorApplication.isCompiling && !EditorApplication.isUpdating;

        [MenuItem(StreetPlay)]
        static void PlayStreet()
        {
            const string id = BellfoundryDirector.MapId;
            var asset = Resources.Load<TextAsset>(MapCatalog.Folder + "/" + id);
            if (!asset || MapLibrary.Parse(asset.text).id != id)
            {
                Debug.LogError("找不到铸钟街地图或地图 ID 不匹配。");
                return;
            }
            PlaySavedMap(id);
        }

        static bool PlaySavedMap(string id)
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return false;
            if (UnityEngine.SceneManagement.SceneManager.GetActiveScene().path != ProjectSetup.Scene)
                EditorSceneManager.OpenScene(ProjectSetup.Scene);
            PlayerPrefs.SetString("lt.launchMap", id);
            PlayerPrefs.Save();
            EditorApplication.isPlaying = true;
            return true;
        }

        void DeleteFile()
        {
            if (doc == null || sourceId == "")
            {
                SetStatus("当前地图尚未保存，没有可删除的文件。", false);
                return;
            }
            string path = MapFolder + "/" + sourceId + ".json";
            if (!File.Exists(path))
            {
                SetStatus("找不到地图文件：" + path, true);
                return;
            }
            if (dirty || File.ReadAllText(path) != sourceText)
            {
                SetStatus("请先保存或重新载入最新地图，再执行删除。", true);
                return;
            }
            if (!EditorUtility.DisplayDialog("删除地图", "确定删除 " + sourceId + ".json？对应的 .meta 也会一起删除。", "删除", "取消")) return;
            if (!AssetDatabase.DeleteAsset(path))
            {
                SetStatus("无法删除 " + path, true);
                return;
            }
            MapCatalog.Reset();
            BeginDocument(null);
            RefreshFiles();
            SetStatus("已删除地图文件 " + path + "。", false);
        }
    }
}
