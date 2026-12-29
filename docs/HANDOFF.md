# Let’s Tank · 雨燕号开发交接

## v0.22.0 自动换弹与动作打断

- 随身枪械由 `kit.js` 在打出最后一发时发起换弹。手枪共用随身弹匣，长枪各用自己的备弹，练枪房保留无限备弹。倒计时结束才转移弹药，每次只补实际可用量。
- 只有开火、手动请求和重新装备空枪才发起换弹。不要在每帧发现空仓时重启计时。触发冲刺、跳跃、近战、切枪、包扎、攀爬等操作会打断换弹。普通走蹲不中断。保留射击间隔，避免取消动作绕过拉栓。
- `main.js` 跟踪左键连射与右键意图，`arms.js` 处理弹匣回位和抛壳。联机由房主结算，`crewSession.js` 在房主确认操作前保护本地播放进度。双方请使用同一版本。
- 车首机枪在 `sim.js` 中使用独立的 1.4 秒换带计时。离座只取消机枪手发起的换带，其他乘员使用弹带箱的补给仍可继续。主炮装填流程不变。
- 在 `demo/solo` 运行 `node --test tests/reload.test.mjs tests/reloadMotion.test.mjs tests/crewReload.test.mjs tests/belt.test.mjs`，另测双人房间中空仓挥刀、切枪、冲刺和续射。

## v0.21.0 移动、持枪与鸭子坐

- **移动和转向**　`demo/solo/src/crewMotion.js` 的 `moveCrew` 根据实际位移、眼位和朝向平滑起步、走跑、收步、转向与蹲起。每个角色独立保存状态，进入工位、攀爬和位置突变时重置。移动速度和碰撞仍由模拟层处理。
- **瞄准和切枪**　`crewMates.js` 同时绘制本机第三人称和远端队友。可选角色换物时，`itemTransition` 从当前显示的关节旋转过渡到新姿势，连续切枪也从上一帧接续。开火时优先对准射击方向。改动动画后仍需核对准星和弹着点。
- **手臂长度**　可选角色的 `playerPose.js` 在 `holdWeapon` 中按照各自的上臂、前臂长度安排枪身和双手，给肘部保留弯曲余量。原版坦克兵的持枪手臂由 `crewman.js` 解算。第一人称另看 `arms.js` 和 `armMotion.js`。
- **「呜呜呜」**　沿用三秒表情时钟。`cry.js` 的 `cryTiming` 定义落座、三次抽泣、撑地和起身的时序，`performance.js` 调整演出镜头。可选角色走 `playerPose.js`，原版角色沿用仓库里的车组模型，`crewCry.js` 在载入时为旧版站姿生成坐姿动作。按 `art/src/crew.py` 重新烘焙的坐姿会直接使用。原版队友和缺少 GLB 时的备用角色走 `gestures.js` 与 `crewman.js` 的 `crewLegs`。改动节拍时需要同时检查这三条路径。
- **回归入口**　在 `demo/solo` 执行 `node --test tests/crewMotion.test.mjs tests/weaponReach.test.mjs tests/gestures.test.mjs`。用可选角色时补查 `playerPose.test.mjs` 和 `playerMates.test.mjs`。实机检查见[提交前](#提交前)。

## v0.20.0 手臂与抓握

- `demo/solo/src/armMotion.js` 从舱内外累计位移还原步幅，空手时按低头角度、腾空状态、蹲姿和交互停留时间计算腕部位置。两个手肘分别向下、向外弯曲。`arms.js` 先固定道具握点，再调用肘部解算和腕部蒙皮。驾驶和机枪工位沿用 `gloves.js` 的操纵杆绑定。
- `gunGrip.js` 在切换模型时按中指根部定位，计算四把枪的指节姿势。手枪、长枪、扣扳机和换弹的手形分开处理。倾倒油桶看 `carry.js`，挥刀看 `knifeMesh.js`。只调整了表现，射击命中、近战判定、油量和联机数据保持原样。
- `playerPose.js` 调整全身模型的手腕高度和方向，`crewMates.js` 把步态传给 `bindFingerPoses`。切换视角后应看到相同的物品和操作进度。
- 重点回归包括 `armMotion.test.mjs`、`fingerPose.test.mjs`、`gunGrip.test.mjs`、`stride.test.mjs` 和 `wrist.test.mjs`。实机检查空手停步、顶墙、跑动急停、扫过设备、转动炮塔时装填、倾倒油桶和换弹。复杂袖饰和极限角度仍可能短暂穿插。

## 镜头、动作和输入

- `perspective.js` 用逻辑眼位计算跟随相机。车内由 `interior.js` 单独裁掉背后舱壁，两次绘制共用深度。车外由 `world.js` 检查地面、本车、掩体和载具。第三人称准星投影 `field.js` 的实际射线终点，伤害仍由原逻辑判定。视角只保存在本机。
- `body.js` 把本机状态交给 `crewMates.js`，`propMotion.js` 处理手持物。`stride.js` 和 `playerPose.js` 按腿长、位移方向、握点、后坐力驱动骨骼。改握持时核对室外枪身与墙面的间距、近战收刀、蹲走和换弹，再核对角色展台。
- `controls.js` 只展示 11 个常用键。鼠标中键切视角，Esc 菜单可进入设置、指南和训练选项。工位跳转与测试快捷键已取消。联机场景复原和停火只接受房主操作。
- 建议先跑 `node --test tests/*.test.mjs`，再实测第一、第三人称来回切换、贴墙退镜、开镜与松开、跳跃、蹲进驾驶位、爬出舱盖。新回归见 `perspective.test.mjs`、`body.test.mjs`、`stride.test.mjs`、`wrist.test.mjs`。

## 可选的本地角色与美术

从 Git 克隆后请按[本地启动](#本地启动)使用 `npm run build`。默认使用原版车组，线上试玩独立维护。只有已备齐 `art/local/` 授权模型、头像和署名的本地项目才使用 `npm run build:local`。请勿上传受限人物、贴图或含有这些素材的成品。

- `src/cast.js` 列出五套有效造型，`models.js` 以全身与双手为一组选择模型。`playerBadges.js` 处理选角、头像和暂停插画。`src/settings.js` 与 `windows/main.go` 保存选择。新增造型时要同时更新 Windows 端允许的 ID。
- `src/playerPose.js` 负责身体、表情、头发和耳尾。`gestures.js` 与 `crewMates.js` 分别管理自己和远端队友。每个演员有独立的骨架，选角不会更改属性和工位。
- `riggedHands.js` 从所选双手读取 15 个姿势。`arms.js` 驱动物品与握持位置，`gloves.js` 将手绑定到操纵杆和机枪。`bindFingerPoses` 将同一套指骨旋转应用到队友全身。腕骨方向由全身动作单独决定。
- 房间状态只增加角色 ID。旧客户端缺字段时优先选择祀，不能识别或缺模型时使用原版坦克兵。局域网服务本身会发送包含资源的整个游戏页面，请勿用于分发授权受限的角色。
- `swiftParts.js`、`swift.js`、`swiftCabin.js` 在车体与舱室的原挂点追加雨燕 07 外观和可运动组件。美术件不参与设备拾取。基础 GLB 仍保留原版。
- `axis.js` 和 `oasis.js` 定义新敌军、装备和建筑几何。修改后在根目录重新运行 `node art/src/forms.mjs`、`blender -b --factory-startup --python-exit-code 1 -P art/src/foundry.py -- opposition oasis` 和 `node art/src/pack.mjs opposition oasis`，验收后再更新两份母版。`world.js` 和 `sahara.js` 负责天光、地面和远景。远景气球属于布景。
- 回归入口为 `tests/cast.test.mjs`、`tests/ceobePose.test.mjs`、`tests/playerMates.test.mjs` 和 `tests/art.test.mjs`。多人验证时，用两份独立浏览器配置选不同角色，进入同一房间再换工位。
- 仍可改进的地方有折腕时的袖口过渡、极限坐姿的衣摆，以及低显存设备的分批加载。当前用程序驱动部分附属骨骼，未移植整套 MMD 物理。

## 源码开发流程

交接基线为 [车组源码 v0.22.0](../demo/solo/package.json)，核对日期为 2026 年 12 月 29 日。后续开发在 [Let-sTank](https://github.com/TianruiDai/Let-sTank) 的 `main` 基础上继续。

**模型维护**　先读 [Blender 资产库](../art/README.md)。母版位于 `art/masters`，构建从 `art/runtime` 内嵌七个压缩 GLB。不要单独复制 demo/solo 目录构建。检查模型时从根目录执行 `node art/src/gallery.mjs`。

**v0.16.0 暂停菜单**　[直达预览](https://tianruidai.github.io/lets-tank/?map=cabin&pause=1)。`main.js` 管单人暂停和恢复，`mouselook.js` 区分浏览器主动解锁与设置、房间主动释放。`pause.js` 管子页面、确认和随工位变化的按键提示，`field.css` 管菜单布局。联机仍执行车组同步，房内隐藏重开与切换场景选项。

**新入口**　[主菜单](https://tianruidai.github.io/lets-tank/)由 `showcase.js`、`menu.css` 和 `main.js` 共同绘制。启动时只画一帧，窗口尺寸变化时重绘。场景入口保留直达 URL。

**单人沙盒有四个入口。** [自由练车](https://tianruidai.github.io/lets-tank/?map=cabin) 验证车内操作，[北非试验场](https://tianruidai.github.io/lets-tank/?map=africa) 使用静态目标，[北非交战](https://tianruidai.github.io/lets-tank/?map=battle) 启用步兵、战车与战机，[练枪房](https://tianruidai.github.io/lets-tank/?map=practice) 可直接持枪练习。四者均无任务。另有[四人联机入口](https://tianruidai.github.io/lets-tank/?map=coop)，支持除练枪房以外的三个场景。

[本地启动](#本地启动) · [功能与代码](#功能与代码) · [运行逻辑](#运行逻辑) · [连射与移动手感](#连射与移动手感) · [后续计划](#后续计划) · [回归与发布](#回归与发布)

## 本地启动

使用与 Windows 工作流一致的 Node.js 22 和 npm。首次安装通常需要联网，网页版运行时无需后端。

```sh
git clone https://github.com/TianruiDai/Let-sTank.git
cd Let-sTank/demo/solo
npm ci
npm test
npm run build
```

用支持 WebGL 2 的桌面浏览器打开 `dist/index.html`，单击画面接管鼠标。改完代码后重新执行 `npm run build` 并刷新页面。`src/index.html` 是打包模板，当前没有 `npm run dev`。网页用 **C** 蹲下，**Ctrl + W 会关闭标签页**。

**第一次试玩建议走这条路线。** 选北非试验场，开炮后按 **R** 装穿甲弹，等装填结束再开一炮。前方坦克应由冒烟变成残骸。右键离座，按 **V** 走到舱盖，按 **E** 开盖，再按 **E** 爬出。靠近车头左前方木箱旁的步兵，按 **F** 挥刀。这样能一次走通工位、弹药、舱盖、角色和场景五部分。

- [单人操作手册](../demo/solo/README.md) 记录完整按键、伤害表和构建说明。
- [M4A3(75)W 剖面与交互设计](vehicles/m4a3-75w/README.md) 解释舱内布局。实际通道和操作距离为第一人称体验做过调整。
- [合作玩法设计 v0.1](COOP_DESIGN.md) 是设计稿。桥头撤离、拖车、烟幕、共同经费和西欧战役尚未实现。

## 功能与代码

开发目录是 [demo/solo](../demo/solo/)。表中脚本均位于 [src](../demo/solo/src/)，测试名对应 [tests](../demo/solo/tests/) 下的 `名称.test.mjs`。逻辑和模型通常分开，改伤害从规则文件开始，改手感还要检查画面与输入。

| 已实现的玩法 | 优先阅读的代码 | 相关测试 |
| --- | --- | --- |
| 第一人称鼠标环视、走近设备、蹲跑跳、低矮通道、舱盖攀爬 | [main.js](../demo/solo/src/main.js) 分派输入，`mouselook.js` 锁定鼠标，`walk.js`、`movement.js`、`hatch.js` 处理移动，`interior.js` 检查拾取与遮挡 | `mouselook`、`walk`、`movement`、`hatch` |
| 驾驶、制动、转向惯性、炮塔俯仰与回正、燃油消耗和舱内手动加油 | [sim.js](../demo/solo/src/sim.js)、`handling.js`、`fuel.js`，油桶表现见 `fuelmesh.js`、`carry.js` | `sim`、`handling`、`fuel` |
| 拿弹、推弹入膛、退弹、地面放取、四格随身物品和四个枪架挂位 | `cargo.js` 管实物，`kit.js` 管物品栏、弹药和冷却，`rack.js`、`locker.js` 管设备与面板 | `sim`、`kit`、`longarm` |
| 穿甲弹、榴弹、车首机枪、两把手枪、冲锋枪、栓狙和车外匕首 | [weapons.js](../demo/solo/src/weapons.js) 管伤害、散布与回弹，`range.js` 管弹道，`field.js` 管随身枪械射线，`melee.js` 管挥刀 | `mg`、`weapons`、`field`、`melee` |
| 左右履带、发动机、前装甲、炮管、机枪独立换装和损坏，车外持扳手修理 | [modules.js](../demo/solo/src/modules.js) 管部件，`impacts.js` 管本车命中，`repair.js` 管维修，`workshop.js`、`blueprint.js` 管工坊 | `modules`、`damage`、`impacts`、`repair` |
| 个人血量、包扎自救、舱内车体耐久、驾驶位油表、表情转盘 | `health.js`、`panel.js`、`expressions.js`、`crew.js`、`crewman.js`、`portrait.js` | `health`，表情与可见性另做画面检查 |
| 十个频道、收报后局部揭雾、呼叫两名友军前往呼叫时的集合点 | `intel.js` 的 `radioNet` 在本地模拟无线电，`chart.js` 画地图，`field.js`、`infantry.js` 处理友军 | `radio`、`chart`、`field` |
| 北非 8 名步枪兵、2 名狙击手、2 名机枪手、3 辆坦克、2 架飞机，分静态与交战模式 | [range.js](../demo/solo/src/range.js) 管布置，`battlefield.js` 更新画面，`axis.js`、`oasis.js`、`sahara.js` 建模 | `range`、`axis` |
| 练枪房、补位、弹孔和计分 | [drill.js](../demo/solo/src/drill.js)、`drillLayout.js`、`drillGround.js`、`paperTarget.js` | `drill`、`drillGround` |
| 步兵利用掩体、探身、交替横移，敌坦克前进或倒车躲炮 | [coverTactics.js](../demo/solo/src/coverTactics.js)、[evasive.js](../demo/solo/src/evasive.js) | `coverTactics`、`evasive` |
| 巡逻、瞄准预警、追击、俯冲扫射、来弹、敌车七处部件独立受损 | [opposition.js](../demo/solo/src/opposition.js)、`enemyArmor.js`、`axisMotion.js` | `opposition`、`enemyArmor` |
| 分段缺口、屋顶坍塌、弹坑、油桶连爆与遮挡 | `destruction.js` 更新碰撞体，`breachMesh.js` 绘制残墙，`blast.js` 结算爆风 | `destruction`、`blast` |

[package.json](../demo/solo/package.json) 定义了测试与构建命令。[build.mjs](../demo/solo/build.mjs) 从 `src/main.js` 入口用 esbuild 打包 JavaScript，把 Three.js、样式和脚本嵌入同一个 HTML 文件。添加新资源时也要验证断网后能加载。

**改画面时**，先在 `world.js` 找外景、瞄具与镜头，在 `interior.js` 找舱内渲染。车体与设备从 `hull.js`、`front.js`、`equipment.js` 进入。手部动作看 `arms.js`、`gloves.js`，手套网格看 `mitt.js`，持械外观看 `pistol.js`、`longarm.js`、`knifeMesh.js`。界面用 `index.html`、`style.css`、`crew-ui.css` 和 `panel.js`，机械音效由 `audio.js` 生成。

## 运行逻辑

### 从一次按键到一帧画面

1. `main.js` 的 `boot()` 调用 `startGame()`，创建模拟器、移动控制器、舱盖、内外景、音效和界面。键盘、鼠标事件先按当前工位和面板状态分派。**F** 在车外挥刀，在北非主炮位空膛时快装榴弹。驾驶位停车后可从训练菜单演练缺油。
2. `frame(now)` 把单帧时间限制在 0.25 秒以内，再拆成每步最多 1/60 秒。各子步依次调用 `sim.tick(d)`、`hatch.step(d)`，然后处理按住扳机的冲锋枪。最后一步可以更短，高刷新率下模拟步长也会变短。
3. 通常先执行 `world.render`、`room.render`，再更新提示和 `ui.paint`。单人打开 Esc 菜单、指南、设置或复位确认时会暂停模拟。隐藏标签页会暂停本地渲染。地图、表情盘和装备面板打开时，车辆模拟仍在推进，交战逻辑暂停。

### 改动前先分清的状态

| 状态 | 容易出错的地方 |
| --- | --- |
| `sim.s` 与 `walk` | `createSim()` 返回当前单人会话。重置用 `Object.assign` 原位更新 `s`，其他控制器持有它的引用。舱内位置、视角和姿态还分布在 `walk.p`、`walk.view` 和 `walk.body`。 |
| `s.seat` 与 `s.external` | 0 为未操作设备，1 驾驶，2 车首机枪，3 主炮，4 观察与电台。编号只供内部使用。右键离座后仍在舱内，攀爬经 `hatchRoute` 完成。 |
| `s.slots` 与 `s.kit.slots` | 前者是弹架，后者是四格背包。拿走炮弹就腾空架位，手动推弹完成才写入 `s.round` 和 `s.loaded`。检查取消操作时，手、地板、背包、弹架和炮膛之间不能复制或吞掉物品。 |
| `s.modules` 与仪表 | 改装走 `sim.fit`，已知部位受损走 `sim.hit`，世界坐标线段命中本车走 `sim.impact`。由 `modules.js` 的 `refresh` 重算 `damage`、`hullHP`、`drive` 和 `weapons`。只有左右履带、发动机和前装甲计入车体耐久。 |
| 车内外坐标 | 世界北方是 −Z，东方是 +X。角度运算用弧度。`s.outdoor` 存车体相对坐标，`range.js` 的 `footPosition` 转到世界坐标。`scale.js` 的 `hullScale = 1.15` 用于模型换算，已按米表示的玩家和地图位置不要再乘一次。 |
| 开局与复原 | `sim.reset(true)` 创建静态试验场，`sim.reset(true,true)` 创建交战场，`main.js` 的 `begin(true)` 还会进入主炮位并把弹架首发 AP 移入炮膛。复原场景只重建 `s.range`，保留停火开关、车况、燃油和库存。人物或车身挡住刷新位置时会拒绝复原。 |

### 战场更新

- `sim.reset(true,true,true)` 创建步兵练枪房，`s.range.drill` 存成绩与重生状态。此处「重置练习」 会重开练习，保留枪种和敌人停火状态。别和驾驶故障演练用的 `s.drill` 混用。
- 北非交战中，步兵同时验证藏身点能挡来弹、探身点有射界、路径可走。掩体破损会重新评估。敌车在有限的前进和倒车路径中选择可通行的一条，仍受履带和发动机状态限制。两者目前只做局部避障。
- `gunAxis` 让炮镜和弹道共用行车起伏与主炮回弹。随身枪械的上跳和侧偏由 `kick`、`settleKick` 算出，`arms.js` 处理持枪动作，`ejection.js` 处理抛壳。


- `s.combatLive` 由输入焦点和面板状态决定。开启后，`sim.tick` 调用 `stepOpposition`，敌方直击的对人和对模块伤害分别由 `opposition.js` 的 `crewDamage` 与 `moduleDamage` 定义。敌方通过视线判定、瞄准计时和弹道检测攻击。巡逻使用局部避障，飞机按可移动的八字航线飞行。在训练菜单中 切换 `range.ceasefire`，敌军仍移动。
- `traceRange` 将弹道变换到敌车局部坐标，炮塔和炮管有独立转角。部件失效影响行动和开火。敌车与我方朝向约定相反，敌车朝局部 +Z。
- 油桶或军需箱先清零耐久，再计算整波可见目标，最后递归结算次生爆炸。用 `bindCrew` 关联车辆、血量与场景，在训练菜单中选择复原 后用 `rebindCrew` 保留关联。爆风伤害与工坊试射开关相互独立。
- 土墙和房屋共用一组剩余碰撞盒，射线、角色、车体和渲染都读取这组数据。弹坑限 24 处，只做视觉效果。

### 两条常用的排查路径

**开火后弹着点不对。** 主炮左键从 `main.js` 的 `centerPress` 进入 `sim.use('fire')`。沿 `fire`、`discharge` 找到 `shotDirection`，同一方向传给 `world.shoot` 与 `range.launch`，发射后再施加后坐力。北非弹丸在发射时记录弹种，后续由 `advanceRange`、`traceRange` 和 `strike` 处理飞行、遮挡和伤害。随身枪走 `kit.trigger` 和 `shootField` 的即时射线。匕首则由 `stepMelee` 在挥刀第 0.20 秒取当前位置和朝向，判定 1.35 米内最近的目标。

**对准损坏件却不能修。** 从 `sim.repair.begin()` 进入 [repair.js](../demo/solo/src/repair.js) 的 `trackHit`，先看 `near`、`aimed` 和检修面的朝向，再看手里是否有扳手、角色是否落地、车是否停稳。`repair.step` 会持续校验同一个部件，连续满足 3 秒才调用 `restorePart`。改检修点时一起检查 `modules.js` 的安装位、`impacts.js` 的命中盒和 `damagePanels.js` 的提示位置。

## 操作、显示和演出

- `controls.js` 将物理按键映射到游戏原有的逻辑码，按下与松开走同一套规则。配置只留在本机。更改允许键名时，同步 Windows 的 `cleanControls` 校验。从 Esc 菜单打开 `settings.js`，全屏由网页或 WebView2 宿主处理。HUD 的覆盖样式在 `hud.css`。
- `expressions.js` 负责 Q 转盘，`gestures.js` 驱动骨架，`performance.js` 负责独立的三维演出镜头。舱内用前景裁切保住人物轮廓，舱外按车体和地物选择角度。演出不改变玩家朝向和瞄准。动作剩余时间从 `faceLeft` 传到房主，再由 `roster[].emoteTime` 分发，仍兼容原有协议。
- 回归时验证按键冲突、改键后松开、重启读取、恢复默认、全屏切换、Esc 打开菜单、设置返回和退出确认。检查浏览器用 Esc 解除鼠标锁定只打开一次菜单，继续时保留当前工位。分别在舱内、履带边、练枪房触发动作，验证取消后可以移动、开火，队友动作与道具恢复正常。

## 连射与移动手感

- `mg.test.mjs` 按 30、60、90、120、144 Hz 验证累计射速。持续射击保留跨过冷却终点的余量，5 秒内标准机枪 48 发，重管 60 发。停火与换带不积攒弹数。冲锋枪连续 2 秒为 20 发。
- `weapons.js` 的 `handAxis` 为视角和射击射线提供同一脚步偏移。`movement.js` 积分平移、反向、急停和跳跃，`hatch.js` 在碰撞后记录实际步速。`pistol2` 是 7 发沙漠之鹰，保留旧物品编号，作为跨时代试验武器。回归看 `stride` 和 `eagle`。

## 四人联机

参考[公网联机、流量和排障](ONLINE.md)。`crewStats.js` 统计本机帧率、收到的快照频率及输入确认时间。为避免旧状态排队，单条 WebRTC 连接积压到 12 KiB 时略过该队友的本次周期快照，恢复后发送最新全量状态。跳过的瞬时音效可能听不到。握手、首次同步、输入与局域网共用的 WebSocket 不套用该阈值。

- `crewSession.js` 连接房间 UI、原操作逻辑与本机渲染。点击和按键走有序输入，房主也经过同一入口。移动、转头、过舱动画保留在本机。工位、车辆与战场由房主裁定，角色位置依赖客户端报告，适用于好友局。
- `crewHost.js` 用一个车辆时钟，加最多四套个人手部、健康与物品状态。驾驶、操炮、机枪和电台分开收输入。离座释放操作权，客机失联时清输入、释放工位并短暂保留物品。房主关页后无主机迁移。
- `crewRange.js` 按原场景对象序号发送敌人、伤害、弹道、墙体缺口、增援和爆炸快照。`crewMates.js` 在两个渲染场景里复用乘员模型。每个客户端只显示自己的具体血量。
- `crewLink.js` 默认走 WebRTC 和 PeerJS 公共信令，无 TURN。局域网脚本 `tools/crew-signal.py` 仅提供游戏页面和同源 WebSocket 消息转发，无需公网。见[启动说明](../demo/solo/README.md#局域网)。协议版本变动需同步调整 `protocol` 和房间前缀。
- 四个独立浏览器先各选一个工位，同时驾驶、连射、开炮、换台。核对位置、弹带、炮膛、电台和敌人受损一致。第 5 人应被拒绝。断开一人，检查幽灵输入、工位回收和补位。测试时区分同机标签页、独立上下文的局域网连接、WebRTC 直连。

## 后续计划

1. 在真实跨运营商环境测加入成功率、延迟和抖动，评估 TURN 成本与短时凭据发放。
2. 优化高延迟下的瞄准预览、队友动作插值和重连恢复。扩大出舱、修车、补给冲突的多人回归测试。
3. 继续保留练枪房和三个无任务地图，战役与成长逻辑单独验证。

## 回归与发布

### 提交前

从 `main` 新建分支，在 `demo/solo` 运行 `npm test`、`npm run build`。记录本次测试输出中的通过、失败和跳过数量，并注明是否备有可选角色素材。仅使用仓库资源时，部分依赖本地素材的测试会跳过。用 [Pull Requests](https://github.com/TianruiDai/Let-sTank/pulls) 提交时，写清修改前后的操作、实测结果和仍未验证的平台。按改动范围选做以下手动检查。

| 场景 | 操作与预期 |
| --- | --- |
| 移动与持枪 | 第三人称起跑、转身、急停和蹲起。练枪房快速连切四把枪，交替瞄准、开火、换弹。检查肘部弯曲、手腕与握把的接触，切回第一人称复查 |
| 鸭子坐与恢复 | 按住 **Q** 选「呜呜呜」，先看完三秒动作，再试中途移动打断。确认能重新行走和持枪，队友看到的坐姿与起身时间一致 |
| 驾驶与补油 | 走到驾驶台，低处按 **C**。接手停车后在训练菜单演练缺油，开到熄火。离座后找到油桶和加油口，倒入燃油后能重新点火。离开驾驶位油量隐藏 |
| 维修与物品 | 走到工具箱，**Tab** 开工坊，模拟左履带损坏。拿扳手用数字键收好，经舱盖出去，取出扳手修理。移开准星应中断，重新修满后可以行驶 |
| 交战与爆风 | 观察敌炮预警与实弹命中，在训练菜单中 停火，在训练菜单中选择复原后仍停火。引爆红桶，核对人员与车体近处受损、墙后受保护 |
| 射击与复原 | 北非试验场正前方坦克耐久 160，穿甲弹直击车体装甲 110，榴弹直击 40。试两发穿甲弹，再在训练菜单中选择复原。目标复原，已用炮弹不返还。持枪挥刀不耗弹，收刀后恢复原装备 |
| 通讯与界面 | 走到电台，开机收报，**M** 查地图，换台能揭开另一片迷雾。已收报后按 **B** 呼叫，移动车辆，友军仍前往原集合点 |

### 发布到哪里

#### 网页试玩

游戏仓库保存源码，线上页面由[个人主页仓库](https://github.com/TianruiDai/TianruiDai.github.io)单独发布。v0.22.0 用于本地开发和试玩，网页试玩保持原版本。桌面构建和本地启动均无需更改主页。

#### Windows 独立版

安装 Go 1.22 或以上版本，在 `demo/solo` 执行 `npm run build:win`。交接版本产物为 `dist/LetsTank-v0.22.0-win-x64.exe`。桌面宿主使用 WebView2，支持 **Ctrl + W** 蹲走。`dist/desktop.html` 用于嵌入 EXE，网页发布只取 `dist/index.html`。构建产物与依赖目录由 [.gitignore](../demo/solo/.gitignore) 排除。

- [Windows 工作流](../.github/workflows/solo-windows.yml) 只在推送到 `main` 且改动 `demo/solo/windows/**` 或工作流本身时自动触发。纯 JS 改动要验证 Windows 时，在 [Actions](https://github.com/TianruiDai/Let-sTank/actions/workflows/solo-windows.yml) 手动选择 **Run workflow**。
- 在工作流的 Artifacts 中下载 `LetsTank-win-x64` 测试程序，并查看 `Windows-game-frame` 里的车舱首帧。白屏时先对照网页版，再检查 WebView2、WebGL 2 和启动日志。正常顺序为 `cabin:page` → `cabin:frame`，消息两端在 `src/main.js` 和 [windows/main.go](../demo/solo/windows/main.go)。
- 升版时同步 `package.json`、`package-lock.json`、`src/index.html`、`windows/winres.json`、`build.mjs` 中的本地版标识、`assets/readme/hero.svg`、三份 README 和本文基线。特别核对 `OriginalFilename` 与 EXE 文件名，[Windows 构建脚本](../demo/solo/windows/build.mjs) 会检查两者。
