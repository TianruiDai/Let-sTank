# 从沙丘关口开始做一张自己的地图

第一张地图可以全程用鼠标完成。Unity 管编辑和试玩，本机 DeepSeek 可以帮你批量改图、写 C# 和跑回归。两者都读取仓库里的地图文件。请保留整个工程，尤其是 Unity 旁边的 art、tools 和 .codebuddy 目录。

## 在另一台 Windows 电脑上打开

关闭该工程的 Unity 窗口。在已有仓库根目录打开 PowerShell，先执行 `git status --short`。如果列出改动，先提交到自己的分支或在另一个目录克隆，避免丢掉本机的修改。工作区干净时首次切换用以下命令。

```powershell
git fetch origin
git switch --track origin/feat/scene-tools-local-ai
```

之后更新同一分支用 `git pull --ff-only`。也可直接在另一个目录克隆。

```powershell
git clone -b feat/scene-tools-local-ai https://github.com/TianruiDai/Let-sTank.git LetsTankStudio
cd LetsTankStudio
```

Unity Hub → 添加本地项目 → 选仓库里的 **Unity** 文件夹，使用 **6000.3.10f1**。首次在可联网时完成 Unity 授权、包解析和素材导入。等进度条结束，在顶部菜单选择 **Lets Tank → 地图工作台 Map Workbench**。

## 先手做一条路线

1. 在列表打开 **沙丘关口 · dune-pass**。在当前地图的属性里把 ID 改成 `my-pass`，名称改成「我的关口」，点 **保存**。这会创建副本。ID 以小写字母或数字开头，后面可以带短横线和下划线，最多 32 个字符。
2. 在 2D 画布看清起点和终点。顶部点 **3D 场景 → 聚焦**，把工作台停靠在 Scene 视图旁。按住 Alt 拖动左键环绕，滚轮缩放。3D 编辑时用线框表示物件尺寸，试玩时显示游戏模型。
3. 选 **地形 → 抬升**，半径调到 12 米，在路的一侧按住左键拖一小段，再按住 Shift 涂抹坡边做平滑。用 **降低** 或 **整平** 修出山口。
4. 选 **画路**，设置宽度 7 米。从南侧出生点向北依次点击几个折点，按 Enter 完成。至少两点才能成路。用 **移除末条** 删除最近的一条路。
5. 从物件栏选木箱或沙袋，左键放在路边。按住 Shift 连放，R 和 Shift+R 每次转 15°，Esc 回到选择。拖动可挪动物件，Delete 删除。顶部可切换 0.5 米吸附。用 Ctrl+Z、Ctrl+Y 撤销和重做，Ctrl+S 保存。
6. 点 **出生点** 再点地面，朝向 0° 表示向地图上方。用 **终点** 放一个半径 5 米的目标区。给坦克留足转弯空间。
7. 点 **保存并试玩 ▶**，确认 Unity 提示保存的场景。进入 Hangar 后检查出生朝向、山坡贴地、道路、掩体和终点提示。停止 Play 后继续改。重新启动游戏时，也可以在 **自定义地图** 下选择它。

切换 2D 和 3D 会共用同一份草稿。修改已有文件前如果检测到磁盘版本已经变化，工作台会拒绝保存。此时更换 ID 可保留当前草稿，或在确认无需本地改动后重新载入。实际试玩前先保存。编辑器的撤销记录仅用于本轮编辑，删除地图文件需要单独确认。

## 让本机 DeepSeek 参与开发

[启动菜单](../LetsTank.cmd) 位于仓库根目录。双击后选 **5** 查环境。预先准备 Python 3.10+ 和本地推理服务。只有使用 CodeBuddy 编程时才需要 Node.js 和 `codebuddy` 命令（CodeBuddy Code CLI）。Windows 没有 python 命令时，用 `py -3` 替换下面的 `python`。

| 选项 | 用法 |
| --- | --- |
| 1 | 用本地模型启动 CodeBuddy Code，在项目根目录用中文开发和测试 |
| 2 | 直接用中文提地图修改要求，查看预览，输入 YES 才新建地图 |
| 3 | 输入已生成的草稿 ID，审阅并另存该地图 |
| 4 | 跑地图校验、Python 和可用的 Node 工程检查 |
| 5 | 查看 Python、codebuddy、Git、Node、.NET、Unity 默认位置、地图和本机模型列表 |
| 6 | 关闭 Unity 编辑器后在 Windows 上调用工程测试脚本 |

### 首次准备

1. 在本机模型服务加载已下载的 DeepSeek 权重。需要 OpenAI 兼容的 `GET /v1/models` 与 `POST /v1/chat/completions`。编程和地图工具调用还要求模型及推理模板支持工具调用。仅输出 JSON 的小模型可先试菜单 2。
2. 未安装 CodeBuddy Code 时，先在可联网环境准备 Node.js 和 [CodeBuddy Code CLI](https://www.npmjs.com/package/@tencent-ai/codebuddy-code)。项目在 Node 24 上用下面的版本做配置和冒烟测试。已有 `codebuddy` 可以先跑 `check-codebuddy`。
3. 在仓库根目录的同一 PowerShell 窗口填写实际地址。默认是 `http://127.0.0.1:11434/v1`。服务监听 1234 时，把 11434 改成 1234。模型参数采用服务列出的完整 ID。

```powershell
# 仅在第一次缺少 codebuddy 时安装
npm install --global @tencent-ai/codebuddy-code@2.192.0
$env:LETS_TANK_BASE_URL = "http://127.0.0.1:11434/v1"
python tools/dev/start.py doctor
```

只有一个名称带 deepseek 且不含 cloud 的模型时，启动器可以自动选择。其余情况先设置 `$env:LETS_TANK_MODEL = "从上一步复制的本机模型ID"`。默认上下文窗口为 32768，根据本机实际值设置 `LETS_TANK_CONTEXT`。本地服务有鉴权时只在环境变量 `LETS_TANK_API_KEY` 中提供本机令牌，不要将其写进仓库。

```powershell
python tools/dev/start.py check-codebuddy
.\LetsTank.cmd
```

输入 **1**。保持窗口开着，在终端会话中确认工作区是本工程、模型为 **Let’s Tank · 本机**。本地工具执行命令或修改文件前会请求确认。启动器使用单独的配置目录 `~/.lets-tank/codebuddy`，不会读取全局 CodeBuddy 设置。PowerShell 临时变量只对当前窗口和它启动的进程生效。直接从资源管理器双击时会使用系统继承的变量和默认设置。

### 两个可以直接用的指令

> 读取项目约定和 tank-maps，以 dune-pass 为底图创建新草稿 canyon-east。在东侧画一条 7 米宽的绕行道路，转弯外侧布置沙袋，把道路两边的地形抬高 1 米。保留原来的起点和终点。只给我草稿和改动预览。

确认草稿后另开菜单选 **3**，输入 `canyon-east` 并确认。回 Unity 点 **刷新列表**，选择新图试玩。MCP 只提供列图、读图、草拟和复核四个工具。命令行另存时会复查底图、变更摘要、目标 ID 及文件冲突。新地图和配套 .meta 一起提交，临时草稿留在本机。没有模型也能用[离线示例](LOCAL_AI.md)跑完整个过程。

> 先读 AGENTS.md 和 tank-development。给驾驶员的终点提示加一个可切换的距离显示，默认关闭。先写测试，再改 HUD，别动联机协议、地图和美术。运行本地检查，给我看 git diff 和还得在 Unity 里确认的效果。不要提交。

### 离线范围

启动器对推理地址只接受 HTTP 回环 IP 或 localhost。它在用户目录下单独维护 `~/.lets-tank/codebuddy`，通过 `CODEBUDDY_CONFIG_DIR` 隔离配置，只写入本机模型、设置和地图 MCP 三份配置，并以 `--strict-mcp-config` 忽略其他 MCP。清理 `CODEBUDDY_*`、`CLAUDE_*`、`OPENAI_*`、`DEEPSEEK_*`、`ANTHROPIC_*` 和代理变量后，设置 `DISABLE_TELEMETRY=1`、`DISABLE_AUTOUPDATER=1`，并禁用自动记忆、计划任务、远程控制、产品缓存和远端 Web 抓取。工具白名单只含本机终端、文件、技能和地图 MCP，不含 Web 搜索、Web 抓取或子代理。没有可用本地模型会报错。`check-codebuddy` 只验证 CodeBuddy 能加载本机模型与 MCP 配置，推理和工具调用能力要用真实权重或运行 `tools/dev/smoke_codebuddy.py` 的本地回环冒烟验证。

这是开发工具，CodeBuddy 仍能在获准时运行终端命令和修改文件；启动器默认不加免确认参数，工具调用前会在会话中请求确认。模型服务是否转发请求、工具联网、Unity 授权和依赖下载由所在机器控制。需要物理断网时，请先准备依赖缓存、确认服务使用本地权重，再断网运行。不使用 Relay 或需要云端的插件。

## 工程维护入口

下表中的 Unity 路径相对 `Unity/Assets/LetsTank/`。

| 需要修改 | 入口与职责 |
| --- | --- |
| 地图格式、校验、地面高度、拾取 | `Runtime/Maps/` 的独立程序集 LetsTank.Maps。MapDocument 和 MapRules 管数据，MapSurface 统一三角网格、笔刷、射线和遮挡 |
| 手工编辑 | `Editor/MapWorkbench.*.cs`。Canvas 与 Scene 接收输入，Tools 执行操作，Files 管保存、历史、文件冲突与试玩 |
| 自定义地图启动 | `Runtime/MapCatalog.cs` 加载 Resources/Maps。Battlefield/MapLibrary 注册校验后的副本、布局和修订标识。内置模式 0–3，自定义模式 4 |
| 游戏逻辑与画面 | `Runtime/Simulation` 推进车辆和车组，`Runtime/Battlefield` 处理战场与命中，MapGroundView 构建地面和道路，Presentation 显示目标 |
| 联机 | `Runtime/Networking` 中 CrewSession 驱动会话，CrewRoom 在接收自定义地图快照前核对 ID 和修订标识。各端需装同一张图，联机不会分发文件 |
| AI 与验证 | 仓库根目录的 `tools/dev` 管启动，`tools/local_ai` 管提案、校验和 MCP，`tools/regression` 管无头测试，`.codebuddy/skills` 提供项目操作说明 |

地图使用米制。纸面 x 向右、z 向下，范围分别为 [-64, 64] 和 [-76, 40]。Unity 世界位置为 (x, 地面高度, -z)。出生方向从北顺时针转，物件的历史角度换算为 Unity yaw = 180° − angle。v1 旧图仍可读，工作台保存时写 v2。空高程表示平地，否则是 33 × 30 个间距 4 米、按行存储的分米整数，地面范围 −4 到 8 米。最多 256 件物件、32 个敌方单位、32 条路。道路宽 1–16 米，每条 2–64 个点。终点半径为 0 时关闭。

当前驾驶按车体中心贴地，道路改变外观，尚未模拟独立履带悬架、坡面俯仰或不同路面摩擦。地图校验管格式和边界，通过校验后仍需试驾确认路能走通。

## 验收

```powershell
python tools/dev/start.py check
python tools/dev/start.py full
git diff --check
```

`check` 不需要模型。装有 Node 时还会查 Unity 资源和程序集。`full` 额外需要 Node、.NET 8 和已恢复的两套项目依赖，首次可联网运行 `dotnet restore tools/regression/dotnet` 和 `dotnet restore tools/regression/rules`。日常使用 --no-restore。完整旧版对照命令见 [README](../readme.md#测试与验收)。

Unity 里用 **Window → General → Test Runner** 分别跑 EditMode、PlayMode。在 3D 视图检查一次拖动一次撤销、取消半条道路、地图另存与冲突保护。试玩中核对山脊遮挡、车辆高度、抵达终点和重新开局。检查两台机器使用同版地图能加入，换成内容不同的同名地图时提示不匹配。
