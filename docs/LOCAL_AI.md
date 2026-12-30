# 用本地 DeepSeek 改地图

[场景工作台与本地 Harness](SCENE_WORKBENCH.md)

适用于 Windows 和 Linux，使用 Python 3.10+ 标准库。以下命令都从仓库根目录运行。Windows 若只有 `py`，把 `python` 换成 `py -3`。地图工具只处理数据，不执行模型返回的脚本，不修改 C# 或原图。

## 先跑一个离线例子

即使这台机器还没有模型，也可以先搭出东侧试车道。

```powershell
python tools/local_ai/maps.py check
python tools/local_ai/maps.py draft trial-yard yard-east --proposal tools/local_ai/example.json
python tools/local_ai/maps.py diff yard-east
python tools/local_ai/maps.py apply yard-east
```

第一步检查已有地图。第二步读取试炼场及[示例提案](../tools/local_ai/example.json)，只写入 `.lets-tank/drafts/yard-east.json`。第三步复核改动。最后一步在 `Unity/Assets/LetsTank/Resources/Maps/` 下创建 `yard-east.json` 和配套的 `yard-east.json.meta`。

回到 Unity，等待资源导入，在 **Lets Tank → 地图工作台 Map Workbench** 刷新列表，选中「东侧试车道」并保存试玩。坦克从东侧道路南端出发，向北直行，右侧有木箱、棕榈树和缓坡。向右前方转弯即可接近终点。

提交地图时请一并提交 `.json` 和 `.json.meta`。工具会检查 `Unity/Assets` 已有的 GUID，给新地图独立分配 GUID。两个目标文件中任一个已存在时，工具会停止，保留已有文件。若写入地图失败，工具仅清理本次创建且未被其他操作更改的元数据。

## 用中文继续改图

先启动本机的 OpenAI 兼容服务并加载本地 DeepSeek 权重。服务需要提供 `POST /v1/chat/completions`，自动发现模型还需要 `GET /v1/models`。选定自己的服务地址，以下 PowerShell 示例使用 Ollama 常用端口。LM Studio 常用 1234，vLLM 常用 8000，实际按服务配置填写。

```powershell
$env:LETS_TANK_BASE_URL = "http://127.0.0.1:11434/v1"
python tools/local_ai/maps.py models
```

如果列表里只有一个名称含 DeepSeek 的本地模型，工具自动选择它。否则把 `$env:LETS_TANK_MODEL` 设为列表中的准确模型 ID。本机服务要求认证时，通过环境变量 `LETS_TANK_API_KEY` 提供令牌，不要提交密钥。

默认地址下可双击 [MapDraft.cmd](../tools/local_ai/MapDraft.cmd)。如果刚在 PowerShell 窗口中配置过环境变量，在同一窗口运行下列命令，以便继承配置。

```powershell
.\tools\local_ai\MapDraft.cmd
```

输入底图 ID（如 `yard-east`）、新的 ID（如 `yard-dusk`）和设计要求。示例为「保留公路，在 x=35、z=-25 附近添加两组沙袋和一座哨塔，避开车道，名称改为黄昏哨所」。查看提案后，输入 `YES` 才会写入 Unity。直接按回车只保留草稿。

也可直接调用命令。每次创建草稿都用新 ID。

```powershell
python tools/local_ai/maps.py draft trial-yard yard-west --prompt "在西侧增加两间土屋，房屋之间留 10 米空地"
python tools/local_ai/maps.py diff yard-west
python tools/local_ai/maps.py apply yard-west
```

## 接入自己的 Harness

已有模型调用流程可以跳过内置客户端。先运行 `list` 取地图 ID，读取对应 `Resources/Maps/<id>.json` 和 `schema` 返回的提案 JSON Schema。让模型生成操作列表，以 UTF-8 从标准输入传给 `draft <底图ID> <新ID> --proposal -`。也可把 `-` 换成提案文件路径。检查返回的 `changes`，再决定是否调用 `apply <新ID>`。

```json
{"ops":[
  {"op":"edit","index":0,"angle":45},
  {"op":"add","kind":"crate","x":35,"z":-12},
  {"op":"terrain","x":49,"z":-14,"radius":14,"delta":2.5}
]}
```

| 命令 | 效果 |
| --- | --- |
| `list`、`check [地图ID]` | 列出并验证资源地图，指定 ID 时只检查该图 |
| `schema` | 输出提案结构及允许的物件、字段、数值范围 |
| `draft` | 验证提案，在原图副本上依次应用操作，验证结果并保存草稿 |
| `diff` | 重新计算预览，给出物件修改前后值、道路和地形变化 |
| `apply` | 复核原图和提案，创建一份 v2 地图，保留原图和草稿 |

除交互模式外，成功返回 UTF-8 JSON 和退出码 0。数据或连接错误返回非零值，错误信息写入标准错误。只有 `models` 和自然语言请求会访问本机模型。工具仅连接 HTTP 回环地址，无代理、重定向或云 API 回退。模型服务会收到当前地图、操作规则和用户要求。请在服务端选择本地权重并关闭远端转发，工具无法约束其内部行为。

### 地图约定

- 坐标以米为单位，向右为正 x，向下为正 z。x 在 −64 至 64，z 在 −76 至 40。出生角 0° 朝上，终点半径 0 表示关闭。
- `add`、`edit`、`remove` 操作物件。索引从 0 开始，删除后重新编号。每图最多 256 个物件，士兵、坦克和飞机合计最多 32 个。
- `addRoad`、`removeRoad` 操作道路。每条路有 2–64 个点，相邻距离至少 0.5 米。每图最多 32 条道路。
- `spawn`、`goal` 设置出生点和终点。`rename` 修改显示名称，默认使用新 ID。地图 ID 最长 32 位，只用小写字母、数字、连字符、下划线，首位为字母或数字。
- `terrain` 的 `delta` 是中心高度变化量，正值抬高、负值下挖。写入 33 × 30 的高程网格，按分米量化，限制在 −4 至 8 米。
- 原图、草稿或输出路径发生冲突时，换一个新 ID 重新创建草稿。使用 Unity 保存仍在编辑的内容后再生成提案。通过数据校验仍需试驾，特别检查出生点、转弯空间、坡度和终点可达性。

运行 `python -m unittest discover -s tools/local_ai -v` 测试本机模拟服务、数据约束和文件保护。测试使用临时目录，无需 GPU、Unity 或在线模型。
