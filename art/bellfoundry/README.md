# 铸钟街 · 城市战地图美术工具链

「雾港·铸钟街」（`bellfoundry-street`）的 M1 共享美术层：23 个可复用模块、6 套共享贴图（albedo / normal / mask）、8 个 URP Lit 材质槽。产出位于 `Unity/Assets/LetsTank/Art/Bellfoundry/`，不改动其它地图与旧版资产。

## 一键重生成

从仓库根目录执行，先关闭本工程的 Unity 编辑器：

```sh
python tools/bellfoundry/rebuild.py
```

脚本依次生成 6 套贴图、用 Blender 无头导出 23 个 FBX 与 `Settings/BellfoundryArtManifest.json`、再用 Unity 批处理执行 `LetsTank.Editor.BellfoundryArtSetup.SetupAll` 生成材质、预制体与导入设置。Unity 日志写入 `.lets-tank/work/bellfoundry_art_setup.log`。

可选参数：`--skip-unity` 只重建贴图、FBX 和清单；`--blender PATH`、`--unity PATH` 指定可执行文件（也可用环境变量 `BLENDER`、`UNITY`）。脚本会自动查找本机 Blender 与匹配 `Unity/ProjectSettings/ProjectVersion.txt` 的 Unity 编辑器。

## 分步命令

```sh
# 1. 贴图：brick / stone / wood_roof / metal / glass_emission / signage
python art/bellfoundry/textures.py

# 2. 模块网格与清单（Blender 5.3 无头）
blender -b --factory-startup -P art/bellfoundry/build_blender.py

# 3. 材质、预制体与 FBX 导入设置（Unity 批处理）
Unity.exe -batchmode -quit -projectPath Unity -buildTarget Win64 \
  -logFile .lets-tank/work/bellfoundry_art_setup.log \
  -executeMethod LetsTank.Editor.BellfoundryArtSetup.SetupAll
```

在 Unity 编辑器内也可用菜单 **Lets Tank → Bellfoundry → Build M1 art assets**。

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
