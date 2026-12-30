# NOTES

## 教学偏好
- 用简体中文交流；技术术语、代码标识符与路径保留原文。
- 视觉硬性要求：暖白技术档案风格、Comic 字体栈（华文琥珀 / 幼圆 / Comic Sans MS）、宽松排版、零网络依赖。
- 用一个完整 HTML 讲完 Unity 开发（用户明确要求，不拆短课）；可按章节分段阅读，底部保留进度条。
- 用户第一次使用 Unity，但能读写其他语言的代码：多用对照与心智模型，少堆 API 列表。
- 边建边学：讲解紧贴本仓库真实文件与地图工作台，每个知识点尽量落到具体文件与操作。
- 每章配检索式小测（选项等长、正确项位置分散），并提醒随时向 agent 追问。

## 项目工作备注
- 工作区位于 `teach/`；主课在 `lessons/0001-unity-development-handbook.html`，速查在 `reference/`。
- 地图工作台菜单位置：Unity 顶部菜单 `Lets Tank/地图工作台 Map Workbench`。
- 旧布局（north-africa / range / 练枪房）与 `Fixtures/v022.json` 是冻结基准，教学与改动都不能碰。
- 不提交 Unity 自动生成的 `Unity/ProjectSettings/ShaderGraphSettings.asset`。
- 运行 .NET 回归前需设 `DOTNET_ROOT=C:/Users/51018/AppData/Local/Microsoft/dotnet` 并把该目录加入 PATH；Unity 编辑器在 `D:/Unity/Editors/6000.3.10f1`。
