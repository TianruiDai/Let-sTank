# 雨燕号 · Blender 资产库

## 铸钟街 · 城市战地图资产

原创雨夜英伦工业港口风格的共享模块库、贴图与导入管线位于 [bellfoundry](bellfoundry/README.md)，与角色及旧版资产相互独立。

## 当前默认模型 · 雨燕 07

[八套 Blender 母版](masters) 对应 [八套运行资源](runtime/rainbird07)。Unity 自动导入它们。修改前请先看 [编辑、导出与回归指南](rainbird07/README.md)。

## 历史记录 · v0.22.0 武器与动作预览

以下说明对应旧版独立工作树。七套基准运行资源保留在 [runtime](runtime) 顶层。在 `demo/solo` 执行 `npm ci` 后，回到仓库根目录运行 `node art/src/gallery.mjs`，打开 `art/generated/Gallery.html` 查看模型。

游戏和展台共用 `demo/solo/src/crewCry.js`。载入仓库中的原版车组时，它会在内存中把站立哭泣改为坐姿。直接打开 `crew.blend` 仍会看到旧动作。需要在 Blender 中编辑坐姿时，可用 `art/src/crew.py` 重新生成车组。

**检查鸭子坐**　在展台选「哭泣」，游戏里按住 Q 选「呜呜呜」。从侧面看膝盖是否在身前，再从正面看双脚是否折到两侧。三次抽泣后，双手应从脸旁落到地面，再撑起身体。检查完整的三秒动作，特别留意裙摆、靴底和地面的接触。

**检查持枪**　在练枪房来回切换手枪和长枪，分别看站立、蹲走、瞄准和换弹。先核对握把与托枪手的位置，再看肩、肘、腕的连线。枪托离肩过远时检查 `demo/solo/src/playerPose.js` 中的 `holdWeapon` 和 `crewMates.js` 的枪身定位，保留原有的上臂和前臂骨长。

以下选角和第一人称展台功能需要额外的授权素材。准备好 `art/local/` 后运行 `node art/src/gallery.mjs --local`。打开生成的展台会先显示「第一人称」托弹动作。下方可以切换空手、行走、跑步、交互、加油、维修或武器姿势。右侧切换造型，右上角暂停。该页与游戏共用手臂、武器和道具的动画代码。

在「模型展台.html」的「武器」里旋转查看四种枪和匕首。`src/guns.py` 的 `sweet_shop()` 按活动零件分配配色和原创动物徽章。枪械保留原挂点、机械瞄具和枪口。星糖匕首由 `demo/solo/src/knifeMesh.js` 生成单个顶点色网格，展台和游戏复用同一份几何。修改后运行 `node art/src/gallery.mjs --local` 更新展台。

「全身与表情」的步行、奔跑和蹲走直接运行游戏内的步态解算。手模的掌部与前臂使用连续的腕部过渡，饰品跟随手腕，十五个手势可在「双手与手套」逐一查看。

## 角色和双手

下表列出可选文件在 `art/local/` 中的名称，仓库只跟踪适配代码。在全身和双手两个类别里可以切换人物并保持动作。每套外观有独立的蒙皮、UV、手腕与袖口。第一人称从相应全身原始手型提取，补齐腕口，平滑手指轮廓，按角色等比调整，再按相机和道具调整握点。全身模型有待机及六个表情动作，双手时间轴在 0–140 帧之间，每隔 10 帧一个姿势。

| 造型 | 全身 Blender 文件 | 第一人称 Blender 文件 | 原版说明 |
| --- | --- | --- | --- |
| 祀 | `player.blend` | `hands.blend` | `Readme-PMX.txt` |
| 小刻 · Sugar Rush | `ceobe.blend` | `ceobeHands.blend` | `Readme-Ceobe.txt` |
| 小刻 · Champagne Tide | `tide.blend` | `tideHands.blend` | `Readme-tide.txt` |
| 心 · Casual Denim Dress | `kokoro.blend` | `kokoroHands.blend` | `Readme-kokoro.txt` |
| 星见雅 · JK Uniform | `miyabi.blend` | `miyabiHands.blend` | `Readme-miyabi.txt` |

完整规约见本地工程包根目录的「模型署名与使用说明.txt」。角色资产仅用于本地验收，禁止商用、二次配布。不要公开发布包含 Champagne Tide 造型的视频。此造型改用海蓝色，心与星见雅的服装重刷了部分权重，星见雅另有深色运动打底短裤。

### 手和前臂

五套第一人称模型都沿用各自的原始掌宽、指节间距和衣料。`src/playerHands.mjs` 调整指腹、指根、腕部和前臂截面，重新分配腕口权重。`src/fingerKeys.mjs` 以每根手指静止时的方向校正指间角度，输出 15 组关键帧。`demo/solo/src/riggedHands.js` 在运行时混合松握、伸指和抓握，袖口与手腕共用一段弧线。游戏里的步幅、瞄准和道具握点在运行时叠加，Blender 时间轴只保存基础手势。

### 指骨接口

表内编号是游戏骨架上的关节 ID。转换时将其他骨架映射到同一套接口，保留各自的关节间距和原始骨骼标签。

| 部位 | 左 | 右 |
| --- | --- | --- |
| 腕 | B90 | B138 |
| 拇指 | B95–97 | B143–145 |
| 食指 | B99–101 | B147–149 |
| 中指 | B103–105 | B151–153 |
| 无名指 | B107–109 | B155–157 |
| 小指 | B111–113 | B159–161 |

### 本地制作流程

本地工程包已附转换后的资产。重新从原始网格提取双手时，在本地另备已授权的 PMX 和贴图。工具包括 Node.js 22、ImageMagick、Blender 4.3.2。以下使用 Bash，在工程根目录执行。

```sh
npm ci --prefix demo/solo
npm install --prefix art --no-save --no-package-lock --ignore-scripts meshoptimizer@1.0.1
# 祀
node art/src/port.mjs "/path/to/祀-FullyModular.pmx"
node art/src/playerHands.mjs
node art/src/bakePlayer.mjs
# 另四套。每套替换 id 和对应的 PMX 路径，先从完整网格提取第一人称手部，再烘焙全身。
id=tide  # ceobe / tide / kokoro / miyabi
node --max-old-space-size=4800 art/src/portCeobe.mjs "/path/to/model.pmx" "$id"
env "${id^^}_FULL=art/generated/${id}High.glb" node art/src/playerHands.mjs "--$id"
node art/src/bakePlayer.mjs "$id"
# 每套都要更新 Blender 工程和渲染卡片，祀使用 id=player
blender -b --factory-startup --python-exit-code 1 -P art/src/playerBlend.py -- "$id"
blender -b --factory-startup --python-exit-code 1 -P art/src/playerBlend.py -- "$id" --hands
node art/src/postcard.mjs "--cast=$id"
```

打开 `art/generated/Postcard.html`，把两个下载项按默认名称放入 `art/local/`，逐人检查。运行 `node art/src/gallery.mjs --local` 生成完整展台，或运行 `node art/src/gallery.mjs --character` 生成精简人物展台。修改 `art/src/fingerKeys.mjs` 可调整动作。已烘焙的全身文件不能直接再次烘焙。

### 雨燕 07 与北非场景

游戏和展台以原有车体、舱室 Blender 结构为基础，通过 `swift.js`、`swiftCabin.js` 和 `swiftParts.js` 装配新装甲、炮管饰件、翼徽、车旗、仪表饰框和车内挂件。编辑这三份来源可调整新外观。敌方步兵、车辆、战机和据点已重新烘焙，见 `masters/opposition.blend` 和 `masters/oasis.blend`。

## 原版资产


**打开模型**　可直接用 Blender 4.3.2 打开 [masters](masters) 中的工程。用材质预览或顶点色查看配色。手套工程在时间轴上播放，坦克兵在动作编辑器中选择动作。游戏工程包根目录的「模型展台.html」能离线旋转、缩放和切换型号。

| 母版 | 可编辑内容 | 接入位置 |
| --- | --- | --- |
| [hands.blend](masters/hands.blend) | 左右手各 16 根骨骼，袖口、手套、15 种姿态，每 0.5 秒一个姿态 | `riggedHands.js` 从动作提取指节旋转，`arms.js` 与 `gloves.js` 控制持物、驾驶、机枪 |
| [crew.blend](masters/crew.blend) | 33 根骨骼。敬礼、大笑、生气、吃惊、哭泣、眨眼点赞，六个三秒动作 | `gestures.js` 和 `portrait.js` 驱动本地第三人称表演和 Q 转盘预览 |
| [guns.blend](masters/guns.blend) | M1911、沙漠之鹰、汤普森、栓动狙击枪。保留散件，发布时按运动部件合批 | `weaponModel.js`、`pistol.js`、`longarm.js`，沿用后坐、换弹、拉栓的时间曲线 |
| [cabin.blend](masters/cabin.blend) | 70 个网格，含仪表台、操纵杆、电台、麦克风、炮尾、瞄具、机枪、弹架、供油与工具区 | `interior.js`、`refit.js` 只换几何。文字、指针、灯光和点击区域由游戏更新 |
| [sherman.blend](masters/sherman.blend) | 车体、炮塔、炮盾、主炮、机枪、左右悬挂。两侧共 168 块链板共享一个网格 | `world.js`、`refit.js` 复用转轴、断履带与换装状态。长炮和重机枪默认隐藏 |
| [opposition.blend](masters/opposition.blend) | 步兵、狙击手、机枪手、敌方坦克和战斗机。52 个带本地原点的刚性部件 | `axis.js` 驱动四肢、炮塔、炮管、螺旋桨和起落架 |
| [oasis.blend](masters/oasis.blend) | 民居、哨塔、帐篷、土墙、沙袋、木箱、油桶、补给堆 | `oasis.js` 复用完整物件。命中判定、爆炸和碎片归原有战场逻辑 |

## v0.16.0 近景细化

- 双手有指节折痕、嵌线和黄铜袖扣，车组模型补上护目镜镜圈、头盔皮条、围巾、军服胸袋和靴面。保留既有骨架和动作。
- 武器母版含 1,648 件独立网格对象。导出件按原 10 个运动部件合批。谢尔曼补建炮口内壁、防尘套、人字履带、牵引绳和挎包，车舱补建手柄、滚轮、刻度与坐垫缝线。
- `fieldwork.py` 在敌军和北非场景的原转轴上增加装具、翼面、排气管、民居窗饰、信号旗、木箱麻绳与油桶磨损标识。
- 暂停页合影使用谢尔曼和坦克兵的真实模型。运行 `node art/src/postcard.mjs` 后打开 `art/generated/Postcard.html`，保存图像到 `demo/solo/src/postcard.webp`。日常打包直接使用已有的 WebP，打开暂停菜单不增加一个实时 3D 视图。

## 制作依据与边界

双手、坦克兵与四把枪按现有玩法尺寸制作。其余四组从项目原有几何和转轴出发，在 Blender 中拆分、拼装和补建，例如悬挂紧固件、手轮、炮尾套环、电台刻度、战机翼面、窗口遮阳篷和油桶封盖。颜色以顶点色和材质为主。尺寸服务于第一人称抓取和车内通行。沙漠之鹰是保留的架空装备。

车舱打开时隐藏外层壳体及同一弹位的备用弹，用大纲视图逐项显示。谢尔曼的备用武器与原配共用安装位置。单独导入 GLB 时应只显示一组。敌军按关节分件，远端队友继续使用轻量批处理。展台不模拟无线电文本、动态表盘等游戏界面。

## 复现流程

常规试玩只需仓库内的 [runtime](runtime) 和 [demo/solo](../demo/solo)。无需安装 Blender。用 Node.js 22 执行下面的命令，均从仓库根目录开始。

```sh
npm --prefix demo/solo ci
node art/src/gallery.mjs
npm --prefix demo/solo test
npm --prefix demo/solo run build
```

用桌面浏览器打开 `art/generated/Gallery.html` 或 `demo/solo/dist/index.html`。两者均内嵌模型，可断网使用。浏览器需支持 WebGL 2 和 gzip 流解压。试玩版保留原几何作为后备。

**从脚本重新生成**　先安装游戏依赖。使用 Blender 4.3.2，将 blender 加入 PATH。在运行以下命令前，请先备份手改的导出件。生成目录可覆盖，脚本不修改 masters。

```sh
node art/src/forms.mjs
blender -b --factory-startup --python-exit-code 1 -P art/src/hands.py
blender -b --factory-startup --python-exit-code 1 -P art/src/crew.py
blender -b --factory-startup --python-exit-code 1 -P art/src/guns.py
blender -b --factory-startup --python-exit-code 1 -P art/src/foundry.py
node art/src/pack.mjs
node art/src/gallery.mjs
npm --prefix demo/solo test
npm --prefix demo/solo run build
```

- `forms.mjs` 采集原有安装坐标、底模和顶点色。`tooling.py` 定义新增几何。`foundry.py` 处理焊接、着色、装配和导出，也可在命令末尾加 `-- cabin` 只生成车舱。该脚本同时写入对应运行时压缩包。
- `generated/` 存放中间数据、新生成的母版和 GLB。确认结果后再将需要发布的母版复制到 `masters/`。请将母版和对应的运行时文件一起提交。
- **手动修改时** 保留对象名称、父子层级、轴心、单位和动作名称。用编辑模式改机械部件的顶点，避免把局部原点移走。导出为 Y 向上的 GLB 2.0，保留顶点色与法线。若只更新车舱，将新文件另存为 `art/generated/cabin.glb`，执行 `node art/src/pack.mjs cabin` 再重建展台、测试与试玩版。
- 手枪与长枪母版保留独立零件，游戏用的 GLB 需要按活动部件分组。调整枪械时，优先改 `guns.py` 并通过其中的 `export_runtime()` 合批。手套与角色需要保留蒙皮和动作，具体导出选项见对应脚本末尾。
- **交互检查**　自由练车中托弹入膛、换弹、驾驶和操作机枪，按 Q 查看表情。北非试验场检查炮塔、履带、起落架和可破坏物件。修改角色、握把和弹架后检查不同视角下的遮挡及穿模。
