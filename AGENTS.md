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
