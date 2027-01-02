## Agent skills

### Issue tracker

Issues and specs live in this repo's GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context repo: root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

## Local Unity development

Use [the module guide](docs/SCENE_WORKBENCH.md) for map data, runtime, editor and test boundaries. For gameplay development consult [.codebuddy/skills/tank-development/SKILL.md](.codebuddy/skills/tank-development/SKILL.md). For map design use [.codebuddy/skills/tank-maps/SKILL.md](.codebuddy/skills/tank-maps/SKILL.md). Both guides work with the CLI without any online services. Preserve uncommitted local edits.

Run `python tools/dev/start.py check` from the repository root. Keep Unity assets and their .meta files together. Leave the v0.22 baseline and private art untouched. Local drafts and logs belong under .lets-tank/ and should stay out of Git.

## Project memory · All 3D modeling

用户指定的长期约定适用于 Let’s Tank 的**每一项建模任务**。新建、导入、替换、优化或验收人物、手部、武器、弹药、工具、车辆内外、建筑、地表、道具、残骸和关卡资产时，默认使用 [xsaku-astra63-modeling 270101v3 / V7](https://github.com/xiao-saku/xsaku-astra63-modeling/tree/f5d189e95b2d6496cad165823a4cd526ae427bb8/xsaku-astra63-modeling-270101v3)。包括 Blender、程序网格、Unity、Windows 和地图编辑器。先读 [.codebuddy/skills/tank-modeling/SKILL.md](.codebuddy/skills/tank-modeling/SKILL.md) 及本地固定版上游指南，查阅 [建模记录](docs/MODELING.md)，按实机镜头复查。没有上游缓存时遵循本项目离线流程并注明差异。保留用户已认可的操作、装填和碰撞行为。后续任务不需要用户重复指定。
