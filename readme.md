<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="雨燕号 · Let’s Tank：Unity 6.3 LTS 原生迁移预览 v0.30.0-preview.2。和朋友钻进同一辆谢尔曼：开车、转炮塔、搬炮弹、调无线电。Windows 成品与真实公网连接仍待实机验收。">
</p>

<p align="center">
  <a href="#第一次打开"><b>第一次打开</b></a>
  　·　<a href="#第一次试车">第一次试车</a>
  　·　<a href="#多人试车">多人试车</a>
  　·　<a href="#v0220-回归基准">v0.22.0 回归基准</a>
  　·　<a href="docs/UNITY.md">Unity 技术说明</a>
  　·　<a href="CONTRIBUTING.md">协作与美术</a>
</p>

> **开发预览，不是成品。** 主分支以 [Unity 6.3 LTS 原生工程](Unity) 为开发入口，版本为 `v0.30.0-preview.2`，面向 Windows PC、1–4 人车组。四人局域网与 Unity Relay 公网房间代码已接入；**Windows 成品与真实公网连接仍待实机验收**。想立刻开一局，请先取已验证的 [v0.22.0 旧版离线包](#v0220-回归基准)——它用于回归对照，不是 Unity 预览。

<p align="center">
  <img src="assets/readme/crew-postcard.webp" width="100%" alt="项目美术：沙漠里的绿色 M4A3 谢尔曼雨燕号，身旁是戴护目镜、抬手敬礼的胖坦克兵，远处有棕榈、台地与飞机剪影">
</p>

<p align="center"><sub><b>雨燕号与车组</b>　项目美术 · v0.22.0 暂停页合影；Unity 预览沿用原版车组与七套模型。</sub></p>

**和朋友钻进同一辆谢尔曼。** 开车、转炮塔、搬运炮弹、调无线电；履带断了，带上扳手从舱盖爬出去。装填手能接替驾驶员，炮手也能下车修车。

## 第一次打开

| 工具 | 项目版本 | 用途 |
| --- | --- | --- |
| Unity Editor | [6000.3.10f1](https://unity.com/releases/editor/whats-new/6000.3.10f1) | 在 Unity Hub 里安装，团队使用同一补丁版本 |
| URP | 17.3.0 | 包管理器按工程清单解析 |
| Blender | [4.3.2](https://download.blender.org/release/Blender4.3/) | 修改模型时安装，直接运行工程无需安装 |
| Node.js / .NET SDK | 22 / 8 | 命令行回归测试，日常打开编辑器无需单独安装 |

1. 克隆完整仓库，或从 [main 下载源码 ZIP](https://github.com/TianruiDai/Let-sTank/archive/refs/heads/main.zip) 后解压。**保留 `Unity/` 旁边的 `art/`。**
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
| 北非试验场 | 选主炮，按 `R` 装穿甲弹或 `F` 装榴弹。对比墙体缺口、坦克部件和油桶连爆 |
| 北非交战 | 驾驶、还击和抢修。到无线电前入座，滚轮换台，等情报接收完毕，按 `M` 看地图，左键请求支援 |
| 练枪房 | 按 `2` 取冲锋枪，左键连射至空仓。试试在换弹时切枪、冲刺、跳跃或挥刀 |

- **走动与视角**　`WASD` 行走，按住左 `Ctrl` 蹲入前舱，`Shift` 冲刺，`空格` 跳跃或刹车；鼠标中键切换视角。
- **物品与舱盖**　`1–4` 收纳和取用物品。空手走到舱盖下，两次操作打开并爬出；车外右键瞄准，`F` 挥刀，`B` 包扎。
- **表情与菜单**　按住 `Q` 选择表情；`Esc` 可改键、调整灵敏度、切换全屏、模拟损伤和更换模块。

## 多人试车

房主先选择地图，再打开 **多人车组**。**每辆车最多四人**，房主离开会结束对局。请使用同一份 Windows 包，旧版 WebRTC 房间与 Unity 版本不互通。

- **公网中继**　房主用[已关联 Unity Cloud 的版本](docs/WINDOWS_RELAY.md)建房，按 `Esc` 复制房间码；队友选公网中继，输入房间码加入，无需交换 IP。
- **局域网**　房主建房后按 `Esc` 查看房主 IPv4 和八位房间码；队友选局域网，输入地址和房间码，多网卡时使用队友可达的地址。

> **局域网只用于可信网络。** 单人和局域网无需 Unity Cloud。局域网直连使用未加密的 UDP 28722，请勿向公网映射此端口；房间码只发给队友。

## v0.22.0 回归基准

**想立刻上手，先取这一版。** 这是迁移前最后一次提交，包含已验证的旧版 Windows 与离线 HTML 工程包，以及仍用于回归的 Three.js 源码。

| 固定版本 | 入口 |
| --- | --- |
| 迁移前最后一次提交 | [fe43d2a](https://github.com/TianruiDai/Let-sTank/tree/fe43d2a987db1635a94cf609d0a9a13eef7733b4) · [regression/v0.22.0](https://github.com/TianruiDai/Let-sTank/tree/regression/v0.22.0) |
| 旧版 Windows 与离线 HTML | [LetsTank-v0.22.0-Project.zip](https://github.com/TianruiDai/Let-sTank/raw/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/LetsTank-v0.22.0-Project.zip) · [SHA-256](https://github.com/TianruiDai/Let-sTank/blob/94f8a566d0fe45b9238415ccc1eb9cccc313d808/downloads/SHA256SUMS) |
| 旧版实现 | [Three.js 源码](demo/solo) · [原始交接说明](docs/HANDOFF.md) · [联机协议](docs/ONLINE.md) |

新的玩法、场景和美术改动请进入 Unity 工程。公开工程使用原版车组，不含五套受限的本地造型；本次迁移不发布网页版。

**继续读代码：** [车组规则](Unity/Assets/LetsTank/Runtime/Simulation) · [测试](Unity/Assets/LetsTank/Tests) · [Blender 资产库](art/README.md) · [Blender 源文件](art/masters) · [协作与美术上传](CONTRIBUTING.md) · [Unity 技术说明与验收表](docs/UNITY.md)

---

<p align="center">
  <b>编辑器准备好了？</b>　<a href="#第一次打开">从 Unity 预览开始</a>　·　<a href="docs/UNITY.md">查看验收表与迁移边界</a>
</p>
