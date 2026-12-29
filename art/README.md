# 雨燕号 · Blender 资产库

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
- 武器母版含 1,113 件独立网格对象。导出件按原 10 个运动部件合批。谢尔曼补建炮口内壁、防尘套、人字履带、牵引绳和挎包，车舱补建手柄、滚轮、刻度与坐垫缝线。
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
