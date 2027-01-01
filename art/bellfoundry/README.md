# 铸钟街 · 城市战地图美术工具链

「雾港·铸钟街」（`bellfoundry-street`）使用 23 个基础模块、6 套共享贴图（albedo / normal / mask）、8 个 URP Lit 材质槽。M2 提供 12 类建筑的 33 个变体及 5 种街景小品。产出位于 `Unity/Assets/LetsTank/Art/Bellfoundry/`，不改动其它地图与旧版资产。

## 一键重生成

从仓库根目录执行，先关闭本工程的 Unity 编辑器：

```sh
python tools/bellfoundry/rebuild.py
```

脚本依次生成 6 套贴图、用 Blender 无头导出 23 个模块、33 个建筑变体、5 个街景小品与 `Settings/BellfoundryArtManifest.json`、再用 Unity 批处理执行 `LetsTank.Editor.BellfoundryArtSetup.SetupAll` 生成材质、预制体与导入设置。Unity 日志写入 `.lets-tank/work/bellfoundry_art_setup.log`。

可选参数：`--skip-unity` 重建贴图、FBX 和清单，并补齐缺失的预制体变体与导入元数据；`--blender PATH`、`--unity PATH` 指定可执行文件（也可用环境变量 `BLENDER`、`UNITY`）。脚本会自动查找本机 Blender 与匹配 `Unity/ProjectSettings/ProjectVersion.txt` 的 Unity 编辑器。

## 分步命令

```sh
# 1. 贴图：brick / stone / wood_roof / metal / glass_emission / signage
python art/bellfoundry/textures.py

# 2. 模块、建筑、街景和清单（本次使用 Blender 4.3.2）
blender -b --factory-startup --python-exit-code 1 -P art/bellfoundry/build_blender.py
blender -b --factory-startup --python-exit-code 1 -P art/bellfoundry/street_props.py
python tools/bellfoundry/prepare_variants.py

# 3. 材质、预制体与 FBX 导入设置（Unity 批处理）
Unity.exe -batchmode -quit -projectPath Unity -buildTarget Win64 \
  -logFile .lets-tank/work/bellfoundry_art_setup.log \
  -executeMethod LetsTank.Editor.BellfoundryArtSetup.SetupAll
```

在 Unity 编辑器内也可用菜单 **Lets Tank → Bellfoundry → Build street art assets**。

## 风格预览

```sh
blender -b -P art/bellfoundry/preview_blender.py -- .lets-tank/previews/bellfoundry_m1_preview.png
```

预览脚本用共享模块与贴图拼出一段街景并输出单张 PNG（默认写入 `.lets-tank/previews/`，不进入 Git）。

## 约定与校验

- 代码里的几何源在 `meshkit.py`（纯 Python）与 `modules.py`；贴图生成在 `textures.py`；色板、模块预算、图集分区在 `specs.py`。Blender 导出入口只负责把同一份几何写成 FBX。
- 模块原点位于底部中心：宽度沿 X、进深沿 Y、高度沿 Z，单位为米；UV 按 `TILE[slot]` 平铺，招牌使用 `signage` 图集分区。
- 材质槽：`brick`、`stone`、`wood`、`metal`、`glass_warm`、`glass_cold`、`glass_dark`、`signage`；`glass_warm` 与 `glass_cold` 在 Unity 材质中开启 HDR 自发光。
- 所有模块 Prefab 位于 `Prefabs/Modules/`，使用 Layer 2（Ignore Raycast），不含任何 Collider，供场景表现层使用，不影响碰撞与玩法。
- 修改生成器后先运行单元测试，再重跑一键脚本并运行 Unity 测试：

```sh
python -B -m unittest discover -s tools/bellfoundry -v
powershell -File tools/verify-unity.ps1 -Unity <Unity.exe> -TimeoutMinutes 20
```

`BellfoundryArtTests` 会校验清单、材质槽、贴图导入设置、FBX 材质重映射，以及每个 Prefab 的材质、面数、包围盒、图层与无碰撞体约束。Unity 资产与 `.meta` 必须一起保留。

## 铸钟街实景布局

在 Unity 的 **Lets Tank → Bellfoundry → 试玩雾港·铸钟街** 打开当前关卡。完整的首次试驾和验收步骤见 [关卡手册](../../docs/BELLFOUNDRY.md)。

- 每个建筑 FBX 含 2 至 3 个网格，按 `_lod0`、`_lod1`、`_lod2` 命名。模型导入器在根节点设置 LODGroup，所有网格使用 Ignore Raycast 图层。Unity 变体预制体继承源 FBX 的分级渲染和材质映射。
- `tools/bellfoundry/prepare_variants.py` 使用本工程已有的 Unity 6 模块模板，仅补缺失文件。街景资源位于 `Art/Bellfoundry/Resources/BellfoundryBuildings/`。生成器输出的模型以底中心为锚点，Blender 的正面沿 −Y。
- `BellfoundryStreet.json` 记录立面、朝向翻转、阳台和站台、灯具、外围建筑。破损变体属于美术库，动态命中仍以战场模块的分块掩码为准，避免遮挡已击穿的洞口。
- Blender 环境预览使用同一份摆放数据，静态掩体来自 Rainbird 资源。光照和湿地面使用 Cycles 近似。预览不包含玩家和敌人。

```sh
blender -b --factory-startup --python-exit-code 1 -P art/bellfoundry/preview_street.py -- --out .lets-tank/previews
```
