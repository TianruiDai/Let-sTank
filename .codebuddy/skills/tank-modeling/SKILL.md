---
name: tank-modeling
description: Let’s Tank 项目建模默认流程。每次新建、导入、改造或验收模型、材质、外观、装备、角色、载具与场景均启用，涵盖 Unity、Blender 和离线试玩版。
---
# Let’s Tank 建模

用户选定 [xsaku-astra63-modeling-270101v3](https://github.com/xiao-saku/xsaku-astra63-modeling/tree/f5d189e95b2d6496cad165823a4cd526ae427bb8/xsaku-astra63-modeling-270101v3)。固定上游提交 f5d189e95b2d6496cad165823a4cd526ae427bb8。不要静默跟随 main。

1. 阅读根目录 AGENTS.md、docs/MODELING.md 和 .lets-tank/skills/xsaku-astra63-modeling-270101v3/SKILL.md。从该目录的 references 按问题选读 review、realtime-rendering、materials、mechanisms、motion、imperfection 等文档。首次联网可在项目根目录运行 python tools/dev/modeling.py 缓存固定版。离线缺少缓存时执行以下本地约定，并在记录中说明缺项。只读上游资料，无须安装第三方程序。
2. 确认当前实际加载的网格、源文件、导出器、灯光、观看距离和操作。先用原包留取可复现的全景和细节。保存一个最能暴露问题的角度，给修改设定可观察的通过条件。
3. 从玩家视角处理比例与轮廓。检查穿戴、手指与握把、履带接地、门洞净空、部件承托与受力路径。在局部坐标制作接触磨损和粗糙度差异。先在同一光照下比较，再用斜角或运动排除偶然高光。保护视野、层级、动画轴、交互与命中体。
4. 只改属于项目或获准使用的资源。在可编辑的生成源完成修改，重导出并确认打包后的运行时确实命中。分开记录 Unity 和 Windows 结果。检查顶点、面数、绘制调用、文件体积和低配置退化。高频细节优先合批，避免按帧分配。
5. 用相同视角和状态回看原版和改版，再走完整动作并从另一侧看轮廓。跑相关回归及 python tools/dev/start.py check，写入 docs/MODELING.md。标明测试条件，实测与待验项目分开。不得把离线展示图当成客户端帧率或通关证据。
