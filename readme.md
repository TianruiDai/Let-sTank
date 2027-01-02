> **Windows x64 试玩 · v0.23.4「北岸撤离 06.4」**　[下载试玩](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Win64.zip)　·　[玩法手册](demo/rainbird07/开始试玩.txt)　·　[九枪离线图鉴](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Arsenal.html)　·　[开发记录](docs/NORTHBANK.md)

<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="Let’s Tank：北岸撤离 06.4。Windows x64 桌面试玩 v0.23.4，撤离路线从 A 铸钟厂经总邮局黄旗天线向北抵达 B 北岸撤离点。">
</p>

<p align="center">
  <a href="#下载与试玩"><b>下载试玩</b></a>　·　<a href="#玩法">玩法</a>　·　<a href="#枪械">枪械</a>
  　·　<a href="#北岸撤离">北岸撤离</a>　·　<a href="#项目结构">项目结构</a>
  　·　<a href="#开发接手">开发接手</a>
</p>

**和三名队友钻进同一辆坦克，把车从铸钟厂开到北岸。**《Let’s Tank》是一款第一人称坦克车组游戏：有人开车，有人操炮，有人守车首机枪；车被打坏、人被击倒，就得有人拎着扳手和绷带冲出去，再带着枪和补给回来。

当前发行版是 **v0.23.4 · 北岸撤离 06.4「靶场军械库」**，面向 Windows x64 的桌面试玩：单人可离线，最多四人联机。仓库里另有一套正在迁移的 Unity 6.3 LTS 工程；下面的玩法、枪械和关卡数据按当前可下载的桌面试玩版写成。

## 玩法

一局「北岸撤离」从一辆坦克和一条向北的路开始。南侧铸钟厂是 A 点，北岸撤离点是 B 点。全员活着并都在车内，由驾驶员把坦克开进 B 点 12 米内，任务完成；最后一名还能行动的队员倒下就失败，单人也没法自救。

<p align="center">
  <img src="assets/readme/northbank.webp" width="100%" alt="北岸撤离 06.4 驾驶位实机：车首窗口望向铸钟厂街道，HUD 显示白羽 100 生命、距北岸 864 米、油量 22.9 升。">
</p>

### 车组和键位

| 操作与键位 | 说明 |
| --- | --- |
| **开车**　`W A S D` / `空格` / `R` | 前进、倒车、转向、刹车、启停发动机。换向前先停稳；上坡按履带两端的高差算牵引，急转会掉速 |
| **主炮**　左键 / `Z` / `R` `F` | `Z` 变倍；空膛时按 `R` 装穿甲弹、`F` 装榴弹。也可离座从左侧弹架取弹，对准炮尾膛口按住左键推入 |
| **车首机枪**　左键 / `R` / `Z` | 连射会抬枪口、散开弹着；停火约一秒回正，`R` 换弹带 |
| **进出舱**　`E` | 停稳、收好手上物品后按 `E` 出舱；回车靠近车身任一侧中段按 `E`。车侧面向车身、没按住右键时 `E` 优先进舱；要向右探身，就先按住右键再按 `E` |
| **车外步战**　左键 / 右键 / `R` / `F` / `I` / `Z` | 开火、瞄准、换弹、近战、检视、切镜。`Q` / `E` 左右探身，`Shift` 跑，`Ctrl` / `C` 蹲；跑出速度后再按蹲键滑铲 |
| **枪架与物品**　左键 / `1–4` / `X` | 准星对准枪身拿取，每人四格，扳手、弹匣和补给也占格；`1–4` 选格，架前按 `X` 归还 |
| **搬补与搜身**　`G` | 残骸旁搬起补给箱，带回己方坦克旁卸载；靠近阵亡步兵按 `G` 搜备弹和绷带，每处一次 |
| **救护与检修**　`Y` / `H` / 扳手 | 腾出双手，同舱或车外 2.5 米内按住 `Y` 两秒包扎，耗 1 卷绷带、最多回 50 生命，不能自救。舱内空手按 `H` 灭火、修灯；履带或发动机坏了，带扳手对准检修点按住左键 3 秒 |
| **电台与地图**　`B` / `M` / `1–4` | 黄旗天线 15 米内按 `B` 收报；按 `M` 看地图，在覆盖区按 `1–4` 发敌情、补给、求救或撤回。电台可以跳过，不能呼叫友军增援 |

车外是另一套枪法。九把单兵武器里，北岸撤离开放 **M1911 墨锋、R-99 掠影、AK-47 烬牙、M1903A4 霜隼**四把，整车共用右侧枪架的四个挂位：走近对准枪身左键拿取，按 `1–4` 选格，架前按 `X` 归还。拿走的枪从架上消失，队友不能重复领取。扳手、手枪弹匣、炮弹和补给与枪共用这四格。其余五把枪只在射击场可用；商店和解锁尚未开放。

「我的装扮」里可以改名字、羽色（10 种）、眼型（4 种）、头饰（5 种）和服装（4 种），拖动角色能转着看。我方是鹅，敌方是红羽钢盔鸭；这套外观会跟着驾驶、搬东西和九把单兵武器走，联机时以房主接纳的成员资料为准。

### 四人联机

<p align="center">
  <img src="assets/readme/coop.webp" width="78%" alt="四人车组界面：呼号输入、公网直连与创建房间按钮，右侧是粘贴房间码或 LT5- 邀请的加入栏。">
</p>

全员使用 Windows 06.4（车组协议 19），从主菜单进「国王大道试玩 → 四人联机」，填呼号。每车最多 4 人，含房主；开局默认停火，房主核对名单后点「开始交战」。房主维护世界状态并下发快照或增量；有人意外掉线会自动重试，房主为其保留席位约 12 秒，主动离开则立即释放。房主退出后，其余队员回到建房、加房界面。Esc 不暂停联机战局。

| 方式 | 房主 | 队友 |
| --- | --- | --- |
| 公网直连 | 点「创建房间」，把 8 位房间码发给队友 | 粘贴房间码，点「加入房间」 |
| 局域网 / 虚拟组网 | 选对网卡的 IPv4 地址创建房间，点「复制邀请」 | 粘贴完整的 `LT5-` 邀请，保留大小写，点「加入房间」 |

公网走 PeerJS 信令和 WebRTC 数据通道，没有 TURN 中继；严格 NAT 或 UDP 受限时直连会失败，改走同一局域网或虚拟组网。局域网邀请只走本机选定网卡的 TCP + TLS 1.3，`127.0.0.1` 只适合同一台电脑；换网卡或重建房间后要重新发邀请。

## 枪械

九把单兵武器共用一套伤害、后坐、视场和瞄具规则。**射击场**里九选四：在出生点左侧的选枪桌按 `G`，先点下方格子，再点枪械；再按 `G` 或点「装备并返回」生效。默认配枪是 1 岚脉、2 熔炉、3 霁光、4 掠影；靶场不扣弹、不换弹，弹药显示 ∞。敌人会横移、跳跃、蹲起和滑铲；选枪桌上的「敌军停火」只停火，不停走位。**北岸撤离**只开放枪架上的四把；按住右键瞄准，`Z` 切镜，松开右键、停止射击后按 `I` 检视。

<p align="center">
  <img src="assets/readme/range-bench.webp" width="100%" alt="06.4 射击场选枪桌：九张枪械卡片列着中文名、型号、定位和瞄具，底部是随身四格与敌军停火开关。">
</p>

| 武器 | 节奏 | 弹匣 | 换弹 | 单发伤害（步/车/机） | 瞄具 · 举镜 |
| --- | --- | ---: | ---: | :---: | --- |
| L-27 岚脉 | 三连发 | 27 | 1.80 s | 35 / 11 / 4 | 1× 全息 / 2× · 183 ms |
| K-8 熔炉 | 霰弹 ×8 | 8 | 2.50 s | 17×8 / 4×8 / 2×8 | 1× 散布环 / 红点 · 165 ms |
| H-6 霁光 | 半自动 | 12 | 2.00 s | 70 / 22 / 12 | 3× / 6× · 232 ms |
| R-99 掠影 | 全自动 | 30 | 1.60 s | 23 / 9 / 3 | 1× 全息 / 红点 · 156 ms |
| AK-47 烬牙 | 全自动 | 30 | 2.10 s | 42 / 17 / 9 | 2× 开口环 / 3× 细十字 · 214 ms |
| M1903A4 霜隼 | 栓动 | 5 | 2.20 s | 120 / 34 / 16 | 8× / 16× · 272 ms |
| M1911 墨锋 | 半自动 | 7 | 1.25 s | 52 / 14 / 3 | 机瞄 · 169 ms |
| 沙漠之鹰 惊雷 | 半自动 | 7 | 1.50 s | 105 / 26 / 7 | 机瞄 · 196 ms |
| 汤普森 回声 | 全自动 | 30 | 1.75 s | 27 / 10 / 2 | 红点 / 2× · 214 ms |

伤害按每发直接命中计算，单位是生命值；熔炉的一发是 8 枚弹丸，分开判定。九把枪对坦克装甲的伤害都是 0，反装甲交给主炮的穿甲弹和榴弹。表中的「举镜」是举枪动画时长，单位为毫秒。

节奏明细：岚脉三发间隔 68 ms、第三发后冷却 260 ms；掠影约 900 发/分，烬牙和汤普森约 600 发/分；霜隼每次射击后要 1.10 s 拉栓。半自动和霰弹的单击冷却分别是墨锋 0.22 s、惊雷 0.43 s、霁光 0.245 s、熔炉 0.62 s。

- **掠影**的 1× 全息沿用 61° 肩射视野，红点保留 76°；关卡镜座显示余弹，剩 6 发变橙，射击场显示 ∞。初段后坐轻，持续射击缓慢上抬。
- **烬牙**的 2× 是开口环，3× 是细十字；腰射时显示三维激光，举镜后淡出。首发射击较轻，三到五发短点射最稳；长连射明显上扬，3× 有额外托肩补偿。
- **霜隼**每射一发会短暂放下瞄具完成拉栓，右键不松也会再抬起；先用 8× 找到目标，再切 16×。两把手枪用枪模自带的照门和准星，没有光学镜层。
- 每把枪在本局独立记住镜具选择，切枪和换弹都保留。切换只改瞄具，不改弹匣、伤害、射速和换弹时长；举枪、收镜和切镜时，视场与鼠标响应按同一视角连续缩放。
- 北岸备弹：掠影开局 45 发、烬牙 30 发。阵亡机枪手可补给掠影 60 发，其他步兵 30 发；阵亡狙击手可补给烬牙 20 发，其他步兵 10 发。

<p align="center">
  <img src="assets/readme/arsenal.webp" width="100%" alt="九枪离线图鉴中的 AK-47 烬牙：左侧是三维枪模、举镜 214 ms 与全自动数据，右侧是 3× 细十字瞄具与移动靶视野。">
</p>

[九枪离线图鉴](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Arsenal.html) 随 v0.23.4 一起发布。九把枪都能拖动旋转、查看数据和举镜视野；七把带光学镜的可以切换两套瞄具，两把手枪展示机瞄。枪模、镜框和切镜来自游戏同一套模块，页面里的配装只做预览，不会写回游戏。

## 北岸撤离

目标只有一条：全组活着，把坦克开到北岸 B 点。起点 A 在铸钟厂，出发时任务标记距北岸 864 米。A、B 之间不用占点，也不用开电台；电台只把局部地图和四种预设电文共享给车组。

<p align="center">
  <img src="assets/readme/northbank-map.webp" width="100%" alt="战术地图：A 铸钟厂在左下，B 北岸撤离点在右上，右侧列出距撤离点 864 米、方位 005°、首个信号点总邮局与车组物资。">
</p>

- **地形**：可玩范围沿 X 为 −400～400 米、沿 Z 为 −464～464 米，共 742,400 平方米。北岸要向北开，两座桥和东侧浅滩都能过河。雾效按相机到物体的实际距离计算，约 82 米融进天空。
- **开局兵力**：470 栋房屋、206 名步兵、24 辆作战坦克、2 架巡逻机。五道铁丝网各配 4 名步枪手、2 名机枪手和 1 名狙击手，已经算在 206 人里，开局就会开火。
- **视线**：步枪手最远 43 米发现目标；机枪手、狙击手和重型坦克 56 米；轻、中型坦克 43 / 50 米。建筑和树干会挡视线，低矮灌木能穿过但挡不住子弹。
- **铁丝网**：从起点沿主街向北约 80 米遇到第一道，认黄黑警示牌和红布条。先清两翼守军，停稳后带扳手出舱，在 2.52 米内对任意一段按住左键 4 秒；移动准星或松手都会中断。三段会一起倒伏，不耗零件；炮击和撞击打不开带警示牌的网。
- **补给**：维修院、残骸旁和阵亡步兵身上都有。一个残骸补给箱含 24 升燃油、3 发炮弹、80 发机枪弹、3 个零件、1 卷绷带和 1 份灭火剂，必须搬回己方坦克旁卸下才入库。油桶在车内电台下方，对准加油口按住左键加注。
- **增援**：每累计 50 秒交战时间调度一波；停火期间暂停计时，收报和拆网不刷兵。步兵会横移、蹲伏、探头，坦克会找掩体、换射位，巡逻机和增援机从侧面切入。实际到场数量受道路和预备队限制（池子：80 名步兵、9 辆坦克、4 架飞机）。

<details>
<summary><b>增援波次表</b></summary>

| 波次 | 累计交战时间 | 步兵 | 坦克 | 飞机 |
| --- | ---: | ---: | --- | ---: |
| 1 | 50 秒 | 8 | 无 | 0 |
| 2 | 100 秒 | 10 | 轻型 | 0 |
| 3 | 150 秒 | 12 | 中型 | 0 |
| 4 | 200 秒 | 14 | 中型 | 1 |
| 5 | 250 秒 | 16 | 中型、轻型 | 1 |
| 6 起 | 每 50 秒 | 18 | 重型、中型 | 2 |

</details>

### 本版要点

- 九把单兵武器统一成「中文名 + 原型号」的叫法，原先没有中文名的型号这次补齐；射击场扩成九选四的选枪桌，选枪期间暂停模拟，确认时才提交四个不同的武器编号与停火设置，复活和重置计分保留本轮配枪。
- R-99 掠影沿用「潮汐」涂装，AK-47 烬牙沿用「赤隼」涂装；两把枪都在北岸枪架与射击场里，带各自的后坐、举镜和切镜节奏。
- 两把手枪按实际枪模校准举枪高度与俯仰，前准星、照门缺口和枪管射线对在一条视线上；冲锋枪 1× 收紧镜框和点环，2× 与栓狙 8× / 16× 保持原样。探身时准星和照门随视角一起转动。
- 继续沿用 06.1 的鼠标捕获修复：游戏中隐藏系统光标，按 Esc、失焦或退出时归还；打开维修工坊时按需显示虚拟指针。
- Release 里附了一份九枪离线图鉴，不启动游戏也能查枪模、数据和瞄具。

## 下载与试玩

Windows 10 / 11 x64。把试玩包完整解压到一个新目录，双击 `LetsTank-Bellfoundry-win-x64.exe`。

<p align="center">
  <img src="assets/readme/title.webp" width="100%" alt="06.4 主菜单：国王大道试玩、射击场、设置按钮，右侧是白羽鹅和「我的装扮」。">
</p>

| 下载 | 内容 |
| --- | --- |
| [LetsTank-Northbank06.4-Win64.zip](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Win64.zip) · 25.1 MB | Windows 试玩包，含 `LetsTank-Bellfoundry-win-x64.exe` |
| [LetsTank-Northbank06.4-Arsenal.html](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Arsenal.html) · 2.3 MB | 九枪离线图鉴，下载后用支持 WebGL 2 的桌面浏览器打开 |
| [LetsTank-Northbank06.4-Source.zip](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/LetsTank-Northbank06.4-Source.zip) · 73.5 MB | 本版源码包 |
| [SHA256SUMS](https://github.com/TianruiDai/Let-sTank/releases/download/v0.23.4/SHA256SUMS) | 以上文件的 SHA-256 |

- 第一次启动：主菜单点「国王大道试玩」，再选「单人试车」，会直接坐在驾驶位；想先练枪就进「射击场」。全程第一人称，进场后鼠标只控制视角；`Esc` 释放鼠标并打开菜单，继续游戏后重新隐藏。
- 需要 Microsoft Edge WebView2 Runtime（Evergreen x64）和支持 WebGL 2 的显卡驱动；试玩 EXE 未签名。单人离线，不需要 Unity。
- 完整默认键位、第一趟路线和设置项在 [开始试玩](demo/rainbird07/开始试玩.txt)；版本与构建记录在 [docs/NORTHBANK.md](docs/NORTHBANK.md)；桌面版短说明在 [demo/rainbird07/README.md](demo/rainbird07/README.md)；[Release 页面](https://github.com/TianruiDai/Let-sTank/releases/tag/v0.23.4) 有全部附件。

## 项目结构

<p align="center">
  <img src="assets/readme/project-map.svg" width="100%" alt="工程地图：桌面试玩线的 overlay 经 rebuild.py 和冻结的 demo/solo 合成到 .lets-tank 暂存目录，产出 Windows 试玩 EXE 与九枪图鉴；Unity 工程线从 Hangar.unity 经 TankGame 进入 CrewSession，再到 Simulation、Battlefield、Presentation 与 CrewRoom，经 LanRelay 或 UnityRelay 联机，地图走 Maps 程序集与编辑器工作台。两条线共用 art、tools、docs、.codebuddy/skills 与 EditableArt。">
</p>

**两条线怎么走：** 桌面试玩线把 `demo/rainbird07/Build/overlay` 覆盖到冻结的 `demo/solo` 底座上，由 `Build/rebuild.py` 产出 Windows 试玩 EXE 和九枪图鉴；Unity 线是 `Unity/` 里的独立工程，入口 `Hangar.unity`，运行规则由 `TankGame → CrewSession → Simulation / Battlefield / CrewRoom` 推进，联机走局域网或 Unity Relay。两条线共用 `art/`、`tools/`、`docs/` 和项目技能，运行时不互通，联机协议也不互通。

```text
Let-sTank/
├─ demo/
│  ├─ rainbird07/                 当前桌面试玩「北岸撤离 06.4」
│  │  ├─ Build/overlay/src/       桌面玩法源码：规则、武器、关卡、HUD、联机
│  │  ├─ Build/overlay/arsenal/   九枪离线图鉴页面
│  │  ├─ Build/overlay/tests/     补充回归
│  │  ├─ Build/overlay/windows/   WebView2 宿主、输入与专用邀请
│  │  ├─ Build/rebuild.py         合并、测试、构建 EXE 与图鉴
│  │  ├─ Build/manifest.json      版本、资源哈希、基线提交
│  │  └─ 开始试玩.txt · README.md
│  └─ solo/                       冻结的 v0.22.0 网页底座
├─ Unity/                         Unity 6.3 LTS 原生迁移工程
│  └─ Assets/LetsTank/
│     ├─ Scenes/Hangar.unity      唯一入口场景
│     ├─ Runtime/                 Simulation · Battlefield · Networking · Presentation · Maps
│     ├─ Editor/                  MapWorkbench · StockArtImporter · ProjectSetup · TeamAssets
│     ├─ Resources/Maps/          bellfoundry-* · dune-pass · trial-yard
│     └─ Tests/                   EditMode / PlayMode
├─ art/                           模型母版、生成源与运行时 GLB
│  ├─ masters/ · src/ · rainbird07/ · bellfoundry/
│  └─ runtime/                    rainbird07 · bellfoundry · frontline
├─ tools/
│  ├─ dev/                        start.py · modeling.py · CodeBuddy 启动与检查
│  ├─ local_ai/                   地图草稿 CLI、MCP 与离线示例
│  ├─ bellfoundry/                关卡、枪械与装甲生成脚本
│  ├─ regression/                 Unity 资源检查与 .NET 规则回归
│  └─ windows/                    Verify.cmd · package-windows.ps1 · Relay 验收
├─ EditableArt/                   Forge.blend · FrontRuins.blend
├─ docs/                          NORTHBANK · MODELING · UNITY · SCENE_WORKBENCH · LOCAL_AI …
├─ .codebuddy/skills/             tank-development · tank-maps · tank-modeling
├─ teach/                         Unity 开发教学归档
├─ assets/readme/                 README 视觉素材
└─ LetsTank.cmd · Start-LAN.cmd · AGENTS.md · GLOSSARY.md · CONTRIBUTING.md
```

## 开发接手

先决定要改哪条线：

| 要改什么 | 主目录 | 先看 |
| --- | --- | --- |
| 桌面试玩：玩法、枪械、北岸关卡、HUD、联机 | `demo/rainbird07/Build/overlay/` | `Build/rebuild.py` |
| Unity 预览：迁移工程、地图工作台、原生运行时 | `Unity/`、`tools/local_ai/` | Unity Hub、`tools/dev/start.py check` |
| 模型、贴图和生成源 | `art/`、`tools/bellfoundry/`、`EditableArt/` | [docs/MODELING.md](docs/MODELING.md) |

### 桌面试玩线

源码在 `demo/rainbird07/Build/overlay`，`demo/solo` 是冻结的 v0.22.0 底座。`Build/rebuild.py` 把两者和四份场景数据合进 `.lets-tank/rainbird07-*` 临时目录，跑 Node 回归，再生成 EXE 和 `dist/Arsenal.html`。`.lets-tank/` 不入库；要改东西就改源码，再重新跑构建脚本。

需要的环境：Python 3.10+、Node.js 22.12+ 或 24、npm、Go 1.25.7（首次构建要解析 npm 和 Go 依赖；装了 `go-winres` 可用 `GO_WINRES` 指定路径）。在仓库根目录执行：

```powershell
python demo/rainbird07/Build/rebuild.py .
```

最后一行会打印可执行文件路径。只复跑某一组回归时，进暂存目录用 `node --test`；完整列表在 [docs/NORTHBANK.md](docs/NORTHBANK.md) 的「构建与验证」里。

```powershell
node --test optic.test.mjs weaponTouch.test.mjs response.test.mjs
node --test tests/drill.test.mjs tests/newArms.test.mjs tests/newGlass.test.mjs
```

常用改动对应这些文件：

| 要改什么 | 看哪里 |
| --- | --- |
| 枪械数值、弹匣、换弹、倍率选择 | `src/kit.js`（`guns`、`selectors`、`opticPower`、`weaponFov`）、`src/weapons.js`（伤害档位、`tuning` 后坐、`auto` 连射节奏） |
| 瞄具、切镜与视场响应 | `src/optic.js`、`src/optic.css`、`src/northOptics.js`、`src/response.js` |
| 枪模、涂装、举镜与检视 | `src/arms.js`、`src/longarm.js`、`src/armouryFinish.js`、`src/forgeMotion.js`、`src/rangeArms.js`、`src/rangeGlass.js` |
| 射击场与选枪桌 | `src/benchMenu.js`、`src/benchMesh.js`、`src/drill.js` |
| 北岸地貌、道路与任务 | `src/escapeCity.js`、`src/escapeForest.js`、`src/escapeRiver.js`、`src/escapeMap.js`、`src/escapeMission.js` |
| 敌军、增援、装甲与空袭 | `src/opposition.js`、`src/patrols.js`、`src/reinforcements.js`、`src/armourCover.js`、`src/airRelief.js` |
| 联机 | `src/crewHost.js`、`src/crewRange.js`、`src/crewDelta.js`、`src/crewSession.js`、`src/crewPrivate.js`；桌面宿主在 `Build/overlay/windows/crew*.go` |
| 菜单、HUD 与配色 | `src/index.html`、`src/gooseMenu.css`、`src/gooseHud.css`、`src/northMenu.css`、`src/fieldTheme.css` |

给武器库加一把枪，按这个顺序改：

1. `src/kit.js`：在 `guns` 里写射速、弹匣和换弹；在 `gunModels` 和 `gunTitles` 里补型号与中文名。需要可切换瞄具就加进 `selectors`，并补 `opticPower` 与 `sightLabel`；要进北岸枪架，还要改 `rackGuns`（枪架只有四个挂位）。
2. `src/weapons.js`：在 `weapons` 表里写伤害档位（`directDamage` 从这里取数），在 `tuning` 里调镜头上跳与侧摆，全自动武器再补 `auto` 连射节奏。
3. 模型与第一人称：长枪进 `src/longarm.js`，手枪进 `src/pistol.js`，再接到 `src/arms.js`；新瞄具看 `src/optic.js`、`src/northOptics.js` 和 `src/rangeGlass.js`。
4. 射击场：在 `src/benchMenu.js` 的 `rows` 加卡片；离线图鉴在 `arsenal/view.js` 的 `info` 里加对应条目。
5. 测试和文档一起补：`optic.test.mjs`、`tests/kit.test.mjs`、`tests/newArms.test.mjs`、`tests/newGlass.test.mjs` 按改到的部分选；同步 `docs/NORTHBANK.md`、`demo/rainbird07/开始试玩.txt` 和 `demo/rainbird07/README.md`。

单机和联机共用 `kit.js`、`weapons.js` 的规则，房主在 `crewHost.js` 里校验动作、维护共享状态；改数值或新操作时两边一起过。联机协议是 19，桌面版和 Unity 客户端进不了同一间房。

### Unity 迁移线

`Unity/` 是另一套产品线，当前标注 `v0.30.0-preview.2`，目标是 Windows PC、1–4 人车组。用 Unity Hub 以 **6000.3.10f1** 打开 `Unity/`（URP 17.3.0，Blender 4.3.2 只在改模型时用），打开 `Hangar.unity`，顶部菜单选 **Lets Tank → Open Hangar**，再按 Play。首次导入会从 `art/runtime/rainbird07` 生成八套 Prefab，模型和 `.meta` 要成对提交。

- **运行时**：`TankGame` 只做输入采样、相机和面板；`CrewSession` 统一管理 `Poll → Submit → Advance`，`Advance` 内按固定步进执行 `BeforeTick → Sim.Step → Consume → Broadcast`（单人或房主）。`Simulation` 和 `Battlefield` 管规则，`Presentation` 管 HUD、模型和音频，`CrewRoom` 经 `ICrewTransport` 接 `LanRelay`（局域网 UDP）和 `UnityRelay`（Unity Relay）。细节在 [docs/UNITY.md](docs/UNITY.md)。
- **地图**：`Resources/Maps/` 存地图 JSON，`Maps/` 是独立程序集；顶部菜单 **Lets Tank → 地图工作台 Map Workbench** 可以编辑试炼场、沙丘关口和 Bellfoundry 地图，2D 与 3D 共享草稿，保存后直接进 Hangar 试玩。工作台与快捷键见 [docs/SCENE_WORKBENCH.md](docs/SCENE_WORKBENCH.md)。Unity 工程里的地图不会改动桌面试玩的北岸地貌和任务。
- **本地 AI 与地图 CLI**：根目录的 [LetsTank.cmd](LetsTank.cmd) 菜单可以查本机环境、启动连接本地模型的 CodeBuddy Code、用中文起草地图提案、审阅并另存草稿；命令行用 `python tools/local_ai/maps.py`，MCP 入口是 `tools/local_ai/mcp_maps.py`。草稿只写 `.lets-tank/drafts/`，`apply` 才落到 Unity。模型地址只接受本机回环地址，步骤和限制见 [docs/LOCAL_AI.md](docs/LOCAL_AI.md)。
- **验证**：根目录运行 `python tools/dev/start.py check`；有 .NET 缓存时再跑 `python tools/dev/start.py full`；关闭编辑器后在 Windows 上跑 `python tools/dev/start.py unity`。Unity Test Runner 的 EditMode 与 PlayMode、Windows 打包和 Relay 验收合在一起是 `.\tools\verify-unity.ps1 -BuildWindows`，两步细节见 [docs/UNITY.md](docs/UNITY.md) 与 [docs/WINDOWS_RELAY.md](docs/WINDOWS_RELAY.md)。

### 模型、地图与提交约定

- 新建、替换、优化或验收任何 3D 资产之前，先读 [docs/MODELING.md](docs/MODELING.md) 和 [.codebuddy/skills/tank-modeling/SKILL.md](.codebuddy/skills/tank-modeling/SKILL.md)。项目使用固定版 `xsaku-astra63-modeling 270101v3 / V7`，执行 `python tools/dev/modeling.py` 可以把指南和参考缓存到 `.lets-tank/skills/`；离线时沿用项目内流程，在交付里写明未验项。建模后要在真实机位复查：驾驶镜、步行第一人称、第三人称和联机队友视角各看一遍。
- 生成入口分得清：枪械与配色走 `tools/bellfoundry/forge_armoury.py`，生成的 `guns.glb.gz` 放到 `art/runtime/frontline/`；废墟走 `front_ruins.py`，可编辑工程是 `EditableArt/FrontRuins.blend`；车体装甲走 `field_armor.py`（桌面）和 `unity_armor.py`（Unity）。桌面角色与手套在暂存目录里用 `node makeFieldCrew.mjs`、`node makeForgeHands.mjs` 重建，再把生成的 `fieldCrew.glb.gz`、`ForgeHands.glb.gz` 同步回 `Build/overlay/src`；`art/runtime/frontline/` 里对应保存为 `fieldCrew.glb.gz` 和 `hands.glb.gz`。舱内几何改动后跑 `node makeStationPack.mjs`。
- `Build/manifest.json` 记录并校验 `art/runtime/rainbird07/` 的八套运行时模型（含手模）和 `art/rainbird07/liner.json` 的基线哈希，这些文件不要覆盖。`art/local/` 放受限的本地素材，不入库；桌面前线美术随 `Build/overlay/src` 发布。
- 地图 `.json` 和 `.meta` 成对提交；在 Unity 里新建、移动、重命名资源时在编辑器里做。`.lets-tank/` 已进 `.gitignore`，只放草稿、构建和日志。
- 改玩法时另加测试，保留 `demo/solo` 和 v0.22.0 的冻结基准，不用改基准去迎合新结果。提交写清改了什么、怎么复现、测试通过 / 失败 / 跳过的数量；视觉改动附同机位前后图，网络改动尽量两台机器各验一次。

## 继续阅读

- [国王大道 · 北岸撤离](docs/NORTHBANK.md)　当前桌面试玩的主文档：关卡规则、增援波次、源码索引、构建与实机验收清单。
- [开始试玩](demo/rainbird07/开始试玩.txt)　默认键位、第一趟路线、联机、拆网、修车与补给。
- [建模与实机验收](docs/MODELING.md) · [雨燕 07 资产](art/rainbird07/README.md)　固定建模流程、枪模与角色记录。
- [场景工作台与模块说明](docs/SCENE_WORKBENCH.md) · [用本地 DeepSeek 改地图](docs/LOCAL_AI.md)　Unity 地图工作台、CodeBuddy 本地模型、地图 CLI 与 MCP。
- [Unity 技术说明](docs/UNITY.md) · [Windows 和联机验收](docs/WINDOWS_RELAY.md)　Unity 运行时结构、回归、Windows 打包与 Relay 验收。
- [雾港 · 铸钟街](docs/BELLFOUNDRY.md)　Bellfoundry 关卡、双闸行动和旧版开发记录。
- [协作与美术上传](CONTRIBUTING.md) · [领域词汇](GLOSSARY.md) · [AGENTS.md](AGENTS.md)　提交约定、术语与 agent 入口。

---

<p align="center">
  <b>把车开到北岸。</b>　<a href="#下载与试玩">下载 v0.23.4</a>　·　<a href="demo/rainbird07/开始试玩.txt">开始试玩</a>　·　<a href="#开发接手">接手开发</a>
</p>
