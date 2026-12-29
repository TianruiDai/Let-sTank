# 一起开发雨燕号

开发入口是仓库内的 `Unity/`。打开 [首页](readme.md) 查看指定版本和启动方法。当前仓库公开，确保作品、贴图、字体和音频均可公开再分发。

## 一次改动的流程

```bash
git switch main
git pull --ff-only
git switch -c art/radio-panel
```

在分支里改动，运行对应测试后提交，推送到自己的分支并发起 Pull Request。没有仓库写权限可以通过 Fork 提交。合并前在 PR 里写清改动、复现步骤、测试结果，视觉变更附同视角对比图。一个 PR 只修改一类资产，避免多人同时编辑同一个场景或 Prefab。

## 上传模型

**修改原有部件**　打开 **Lets Tank → Show stock prefabs**，在 Project 窗口中选中要改的 Prefab。执行 **Make editable copy of selected prefab**。第一次复制会把模型、材质、动画与可编辑 Prefab 写入共享目录。再次执行只会选中已有副本。双击打开 Prefab Mode 编辑。完成后执行 **Validate shared assets**。

| 文件 | 放置位置，相对 Unity/Assets/LetsTank |
| --- | --- |
| FBX、贴图、材质和动画 | `Art/<部件名>/`，编辑器生成的独立依赖在 `Art/<模型名>-Source/` |
| 完整替换模型 | `Resources/Overrides/<模型名>.prefab` |
| 单件武器或工具 | `Resources/Overrides/Items/<物品 ID>.prefab` |
| 自动导入缓存 | `Generated/`，只保留在本机 |

整套模型名为 `cabin`、`sherman`、`crew`、`hands`、`guns`、`oasis`、`opposition`。单件可用 `pistol`、`smg`、`rifle`、`pistol2`、`knife`、`wrench`、`canA`、`canB`、`AP` 和 `HE`。单件覆盖优先于整套枪械。

**新增资产**　将 Blender 可编辑母版放在仓库根的 `art/contributions/<部件名>/`，把供 Unity 使用的 FBX 和贴图放在上表的 Art 目录。在 Unity 中创建 Prefab 后放到对应替换路径。使用米制，Y 向上，+Z 为车头和枪口，+X 为右侧。应用缩放，保留部件原点和现有挂点名称。枪械原点为握点。

- 舱内设备的子节点 `Use …` 含 InteractionAnchor 和触发球。移动设备后可在 Prefab Mode 调整触发球。模型移动不会自动改变通行边界，还要检查 Cabin.cs 和 24 个炮塔角度下的测试。
- 车体保留 Hull、Turret、Mantlet、Cannon、LongGun、BowGun 和 HeavyMG。车组和双手保留现有骨骼路径、动作命名。改名时同时调整代码和测试。
- 禁止提交引用 `Generated/` 的 Prefab 变体。另一个工作区的缓存 GUID 可能不同。验证菜单会检查此问题。
- 在 Unity 内移动和重命名资源。提交新文件、目录和对应的 `.meta`，删除时成对删除。不要提交 Library、Temp、Logs、Builds、用户设置或私人模型。不要覆盖 `art/runtime` 的基准文件。
- 记录作者、来源、许可和修改范围。大文件采用团队商定的 Git LFS 方案后再上传，当前仓库没有强制启用 LFS。不要把整个 Unity 工程或依赖缓存打成 ZIP 提交。

```bash
git add -- Unity/Assets/LetsTank/Art Unity/Assets/LetsTank/Resources/Overrides
git diff --cached --stat
git commit -m "更新无线电面板与旋钮挂点"
git push -u origin art/radio-panel
```

## 开发与验收

用 [Unity 技术说明](docs/UNITY.md) 中的命令运行相关检查。涉及网络的修改，至少再用两台机器验证一次。首轮在具备 Unity 的机器上打开时，检查编辑器生成的项目设置和包锁文件。团队共享设置单独提交，避免与美术修改混在一起。保留基准分支供复现。
