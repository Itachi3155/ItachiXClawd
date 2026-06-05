# Teamflow Dynamic Workflows

OpenCode plugin for bounded JSON-defined multi-agent workflows.

## Contents

- `src/` - TypeScript plugin source.
- `dist/` - built plugin output for direct OpenCode loading.
- `skill/teamflow-dynamic-workflows/SKILL.md` - workflow-authoring skill.
- `docs/design.md` - approved design.
- `docs/implementation-plan.md` - implementation plan.
- `opencode.example.json` - minimal consuming-project config example.

## Use In An OpenCode Project

Register the built plugin from the consuming project's `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": [
    "./path/to/teamflow-dynamic-workflows/dist/index.js"
  ]
}
```

After changing plugin, skill, or config files, restart OpenCode.

## Development

```bash
npm install
npm run typecheck
npm run build
npm run test:run
```

Note: the current package has no test files yet, so `npm run test:run` exits with Vitest's "No test files found" status until tests are added.
