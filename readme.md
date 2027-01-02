> **Windows 试玩 · 国王大道「北岸撤离」06.4**　[下载 v0.23.4](https://github.com/TianruiDai/Let-sTank/releases/tag/v0.23.4)　·　[九枪离线图鉴](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Arsenal.html)　·　[开始试玩](demo/rainbird07/开始试玩.txt)　·　[构建及关卡开发](docs/NORTHBANK.md)。本版使用独立桌面运行时，下文 Unity 迁移预览有独立的开发进度。

<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="雨燕号 · Let’s Tank：Unity 6.3 LTS 原生迁移预览 v0.30.0-preview.2。和朋友钻进同一辆谢尔曼：开车、转炮塔、搬炮弹、调无线电。Windows 成品与真实公网连接仍待实机验收。">
</p>

<p align="center">
  <a href="docs/SCENE_WORKBENCH.md"><b>场景工作台</b></a>　·　<a href="#项目地图">项目地图</a>
  　·　<a href="docs/MODELING.md">建模与实机验收</a>
  　·　<a href="#本地启动">本地启动</a>
  　·　<a href="#运行结构">运行结构</a>
  　·　<a href="#开发须知">开发须知</a>
  　·　<a href="#测试与验收">测试与验收</a>
  　·　<a href="#旧版回归基准">旧版回归基准</a>
</p>

**这份 README 写给要接手开发的人。** 先看项目地图，再按本地启动、运行结构与验收清单工作；新玩法、场景和美术改动都进入 Unity 工程。

> **当前状态 · Unity 原生迁移预览 `v0.30.0-preview.2`。** 主开发入口是 [Unity/](Unity)，目标平台 Windows PC、1–4 人车组。四人局域网与 Unity Relay 公网房间代码已接入；**Windows 成品与真实公网连接仍待实机验收**。本分支默认使用[雨燕 07 的八套模型](art/rainbird07/README.md)，不含受限本地素材；本次迁移不发布网页版。

## 场景编辑与本地 DeepSeek

**第一次做图**　Unity Hub 打开 `Unity/`，选 **Lets Tank → 地图工作台 Map Workbench → 沙丘关口**。在属性中换一个 ID，保存副本，再点 **3D 场景 → 聚焦**。可以刷地形、画路、拖动物件、设置出生点和终点，点 **保存并试玩** 检查效果。

**本地开发**　仓库根目录双击 [LetsTank.cmd](LetsTank.cmd)，选 5 检查本机环境，选 1 用 CodeBuddy Code 连接本机模型编程，选 2 用中文改图，选 3 审阅草稿并另存。需自行准备本机推理服务和权重。操作步骤见 [Windows 上手与模块说明](docs/SCENE_WORKBENCH.md)，还没装模型可以先跑 [离线示例](docs/LOCAL_AI.md)。

## 项目地图

<p align="center">
  <img src="assets/readme/project-map.svg" width="100%" alt="项目结构图：顶层目录 Unity、art、tools、demo/solo、docs；Unity 运行时由 Hangar 场景装配 TankGame，TankGame 经 CrewSession 提交输入、推进并读取 World。CrewSession 拥有 Simulation、Battlefield 与 CrewRoom；CrewRoom 经 ICrewTransport seam 对接 LanRelay 和 UnityRelay 两个 adapter。Presentation 负责 HUD、视图与音频，Editor 与 Tests 负责导入、打包和验收。">
</p>

**读图：** `Unity/` 是主开发入口；`TankGame` 只经 `CrewSession` 提交输入、推进并读取 `World`。`CrewSession` 拥有 `Simulation`、`Battlefield` 与网络协议 `CrewRoom`；`CrewRoom` 只依赖 `ICrewTransport`，生产 adapter 是 `LanRelay` 与 `UnityRelay`。`Presentation` 负责 HUD、视图、音频；`Editor` 与 `Tests` 管导入、打包和验收。`art/`、`tools/`、`docs/` 支撑主工程；`demo/solo/` 只做旧版回归。

## 仓库结构

```text
Let-sTank/
├─ Unity/                       主开发入口：Unity 6.3 LTS / URP 17.3.0
│  ├─ Assets/LetsTank/
│  │  ├─ Scenes/Hangar.unity    唯一入口场景；Rainbird 在运行时组装
│  │  ├─ Runtime/
│  │  │  ├─ TankGame.cs         MonoBehaviour 宿主：输入、相机、面板
│  │  │  ├─ Maps/               独立地图程序集 · MapDocument · MapRules · MapSurface
│  │  │  ├─ Simulation/         Sim · Tank · Cabin · Inventory · CrewInput
│  │  │  ├─ Battlefield/        Battlefield · FieldLayout · FieldContacts · Opposition · FieldState · FieldView
│  │  │  ├─ Networking/         CrewSession · CrewRoom · CrewTransport · LanRelay · UnityRelay
│  │  │  └─ Presentation/       CrewInterface · FlightHud · CrewView · VehicleView · Foley · Art · InteractionAnchor
│  │  ├─ Editor/                MapWorkbench · StockArtImporter · ProjectSetup · TeamAssets
│  │  ├─ Resources/Maps/        试炼场 v1 · 沙丘关口 v2 · 用户新地图
│  │  ├─ Art/ · Resources/      共享美术与替换 Prefab（编辑器生成并校验）
│  │  └─ Tests/                 EditMode（CrewRules · FieldRules · LegacyParity · ProjectImport）· PlayMode（Boot）
│  ├─ Packages/ · ProjectSettings/
├─ art/                         Blender 母版 · 运行时 GLB · 生成脚本 · local/（本地，不入库）
├─ LetsTank.cmd · .codebuddy/   本地开发菜单和项目技能
├─ tools/
│  ├─ dev/ · local_ai/          本机 CodeBuddy 启动 · 地图命令行 · MCP 服务与测试
│  ├─ regression/               check-unity.mjs · export-v022.mjs · 无头 C# 回归（dotnet/）· NUnit 规则适配（rules/）
│  ├─ windows/                  Verify.cmd · package-windows.ps1 · test-relay.ps1 · check-tools.ps1
│  └─ verify-unity.ps1          编辑器测试 + Windows 构建 + 可选 Relay 验收
├─ demo/solo/                   v0.22.0 Three.js 旧版，仅回归对照
├─ docs/                        UNITY · WINDOWS_RELAY · COOP_DESIGN · HANDOFF · ONLINE
├─ assets/readme/               README 视觉素材
├─ AGENTS.md · GLOSSARY.md      协作入口与领域词汇
└─ CONTRIBUTING.md              改动流程、美术上传与 PR 约定
```

## 本地启动

| 工具 | 项目版本 | 用途 |
| --- | --- | --- |
| Unity Editor | [6000.3.10f1](https://unity.com/releases/editor/whats-new/6000.3.10f1) | 在 Unity Hub 里安装，团队使用同一补丁版本 |
| URP | 17.3.0 | 包管理器按工程清单解析 |
| Blender | [4.3.2](https://download.blender.org/release/Blender4.3/) | 修改模型时安装，直接运行工程无需安装 |
| Node.js / .NET SDK | 22 / 8 | 命令行回归测试，日常打开编辑器无需单独安装 |

1. 按 [分支获取说明](docs/SCENE_WORKBENCH.md) 克隆完整仓库，或在当前分支页面点 **Code → Download ZIP** 后解压。**保留 `Unity/` 旁边的 `art/`。**
2. 在 Unity Hub 中添加磁盘上的项目，选中 **Let-sTank/Unity** 目录。首次打开需要联网解析包。编辑器读取八套雨燕 07 GLB 并生成本机 Prefab。
3. 等待导入完成，选择 **Lets Tank → Open Hangar**，再按 **Play**。也可直接打开 [Hangar.unity](Unity/Assets/LetsTank/Scenes/Hangar.unity)。场景中的 Rainbird 在运行时创建车辆和战场；编辑模式预览模型请用 **Show stock prefabs**。
4. 制作 Windows 包时，安装 Windows 构建支持，关闭编辑器，双击 [Verify.cmd](tools/windows/Verify.cmd)。选 **1** 验证并打包，选 **2** 追加真实 Relay 测试，选 **3** 仅检查脚本。详情见 [Windows 和联机验收](docs/WINDOWS_RELAY.md)。

```bash
git clone -b feat/scene-tools-local-ai https://github.com/TianruiDai/Let-sTank.git
cd Let-sTank
```

游戏保留自由练车、北非试验场、北非交战、练枪房四种内置模式，并支持自定义地图。房主选图后打开 **多人车组**，每辆车最多四人。

## 运行结构

### 一条 tick 的路径

1. **入口**　`Hangar.unity` 上的 `Rainbird` 挂载 `TankGame`。`TankGame.Awake` 创建 `CrewSession.Solo(1)`，并用 `Resources/Stock/` 里的 Prefab 建立视图。
2. **开一局**　单人训练用 `CrewSession.Solo(mode)`；局域网房主/队友用 `CrewSession.Host(mode)` / `CrewSession.Join(address, invite)`；Unity Relay 在 `RelayMenu.BeginRelay` 异步拿到 `UnityRelay` 后，用 `CrewSession.Host(mode, transport)` / `CrewSession.Join(transport)` 接管会话，旧会话被替换并释放。
3. **每帧**　`TankGame.Update` 先让联机会话 `Poll(now)`；输入采样后调用 `Submit(ReadControls(), now)`；单人或房主再调用 `Advance(dt, now)`。队友不本地步进，`World` 由完整权威快照替换。
4. **固定步进**　`CrewSession.Advance` 维护 60 Hz 累加器，每一拍依次执行 `BeforeTick`（仅房主）→ `Sim.Step(world, frames, 1/60)` → `CrewInput.Consume`，循环结束后 `Broadcast`。连续控制保留，离散输入只消费一次。
5. **表现与规则**　`Simulation`、`Battlefield` 管规则和世界状态；`Presentation` 读取 `World` 来绘制 HUD、模型和播放音频；`Editor` 负责导入、校验与打包。

### 模块速查

- **Unity 宿主与界面**　`TankGame.cs` 管输入采样、相机、面板与会话生命周期；`Presentation/CrewInterface.cs`、`FlightHud.cs` 以及 `Networking/RelayMenu.cs`、`RelayProbe.cs`、`NativeSmoke.cs` 都是 `TankGame` 的 partial 分部。
- **`CrewSession`**　一次车组会话的唯一入口：拥有 `World`、输入包络、固定步进累加器、房主/队友角色与联机生命周期。对外提供 `Poll`、`Submit`、`Advance`、`ReleaseInput`、`ResetField` 和只读状态。
- **`CrewInput`**　一拍内的输入包络：持有连续控制、合并鼠标增量、保留离散点击直到被 `Consume`。
- **`Simulation/`**　车组与坦克规则：`Sim.cs` 定义 `InputFrame` / `WorldState` 并推进；`Tank.cs` 管驾驶、炮塔与武器工位；`Cabin.cs` 管舱内坐标、可达与移动；`Inventory.cs` 管物品、装填、维修、加油和电台交互。
- **`Maps/`**　独立的地图数据与几何规则。工作台、车辆和战场射线共用一套地形。MapCatalog 加载地图文件，MapLibrary 将地图注册为布局并计算联机修订标识。
- **`Battlefield/`**　`Battlefield.cs` 管伤害与爆炸；`FieldLayout.cs` 是地图数据；`FieldContacts.cs` 管阻挡与射线；`Opposition.cs` 管敌军行为；`FieldState.cs` 是可序列化状态；`FieldView.cs` 负责场景绘制。
- **`Networking/`**　`CrewSession.cs` 是会话 interface；`CrewRoom.cs` 是内部协议 implementation（握手、输入窗口、压缩分片、快照与超时）；`CrewTransport.cs` 定义 `ICrewTransport` seam；`LanRelay.cs` 与 `UnityRelay.cs` 分别实现局域网 UDP 和 Unity Relay adapter。
- **`Editor/`**　`StockArtImporter.cs` 把八套雨燕 07 GLB 转为 Prefab、动画与材质；`ProjectSetup.cs` 初始化工程；`TeamAssets.cs` 提供编辑器菜单与共享资产校验。

## 开发须知

- **新功能只进 Unity。** `demo/solo/` 和 [docs/HANDOFF.md](docs/HANDOFF.md) 是冻结的 v0.22.0 旧版与交接记录；不要在那里添加新玩法。`docs/COOP_DESIGN.md` 是尚未实现的合作设计稿。公开仓库不接收五套受限本地造型、私人模型或其他未授权素材。
- **会话顺序只由 `CrewSession` 编排。** 不要在 `TankGame`、探针或测试里重新手写 `Poll → Submit → BeforeTick → Step → Consume → Broadcast`。新增输入字段时先判断它是连续控制还是离散事件，再把包络语义放进 `CrewInput`；队友的本地 `World` 只能由 `Poll` 的快照替换。
- **网络细节留在 `CrewRoom` 后面。** 新传输实现 `ICrewTransport` 并作为 adapter 接入；握手、确认窗口、分片与超时不要搬到调用方。房主裁定工位、弹药、伤害和命中；修改协议时同步调整 `tools/regression/dotnet/Program.cs` 里的会话级回归。局域网 UDP `28722` 不加密，只用于可信网络，请勿向公网映射；公网 Relay 需要关联 Unity Cloud，房间码只发给队友。
- **改玩法不要改基准去迎合结果。** `Unity/Assets/LetsTank/Tests/EditMode/Fixtures/v022.json` 与 `LegacyParityTests.cs` 是 v0.22.0 的冻结参考；`export-v022.mjs --check` 只验证基线仍可复现。有意改变玩法时，另加新版测试并在 PR 里说明预期差异。
- **模型、坐标与资源约定。** 项目使用米制，`+Z` 朝前、`+Y` 朝上、`+X` 朝右。StockArtImporter 在导入 GLB 时会翻转一次 Z 轴和绕序；不要对 Unity 原生替换件再翻一次。在 Unity 内移动、重命名资源，并把新文件和 `.meta` 成对提交；不要提交 `Library/`、`Temp/`、`Logs/`、`Builds/`、`Generated/` 或 `art/local/`，也不要覆盖 `art/runtime` 的基准文件。上传美术前先读 [art/README.md](art/README.md) 与 [CONTRIBUTING.md](CONTRIBUTING.md)。
- **术语跟着 [GLOSSARY.md](GLOSSARY.md) 走。** 讨论与命名新概念时使用 **车组**、**工位**、**车组会话（CrewSession）**、**出勤**；`CrewSession` 不要写成“房间”或“游戏实例”，房间只指联机通信的载体。
- **提交前写清验证范围。** 在分支上改，运行对应测试后提交 PR；说明改了什么、怎么复现、测试通过/失败/跳过的数量。视觉变更附同视角对比图，网络改动至少在第二台机器上再验一次，未验证的平台直接写明。

## 测试与验收

在仓库根目录执行。使用 Python 3.10+、Node.js 22 与 .NET 8 SDK，第一次运行需要联网恢复依赖。CodeBuddy 配置验证与本地回环冒烟另用 Node.js 24 和已安装的 CodeBuddy Code CLI。

```bash
python tools/dev/start.py check
npm ci --prefix demo/solo
node tools/regression/export-v022.mjs --check
dotnet run --project tools/regression/dotnet --configuration Release
dotnet test tools/regression/rules --configuration Release
cd demo/solo
node --test --test-concurrency=1 tests/*.test.mjs
```

- `check-unity.mjs`：检查稳定资源 GUID、场景绑定、八套源模型包和舱内挂点。
- `export-v022.mjs --check`：确认 v0.22.0 参考数据仍可由冻结的 JS 规则生成。
- `dotnet run --project tools/regression/dotnet`：直接链接生产 C# 源码，不复制游戏逻辑；按 `Startup`、`SessionRules`、`Armament`、`FieldDamage`、`Vehicle`、`Loopback`、`Relay` 运行会话级回归，其中包含真实 UDP 回环和模拟 Relay 的分片、丢包、乱序、重复与延迟确认。
- `dotnet test tools/regression/rules`：用 NUnit 适配运行 EditMode 的 `CrewRulesTests`、`FieldRulesTests`、`LegacyParityTests` 等规则测试。
- `demo/solo` 的 Node 测试：v0.22.0 冻结前端的回归测试。

无头检查**不能**替代 Unity：它不验证 Unity 的 `JsonUtility`、URP 画面、Prefab 保存、音频或真实跨网络延迟。Unity 内请打开 **Window → General → Test Runner** 运行 EditMode 与 PlayMode；Windows 打包、截图检查与 Relay/双机验收按 [docs/UNITY.md](docs/UNITY.md) 和 [docs/WINDOWS_RELAY.md](docs/WINDOWS_RELAY.md) 执行：

```powershell
.\tools\verify-unity.ps1 -BuildWindows
.\tools\verify-unity.ps1 -BuildWindows -TestRelay
```

CI 配置在 [.github/workflows/unity-regression.yml](.github/workflows/unity-regression.yml)，不依赖 Unity 许可证，也不会生成 Windows 客户端。

## 旧版回归基准

`demo/solo/` 是迁移前最后一次提交的 v0.22.0 Three.js 实现，只用于对照和回归。

| 固定版本 | 入口 |
| --- | --- |
| 迁移前最后一次提交 | [fe43d2a](https://github.com/TianruiDai/Let-sTank/tree/fe43d2a987db1635a94cf609d0a9a13eef7733b4) · [regression/v0.22.0](https://github.com/TianruiDai/Let-sTank/tree/regression/v0.22.0) |
| 已验证的旧版 Windows 与离线 HTML | [LetsTank-v0.22.0-Project.zip](https://github.com/TianruiDai/Let-sTank/raw/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/LetsTank-v0.22.0-Project.zip) · [SHA-256](https://github.com/TianruiDai/Let-sTank/blob/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/SHA256SUMS) |
| 旧版文档与协议 | [Three.js 源码](demo/solo) · [原始交接说明](docs/HANDOFF.md) · [联机协议](docs/ONLINE.md) |

## 继续阅读

- [Unity 技术说明](docs/UNITY.md)　运行结构、本地回归、编辑器和 Windows 验收表、迁移边界。
- [Windows x64 打包与 Relay 验收](docs/WINDOWS_RELAY.md)　打包菜单、同机公网验证、两地复验与常见错误。
- [协作与美术上传](CONTRIBUTING.md)　分支与 PR 流程、模型上传位置、Prefab 和 `.meta` 约定。
- [Blender 资产库](art/README.md)　七套母版、运行时 GLB、展台与重新生成流程。
- [领域词汇](GLOSSARY.md)　车组、工位、车组会话、出勤。 [AGENTS.md](AGENTS.md) 与 [docs/agents/](docs/agents) 记录 agent 的 issue tracker、triage 标签和 domain docs 规则。
- [合作玩法设计 v0.1](docs/COOP_DESIGN.md)　2–5 人在线合作的设计稿，尚未实现。

---

<p align="center">
  <b>准备动手？</b>　<a href="#本地启动">本地启动</a>　·　<a href="#测试与验收">跑一遍回归</a>　·　<a href="docs/UNITY.md">核对验收表</a>
</p>
