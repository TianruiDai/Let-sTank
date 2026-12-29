# 世界地图 M0–M2 · Unity 预览分支

在 tools/world 下使用 Node 22+，无第三方依赖。入口为 cli.mjs。此目录只生成与检查数据，未修改 Unity、联网协议或旧版编辑器。

## 快速验证

~~~sh
node tests.mjs
node cli.mjs check market.json
node cli.mjs demo new-market.json
node cli.mjs sample market.json -195 535
node cli.mjs edit market.json actions.json modified.json
node cli.mjs migrate legacy.json twin-ridges twin.json
node cli.mjs schema
~~~

legacy.json 指 v0.5 编辑器导出的完整 v1/v2 地图，不能传生成它的操作数组。输出路径需尚不存在且父目录存在。文件为 UTF-8 JSON，最大 48 MiB。标准输出为 JSON，错误退出码 1。schema 输出 JSON Schema 2020-12，跨字段校验另用 check。JS 调用可直接 import world.mjs 的 check、edit、height、unityPoint 和 legacy.mjs 的 migrate。

操作格式为 [动作,集合,值]。assets、objects、areas、roads、tasks、triggers 支持 add 和 replace 完整记录，remove 只传 ID。set 允许替换 title、spawn、exit、grid。批处理在副本上按顺序执行，末尾统一验证引用，失败时原图不变。示例 actions.json 在修理站增加一只箱子并修改标题。

## M0 协作接口提案

- 基线 main 662da5d，Unity 6000.3.10f1。现有 Battlefield 按平面模拟。地图侧负责地形查询、道路、静态摆放和任务定义。车辆侧决定贴地姿态、坡度限制和履带运动。先接独立测试模式，保留北非及练枪房原规则。
- 建议 C# 提供 TrySample(float east, float north, out SurfaceSample hit)，返回高度米、朝上单位法线、坡角和地表 ID，越界返回 false。以高度三角面导数计算 normal=normalize(-dh/dE,1,-dh/dN)，坡角为 acos(normal.y) 转度。车辆、角色、射线与渲染共用三角形。尚未实现 C#，当前 JS 参考函数只返回高度或坐标。
- 客户端预装相同地图和资源版本。建议握手比对地图 ID、版本及同一构建产物的内容摘要。房主判定触发、损伤、领取与结算，按稳定 ID 复制变化，迟到玩家接收当前状态。不要按可变数组下标绑定破坏状态。协议变更另开 PR。
- 接入验收顺序：先验证空地图与旧战场回归，再用 market.json 核对南北方向、地形和路口，最后双机验证同一人下车拾取、另一人驾车离开、掉线重连不重复领取。四人上限沿用当前协议。

## M1 地图约定

- 单位米，位置 [东,北]，Unity 为 [东,高程,北]。旧渲染用负北作为 Z，JSON 存的已经是北向距离，不再翻转。yaw 从正北向东增加，单位度。旧物件沿用编辑器数值，模型自身朝向修正在预制体映射处理，需实机核对。
- grid.northWest 是西北顶点。cols 和 rows 为顶点数，实际跨度是 (数量−1)×step。heightsDm 为整数分米，行内向东、逐行向南。每格沿东北到西南切开，height 是插值基准。导入时注意嵌套数组及动态长度，建议用支持嵌套数组的 JSON 解析器。
- assets 是逻辑依赖清单，kind 区分建筑、植被、车辆和杂物。objects 通过 asset 引用清单中的 ID。导入器需另查实际 Prefab，未知资源应明确报错。areas 是圆形区域标记，不自动生成建筑或植被。图内六类记录的 ID 全局唯一且区分大小写。
- roads 为米制全宽的折线。坐标完全相同的顶点视为路口，线段相交不自动连通。出生和出口必须是不同的连通顶点。路网检查不代表车辆实际可达，未测净空、转弯半径和碰撞。中心线采样间距不超过 5 米且不超过一个网格，峰值纵坡超过 35% 仅提示。
- triggers 定义圆形进入、交互、停车事件，once 表示全车组单次。tasks 通过 trigger 引用，optional 表示支线。至少一个必选停车任务覆盖出口。建议运行时 enter 由车辆进入，interact 由存活下车成员主动交互，park 由车内成员在车速低于 0.3 m/s 时完成。这里只定义数据。
- migrate 复用旧分支 1b0cb0d 的校验、曲线采样和高程规则。曲线烘焙为折线，主支路宽度默认 13/10 米。保留自定义物件、两个记录点与停车目标；旧渲染器自动装饰的营地、路桩、旗帜、终点门架未烘焙。保留源图供再次编辑。

## M2 试玩样图

《星期天还开集吗？》宽 800 米、长 1200 米。出生朝北，沿主路行驶 240 米后决定穿过集市还是向西绕去修理站。队友可下车取回收音机。两路在北向 810 米处汇合，北站停车交货。两个支线可以跳过。用于验证迁移，不代表 20 分钟关卡或已可运行的任务。
