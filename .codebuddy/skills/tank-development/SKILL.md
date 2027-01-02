---
name: tank-development
description: Implement and verify gameplay, simulation, editor, rendering and networking changes in the Let’s Tank Unity repository. Use for local programming and debugging tasks.
---
# 工程修改

凡涉及模型或外观，先按 ../tank-modeling/SKILL.md 执行用户指定的固定版建模流程。

从仓库根目录读取 AGENTS.md 和 GLOSSARY.md。用 git status 和 git diff 确认本地修改，保留用户工作。查阅 docs/SCENE_WORKBENCH.md 的模块表，仅加载任务需要的源码，避免读取美术二进制、Library 或巨型生成文件。

- 涉及新操作先写失败的最小测试，再修改对应模块。维持内置模式、试炼场 v1、v2 及 v0.22 冻结验收的独立性。新增 Unity 资产保留 .meta，避免手写或提交场景缓存。
- 地图契约改变时同时处理 Runtime/Maps、tools/local_ai/scene_ops.py、文档和跨语言回归。Unity 资源读取限 MapCatalog，运行时权威状态由 CrewSession 和 Sim 推进。编辑器只修改地图源文档。
- 仓库根运行 `python tools/dev/start.py check`。已有 .NET 缓存时用 `python tools/dev/start.py full`。编辑器需要在 Windows 关闭工程后用 `python tools/dev/start.py unity` 验收。检查 git diff --check，记录已验证和未验证部分。
- 离线开发时使用本地依赖和缓存。不要下载包或启用远程服务。对话与日志不包含凭据或本地模型路径里的个人信息。只在用户要求提交或发布时做相应操作。
