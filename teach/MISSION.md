# Mission: 接手 Let's Tank 的 Unity 开发

## Why
地图工作台已经搭好，接下来 Unity 侧的维护、编辑器工具与表现层改动要由你自己接手，不再每次都从头找人代劳。你要能在 Unity 编辑器里独立打开工程、改脚本、做地图、跑回归，并判断改动有没有破坏被锁定的旧基准。

## Success looks like
- 能在 Unity 6000.3.10f1 中打开 `Unity/` 工程，说清场景、入口脚本、两个程序集与 Resources 的关系
- 能用「地图工作台」新建、摆放、保存一张自定义地图，并在 Play 模式中直接进入它
- 能沿着 `MapLibrary → MapCatalog → Sim.Create(mapId) → FieldLayout.Site → Battlefield` 这条链读懂并修改自定义地图代码
- 能独立运行资产检查、无头回归、规则测试与 `verify-unity.ps1`，并看懂失败日志
- 改动时不碰冻结的旧布局与 `Fixtures/v022.json` 基准

## Constraints
- 第一次使用 Unity，但能读写其他语言的代码
- 教学用一个完整 HTML 讲完，可分段阅读，不拆成多课
- 暖白技术档案风格、Comic 字体栈、宽松排版、零网络依赖
- 边建边学：以本仓库真实代码与地图工作台为教材，不写脱离项目的玩具示例
- 本地回归与 Unity 验证必须实际执行后再下结论

## Out of scope
- 着色器、URP 渲染管线调优、DOTS/ECS、Animator 状态机等本仓库未使用的 Unity 子系统
- Unity Cloud / Relay 的账号配置与上线发布流程
- 重做旧地图布局或更新冻结的 v0.22 回归基准
