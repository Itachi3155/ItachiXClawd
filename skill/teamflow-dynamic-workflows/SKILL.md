---
name: teamflow-dynamic-workflows
description: Use when the user asks to run /workflow, /deep-research, design a multi-agent workflow, or orchestrate parallel/sequential OpenCode workers in teamflow-sales.
---

# Teamflow Dynamic Workflows

Use this skill to design bounded JSON workflow specs for the local `teamflow-dynamic-workflows` plugin.

## Rules

- Prefer structured conditions over natural-language conditions.
- Use natural-language conditions only when prior status/output fields are insufficient.
- Keep worker prompts self-contained.
- Include verification phases for edit-capable workflows.
- Keep concurrency at 4 or lower unless the task is pure research.
- Keep total agent calls under 30 unless the Director explicitly asks for a larger run.
- Do not use workflow tools inside worker prompts.
- Respect `AGENTS.md` and `CONTEXT.md`.

## JSON Shape

```json
{
  "name": "short-name",
  "goal": "human-readable goal",
  "limits": { "concurrency": 4, "maxAgents": 30, "maxLoopIterations": 3 },
  "phases": [
    {
      "id": "research",
      "title": "Research",
      "strategy": "parallel",
      "tasks": [
        { "id": "docs", "description": "Read docs", "prompt": "Self-contained prompt" }
      ],
      "synthesisPrompt": "Combine findings and highlight disagreements."
    }
  ]
}
```

## Edit-Capable Worker Prompt Pattern

```text
Work only on the requested slice. Preserve unrelated changes. Before editing, inspect directly affected files and shared call sites. After editing, run the smallest verification command that proves the change. Return changed files, verification output, and residual risks.
```

## Dry Run First

For new or risky workflows, call `workflow_run` with `dryRun: true` first, inspect the plan, then run the workflow only if the plan is bounded and relevant.
