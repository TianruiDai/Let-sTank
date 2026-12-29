# 雨燕号 · Let's Tank

**Unity 6.3 LTS　/　v0.30.0-preview.2　/　Windows PC　/　1–4 人**

[![Unity 与旧版回归](https://github.com/TianruiDai/Let-sTank/actions/workflows/unity-regression.yml/badge.svg)](https://github.com/TianruiDai/Let-sTank/actions/workflows/unity-regression.yml)

和朋友钻进同一辆谢尔曼，开车、转炮塔、搬运炮弹、调无线电。履带断了，带上扳手从舱盖爬出去。装填手能接替驾驶员，炮手也能下车修车。

主分支以 [Unity 原生工程](Unity) 为开发入口。当前是迁移预览版，包含四人局域网和 Unity Relay 公网房间代码。**Windows 成品与真实公网连接仍待实机验收**。下面的 v0.22 下载只用于对照。

[协作与美术上传](CONTRIBUTING.md) · [Unity 技术说明和验收表](docs/UNITY.md) · [车组规则](Unity/Assets/LetsTank/Runtime/Simulation) · [测试](Unity/Assets/LetsTank/Tests) · [Blender 源文件](art/masters)

## 第一次打开

| 工具 | 项目版本 | 用途 |
| --- | --- | --- |
| Unity Editor | [6000.3.10f1](https://unity.com/releases/editor/whats-new/6000.3.10f1) | 在 Unity Hub 里安装，团队使用同一补丁版本 |
| URP | 17.3.0 | 包管理器按工程清单解析 |
| Blender | [4.3.2](https://download.blender.org/release/Blender4.3/) | 修改模型时安装，直接运行工程无需安装 |
| Node.js / .NET SDK | 22 / 8 | 命令行回归测试，日常打开编辑器无需单独安装 |

1. 克隆完整仓库。也可以从 [main 下载源码 ZIP](https://github.com/TianruiDai/Let-sTank/archive/refs/heads/main.zip) 后解压。保留 `Unity/` 旁边的 `art/`。
2. 在 Unity Hub 中添加磁盘上的项目，选中 **Let-sTank/Unity** 目录。首次打开需要联网解析包。编辑器读取七套原版 GLB 并生成本机 Prefab。
3. 等待导入完成，选择 **Lets Tank → Open Hangar**，再按 **Play**。也可直接打开 [Hangar.unity](Unity/Assets/LetsTank/Scenes/Hangar.unity)。场景中的 Rainbird 在运行时创建车辆和战场，编辑模式预览模型请用 **Show stock prefabs**。
4. 制作 Windows 包时，安装 Windows 构建支持，关闭编辑器，双击 [Verify.cmd](tools/windows/Verify.cmd)。选 **1** 验证并打包，选 **2** 追加真实 Relay 测试，选 **3** 仅检查脚本。详情见 [Windows 和联机验收](docs/WINDOWS_RELAY.md)。

```bash
git clone https://github.com/TianruiDai/Let-sTank.git
cd Let-sTank
```

## 第一次试车

| 模式 | 建议路线 |
| --- | --- |
| 自由练车 | 准星对准左侧弹架点击拿弹，转向炮尾，按住左键推进炮膛。走到瞄具前点击入座，左键开炮，右键离座 |
| 北非试验场 | 选主炮，按 R 装穿甲弹或 F 装榴弹。对比墙体缺口、坦克部件和油桶连爆 |
| 北非交战 | 驾驶、还击和抢修。到无线电前入座，滚轮换台，等情报接收完毕，按 M 看地图，左键请求支援 |
| 练枪房 | 按 2 取冲锋枪，左键连射至空仓。试试在换弹时切枪、冲刺、跳跃或挥刀 |

WASD 行走，按住左 Ctrl 蹲入前舱，Shift 冲刺，空格跳跃或刹车。鼠标中键切换视角。1–4 收纳和取用物品。空手走到舱盖下，两次操作打开并爬出。车外右键瞄准，F 挥刀，B 包扎。按住 Q 选择表情。Esc 可改键、调整灵敏度、切换全屏、模拟损伤和更换模块。

## 多人试车

房主先选择地图，再打开 **多人车组**。每辆车最多四人，房主离开会结束对局。请使用同一份 Windows 包，旧版 WebRTC 房间与 Unity 版本不互通。

| 联机方式 | 房主 | 队友 |
| --- | --- | --- |
| 公网中继 | 用[已关联 Unity Cloud 的版本](docs/WINDOWS_RELAY.md)建房，按 Esc 复制房间码 | 选公网中继，输入房间码加入，无需交换 IP |
| 局域网 | 建房后按 Esc 查看房主 IPv4 和八位房间码 | 选局域网，输入地址和房间码。多网卡时使用队友可达的地址 |

单人和局域网无需 Unity Cloud。局域网直连使用未加密的 UDP 28722，仅用于可信网络，请勿向公网映射此端口。房间码仅发给队友。

## v0.22.0 回归基准

| 固定版本 | 入口 |
| --- | --- |
| 迁移前最后一次提交 | [fe43d2a](https://github.com/TianruiDai/Let-sTank/tree/fe43d2a987db1635a94cf609d0a9a13eef7733b4) · [regression/v0.22.0](https://github.com/TianruiDai/Let-sTank/tree/regression/v0.22.0) |
| 旧版 Windows 与离线 HTML | [LetsTank-v0.22.0-Project.zip](https://github.com/TianruiDai/Let-sTank/raw/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/LetsTank-v0.22.0-Project.zip) · [SHA-256](https://github.com/TianruiDai/Let-sTank/blob/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/SHA256SUMS) |
| 旧版实现 | [Three.js 源码](demo/solo) · [原始交接说明](docs/HANDOFF.md) · [联机协议](docs/ONLINE.md) |

新的玩法、场景和美术改动请进入 Unity 工程。保留旧版源码及导出件，方便回归。公开工程使用原版车组，不含五套受限的本地造型。本次迁移不发布网页版。
