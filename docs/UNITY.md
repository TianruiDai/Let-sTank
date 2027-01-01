# Unity 迁移与验收

开发版为 `0.30.0-preview.2`。请在完整仓库中添加 `Unity/`，使用 Unity 6000.3.10f1、URP 17.3.0 和 Blender 4.3.2。[首页](../readme.md) 包含开局步骤，[协作说明](../CONTRIBUTING.md) 介绍如何提交资产和代码。

## 运行结构

| 代码位置 | 责任 |
| --- | --- |
| [Hangar.unity](../Unity/Assets/LetsTank/Scenes/Hangar.unity) | 单一入口。Rainbird 组件在运行时组装游戏对象 |
| [TankGame.cs](../Unity/Assets/LetsTank/Runtime/TankGame.cs) | 采样本机输入、切换场景状态、相机；把输入、推进与状态读取交给 CrewSession |
| [Simulation](../Unity/Assets/LetsTank/Runtime/Simulation) | 车组、履带和炮塔手感、物品所有权、操作倒计时、维修、加油与电台；[CrewInput.cs](../Unity/Assets/LetsTank/Runtime/Simulation/CrewInput.cs) 管一拍内的输入包络 |
| [Battlefield](../Unity/Assets/LetsTank/Runtime/Battlefield) | 战场布局、护甲、弹道、敌军、油桶连爆、掩体和破坏表现 |
| [Presentation](../Unity/Assets/LetsTank/Runtime/Presentation) | 车内外模型、武器、手套、动作、声音、菜单、瞄具、地图与状态条 |
| [CrewSession.cs](../Unity/Assets/LetsTank/Runtime/Networking/CrewSession.cs) | 一次单车出勤的会话 interface：拥有本地或房主 world、输入包络、60 Hz 固定步进、成员变化与快照生命周期。TankGame、回归和探针只经过它 |
| [CrewTransport.cs](../Unity/Assets/LetsTank/Runtime/Networking/CrewTransport.cs) / [LanRelay.cs](../Unity/Assets/LetsTank/Runtime/Networking/LanRelay.cs) | 传输 seam 与局域网 adapter：UDP 28722、房间码校验、本机地址发现；握手、确认与分片留给 CrewRoom |
| [CrewRoom.cs](../Unity/Assets/LetsTank/Runtime/Networking/CrewRoom.cs) | 会话内部的协议 implementation：最多四人的握手、输入窗口、压缩分片、快照替换与超时；只依赖 ICrewTransport。局域网和中继共用约 20 Hz 的快照 |
| [UnityRelay.cs](../Unity/Assets/LetsTank/Runtime/Networking/UnityRelay.cs) | Unity Relay adapter：匿名认证、分配三个客位、DTLS 连接、数据收发和断线回收 |
| [Editor](../Unity/Assets/LetsTank/Editor) | 原版 GLB 转 Prefab、动画和材质，检查共享依赖，打包 Windows |
| [Tests](../Unity/Assets/LetsTank/Tests) | EditMode 规则、旧版对照、原版资源导入和 PlayMode 启动测试 |

模拟每秒推进 60 次，由 CrewSession 在单人或房主端统一推进；调用者不再自行排列接收、输入确认、步进、消费和广播的顺序。每帧只消费一次开火、切枪、转视角等离散输入，避免低帧率时多扣弹。车内脚点用车身局部坐标，炮塔设备再叠加炮塔旋转。爬出舱盖后转到世界坐标。车辆朝向和移动会改变乘员的世界位置，已经下车的角色不应跟着车辆移动。

项目内为米制，正 Z 朝前，正 Y 朝上，正 X 朝右。StockArtImporter 在导入时翻转 GLB 的 Z 轴和三角形绕序，同时转换旋转与蒙皮。不要给 Unity 原生替换件再翻一次。驾驶、机枪和弹带箱跟随车身，其他舱内挂点跟随炮塔。InteractionAnchor 的触发球供鼠标射线拾取，房主另行检查距离、占用、背包和操作状态。

## 本地回归

在仓库根目录执行。依赖为 Node.js 22、.NET 8 SDK。第一次运行需要联网恢复依赖。

```bash
npm ci --prefix demo/solo
node tools/regression/check-unity.mjs
node tools/regression/export-v022.mjs --check
dotnet run --project tools/regression/dotnet --configuration Release
dotnet test tools/regression/rules --configuration Release
cd demo/solo
node --test --test-concurrency=1 tests/*.test.mjs
```

基准分支是 [regression/v0.22.0](https://github.com/TianruiDai/Let-sTank/tree/regression/v0.22.0)，固定提交为 [fe43d2a](https://github.com/TianruiDai/Let-sTank/tree/fe43d2a987db1635a94cf609d0a9a13eef7733b4)。旧版 `demo/solo` 保留在主分支供对照。需要并排运行可执行以下命令。

```bash
git fetch origin regression/v0.22.0
git worktree add --detach ../LetsTank-reference fe43d2a987db1635a94cf609d0a9a13eef7733b4
```

[参考数据](../Unity/Assets/LetsTank/Tests/EditMode/Fixtures/v022.json) 由 [导出脚本](../tools/regression/export-v022.mjs) 直接执行 v0.22 的 JS 规则产生。覆盖 159 个地图对象的耐久、21 个单位的出生位置、30 组武器命中、四把枪最后一发的换弹行为和十个频道的情报与支援时间。日常检查保留 `--check`，不改写基准去迎合新结果。确需调整玩法时，另加新版测试说明预期差异。

[自动检查](https://github.com/TianruiDai/Let-sTank/actions/workflows/unity-regression.yml) 使用同一份生产 C# 代码。独立运行时用 [Headless.cs](../tools/regression/dotnet/Headless.cs) 提供向量、数学和序列化的测试适配，UDP 测试在同一台机器上运行一个房主和三个客户。模拟中继会丢弃、打乱和重复数据包，并延迟确认。该检查无法验证 Unity 的 JsonUtility、URP 画面、Prefab 保存、音频或跨网络延迟。

## 编辑器和 Windows 验收

进入 **Window → General → Test Runner**，分别运行 EditMode 和 PlayMode。编辑器首次完成导入后，用 **Lets Tank → Check stock assets** 检查八套 Prefab。缺资产时检查是否克隆了完整仓库，再运行 **Rebuild stock art**。若需要在 Windows 上自动执行，先关闭占用该工程的编辑器，在 PowerShell 进入仓库根目录。

```powershell
.\tools\verify-unity.ps1 -BuildWindows
```

非默认安装位置可加 `-Unity 'D:\Unity\Editor\Unity.exe'`。报告位于 `Unity/TestResults/`，自动验收后的 ZIP 和校验文件位于 `Unity/Builds/Artifacts/`。编辑器菜单手动构建仍输出到 `Unity/Builds/Windows/`。见 [完整打包与 Relay 验证步骤](WINDOWS_RELAY.md)。

| 待实机验收 | 预期观察 |
| --- | --- |
| 主界面、车内、第三人称 | 文字可读、没有粉色材质。切换视角时前景舱壁不遮挡人物，双手可以接触物品 |
| 两人争用一枚炮弹 | 一人装填时另一人拿不到同一枚弹。改座、取消和重连后不多扣弹 |
| 四人同车 | 驾驶、转炮塔、机枪和通信同时工作。断网短时恢复后状态一致，房主能看到队友 |
| 停车外修 | 舱内收纳扳手，出舱取出，在损坏处按住左键。车外隐藏车体血量，只有驾驶员看到燃油 |
| 战场破坏 | 观察油桶连爆、墙体缺口、装甲部件、空中目标和迟到玩家看到的场地 |
| 画面与输入延迟 | 同一台 Windows 机记录练枪房和北非交战的帧时间、CPU、GPU、GC 和异地操作手感 |

## 迁移边界

- 本分支使用[雨燕 07 的八套模型](../art/rainbird07/README.md)。五套私人角色资源未上传，旧版的私人选角功能尚未接入 Unity。
- 已移植主要游戏规则，坦克行驶、舱内通行和弹道仍采用可回归的自定义模拟。设备拾取使用 Unity 物理查询。履带没有逐节刚体模拟。
- 动作使用原版动画与程序姿势混合。部分外观、地形、特效和受损构件做了简化。墙体按区段破坏，战场地面按平面计算。尚未逐帧对齐旧版视觉和手感。
- 已接入局域网与 Unity Relay 两条传输路径。公网模式需要关联 Cloud 项目。暂不支持房主迁移、跨版本互通和完整的客户端预测。不要公开转发 UDP 端口。
- 编辑器导入、实际游戏画面、音效、Windows 打包及双机联机必须在装有指定 Unity 的环境中继续验证。
