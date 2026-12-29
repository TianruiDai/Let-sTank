# 地图工具 0.5.0

Agent 和人工编辑器共享地图格式 v1 和 v2。进入 demo/solo，安装 Node.js 22 或 24，首次使用执行 npm ci。无需浏览器、鼠标、网络服务或第三方地图插件。以下命令在此目录运行。

## 复现双岭

```sh
node map.mjs assets
node map.mjs new dist/demo-base.json maps/base.json
node map.mjs edit dist/demo-base.json maps/ridges.json dist/demo-ridges.json
node map.mjs check dist/demo-ridges.json
node map.mjs build dist/demo-ridges.json dist/demo-ridges.html
```

new 省略最后一个参数会创建平地预设。输入地图和操作文件均为 UTF-8 JSON，单个文件不超过 512000 字节。输出文件需使用新名称，命令会创建父目录，已有文件保持原样。标准输出是 JSON，失败时 ok 为 false，退出码为 1。请先检查 errors，再检查 warnings。程序在成功生成的 HTML 中内嵌地图，直接打开即启动单人旅程。启动时固定读取打包版本，通过主菜单再次进入会优先读取该包的本地编辑结果。普通游戏存档独立。修改地图后请重新导出 JSON 并构建新包。

## 操作数组

每个操作文件是一个数组，按顺序执行以下任意操作。索引从 0 开始，删除后后续物件向前移动。请基于同一版本地图编写操作，勿将索引当永久 ID。

| 操作 | 含义 |
|---|---|
| ["add",["tent",65,420,90]] | 追加帐篷 |
| ["props",0,["truck",-25,440]] | 替换第一个场景物件 |
| ["remove",0] | 删除第一个物件 |
| ["sites",0,[-120,800]] | 移动车队记录，1 为秘密档案 |
| ["roads",1,[[0,300],[-140,700],[0,1250]]] | 替换整条支路，路口要同时匹配主路控制点 |
| ["dunes"] 或 ["flat"] | 整图重生成或清平，覆盖旧地形 |
| ["brush","level",50,700,80,3,12] | 在东 50 北 700 处用半径 80 m、力度 3 的整平笔刷向 12 m 高度刷一次 |

笔刷模式支持 raise、lower、level、smooth。半径 20–200 m，力度 1–10，最后一项为可选目标高度，默认 0 m。重复操作可以叠加。地图地形范围为东向 −600 至 600 m，北向 −100 至 1900 m。

## 自由道路 v2

在二维或三维视图中选“新建支路”，逐点放置后点“完成”。新路默认曲线，可切换为折线。新路首尾在 12 m 内优先吸附已有控制点，其次接入附近路段并插入共用控制点。拖动共用点会同步移动相连道路。横穿道路的中间段不会自动建立路口。插入点可能改变原曲线的局部形状，删除支路保留其接入点。

- ["road-add",[[0,450],[130,450],[200,790]],true] 追加曲线。false 表示折线。
- ["road-curve",1,true] 切换道路。roadPath(map,1) 返回用于绘图和坡度计算的采样点。
- ["road-grade",1] 平滑中心线高程，向两侧 25 m 内渐变，平地无需处理。操作会改写地形，后续移动道路需要重新整坡。
- ["road-remove",1] 删除支路，后续索引前移。主路编号 0，禁止删除。

上述操作会自动把 v1 副本升级为 v2。见 maps/route-v2.schema.json。共 1–32 条道路，每条 2–64 点，相邻点直线距离至少 2 m，允许任意方向。curves 为与道路一一对应的布尔数组。主路端点及其他字段沿用 v1。示例在复现双岭后运行 node map.mjs edit dist/demo-ridges.json maps/crossing.json dist/crossing.json 。

## 编程调用

```js
import {preset,edit,check,elevation,assets,buildRoute} from './map-api.mjs';
const map=edit(preset(),[['dunes'],['add',['tent',65,420,90]]]);
console.log(check(map),elevation(map,65,420),assets());
const scene=buildRoute(map);
```

edit 返回副本，失败则抛出错误。check 返回结构校验结果、道路水平长度、沿道路中心线每隔至多 5 m 采样的峰值纵坡百分比、物件数和文件大小。警告包括同中心物件、任务交互范围重叠、支路端点未与其他道路共点、采样坡度超过 35%。35% 是编辑提示阈值。校验不保证车辆可达、实体无碰撞或任务能完成。Node 环境能生成三维几何，纹理和实际画面仍需浏览器验证。

## 地图版本

结构描述见 maps/route-v1.schema.json。编辑器和 CLI 共用 layout.js 的 errors 函数检查端点及间距等附加约束。遇到未知版本会停止，未来升级需显式迁移。

- 坐标为 [东向,北向] 米，转换到 Three.js 为 [东向,高程,负北向]。物件角度为度数，范围 [0,360)，缺省为 0，对应绕 Y 轴旋转负角度。assets 返回未旋转模型的 XYZ 包围盒尺寸与上下界，单位米。
- 道路与任务控制点、物件中心限东向 ±550 m、北向 0–1800 m。v1 共三条路，每条 2–18 个点，相邻北向至少增加 30 m。主路从 [0,0] 到 [0,1800]。固定两个任务点，最多 80 个自定义物件。
- terrain 缺省为平地。121 列、201 行，西北角开始逐行向东，网格间距 10 m，存整数分米，允许 −400 至 1200。建议用笔刷生成。
- 新增地图时保留操作文件和源地图，派生 HTML 放 dist。提交前运行 node --test tests/*.test.mjs 和 node build.mjs。
