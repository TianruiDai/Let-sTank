# Unity 开发（Let's Tank）Resources

## Knowledge

- [Unity Manual: Order of execution for event functions](https://docs.unity3d.com/Manual/ExecutionOrder.html)
  Official lifecycle reference. Use for: what Awake, OnEnable, Update and OnDestroy guarantee, and why TankGame.Awake is the entry point.
- [Unity Manual: Creating and using scripts](https://docs.unity3d.com/Manual/CreatingAndUsingScripts.html)
  How MonoBehaviour scripts attach to GameObjects and compile. Use for: first mental model of components vs plain C# classes.
- [Unity Manual: Assembly definitions](https://docs.unity3d.com/Manual/assembly-definitions.html)
  Compilation units and platform filters. Use for: why Runtime cannot reference UnityEditor and why Editor has includePlatforms Editor.
- [Unity Manual: Scenes](https://docs.unity3d.com/Manual/Scenes.html) and [Prefabs](https://docs.unity3d.com/Manual/Prefabs.html)
  Use for: scene files, prefab instancing and Resources lookups such as `Resources.Load<GameObject>("Stock/cabin")`.
- [Unity Scripting API: EditorWindow](https://docs.unity3d.com/ScriptReference/EditorWindow.html), [MenuItem](https://docs.unity3d.com/ScriptReference/MenuItem.html), [EditorGUILayout](https://docs.unity3d.com/ScriptReference/EditorGUILayout.html)
  Use for: how MapWorkbench opens from the menu and draws its immediate-mode IMGUI panels and canvas.
- [Unity Scripting API: AssetDatabase](https://docs.unity3d.com/ScriptReference/AssetDatabase.html), [PlayerPrefs](https://docs.unity3d.com/ScriptReference/PlayerPrefs.html), [JsonUtility](https://docs.unity3d.com/ScriptReference/JsonUtility.html), [Resources](https://docs.unity3d.com/ScriptReference/Resources.html)
  Use for: saving and importing map JSON, the one-shot `lt.launchMap` handoff, field-only JSON rules, and `Resources.LoadAll<TextAsset>("Maps")`.
- [Unity Manual: Testing and the Test Framework](https://docs.unity3d.com/Manual/testing-editortestsrunner.html)
  Use for: EditMode vs PlayMode tests, `[UnityTest]`, LogAssert and where `Unity/TestResults` comes from.
- [Unity Learn](https://learn.unity.com/)
  Free official courses and tutorials. Use for: guided hands-on practice when a chapter needs more repetition.
- Local: `docs/UNITY.md`
  Repo-specific commands and pending on-device checks. Use for: exact local regression and `tools/verify-unity.ps1` invocations.

## Wisdom (Communities)

- [Unity Discussions](https://discussions.unity.com/)
  Official Unity community forum with engine staff and long-time users. Use for: Editor scripting quirks, IMGUI questions, verified answers across Unity versions.
- [r/Unity3D](https://www.reddit.com/r/Unity3D/)
  Large practitioner subreddit. Use for: debugging approaches, project structure critique, tooling recommendations (verify answers against docs before trusting).

## Gaps

- No authoritative Chinese translation of the latest Unity 6 manuals; lesson links point to English official docs.
- No dedicated community for this repository itself; ask the teaching agent in-session for repo-specific questions before posting publicly.
