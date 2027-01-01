# 雨燕 07 · 机甲车组

本分支的 Unity 默认读取 [八个压缩模型](../runtime/rainbird07)，对应 [Blender 母版](../masters)。每套模型均为米制。原版 v0.22.0 的七个 GLB 仍保留在 `art/runtime` 顶层，以便独立运行旧版回归。不要向顶层写入新包。

| 名称 | 内容 | 试玩检查 |
| --- | --- | --- |
| crew、hands | 车组、独立双手与两套手势轨道 | 切换人称、蹲走、换弹和动作转盘 |
| guns | M1911、Thompson、Scout、Eagle | 持枪位置、瞄准遮挡和弹匣转轴 |
| items | 匕首、扳手、AP、HE、两个油桶 | 持物、装弹、维修和加油 |
| sherman、cabin | 改装主炮、机枪、168 块履带、70 个舱内节点 | 驾驶、炮塔联动、舱盖和炮尾 |
| oasis | 14 类可复用地图物件 | 道闸铰链、靶板、铁丝网、车辆、炮位和棕榈 |
| opposition | 三类步兵、坦克与飞机 | 行走、炮盾俯仰、螺旋桨和起落架 |

## 在 Unity 中使用

在仓库完整检出后用 Unity 6000.3.10f1 打开 `Unity/`。导入器按包校验内容，首次打开或内容变化后重建本机 Prefab。用 **Lets Tank → Check stock assets** 检查。若已有定制 Prefab，`Resources/Overrides/Items` 单件与 `Resources/Overrides` 整包优先。保留自己的文件，在干净检出中查看默认造型。

车组与手部保留原有骨架，手指旋转适配硬质指节。顶点色分离冷色光学元件与暖色警示灯，Unity 使用 StockPaint 近似发光，Blender 的程序磨损与镜头辉光仅用于渲染。地形、地图规则、碰撞和毁伤逻辑沿用游戏代码。

车舱母版采用剖面展示。游戏在车体和旋转底盘各挂一层内衬，挡住车外的天空，保留驾驶观察缝和舱盖开口。调整尺寸后运行 `python art/rainbird07/liner.py` 重新生成 `liner.json`。

## 编辑与复查

从仓库根目录执行，使用 Blender 4.3.2 和装有 NumPy 的 Python。默认导出到本地临时目录。验证后再用最后的写入命令更新八个压缩包。母版或导出器变化时应一起检查骨架与挂点。

```sh
blender -b -t 4 --python-exit-code 1 -P art/rainbird07/src/tools/export_static.py -- art/masters .lets-tank/rainbird
blender -b -t 4 --python-exit-code 1 -P art/rainbird07/src/crew/export_crew.py -- art/masters .lets-tank/rainbird
python art/rainbird07/src/tools/verify_static.py .lets-tank/rainbird
python art/rainbird07/src/crew/verify_crew.py .lets-tank/rainbird
blender -b -t 4 --python-exit-code 1 -P art/rainbird07/src/tools/roundtrip.py -- .lets-tank/rainbird
python art/rainbird07/pack.py .lets-tank/rainbird --write
python tools/dev/start.py check
```

只核对当前提交的模型时，运行 `python art/rainbird07/pack.py`。从头生成几何的步骤在 [建模说明](src/README.md)。旧版 `art/src` 中的建模生成器不适用于当前母版，复现旧版请使用旧提交的独立工作树。
