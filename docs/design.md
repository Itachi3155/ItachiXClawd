# Teamflow Dynamic Workflows - Design

**Date:** 2026-06-05
**Status:** approved
**Tags:** [opencode, workflow, infrastructure]

## Summary

Build a project-local OpenCode plugin named `teamflow-dynamic-workflows` that combines the safer architecture of `vogtsw/opencode-dynamic-workflows` with selected expressiveness from `heimoshuiyu/opencode-dynamic-workflow-plugin`.

The plugin will stay local to this repository. It will use a JSON workflow DSL, direct OpenCode plugin tools, bounded worker orchestration, persisted run history, conditional execution, loop execution, and an agent-facing skill for authoring workflow specs. Worker sessions may edit files, but workflow recursion is disabled inside workers and all execution remains subject to normal OpenCode permissions.

## Goals

- Provide project-local multi-agent workflow orchestration for `teamflow-sales`.
- Keep workflows inspectable and testable through JSON specs rather than executable JavaScript.
- Support practical automation patterns: parallel research, sequential implementation, phase synthesis, conditional execution, and bounded retry loops.
- Allow edit-capable worker sessions for real implementation workflows.
- Prevent runaway recursion and excessive worker fanout.
- Persist saved workflow specs and run records for auditability.
- Teach agents how to design good workflow specs through a local OpenCode skill.

## Non-Goals

- Publish a reusable npm package in v1.
- Execute arbitrary JavaScript workflow scripts.
- Replace the repo workflow rules in `AGENTS.md` or `CONTEXT.md`.
- Bypass OpenCode permissions, approval prompts, or project safety rules.
- Build a visual workflow editor.
- Add database, auth, deploy, or production automation in v1.

## Source Inputs

### `vogtsw/opencode-dynamic-workflows`

Strengths to adopt:

- JSON DSL.
- Direct plugin tools: `workflow_run`, `workflow_list`, `workflow_show`, `workflow_run_saved`.
- `/workflow` and `/deep-research` command injection.
- Worker recursion protection by disabling workflow tools in child sessions.
- Concurrency and max-agent limits.
- Dry-run support.
- Saved specs and run history under `.opencode/workflows/`.
- Unit-testable parser, runner, persistence, and report modules.

### `heimoshuiyu/opencode-dynamic-workflow-plugin`

Strengths to adapt, not copy directly:

- Conditional branching concept through `when`.
- Bounded iterative execution through `loop`.
- Dynamic workflow-authoring guidance through an agent-facing skill.
- Good examples for decomposing work into serial, parallel, and iterative phases.

Weaknesses to avoid:

- JavaScript workflow scripts as the primary contract.
- Regex-style script parsing for control flow.
- Prompt-only execution discipline.
- Lack of tests around parser and runner behavior.

## Architecture

The plugin lives in the project under:

```text
.opencode/plugins/teamflow-dynamic-workflows/
```

It is registered from the project `opencode.json` via the `plugin` array using a relative local path to the built plugin entry: `./.opencode/plugins/teamflow-dynamic-workflows/dist/index.js`. This avoids relying on undocumented assumptions about recursive auto-loading or TypeScript startup transpilation.

Primary modules:

```text
src/
  index.ts          Plugin entrypoint
  commands.ts       Injects /workflow and /deep-research
  tools.ts          Defines workflow_* tools
  spec-parser.ts    Validates and normalizes workflow specs
  conditions.ts     Evaluates structured and NL conditions
  runner.ts         Orchestrates worker sessions
  persistence.ts    Saves specs and run records
  report.ts         Renders dry-run and final reports
  types.ts          Shared types
tests/
  *.test.ts         Unit tests for parser, runner, conditions, persistence, reports
dist/
  *.js              Built plugin loaded by OpenCode
```

The project-local authoring skill lives at:

```text
.opencode/skills/teamflow-dynamic-workflows/SKILL.md
```

The plugin owns orchestration only. Worker agents own analysis, code edits, and verification tasks. The workflow spec is the contract between the main agent and the plugin.

## Plugin Surface

### Tools

`workflow_run`

- Runs a workflow from a JSON spec or a generated default spec.
- Supports `dryRun`, `concurrency`, `maxAgents`, `saveAs`, `agent`, and `model`.
- Returns a Markdown report and structured metadata.

`workflow_list`

- Lists saved specs and recent run records.

`workflow_show`

- Shows a saved spec and recent run metadata.

`workflow_run_saved`

- Loads a saved spec by name and runs it.

### Commands

`/workflow <task>`

- Asks the active model to design a JSON workflow spec for the task and call `workflow_run`.

`/deep-research <question>`

- Asks the active model to split a question into parallel research angles, synthesize findings, and optionally verify them.

### Skill

The local skill teaches agents:

- When to use dynamic workflows.
- How to choose parallel versus sequential phases.
- How to write safe edit-capable worker prompts.
- How to add explicit verification and review phases.
- How to use `when` and `loop` without creating runaway workflows.
- How to respect `AGENTS.md` and `CONTEXT.md`.

## Workflow DSL

### Top-Level Spec

```json
{
  "name": "fix-auth-bug",
  "goal": "Diagnose and fix the auth redirect bug",
  "defaults": {
    "agent": "general",
    "model": "openai/gpt-5.5"
  },
  "limits": {
    "concurrency": 4,
    "maxAgents": 40,
    "maxLoopIterations": 3
  },
  "phases": []
}
```

Required fields:

- `name`: stable workflow name.
- `goal`: human-readable outcome.
- `phases`: ordered phase list.

Optional fields:

- `defaults.agent`: default OpenCode agent for worker sessions.
- `defaults.model`: default model in `provider/model` format.
- `limits.concurrency`: max parallel worker sessions.
- `limits.maxAgents`: max total worker and evaluator sessions.
- `limits.maxLoopIterations`: global loop cap.
- `failFast`: whether to stop after the first failed task or phase.

### Phase

```json
{
  "id": "fix",
  "title": "Apply Fix",
  "strategy": "sequential",
  "when": {
    "mode": "nl",
    "prompt": "The diagnosis found a concrete code defect"
  },
  "loop": {
    "until": {
      "mode": "taskStatus",
      "task": "run_tests",
      "status": "completed"
    },
    "maxIterations": 3
  },
  "tasks": [],
  "synthesisPrompt": "Summarize what changed and what still needs attention."
}
```

Fields:

- `id`: unique phase ID.
- `title`: display label, defaults to `id`.
- `strategy`: `parallel` or `sequential`, defaults to `parallel`.
- `when`: optional condition controlling whether the phase runs.
- `loop`: optional bounded retry loop around the phase.
- `tasks`: required task list.
- `synthesisPrompt`: optional synthesis task after phase tasks.

### Task

```json
{
  "id": "run_tests",
  "description": "Run affected tests",
  "prompt": "Run the smallest relevant tests and report exact output.",
  "agent": "general",
  "model": "openai/gpt-5.5",
  "when": {
    "mode": "structured",
    "source": "phase.fix.status",
    "equals": "completed"
  }
}
```

Fields:

- `id`: unique task ID.
- `description`: short display label.
- `prompt`: self-contained worker prompt.
- `agent`: optional agent override.
- `model`: optional model override.
- `when`: optional condition controlling whether the task runs.

## Conditions

Conditions support three modes.

### `always`

Default behavior when `when` is omitted.

```json
{ "mode": "always" }
```

### `structured`

Checks known workflow state without invoking an evaluator model.

```json
{
  "mode": "structured",
  "source": "phase.diagnose.status",
  "equals": "completed"
}
```

Initial structured sources:

- `phase.<id>.status`
- `task.<id>.status`
- `task.<id>.outputPresent`
- `workflow.failedCount`
- `workflow.completedCount`

Supported comparisons:

- `equals`
- `notEquals`
- `exists`
- `gt`
- `gte`
- `lt`
- `lte`

### `nl`

Runs a dedicated evaluator task against prior workflow context and expects a strict boolean result.

```json
{
  "mode": "nl",
  "prompt": "The scan found actionable bugs that require code changes"
}
```

Rules:

- NL conditions are opt-in.
- The evaluator receives summarized prior phase/task outputs only.
- The evaluator must return `true` or `false` plus a short reason.
- Evaluator calls count against `maxAgents`.
- If evaluation fails, the condition resolves to `false` unless `failOnConditionError` is enabled.

## Loops

Loops wrap a phase and repeat it until a condition passes, a max iteration limit is reached, the workflow is aborted, or failure policy stops the run.

```json
{
  "loop": {
    "until": {
      "mode": "taskStatus",
      "task": "run_tests",
      "status": "completed"
    },
    "maxIterations": 3
  }
}
```

Loop rules:

- `maxIterations` is required for every loop.
- Per-loop `maxIterations` is clamped by top-level `limits.maxLoopIterations`.
- Each iteration records its own task results.
- Iteration context includes the previous iteration summary.
- Loops are phase-level in v1. Task-level loops are a later extension.
- Nested loops are not supported in v1.

Initial loop condition modes:

- `taskStatus`: checks a task status within the looped phase.
- `structured`: uses the same structured condition evaluator as `when`.
- `nl`: uses the NL condition evaluator.

## Data Flow

- Each phase receives summarized prior phase outputs.
- Sequential tasks receive previous task output from the same phase.
- Parallel tasks receive prior phase context only, not sibling outputs.
- `synthesisPrompt` condenses a phase result before later phases consume it.
- Loop iterations receive prior iteration summaries.
- Reports include phase status, task status, condition decisions, loop iterations, session IDs, timings, and errors.

## Worker Execution

Worker sessions may edit files. The plugin must still preserve the normal OpenCode safety model.

Rules:

- Worker prompts must be self-contained.
- Worker prompts must include relevant repo rules when generated by `/workflow` or the local skill.
- Workflow tools are disabled inside worker sessions.
- The native `task` tool is disabled inside workers unless a future use case requires nested subtasks.
- Workers inherit or receive explicit agent/model settings.
- The plugin does not auto-approve edits or bash commands.
- High-risk workflow specs should include explicit verification and review phases.

## Safety Model

- No arbitrary JavaScript execution.
- JSON schema validation before execution.
- `dryRun` validates and prints planned execution.
- Concurrency is clamped in v1 to `1..8`.
- Total agent/evaluator calls are clamped in v1 to `1..50`.
- Loop iterations are capped globally and per loop.
- Workflow tools are disabled inside worker sessions.
- Saved workflow names are sanitized.
- Persistence is restricted to `.opencode/workflows/`.
- Failures are captured in reports instead of crashing the whole run when possible.
- Aborted workflows persist the latest known state.

## Persistence

Saved specs:

```text
.opencode/workflows/<name>.json
```

Run records:

```text
.opencode/workflows/runs/<run-id>.json
```

Run records include:

- Workflow spec snapshot.
- Start and finish timestamps.
- Overall status.
- Phase and task results.
- Condition decisions and reasons.
- Loop iteration summaries.
- Worker session IDs.
- Errors and abort state.

The implementation should update `.gitignore` so generated run records and local plugin dependencies are not accidentally committed. The vendored plugin source, tests, dist files, and skill should be trackable.

## Error Handling

- Invalid specs return validation errors without launching workers.
- Failed tasks mark their phase `partial` or `failed` based on remaining successful work.
- `failFast: true` stops after the first failed task or phase.
- `failFast: false` continues where later phases are still meaningful.
- Condition evaluation failures resolve to `false` by default.
- Loop max-iteration exits report as `partial` unless the loop goal condition passed.
- Aborts stop pending work and persist skipped results where possible.

## Testing Strategy

Unit tests:

- Spec parsing and normalization.
- Structured condition evaluation.
- NL condition result parsing with mocked evaluator output.
- Loop control and iteration caps.
- Serial and parallel runner behavior with a mocked OpenCode client.
- Disabled recursive workflow tools in worker sessions.
- Persistence path sanitization.
- Dry-run and final report rendering.

Smoke checks:

- `workflow_run` with `dryRun: true` on a one-phase workflow.
- `workflow_run` on a two-task analysis workflow with no edits.
- Optional edit-capable smoke workflow in a disposable branch or explicit test fixture.

Config validation:

- Project `opencode.json` remains valid against the OpenCode config schema.
- OpenCode restart is required after plugin/config changes.

## V1 Acceptance Criteria

- Plugin loads from the project-local `.opencode/plugins/teamflow-dynamic-workflows/` path.
- `workflow_run`, `workflow_list`, `workflow_show`, and `workflow_run_saved` are available.
- `/workflow` and `/deep-research` are injected without overwriting existing user-defined commands.
- JSON specs validate before execution.
- Dry-run returns a readable execution plan.
- Parallel and sequential phases run with mocked tests and a local smoke check.
- `when` supports structured and NL conditions.
- Phase-level `loop` supports bounded retry with structured and NL stop conditions.
- Worker sessions cannot call workflow tools recursively.
- Saved specs and run records persist under `.opencode/workflows/`.
- Unit tests cover parser, conditions, loop control, runner, persistence, and reports.
- A local OpenCode skill documents how agents should author safe workflow specs.

## Implementation Notes

- Start from the `vogtsw` architecture, not the `heimoshuiyu` parser architecture.
- Copy or reimplement only what is needed locally; keep the code small and testable.
- Prefer `dist/index.js` as the loaded plugin entry to avoid requiring OpenCode to transpile TypeScript at startup.
- Keep generated workflow run records ignored by git.
- Preserve existing project `opencode.json` fields and only add the local plugin entry if explicit registration is required.
- After config or plugin changes, restart OpenCode before expecting the new plugin to load.

## Risks

- Edit-capable workers can modify files in unexpected ways if prompts are vague.
- NL conditions can be nondeterministic and should not be used for critical safety gates.
- Long workflows can consume large model budget quickly.
- Plugin API compatibility may shift with OpenCode versions.
- Persisted run records can grow if not ignored or pruned.

Mitigations:

- Favor structured conditions by default.
- Keep v1 concurrency and max-agent limits conservative.
- Require self-contained worker prompts with verification instructions.
- Add dry-run as the default recommended first check.
- Keep strong unit coverage around parser, runner, and loop behavior.
