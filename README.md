# Teamflow Dynamic Workflows

Project-local OpenCode plugin for bounded JSON-defined multi-agent workflows.

## Contents

- `.opencode/plugins/teamflow-dynamic-workflows/` - TypeScript plugin package and built `dist` output.
- `.opencode/skills/teamflow-dynamic-workflows/SKILL.md` - workflow-authoring skill.
- `docs/superpowers/specs/2026-06-05-teamflow-dynamic-workflows-design.md` - approved design.
- `docs/superpowers/plans/2026-06-05-teamflow-dynamic-workflows.md` - implementation plan.

## Use In An OpenCode Project

Register the built plugin from the consuming project's `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": [
    "./.opencode/plugins/teamflow-dynamic-workflows/dist/index.js"
  ]
}
```

After changing plugin, skill, or config files, restart OpenCode.
