# Teamflow Dynamic Workflows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a project-local OpenCode workflow plugin that runs safe JSON-defined multi-agent workflows with edit-capable workers, conditions, loops, saved specs, run history, commands, and a local authoring skill.

**Architecture:** Implement a local plugin package under `.opencode/plugins/teamflow-dynamic-workflows/`, loaded from `opencode.json` through its built `dist/index.js`. The plugin follows the `vogtsw` direct-tool architecture and adds JSON `when` and phase-level `loop` controls adapted from `heimoshuiyu` without JavaScript workflow execution.

**Tech Stack:** OpenCode plugin hooks, `@opencode-ai/plugin`, TypeScript, Vitest, npm, JSON workflow DSL.

---

## Constraints

Risk level: medium. This changes OpenCode startup configuration and adds an agent-orchestration plugin, but does not touch database/auth/RLS/application runtime code.

Do not commit unless the Director explicitly asks for a commit. Use diff checkpoints instead of commit steps.

Do not overwrite unrelated existing changes. Current unrelated worktree changes include `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, several `docs/issues/*` files, one handoff doc, and `public/workhistory-preview.html`.

After plugin or `opencode.json` changes, OpenCode must be restarted before the running session can use the new plugin.

## File Map

Modify:

- `.gitignore` - unignore the vendored plugin source while keeping `.opencode` caches, local packages, and workflow run data ignored.
- `.opencode/.gitignore` - make ignore rules specific to root `.opencode` files so nested plugin package files can be tracked.
- `opencode.json` - add the local plugin entry after the plugin is built.

Create:

- `.opencode/plugins/teamflow-dynamic-workflows/package.json` - local plugin package metadata and scripts.
- `.opencode/plugins/teamflow-dynamic-workflows/tsconfig.json` - plugin TypeScript build config.
- `.opencode/plugins/teamflow-dynamic-workflows/vitest.config.ts` - plugin unit-test config.
- `.opencode/plugins/teamflow-dynamic-workflows/src/types.ts` - shared DSL and result types.
- `.opencode/plugins/teamflow-dynamic-workflows/src/spec-parser.ts` - JSON spec normalization and validation.
- `.opencode/plugins/teamflow-dynamic-workflows/src/conditions.ts` - structured and natural-language condition evaluation helpers.
- `.opencode/plugins/teamflow-dynamic-workflows/src/persistence.ts` - saved spec and run record storage.
- `.opencode/plugins/teamflow-dynamic-workflows/src/report.ts` - dry-run and final Markdown reports.
- `.opencode/plugins/teamflow-dynamic-workflows/src/runner.ts` - worker session orchestration, phases, loops, synthesis, progress.
- `.opencode/plugins/teamflow-dynamic-workflows/src/tools.ts` - `workflow_*` OpenCode tool definitions.
- `.opencode/plugins/teamflow-dynamic-workflows/src/commands.ts` - `/workflow` and `/deep-research` command injection.
- `.opencode/plugins/teamflow-dynamic-workflows/src/index.ts` - plugin entrypoint.
- `.opencode/skills/teamflow-dynamic-workflows/SKILL.md` - project-local workflow-authoring skill discovered by OpenCode.
- `.opencode/plugins/teamflow-dynamic-workflows/tests/*.test.ts` - unit tests.

Generated but trackable:

- `.opencode/plugins/teamflow-dynamic-workflows/dist/**` - built plugin output used by `opencode.json` at startup.

Generated and ignored:

- `.opencode/plugins/teamflow-dynamic-workflows/node_modules/**` - ignored.
- `.opencode/workflows/**` - ignored generated saved specs and run records for v1.

## Task 1: Scaffold Trackable Local Plugin Package

**Files:**

- Modify: `.gitignore`
- Modify: `.opencode/.gitignore`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/package.json`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/tsconfig.json`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/vitest.config.ts`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/index.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/plugin-smoke.test.ts`

- [ ] **Step 1: Write the failing smoke test**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/plugin-smoke.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import plugin from "../src/index"

describe("teamflow dynamic workflows plugin", () => {
  it("exports an OpenCode plugin function", () => {
    expect(typeof plugin).toBe("function")
  })
})
```

- [ ] **Step 2: Run the smoke test and verify it fails**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/plugin-smoke.test.ts`

Expected before scaffolding: FAIL because the package, Vitest config, or `src/index.ts` does not exist.

- [ ] **Step 3: Update ignore rules so the plugin can be tracked**

In root `.gitignore`, replace the blanket `.opencode/` entry in the retired orchestration block with these lines:

```gitignore
.opencode/*
!.opencode/.gitignore
!.opencode/plugins/
!.opencode/plugins/teamflow-dynamic-workflows/
!.opencode/plugins/teamflow-dynamic-workflows/**
!.opencode/skills/
!.opencode/skills/teamflow-dynamic-workflows/
!.opencode/skills/teamflow-dynamic-workflows/**
.opencode/node_modules/
.opencode/package.json
.opencode/package-lock.json
.opencode/bun.lock
.opencode/workflows/
.opencode/workflows/**
```

Update `.opencode/.gitignore` to this exact content:

```gitignore
/node_modules
/package.json
/package-lock.json
/bun.lock
/workflows
/workflows/**
plugins/*/node_modules
plugins/*/coverage
plugins/*/*.tsbuildinfo
```

- [ ] **Step 4: Create the local package files**

Create `.opencode/plugins/teamflow-dynamic-workflows/package.json`:

```json
{
  "name": "teamflow-dynamic-workflows",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest",
    "test:run": "vitest run",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "@opencode-ai/plugin": "^1.15.13"
  },
  "devDependencies": {
    "@types/node": "^22.16.5",
    "typescript": "^5.8.3",
    "vitest": "^4.0.18"
  }
}
```

Create `.opencode/plugins/teamflow-dynamic-workflows/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "declaration": true,
    "outDir": "dist",
    "rootDir": "src",
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  },
  "include": ["src/**/*.ts"]
}
```

Create `.opencode/plugins/teamflow-dynamic-workflows/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
})
```

Create `.opencode/plugins/teamflow-dynamic-workflows/src/index.ts`:

```ts
import type { Plugin } from "@opencode-ai/plugin"

const plugin = (async () => {
  return {}
}) satisfies Plugin

export default plugin
```

- [ ] **Step 5: Install local plugin dependencies**

Run: `npm install --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0 and a plugin-local `package-lock.json` is created.

- [ ] **Step 6: Run smoke test and build**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/plugin-smoke.test.ts`

Expected: PASS.

Run: `npm run build --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0 and `dist/index.js` exists.

- [ ] **Step 7: Diff checkpoint**

Run: `git status --short`

Expected: new plugin files appear under `.opencode/plugins/teamflow-dynamic-workflows/`; unrelated existing worktree changes remain untouched.

## Task 2: Implement Workflow Types And Spec Parser

**Files:**

- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/types.ts`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/spec-parser.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/spec-parser.test.ts`

- [ ] **Step 1: Write parser tests first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/spec-parser.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { SpecValidationError, countPlannedCalls, normalizeSpec, validateLimits } from "../src/spec-parser"

describe("normalizeSpec", () => {
  it("normalizes a minimal valid spec", () => {
    const spec = normalizeSpec({
      name: "audit",
      goal: "Audit the repo",
      phases: [
        {
          id: "scan",
          tasks: [{ id: "docs", prompt: "Read the docs" }],
        },
      ],
    })

    expect(spec.name).toBe("audit")
    expect(spec.goal).toBe("Audit the repo")
    expect(spec.phases[0]?.title).toBe("scan")
    expect(spec.phases[0]?.strategy).toBe("parallel")
    expect(spec.phases[0]?.tasks[0]?.description).toBe("docs")
  })

  it("rejects specs without tasks", () => {
    expect(() =>
      normalizeSpec({
        name: "empty",
        goal: "No task",
        phases: [{ id: "scan", tasks: [] }],
      }),
    ).toThrow(SpecValidationError)
  })

  it("rejects duplicate phase and task ids", () => {
    expect(() =>
      normalizeSpec({
        name: "dupes",
        goal: "Duplicate ids",
        phases: [
          { id: "scan", tasks: [{ id: "same", prompt: "A" }] },
          { id: "scan", tasks: [{ id: "other", prompt: "B" }] },
        ],
      }),
    ).toThrow(/duplicate phase id: scan/)
  })

  it("normalizes structured and natural-language conditions", () => {
    const spec = normalizeSpec({
      name: "conditional",
      goal: "Run conditionally",
      phases: [
        {
          id: "fix",
          when: { mode: "nl", prompt: "The scan found bugs" },
          tasks: [
            {
              id: "apply",
              prompt: "Apply the fix",
              when: { mode: "structured", source: "phase.scan.status", equals: "completed" },
            },
          ],
        },
      ],
    })

    expect(spec.phases[0]?.when).toEqual({ mode: "nl", prompt: "The scan found bugs" })
    expect(spec.phases[0]?.tasks[0]?.when).toEqual({
      mode: "structured",
      source: "phase.scan.status",
      equals: "completed",
    })
  })

  it("normalizes phase loops and clamps limits", () => {
    const spec = normalizeSpec({
      name: "looped",
      goal: "Retry tests",
      limits: { concurrency: 99, maxAgents: 999, maxLoopIterations: 99 },
      phases: [
        {
          id: "verify",
          loop: { until: { mode: "taskStatus", task: "test", status: "completed" }, maxIterations: 12 },
          tasks: [{ id: "test", prompt: "Run tests" }],
        },
      ],
    })

    expect(validateLimits(spec.limits)).toEqual({ concurrency: 8, maxAgents: 50, maxLoopIterations: 5 })
    expect(spec.phases[0]?.loop?.maxIterations).toBe(12)
  })

  it("counts task, synthesis, and condition evaluator calls", () => {
    const spec = normalizeSpec({
      name: "calls",
      goal: "Count calls",
      phases: [
        {
          id: "scan",
          when: { mode: "nl", prompt: "Run scan" },
          synthesisPrompt: "Summarize scan",
          tasks: [{ id: "a", prompt: "A" }, { id: "b", prompt: "B" }],
        },
      ],
    })

    expect(countPlannedCalls(spec)).toBe(4)
  })

  it("counts worst-case loop calls against the global loop cap", () => {
    const spec = normalizeSpec({
      name: "loop-calls",
      goal: "Count loop calls",
      limits: { maxLoopIterations: 2 },
      phases: [
        {
          id: "verify",
          when: { mode: "nl", prompt: "Run verification" },
          loop: { until: { mode: "nl", prompt: "Tests pass" }, maxIterations: 4 },
          synthesisPrompt: "Summarize verification",
          tasks: [
            { id: "fix", prompt: "Fix", when: { mode: "nl", prompt: "A fix is needed" } },
            { id: "test", prompt: "Test" },
          ],
        },
      ],
    })

    expect(countPlannedCalls(spec)).toBe(10)
  })
})
```

- [ ] **Step 2: Run parser tests and verify they fail**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/spec-parser.test.ts`

Expected: FAIL because `types.ts` and `spec-parser.ts` do not exist.

- [ ] **Step 3: Add shared types**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/types.ts` with these exported shapes:

```ts
export type PhaseStrategy = "parallel" | "sequential"
export type TaskStatus = "running" | "completed" | "failed" | "skipped" | "aborted"
export type PhaseStatus = "running" | "completed" | "failed" | "partial" | "skipped" | "aborted"
export type WorkflowStatus = "running" | "completed" | "failed" | "partial" | "aborted"

export interface AlwaysCondition {
  mode?: "always"
}

export interface StructuredCondition {
  mode: "structured"
  source: string
  equals?: unknown
  notEquals?: unknown
  exists?: boolean
  gt?: number
  gte?: number
  lt?: number
  lte?: number
}

export interface NaturalLanguageCondition {
  mode: "nl"
  prompt: string
  failOnConditionError?: boolean
}

export interface TaskStatusCondition {
  mode: "taskStatus"
  task: string
  status: TaskStatus
}

export type Condition = AlwaysCondition | StructuredCondition | NaturalLanguageCondition
export type LoopCondition = Condition | TaskStatusCondition

export interface LoopSpec {
  until: LoopCondition
  maxIterations: number
}

export interface WorkflowDefaults {
  agent?: string
  model?: string
}

export interface WorkflowLimits {
  concurrency?: number
  maxAgents?: number
  maxLoopIterations?: number
}

export interface WorkflowTask {
  id: string
  description: string
  prompt: string
  agent?: string
  model?: string
  when?: Condition
}

export interface WorkflowPhase {
  id: string
  title: string
  strategy: PhaseStrategy
  when?: Condition
  loop?: LoopSpec
  tasks: WorkflowTask[]
  synthesisPrompt?: string
}

export interface WorkflowSpec {
  name: string
  goal: string
  defaults?: WorkflowDefaults
  limits?: WorkflowLimits
  failFast: boolean
  phases: WorkflowPhase[]
}

export interface ConditionDecision {
  condition: Condition | LoopCondition
  passed: boolean
  reason: string
  evaluatorSessionId?: string
}

export interface TaskResult {
  taskId: string
  description: string
  sessionId: string
  status: TaskStatus
  output: string
  elapsedMs: number
  error?: string
  skippedReason?: string
  conditionDecision?: ConditionDecision
}

export interface LoopIterationResult {
  iteration: number
  taskResults: TaskResult[]
  conditionDecision: ConditionDecision
  status: PhaseStatus
}

export interface PhaseResult {
  phaseId: string
  title: string
  strategy: PhaseStrategy
  status: PhaseStatus
  taskResults: TaskResult[]
  loopIterations?: LoopIterationResult[]
  synthesisOutput?: string
  synthesisSessionId?: string
  conditionDecision?: ConditionDecision
  elapsedMs: number
  error?: string
}

export interface WorkflowProgress {
  runId: string
  status: WorkflowStatus
  message: string
  phaseIndex: number
  phaseTotal: number
  taskCompleted: number
  taskRunning: number
  taskFailed: number
  taskSkipped: number
  taskTotal: number
  updatedAt: number
}

export interface RunResult {
  runId: string
  spec: WorkflowSpec
  status: WorkflowStatus
  phaseResults: PhaseResult[]
  elapsedMs: number
  startedAt: number
  finishedAt?: number
  progress?: WorkflowProgress
  error?: string
}
```

- [ ] **Step 4: Implement parser and limits**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/spec-parser.ts` with these exports and behavior:

```ts
import type {
  Condition,
  LoopCondition,
  LoopSpec,
  PhaseStrategy,
  TaskStatus,
  WorkflowLimits,
  WorkflowPhase,
  WorkflowSpec,
  WorkflowTask,
} from "./types.js"

export const DEFAULT_CONCURRENCY = 4
export const MAX_CONCURRENCY = 8
export const DEFAULT_MAX_AGENTS = 30
export const MAX_MAX_AGENTS = 50
export const DEFAULT_MAX_LOOP_ITERATIONS = 3
export const MAX_LOOP_ITERATIONS = 5

export class SpecValidationError extends Error {
  constructor(message: string, public issues: string[]) {
    super(message)
    this.name = "SpecValidationError"
  }
}

export function validateLimits(limits: WorkflowLimits | undefined): Required<WorkflowLimits> {
  return {
    concurrency: clampNumber(limits?.concurrency, DEFAULT_CONCURRENCY, 1, MAX_CONCURRENCY),
    maxAgents: clampNumber(limits?.maxAgents, DEFAULT_MAX_AGENTS, 1, MAX_MAX_AGENTS),
    maxLoopIterations: clampNumber(limits?.maxLoopIterations, DEFAULT_MAX_LOOP_ITERATIONS, 1, MAX_LOOP_ITERATIONS),
  }
}

export function normalizeSpec(raw: unknown): WorkflowSpec {
  const issues: string[] = []
  if (!isRecord(raw)) throw new SpecValidationError("Spec must be a JSON object", ["root is not an object"])

  const name = readRequiredString(raw, "name", issues)
  const goal = readRequiredString(raw, "goal", issues)
  const phases = Array.isArray(raw.phases)
    ? raw.phases.map((phase, index) => normalizePhase(phase, index, issues))
    : []

  if (!Array.isArray(raw.phases)) issues.push("phases must be an array")
  if (phases.length === 0) issues.push("spec must have at least one phase")
  if (phases.reduce((sum, phase) => sum + phase.tasks.length, 0) === 0) {
    issues.push("spec must have at least one task across all phases")
  }

  const seenPhaseIds = new Set<string>()
  const seenTaskIds = new Set<string>()
  for (const phase of phases) {
    if (seenPhaseIds.has(phase.id)) issues.push(`duplicate phase id: ${phase.id}`)
    seenPhaseIds.add(phase.id)
    for (const task of phase.tasks) {
      if (seenTaskIds.has(task.id)) issues.push(`duplicate task id: ${task.id}`)
      seenTaskIds.add(task.id)
    }
  }

  if (issues.length > 0) {
    throw new SpecValidationError(`Invalid workflow spec: ${issues.join("; ")}`, issues)
  }

  const spec: WorkflowSpec = { name, goal, failFast: raw.failFast === true, phases }
  const defaults = normalizeDefaults(raw.defaults)
  if (defaults) spec.defaults = defaults
  const limits = normalizeLimits(raw.limits)
  if (limits) spec.limits = limits
  return spec
}

export function countPlannedCalls(spec: WorkflowSpec): number {
  const limits = validateLimits(spec.limits)
  let count = 0
  for (const phase of spec.phases) {
    if (phase.when?.mode === "nl") count += 1
    const iterations = phase.loop ? Math.min(phase.loop.maxIterations, limits.maxLoopIterations) : 1
    const perIterationCalls =
      phase.tasks.length +
      phase.tasks.filter((task) => task.when?.mode === "nl").length +
      (phase.loop?.until.mode === "nl" ? 1 : 0)
    count += perIterationCalls * iterations
    if (phase.synthesisPrompt) count += 1
  }
  return count
}

function normalizePhase(raw: unknown, index: number, issues: string[]): WorkflowPhase {
  if (!isRecord(raw)) {
    issues.push(`phase at index ${index} must be an object`)
    return { id: `phase_${index}`, title: `phase_${index}`, strategy: "parallel", tasks: [] }
  }

  const id = readString(raw.id) || readString(raw.name) || `phase_${index}`
  const title = readString(raw.title) || id
  const strategy: PhaseStrategy = raw.strategy === "sequential" ? "sequential" : "parallel"
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map((task, taskIndex) => normalizeTask(task, taskIndex, id, issues)) : []

  if (!Array.isArray(raw.tasks)) issues.push(`phase ${id}: tasks must be an array`)
  if (tasks.length === 0) issues.push(`phase ${id}: must have at least one task`)

  const phase: WorkflowPhase = { id, title, strategy, tasks }
  const when = normalizeCondition(raw.when, issues, `phase ${id}.when`)
  if (when) phase.when = when
  const loop = normalizeLoop(raw.loop, issues, `phase ${id}.loop`)
  if (loop) phase.loop = loop
  const synthesisPrompt = readString(raw.synthesisPrompt)
  if (synthesisPrompt) phase.synthesisPrompt = synthesisPrompt
  return phase
}

function normalizeTask(raw: unknown, index: number, phaseId: string, issues: string[]): WorkflowTask {
  if (!isRecord(raw)) {
    const id = `${phaseId}_task_${index}`
    issues.push(`task at index ${index} in phase ${phaseId} must be an object`)
    return { id, description: id, prompt: "Invalid task input" }
  }

  const id = readString(raw.id) || readString(raw.name) || `${phaseId}_task_${index}`
  const description = readString(raw.description) || id
  const prompt = readString(raw.prompt)
  if (!prompt) issues.push(`task ${id}: prompt is required and must be a non-empty string`)

  const task: WorkflowTask = { id, description, prompt: prompt || "Invalid task prompt" }
  const agent = readString(raw.agent)
  if (agent) task.agent = agent
  const model = readString(raw.model)
  if (model) task.model = model
  const when = normalizeCondition(raw.when, issues, `task ${id}.when`)
  if (when) task.when = when
  return task
}

function normalizeLoop(raw: unknown, issues: string[], path: string): LoopSpec | undefined {
  if (raw === undefined) return undefined
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return undefined
  }
  const until = normalizeLoopCondition(raw.until, issues, `${path}.until`)
  const maxIterations = typeof raw.maxIterations === "number" ? Math.floor(raw.maxIterations) : 0
  if (!until) issues.push(`${path}.until is required`)
  if (maxIterations < 1) issues.push(`${path}.maxIterations must be a positive number`)
  return { until: until || { mode: "always" }, maxIterations }
}

function normalizeLoopCondition(raw: unknown, issues: string[], path: string): LoopCondition | undefined {
  if (isRecord(raw) && raw.mode === "taskStatus") {
    const task = readString(raw.task)
    const status = readString(raw.status)
    if (!task) issues.push(`${path}.task is required`)
    if (!status || !["running", "completed", "failed", "skipped", "aborted"].includes(status)) issues.push(`${path}.status is invalid`)
    return { mode: "taskStatus", task: task || "", status: (status || "completed") as TaskStatus }
  }
  return normalizeCondition(raw, issues, path)
}

function normalizeCondition(raw: unknown, issues: string[], path: string): Condition | undefined {
  if (raw === undefined) return undefined
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`)
    return undefined
  }
  if (raw.mode === undefined || raw.mode === "always") return { mode: "always" }
  if (raw.mode === "structured") {
    const source = readString(raw.source)
    if (!source) issues.push(`${path}.source is required`)
    return {
      mode: "structured",
      source: source || "",
      ...(Object.prototype.hasOwnProperty.call(raw, "equals") ? { equals: raw.equals } : {}),
      ...(Object.prototype.hasOwnProperty.call(raw, "notEquals") ? { notEquals: raw.notEquals } : {}),
      ...(typeof raw.exists === "boolean" ? { exists: raw.exists } : {}),
      ...(typeof raw.gt === "number" ? { gt: raw.gt } : {}),
      ...(typeof raw.gte === "number" ? { gte: raw.gte } : {}),
      ...(typeof raw.lt === "number" ? { lt: raw.lt } : {}),
      ...(typeof raw.lte === "number" ? { lte: raw.lte } : {}),
    }
  }
  if (raw.mode === "nl") {
    const prompt = readString(raw.prompt)
    if (!prompt) issues.push(`${path}.prompt is required`)
    return { mode: "nl", prompt: prompt || "", ...(raw.failOnConditionError === true ? { failOnConditionError: true } : {}) }
  }
  issues.push(`${path}.mode must be always, structured, or nl`)
  return undefined
}

function normalizeDefaults(raw: unknown) {
  if (!isRecord(raw)) return undefined
  const agent = readString(raw.agent)
  const model = readString(raw.model)
  return agent || model ? { ...(agent ? { agent } : {}), ...(model ? { model } : {}) } : undefined
}

function normalizeLimits(raw: unknown): WorkflowLimits | undefined {
  if (!isRecord(raw)) return undefined
  return {
    ...(typeof raw.concurrency === "number" ? { concurrency: raw.concurrency } : {}),
    ...(typeof raw.maxAgents === "number" ? { maxAgents: raw.maxAgents } : {}),
    ...(typeof raw.maxLoopIterations === "number" ? { maxLoopIterations: raw.maxLoopIterations } : {}),
  }
}

function readRequiredString(raw: Record<string, unknown>, key: string, issues: string[]): string {
  const value = readString(raw[key])
  if (!value) issues.push(`${key} is required and must be a non-empty string`)
  return value || ""
}

function readString(value: unknown): string {
  return typeof value === "string" && value.trim() ? value.trim() : ""
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function clampNumber(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, Math.floor(value)))
}
```

- [ ] **Step 5: Run parser tests and typecheck**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/spec-parser.test.ts`

Expected: PASS.

Run: `npm run typecheck --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0. If typecheck fails, fix the exact TypeScript error without loosening `strict`.

- [ ] **Step 6: Diff checkpoint**

Run: `git status --short -- .opencode/plugins/teamflow-dynamic-workflows`

Expected: `src/types.ts`, `src/spec-parser.ts`, and parser tests are visible and not ignored.

## Task 3: Implement Structured And Natural-Language Conditions

**Files:**

- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/conditions.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/conditions.test.ts`

- [ ] **Step 1: Write condition tests first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/conditions.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { evaluateCondition, parseNlDecision } from "../src/conditions"
import type { PhaseResult, TaskResult } from "../src/types"

const completedTask: TaskResult = {
  taskId: "scan",
  description: "Scan",
  sessionId: "s1",
  status: "completed",
  output: "Found one issue",
  elapsedMs: 10,
}

const completedPhase: PhaseResult = {
  phaseId: "diagnose",
  title: "Diagnose",
  strategy: "parallel",
  status: "completed",
  taskResults: [completedTask],
  elapsedMs: 10,
}

describe("evaluateCondition", () => {
  it("passes always conditions", async () => {
    const decision = await evaluateCondition({ mode: "always" }, { phaseResults: [] })
    expect(decision.passed).toBe(true)
  })

  it("evaluates structured phase status", async () => {
    const decision = await evaluateCondition(
      { mode: "structured", source: "phase.diagnose.status", equals: "completed" },
      { phaseResults: [completedPhase] },
    )
    expect(decision).toMatchObject({ passed: true, reason: "phase.diagnose.status equals completed" })
  })

  it("evaluates structured task output presence", async () => {
    const decision = await evaluateCondition(
      { mode: "structured", source: "task.scan.outputPresent", equals: true },
      { phaseResults: [completedPhase] },
    )
    expect(decision.passed).toBe(true)
  })

  it("evaluates workflow counters", async () => {
    const decision = await evaluateCondition(
      { mode: "structured", source: "workflow.completedCount", gte: 1 },
      { phaseResults: [completedPhase] },
    )
    expect(decision.passed).toBe(true)
  })

  it("uses NL evaluator and parses true", async () => {
    const decision = await evaluateCondition(
      { mode: "nl", prompt: "The scan found an issue" },
      { phaseResults: [completedPhase] },
      async () => ({ output: "true\nReason: one issue was found", sessionId: "eval1" }),
    )
    expect(decision).toMatchObject({ passed: true, evaluatorSessionId: "eval1" })
  })

  it("resolves failed NL evaluation to false", async () => {
    const decision = await evaluateCondition(
      { mode: "nl", prompt: "Anything" },
      { phaseResults: [completedPhase] },
      async () => {
        throw new Error("model unavailable")
      },
    )
    expect(decision.passed).toBe(false)
    expect(decision.reason).toContain("model unavailable")
  })
})

describe("parseNlDecision", () => {
  it("accepts strict true and false prefixes", () => {
    expect(parseNlDecision("true\nReason: yes")).toEqual({ passed: true, reason: "Reason: yes" })
    expect(parseNlDecision("false\nReason: no")).toEqual({ passed: false, reason: "Reason: no" })
  })

  it("treats invalid evaluator output as false", () => {
    expect(parseNlDecision("maybe")).toEqual({ passed: false, reason: "Evaluator did not return true or false" })
  })
})
```

- [ ] **Step 2: Run condition tests and verify they fail**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/conditions.test.ts`

Expected: FAIL because `conditions.ts` does not exist.

- [ ] **Step 3: Implement condition evaluation**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/conditions.ts`:

```ts
import type { Condition, ConditionDecision, LoopCondition, PhaseResult } from "./types.js"

export interface ConditionContext {
  phaseResults: PhaseResult[]
}

export type NaturalLanguageEvaluator = (prompt: string, contextText: string) => Promise<{ output: string; sessionId?: string }>

export async function evaluateCondition(
  condition: Condition | LoopCondition | undefined,
  context: ConditionContext,
  evaluateNl?: NaturalLanguageEvaluator,
): Promise<ConditionDecision> {
  const effective = condition || { mode: "always" as const }
  if (effective.mode === undefined || effective.mode === "always") {
    return { condition: effective, passed: true, reason: "always" }
  }
  if (effective.mode === "structured") {
    return evaluateStructuredCondition(effective, context)
  }
  if (effective.mode === "taskStatus") {
    const task = findTask(context.phaseResults, effective.task)
    const passed = task?.status === effective.status
    return {
      condition: effective,
      passed,
      reason: task ? `task.${effective.task}.status is ${task.status}` : `task.${effective.task} was not found`,
    }
  }
  if (!evaluateNl) {
    return { condition: effective, passed: false, reason: "No natural-language evaluator was provided" }
  }
  try {
    const response = await evaluateNl(effective.prompt, renderConditionContext(context.phaseResults))
    const parsed = parseNlDecision(response.output)
    return {
      condition: effective,
      passed: parsed.passed,
      reason: parsed.reason,
      ...(response.sessionId ? { evaluatorSessionId: response.sessionId } : {}),
    }
  } catch (error) {
    if (effective.failOnConditionError) throw error
    return { condition: effective, passed: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

export function parseNlDecision(output: string): { passed: boolean; reason: string } {
  const trimmed = output.trim()
  const lower = trimmed.toLowerCase()
  if (lower === "true" || lower.startsWith("true\n")) {
    return { passed: true, reason: trimmed.slice(4).trim() || "Evaluator returned true" }
  }
  if (lower === "false" || lower.startsWith("false\n")) {
    return { passed: false, reason: trimmed.slice(5).trim() || "Evaluator returned false" }
  }
  return { passed: false, reason: "Evaluator did not return true or false" }
}

export function renderConditionContext(phaseResults: PhaseResult[]): string {
  if (phaseResults.length === 0) return "No previous workflow results."
  return phaseResults
    .map((phase) => {
      const tasks = phase.taskResults
        .map((task) => `- Task ${task.taskId}: ${task.status}${task.output ? `\n  Output: ${task.output.slice(0, 1200)}` : ""}`)
        .join("\n")
      return `## Phase ${phase.phaseId}: ${phase.status}\n${tasks}`
    })
    .join("\n\n")
}

function evaluateStructuredCondition(condition: Extract<Condition, { mode: "structured" }>, context: ConditionContext): ConditionDecision {
  const value = readSource(condition.source, context.phaseResults)
  const checks: boolean[] = []
  const reasons: string[] = []

  if (Object.prototype.hasOwnProperty.call(condition, "equals")) {
    checks.push(value === condition.equals)
    reasons.push(`${condition.source} equals ${String(condition.equals)}`)
  }
  if (Object.prototype.hasOwnProperty.call(condition, "notEquals")) {
    checks.push(value !== condition.notEquals)
    reasons.push(`${condition.source} does not equal ${String(condition.notEquals)}`)
  }
  if (typeof condition.exists === "boolean") {
    checks.push((value !== undefined) === condition.exists)
    reasons.push(`${condition.source} exists is ${condition.exists}`)
  }
  if (typeof condition.gt === "number") checks.push(typeof value === "number" && value > condition.gt)
  if (typeof condition.gte === "number") checks.push(typeof value === "number" && value >= condition.gte)
  if (typeof condition.lt === "number") checks.push(typeof value === "number" && value < condition.lt)
  if (typeof condition.lte === "number") checks.push(typeof value === "number" && value <= condition.lte)

  if (typeof condition.gt === "number") reasons.push(`${condition.source} > ${condition.gt}`)
  if (typeof condition.gte === "number") reasons.push(`${condition.source} >= ${condition.gte}`)
  if (typeof condition.lt === "number") reasons.push(`${condition.source} < ${condition.lt}`)
  if (typeof condition.lte === "number") reasons.push(`${condition.source} <= ${condition.lte}`)

  const passed = checks.length > 0 ? checks.every(Boolean) : value !== undefined
  return { condition, passed, reason: reasons.join(" and ") || `${condition.source} is present` }
}

function readSource(source: string, phases: PhaseResult[]): unknown {
  const phaseMatch = source.match(/^phase\.([^.]+)\.status$/)
  const phaseId = phaseMatch?.[1]
  if (phaseId) return phases.find((phase) => phase.phaseId === phaseId)?.status

  const taskStatusMatch = source.match(/^task\.([^.]+)\.status$/)
  const taskStatusId = taskStatusMatch?.[1]
  if (taskStatusId) return findTask(phases, taskStatusId)?.status

  const taskOutputMatch = source.match(/^task\.([^.]+)\.outputPresent$/)
  const taskOutputId = taskOutputMatch?.[1]
  if (taskOutputId) return Boolean(findTask(phases, taskOutputId)?.output.trim())

  if (source === "workflow.failedCount") return phases.flatMap((phase) => phase.taskResults).filter((task) => task.status === "failed").length
  if (source === "workflow.completedCount") return phases.flatMap((phase) => phase.taskResults).filter((task) => task.status === "completed").length
  return undefined
}

function findTask(phases: PhaseResult[], taskId: string) {
  return phases.flatMap((phase) => phase.taskResults).find((task) => task.taskId === taskId)
}
```

- [ ] **Step 4: Run condition tests and all parser tests**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/conditions.test.ts tests/spec-parser.test.ts`

Expected: PASS.

Run: `npm run typecheck --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0.

- [ ] **Step 5: Diff checkpoint**

Run: `git diff -- .opencode/plugins/teamflow-dynamic-workflows/src/conditions.ts .opencode/plugins/teamflow-dynamic-workflows/tests/conditions.test.ts`

Expected: condition evaluator code and tests only.

## Task 4: Implement Persistence And Reports

**Files:**

- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/persistence.ts`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/report.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/persistence.test.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/report.test.ts`

- [ ] **Step 1: Write persistence tests first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/persistence.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { listRuns, listSavedWorkflows, loadSpec, sanitizeName, saveRun, saveSpec } from "../src/persistence"
import type { RunResult, WorkflowSpec } from "../src/types"

let root = ""

const spec: WorkflowSpec = {
  name: "audit/security",
  goal: "Audit security",
  failFast: false,
  phases: [{ id: "scan", title: "Scan", strategy: "parallel", tasks: [{ id: "docs", description: "Docs", prompt: "Read docs" }] }],
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "teamflow-workflows-"))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe("persistence", () => {
  it("sanitizes names for workflow files", () => {
    expect(sanitizeName("audit/security check!")).toBe("audit_security_check")
  })

  it("saves and loads workflow specs", async () => {
    await saveSpec(root, spec)
    const loaded = await loadSpec(root, "audit/security")
    expect(loaded?.goal).toBe("Audit security")
    const listed = await listSavedWorkflows(root)
    expect(listed.map((item) => item.name)).toEqual(["audit/security"])
  })

  it("saves and lists runs newest first", async () => {
    const run: RunResult = {
      runId: "run_2",
      spec,
      status: "completed",
      phaseResults: [],
      elapsedMs: 10,
      startedAt: 2,
      finishedAt: 3,
    }
    await saveRun(root, { ...run, runId: "run_1", startedAt: 1 })
    await saveRun(root, run)
    const runs = await listRuns(root)
    expect(runs.map((item) => item.runId)).toEqual(["run_2", "run_1"])
  })
})
```

- [ ] **Step 2: Write report tests first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/report.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { generateDryRunReport, generateListOutput, generateRunReport, generateShowOutput } from "../src/report"
import type { RunResult, WorkflowSpec } from "../src/types"

const spec: WorkflowSpec = {
  name: "audit",
  goal: "Audit the repo",
  failFast: false,
  phases: [
    {
      id: "scan",
      title: "Scan",
      strategy: "parallel",
      tasks: [
        { id: "docs", description: "Docs", prompt: "Read docs" },
        { id: "code", description: "Code", prompt: "Read code" },
      ],
      synthesisPrompt: "Summarize scan",
    },
  ],
}

describe("reports", () => {
  it("renders dry-run plans", () => {
    const report = generateDryRunReport(spec, 3)
    expect(report).toContain("# Dry Run: audit")
    expect(report).toContain("Parallel")
    expect(report).toContain("docs")
  })

  it("renders run reports with failures and conditions", () => {
    const run: RunResult = {
      runId: "run_1",
      spec,
      status: "partial",
      elapsedMs: 20,
      startedAt: 1,
      phaseResults: [
        {
          phaseId: "scan",
          title: "Scan",
          strategy: "parallel",
          status: "partial",
          elapsedMs: 20,
          taskResults: [
            { taskId: "docs", description: "Docs", sessionId: "s1", status: "completed", output: "ok", elapsedMs: 10 },
            { taskId: "code", description: "Code", sessionId: "s2", status: "failed", output: "", elapsedMs: 10, error: "boom" },
          ],
          loopIterations: [
            {
              iteration: 1,
              taskResults: [],
              status: "failed",
              conditionDecision: { condition: { mode: "taskStatus", task: "code", status: "completed" }, passed: false, reason: "code failed" },
            },
          ],
        },
      ],
    }
    const report = generateRunReport(run)
    expect(report).toContain("# Workflow partial: audit")
    expect(report).toContain("code")
    expect(report).toContain("boom")
    expect(report).toContain("Iteration 1")
    expect(report).toContain("code failed")
  })

  it("renders workflow lists", () => {
    const output = generateListOutput([{ name: "audit", path: "audit.json", updatedAt: 1 }], [])
    expect(output).toContain("# Saved Workflows")
    expect(output).toContain("audit")
  })

  it("renders saved workflow details with recent run metadata", () => {
    const run: RunResult = {
      runId: "run_1",
      spec,
      status: "completed",
      elapsedMs: 20,
      startedAt: 1,
      phaseResults: [],
    }
    const output = generateShowOutput(spec, [run])
    expect(output).toContain("# Workflow: audit")
    expect(output).toContain("# Recent Runs")
    expect(output).toContain("run_1")
  })
})
```

- [ ] **Step 3: Run tests and verify they fail**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/persistence.test.ts tests/report.test.ts`

Expected: FAIL because persistence and report modules do not exist.

- [ ] **Step 4: Implement persistence**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/persistence.ts` with these exported functions:

```ts
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { RunResult, WorkflowSpec } from "./types.js"

export interface SavedWorkflowInfo {
  name: string
  path: string
  updatedAt: number
}

export function sanitizeName(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "workflow"
}

export function workflowDir(worktree: string): string {
  return join(worktree, ".opencode", "workflows")
}

export function runsDir(worktree: string): string {
  return join(workflowDir(worktree), "runs")
}

export async function saveSpec(worktree: string, spec: WorkflowSpec): Promise<string> {
  await mkdir(workflowDir(worktree), { recursive: true })
  const filePath = join(workflowDir(worktree), `${sanitizeName(spec.name)}.json`)
  await writeFile(filePath, JSON.stringify(spec, null, 2), "utf8")
  return filePath
}

export async function loadSpec(worktree: string, name: string): Promise<WorkflowSpec | undefined> {
  try {
    const text = await readFile(join(workflowDir(worktree), `${sanitizeName(name)}.json`), "utf8")
    return JSON.parse(text) as WorkflowSpec
  } catch (error: any) {
    if (error?.code === "ENOENT") return undefined
    throw error
  }
}

export async function listSavedWorkflows(worktree: string): Promise<SavedWorkflowInfo[]> {
  try {
    const entries = await readdir(workflowDir(worktree))
    const workflows: SavedWorkflowInfo[] = []
    for (const entry of entries.filter((item) => item.endsWith(".json"))) {
      const spec = await loadSpec(worktree, entry.replace(/\.json$/, ""))
      if (spec) workflows.push({ name: spec.name, path: entry, updatedAt: Date.now() })
    }
    return workflows.sort((a, b) => a.name.localeCompare(b.name))
  } catch (error: any) {
    if (error?.code === "ENOENT") return []
    throw error
  }
}

export async function saveRun(worktree: string, run: RunResult): Promise<string> {
  await mkdir(runsDir(worktree), { recursive: true })
  const filePath = join(runsDir(worktree), `${sanitizeName(run.runId)}.json`)
  await writeFile(filePath, JSON.stringify(run, null, 2), "utf8")
  return filePath
}

export async function loadRun(worktree: string, runId: string): Promise<RunResult | undefined> {
  try {
    const text = await readFile(join(runsDir(worktree), `${sanitizeName(runId)}.json`), "utf8")
    return JSON.parse(text) as RunResult
  } catch (error: any) {
    if (error?.code === "ENOENT") return undefined
    throw error
  }
}

export async function listRuns(worktree: string): Promise<RunResult[]> {
  try {
    const entries = await readdir(runsDir(worktree))
    const runs: RunResult[] = []
    for (const entry of entries.filter((item) => item.endsWith(".json"))) {
      const run = await loadRun(worktree, entry.replace(/\.json$/, ""))
      if (run) runs.push(run)
    }
    return runs.sort((a, b) => b.startedAt - a.startedAt)
  } catch (error: any) {
    if (error?.code === "ENOENT") return []
    throw error
  }
}
```

- [ ] **Step 5: Implement reports**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/report.ts` with these exported functions:

```ts
import type { SavedWorkflowInfo } from "./persistence.js"
import type { RunResult, WorkflowSpec } from "./types.js"

export function generateDryRunReport(spec: WorkflowSpec, plannedCalls: number): string {
  const lines = [`# Dry Run: ${spec.name}`, "", `**Goal:** ${spec.goal}`, `**Planned agent calls:** ${plannedCalls}`, ""]
  for (const phase of spec.phases) {
    lines.push(`## Phase: ${phase.title}`, `- ID: \`${phase.id}\``, `- Strategy: ${phase.strategy === "parallel" ? "Parallel" : "Sequential"}`)
    if (phase.when) lines.push(`- Condition: ${phase.when.mode || "always"}`)
    if (phase.loop) lines.push(`- Loop: max ${phase.loop.maxIterations} iterations`)
    if (phase.synthesisPrompt) lines.push("- Synthesis: yes")
    lines.push("", "### Tasks")
    for (const task of phase.tasks) {
      lines.push(`- \`${task.id}\`: ${task.description}`)
    }
    lines.push("")
  }
  return lines.join("\n")
}

export function generateRunReport(run: RunResult): string {
  const lines = [`# Workflow ${run.status}: ${run.spec.name}`, "", `**Run ID:** \`${run.runId}\``, `**Goal:** ${run.spec.goal}`, `**Elapsed:** ${run.elapsedMs}ms`, ""]
  for (const phase of run.phaseResults) {
    lines.push(`## ${phase.title} (${phase.status})`, `- Strategy: ${phase.strategy}`, `- Elapsed: ${phase.elapsedMs}ms`)
    if (phase.error) lines.push(`- Error: ${phase.error}`)
    if (phase.conditionDecision) lines.push(`- Condition: ${phase.conditionDecision.passed ? "passed" : "failed"} - ${phase.conditionDecision.reason}`)
    if (phase.loopIterations?.length) {
      lines.push(`- Loop iterations: ${phase.loopIterations.length}`, "", "### Loop Iterations")
      for (const iteration of phase.loopIterations) {
        lines.push(
          `- Iteration ${iteration.iteration}: ${iteration.status}`,
          `  Condition: ${iteration.conditionDecision.passed ? "passed" : "failed"} - ${iteration.conditionDecision.reason}`,
        )
      }
    }
    lines.push("", "### Tasks")
    for (const task of phase.taskResults) {
      lines.push(`- \`${task.taskId}\` ${task.status} (${task.elapsedMs}ms)${task.sessionId ? ` - session \`${task.sessionId}\`` : ""}`)
      if (task.error) lines.push(`  Error: ${task.error}`)
      if (task.output) lines.push(`  Output: ${task.output.slice(0, 1000)}`)
    }
    if (phase.synthesisOutput) lines.push("", "### Synthesis", phase.synthesisOutput)
    lines.push("")
  }
  return lines.join("\n")
}

export function generateListOutput(workflows: SavedWorkflowInfo[], runs: RunResult[]): string {
  const lines = ["# Saved Workflows", ""]
  if (workflows.length === 0) lines.push("No saved workflows.")
  for (const workflow of workflows) lines.push(`- **${workflow.name}** - \`${workflow.path}\``)
  lines.push("", "# Recent Runs", "")
  if (runs.length === 0) lines.push("No recent runs.")
  for (const run of runs.slice(0, 10)) lines.push(`- **${run.spec.name}** - \`${run.runId}\` - ${run.status}`)
  return lines.join("\n")
}

export function generateShowOutput(spec: WorkflowSpec, runs: RunResult[]): string {
  const matchingRuns = runs.filter((run) => run.spec.name === spec.name).slice(0, 5)
  const lines = ["# Workflow: " + spec.name, "", "## Spec", "", "```json", JSON.stringify(spec, null, 2), "```", "", "# Recent Runs", ""]
  if (matchingRuns.length === 0) lines.push("No recent runs for this workflow.")
  for (const run of matchingRuns) lines.push(`- \`${run.runId}\` - ${run.status} - ${run.elapsedMs}ms`)
  return lines.join("\n")
}
```

- [ ] **Step 6: Run persistence/report tests and full plugin tests**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/persistence.test.ts tests/report.test.ts`

Expected: PASS.

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run`

Expected: all plugin tests pass.

## Task 5: Implement Runner With Parallel, Sequential, Conditions, Loops, And Synthesis

**Files:**

- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/runner.ts`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/runner.test.ts`

- [ ] **Step 1: Write runner tests first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/runner.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { runWorkflow } from "../src/runner"
import type { WorkflowSpec } from "../src/types"

function createClient(outputs: Record<string, string | Error>) {
  let sessionCounter = 0
  const prompts: any[] = []
  return {
    prompts,
    client: {
      session: {
        create: async () => ({ data: { id: `session_${++sessionCounter}` } }),
        prompt: async (input: any) => {
          prompts.push(input)
          const text = input.body.parts?.[0]?.text || input.body.parts?.[0]?.prompt || ""
          const key = Object.keys(outputs).find((item) => text.includes(item))
          const value = key ? outputs[key] : "ok"
          if (value instanceof Error) throw value
          return {
            data: {
              info: {},
              parts: [{ type: "text", text: typeof value === "string" ? value : "ok" }],
            },
          }
        },
      },
    },
  }
}

describe("runWorkflow", () => {
  it("runs sequential tasks with previous task context", async () => {
    const { client, prompts } = createClient({ Diagnose: "diagnosis", Fix: "fixed" })
    const spec: WorkflowSpec = {
      name: "seq",
      goal: "Sequential work",
      failFast: false,
      phases: [
        {
          id: "work",
          title: "Work",
          strategy: "sequential",
          tasks: [
            { id: "diagnose", description: "Diagnose", prompt: "Diagnose" },
            { id: "fix", description: "Fix", prompt: "Fix" },
          ],
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.status).toBe("completed")
    expect(result.phaseResults[0]?.taskResults.map((task) => task.output)).toEqual(["diagnosis", "fixed"])
    expect(JSON.stringify(prompts[1])).toContain("Previous Task Output")
  })

  it("lets sequential task conditions see earlier task results from the same phase", async () => {
    const { client } = createClient({ Collect: "found bug", Act: "acted" })
    const spec: WorkflowSpec = {
      name: "same-phase-condition",
      goal: "Gate task from previous task output",
      failFast: false,
      phases: [
        {
          id: "work",
          title: "Work",
          strategy: "sequential",
          tasks: [
            { id: "collect", description: "Collect", prompt: "Collect" },
            { id: "act", description: "Act", prompt: "Act", when: { mode: "structured", source: "task.collect.outputPresent", equals: true } },
          ],
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.taskResults.map((task) => task.status)).toEqual(["completed", "completed"])
  })

  it("skips phases when structured condition fails", async () => {
    const { client } = createClient({})
    const spec: WorkflowSpec = {
      name: "conditional",
      goal: "Conditional work",
      failFast: false,
      phases: [
        {
          id: "fix",
          title: "Fix",
          strategy: "sequential",
          when: { mode: "structured", source: "phase.scan.status", equals: "completed" },
          tasks: [{ id: "apply", description: "Apply", prompt: "Apply" }],
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.status).toBe("completed")
    expect(result.phaseResults[0]?.status).toBe("skipped")
  })

  it("runs looped phases until the task status condition passes", async () => {
    const { client } = createClient({ Test: "tests pass" })
    const spec: WorkflowSpec = {
      name: "loop",
      goal: "Loop tests",
      failFast: false,
      limits: { maxLoopIterations: 3 },
      phases: [
        {
          id: "verify",
          title: "Verify",
          strategy: "sequential",
          loop: { until: { mode: "taskStatus", task: "test", status: "completed" }, maxIterations: 3 },
          tasks: [{ id: "test", description: "Test", prompt: "Test" }],
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.loopIterations?.length).toBe(1)
    expect(result.phaseResults[0]?.status).toBe("completed")
  })

  it("runs synthesis after looped phases", async () => {
    const { client } = createClient({ Test: "tests pass", Summarize: "summary" })
    const spec: WorkflowSpec = {
      name: "loop-synthesis",
      goal: "Loop and summarize",
      failFast: false,
      limits: { maxLoopIterations: 3 },
      phases: [
        {
          id: "verify",
          title: "Verify",
          strategy: "sequential",
          loop: { until: { mode: "taskStatus", task: "test", status: "completed" }, maxIterations: 3 },
          tasks: [{ id: "test", description: "Test", prompt: "Test" }],
          synthesisPrompt: "Summarize",
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.synthesisOutput).toBe("summary")
  })

  it("reports looped failFast task failures as failed", async () => {
    const { client, prompts } = createClient({ Break: new Error("boom"), Summarize: "should not run" })
    const spec: WorkflowSpec = {
      name: "loop-fail-fast",
      goal: "Loop fails",
      failFast: true,
      limits: { maxLoopIterations: 3 },
      phases: [
        {
          id: "verify",
          title: "Verify",
          strategy: "sequential",
          loop: { until: { mode: "taskStatus", task: "break", status: "completed" }, maxIterations: 3 },
          tasks: [{ id: "break", description: "Break", prompt: "Break" }],
          synthesisPrompt: "Summarize",
        },
      ],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.status).toBe("failed")
    expect(result.phaseResults[0]?.loopIterations?.length).toBe(1)
    expect(result.phaseResults[0]?.synthesisOutput).toBeUndefined()
    expect(JSON.stringify(prompts)).not.toContain("Summarize")
  })

  it("disables workflow recursion tools in worker prompts", async () => {
    const { client, prompts } = createClient({ Work: "done" })
    const spec: WorkflowSpec = {
      name: "tools",
      goal: "Tool safety",
      failFast: false,
      phases: [{ id: "work", title: "Work", strategy: "parallel", tasks: [{ id: "work", description: "Work", prompt: "Work" }] }],
    }

    await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(prompts[0]?.body.tools).toMatchObject({ workflow_run: false, workflow_list: false, workflow_show: false, workflow_run_saved: false, task: false })
  })

  it("captures thrown worker errors and stops remaining sequential work when failFast is true", async () => {
    const { client, prompts } = createClient({ Break: new Error("boom"), Later: "should not run", Summarize: "should not run" })
    const spec: WorkflowSpec = {
      name: "fail-fast",
      goal: "Stop after failure",
      failFast: true,
      phases: [{ id: "work", title: "Work", strategy: "sequential", synthesisPrompt: "Summarize", tasks: [{ id: "break", description: "Break", prompt: "Break" }, { id: "later", description: "Later", prompt: "Later" }] }],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.taskResults.map((task) => task.status)).toEqual(["failed", "skipped"])
    expect(result.phaseResults[0]?.taskResults[0]?.error).toContain("boom")
    expect(result.phaseResults[0]?.synthesisOutput).toBeUndefined()
    expect(JSON.stringify(prompts)).not.toContain("Summarize")
  })

  it("persists aborted workflow state", async () => {
    const abort = new AbortController()
    abort.abort()
    const { client } = createClient({ Work: "done" })
    const spec: WorkflowSpec = {
      name: "abort",
      goal: "Abort before work",
      failFast: false,
      phases: [{ id: "work", title: "Work", strategy: "parallel", tasks: [{ id: "work", description: "Work", prompt: "Work" }] }],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", abort: abort.signal, persist: false })
    expect(result.status).toBe("aborted")
    expect(result.phaseResults[0]?.status).toBe("aborted")
  })

  it("enforces maxAgents at runtime", async () => {
    const { client } = createClient({ First: "one", Second: "two" })
    const spec: WorkflowSpec = {
      name: "budget",
      goal: "Runtime budget",
      limits: { maxAgents: 1 },
      failFast: false,
      phases: [{ id: "work", title: "Work", strategy: "sequential", tasks: [{ id: "first", description: "First", prompt: "First" }, { id: "second", description: "Second", prompt: "Second" }] }],
    }

    const result = await runWorkflow(spec, { client: client as any, directory: "/repo", worktree: "/repo", sessionID: "parent", persist: false })
    expect(result.phaseResults[0]?.taskResults.map((task) => task.status)).toEqual(["completed", "failed"])
    expect(result.phaseResults[0]?.taskResults[1]?.error).toContain("maxAgents")
  })
})
```

- [ ] **Step 2: Run runner tests and verify they fail**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/runner.test.ts`

Expected: FAIL because `runner.ts` does not exist.

- [ ] **Step 3: Implement the runner**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/runner.ts` with these responsibilities:

```ts
import { evaluateCondition } from "./conditions.js"
import { saveRun } from "./persistence.js"
import { validateLimits } from "./spec-parser.js"
import type { PhaseResult, RunResult, TaskResult, WorkflowPhase, WorkflowSpec, WorkflowTask } from "./types.js"

export interface RunnerConfig {
  client: any
  directory: string
  worktree: string
  sessionID: string
  defaultAgent?: string
  defaultModel?: string
  abort?: AbortSignal
  persist?: boolean
}

interface RuntimeBudget {
  maxAgents: number
  used: number
}

type ToolDisableMap = Record<string, false>

const DISABLED_WORKFLOW_TOOLS = {
  workflow_run: false,
  workflow_list: false,
  workflow_show: false,
  workflow_run_saved: false,
  task: false,
} satisfies ToolDisableMap

const DISABLED_EVALUATOR_TOOLS = {
  ...DISABLED_WORKFLOW_TOOLS,
  edit: false,
  bash: false,
  read: false,
  glob: false,
  grep: false,
  list: false,
  todowrite: false,
  question: false,
  webfetch: false,
  websearch: false,
} satisfies ToolDisableMap

export async function runWorkflow(spec: WorkflowSpec, config: RunnerConfig): Promise<RunResult> {
  const startedAt = Date.now()
  const run: RunResult = {
    runId: `workflow_${startedAt}`,
    spec,
    status: "running",
    phaseResults: [],
    elapsedMs: 0,
    startedAt,
  }

  const limits = validateLimits(spec.limits)
  const budget: RuntimeBudget = { maxAgents: limits.maxAgents, used: 0 }
  try {
    for (const [index, phase] of spec.phases.entries()) {
      if (isAborted(config)) {
        run.phaseResults.push(...spec.phases.slice(index).map((remaining) => createAbortedPhase(remaining, "Workflow aborted before phase started")))
        break
      }

      const phaseResult = await runPhase(phase, spec, config, run.phaseResults, limits.maxLoopIterations, limits.concurrency, budget)
      run.phaseResults.push(phaseResult)
      run.elapsedMs = Date.now() - startedAt
      if (config.persist !== false) await saveRun(config.worktree, run)

      if (phaseResult.status === "aborted") {
        run.phaseResults.push(...spec.phases.slice(index + 1).map((remaining) => createAbortedPhase(remaining, "Workflow aborted before phase started")))
        break
      }
      if (spec.failFast && isFailedPhase(phaseResult)) {
        run.phaseResults.push(...spec.phases.slice(index + 1).map((remaining) => createSkippedPhase(remaining, "Stopped by failFast after a failed phase")))
        break
      }
    }
    run.status = summarizeWorkflowStatus(run.phaseResults)
  } catch (error) {
    run.status = isAborted(config) ? "aborted" : "failed"
    run.error = error instanceof Error ? error.message : String(error)
  }
  run.elapsedMs = Date.now() - startedAt
  run.finishedAt = Date.now()
  if (config.persist !== false) await saveRun(config.worktree, run)
  return run
}

async function runPhase(
  phase: WorkflowPhase,
  spec: WorkflowSpec,
  config: RunnerConfig,
  previousPhases: PhaseResult[],
  maxLoopIterations: number,
  concurrency: number,
  budget: RuntimeBudget,
): Promise<PhaseResult> {
  const start = Date.now()
  if (isAborted(config)) return createAbortedPhase(phase, "Workflow aborted before phase condition")

  const conditionDecision = await evaluateCondition(phase.when, { phaseResults: previousPhases }, (prompt, contextText) =>
    runEvaluator(config, prompt, contextText, spec, budget),
  )
  if (!conditionDecision.passed) {
    return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "skipped", taskResults: [], conditionDecision, elapsedMs: Date.now() - start }
  }
  if (isAborted(config)) return createAbortedPhase(phase, "Workflow aborted after phase condition")

  if (phase.loop) {
    const maxIterations = Math.min(phase.loop.maxIterations, maxLoopIterations)
    const loopIterations: NonNullable<PhaseResult["loopIterations"]> = []
    let finalTasks: TaskResult[] = []
    let finalDecision = conditionDecision
    let stoppedByFailFast = false
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
      if (isAborted(config)) break
      const loopContext = loopIterations
        .map((item) => `Iteration ${item.iteration}: ${item.status}; condition ${item.conditionDecision.passed ? "passed" : "failed"} - ${item.conditionDecision.reason}`)
        .join("\n")
      const context = buildPhaseContext(previousPhases, loopContext)
      finalTasks = await runPhaseTasks(phase, spec, config, previousPhases, context, concurrency, budget)
      const iterationPhase: PhaseResult = { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(finalTasks), taskResults: finalTasks, elapsedMs: Date.now() - start }

      if (spec.failFast && hasTaskFailure(finalTasks)) {
        finalDecision = { condition: phase.loop.until, passed: false, reason: "Stopped by failFast after a failed task" }
        stoppedByFailFast = true
        loopIterations.push({ iteration, taskResults: finalTasks, conditionDecision: finalDecision, status: iterationPhase.status })
        break
      }

      finalDecision = await evaluateCondition(phase.loop.until, { phaseResults: [...previousPhases, iterationPhase] }, (prompt, contextText) =>
        runEvaluator(config, prompt, contextText, spec, budget),
      )
      loopIterations.push({ iteration, taskResults: finalTasks, conditionDecision: finalDecision, status: iterationPhase.status })
      if (finalDecision.passed) break
    }

    const result: PhaseResult = {
      phaseId: phase.id,
      title: phase.title,
      strategy: phase.strategy,
      status: isAborted(config) || finalTasks.some((task) => task.status === "aborted") ? "aborted" : (stoppedByFailFast || finalDecision.passed) ? summarizePhaseStatus(finalTasks) : "partial",
      taskResults: finalTasks,
      loopIterations,
      conditionDecision,
      elapsedMs: Date.now() - start,
    }
    if (phase.synthesisPrompt && !stoppedByFailFast && result.status !== "skipped" && result.status !== "aborted") {
      const synthesis = await runSynthesis(config, phase, finalTasks, spec, budget)
      result.synthesisOutput = synthesis.output
      if (synthesis.sessionId) result.synthesisSessionId = synthesis.sessionId
    }
    return result
  }

  const taskResults = await runPhaseTasks(phase, spec, config, previousPhases, buildPhaseContext(previousPhases), concurrency, budget)
  const result: PhaseResult = { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(taskResults), taskResults, conditionDecision, elapsedMs: Date.now() - start }
  const stoppedByFailFast = spec.failFast && hasTaskFailure(taskResults)
  if (phase.synthesisPrompt && !stoppedByFailFast && result.status !== "skipped" && result.status !== "aborted") {
    const synthesis = await runSynthesis(config, phase, taskResults, spec, budget)
    result.synthesisOutput = synthesis.output
    if (synthesis.sessionId) result.synthesisSessionId = synthesis.sessionId
  }
  return result
}

async function runPhaseTasks(
  phase: WorkflowPhase,
  spec: WorkflowSpec,
  config: RunnerConfig,
  previousPhases: PhaseResult[],
  phaseContext: string,
  concurrency: number,
  budget: RuntimeBudget,
): Promise<TaskResult[]> {
  if (phase.strategy === "sequential") {
    const results: TaskResult[] = []
    let sequentialContext = phaseContext
    for (const [index, task] of phase.tasks.entries()) {
      if (isAborted(config)) {
        results.push(...phase.tasks.slice(index).map((remaining) => createAbortedTask(remaining, "Workflow aborted before task started")))
        break
      }
      const result = await runTaskWithCondition(config, phase, task, spec, previousPhases, results, sequentialContext, budget)
      results.push(result)
      if (result.output) sequentialContext += `\n\n## Previous Task Output (${task.id})\n${result.output}`
      if (result.status === "aborted") {
        results.push(...phase.tasks.slice(index + 1).map((remaining) => createAbortedTask(remaining, "Workflow aborted before task started")))
        break
      }
      if (spec.failFast && result.status === "failed") {
        results.push(...phase.tasks.slice(index + 1).map((remaining) => createSkippedTask(remaining, "Stopped by failFast after a failed task")))
        break
      }
    }
    return results
  }
  return runParallelTasks(phase, spec, config, previousPhases, phaseContext, concurrency, budget)
}

async function runParallelTasks(
  phase: WorkflowPhase,
  spec: WorkflowSpec,
  config: RunnerConfig,
  previousPhases: PhaseResult[],
  phaseContext: string,
  concurrency: number,
  budget: RuntimeBudget,
): Promise<TaskResult[]> {
  const results: TaskResult[] = []
  const pending = [...phase.tasks]
  let stopScheduling = false

  async function runNext() {
    while (pending.length > 0 && !stopScheduling) {
      if (isAborted(config)) {
        stopScheduling = true
        break
      }
      const task = pending.shift()
      if (!task) break
      const result = await runTaskWithCondition(config, phase, task, spec, previousPhases, [], phaseContext, budget)
      results.push(result)
      if (result.status === "aborted" || (spec.failFast && result.status === "failed")) stopScheduling = true
    }
  }

  await Promise.allSettled(Array.from({ length: Math.min(concurrency, phase.tasks.length) }, runNext))
  if (pending.length > 0) {
    const reason = isAborted(config) ? "Workflow aborted before task started" : "Stopped by failFast after a failed task"
    results.push(...pending.splice(0).map((task) => (isAborted(config) ? createAbortedTask(task, reason) : createSkippedTask(task, reason))))
  }
  return results
}

async function runTaskWithCondition(
  config: RunnerConfig,
  phase: WorkflowPhase,
  task: WorkflowTask,
  spec: WorkflowSpec,
  previousPhases: PhaseResult[],
  currentTaskResults: TaskResult[],
  phaseContext: string,
  budget: RuntimeBudget,
): Promise<TaskResult> {
  const start = Date.now()
  if (isAborted(config)) return createAbortedTask(task, "Workflow aborted before task condition")
  try {
    const phaseResults = buildConditionPhaseResults(previousPhases, phase, currentTaskResults)
    const decision = await evaluateCondition(task.when, { phaseResults }, (prompt, contextText) => runEvaluator(config, prompt, contextText, spec, budget))
    if (!decision.passed) {
      return { taskId: task.id, description: task.description, sessionId: "", status: "skipped", output: "", elapsedMs: Date.now() - start, skippedReason: decision.reason, conditionDecision: decision }
    }
    const result = await runTask(config, task, spec, phaseContext, budget)
    result.conditionDecision = decision
    return result
  } catch (error) {
    return createErroredTask(task, start, isAborted(config) ? "aborted" : "failed", error, "")
  }
}

async function runTask(config: RunnerConfig, task: WorkflowTask, spec: WorkflowSpec, phaseContext: string, budget: RuntimeBudget): Promise<TaskResult> {
  return runAgentCall(config, task, spec, phaseContext, budget, DISABLED_WORKFLOW_TOOLS)
}

async function runAgentCall(config: RunnerConfig, task: WorkflowTask, spec: WorkflowSpec, phaseContext: string, budget: RuntimeBudget, tools: ToolDisableMap): Promise<TaskResult> {
  const start = Date.now()
  let sessionId = ""
  if (isAborted(config)) return createAbortedTask(task, "Workflow aborted before agent call")
  try {
    claimAgentCall(budget, task.description)
    const agent = task.agent || spec.defaults?.agent || config.defaultAgent || "general"
    const model = task.model || spec.defaults?.model || config.defaultModel
    const parsedModel = model ? parseModel(model) : undefined
    const requestOptions = config.abort ? { signal: config.abort } : undefined
    const session = await config.client.session.create({ body: { parentID: config.sessionID, title: task.description }, query: { directory: config.directory } }, requestOptions)
    sessionId = String(session.data.id)
    if (isAborted(config)) return createAbortedTask(task, "Workflow aborted after session creation", sessionId)
    const prompt = `${phaseContext ? `${phaseContext}\n\n---\n\n` : ""}${task.prompt}`
    const response = await config.client.session.prompt({
      path: { id: sessionId },
      query: { directory: config.directory },
      body: {
        agent,
        ...(parsedModel ? { model: parsedModel } : {}),
        tools,
        parts: [{ type: "text", text: prompt }],
      },
    }, requestOptions)
    const output = extractText(Array.isArray(response.data.parts) ? response.data.parts : [])
    if (isAborted(config)) return createAbortedTask(task, "Workflow aborted after agent response", sessionId, output)
    const failed = Boolean(response.data.info?.error)
    return { taskId: task.id, description: task.description, sessionId, status: failed ? "failed" : "completed", output, elapsedMs: Date.now() - start, ...(failed ? { error: String(response.data.info.error) } : {}) }
  } catch (error) {
    return createErroredTask(task, start, isAborted(config) ? "aborted" : "failed", error, sessionId)
  }
}

async function runEvaluator(config: RunnerConfig, prompt: string, contextText: string, spec: WorkflowSpec, budget: RuntimeBudget) {
  const agent = spec.defaults?.agent || config.defaultAgent
  const model = spec.defaults?.model || config.defaultModel
  const task: WorkflowTask = {
    id: "condition_evaluator",
    description: "Evaluate workflow condition",
    prompt: `Return exactly true or false on the first line, then a short reason.\n\nCondition:\n${prompt}\n\nWorkflow context:\n${contextText}`,
    ...(agent ? { agent } : {}),
    ...(model ? { model } : {}),
  }
  const result = await runAgentCall(config, task, spec, "", budget, DISABLED_EVALUATOR_TOOLS)
  return { output: result.output, ...(result.sessionId ? { sessionId: result.sessionId } : {}) }
}

async function runSynthesis(config: RunnerConfig, phase: WorkflowPhase, taskResults: TaskResult[], spec: WorkflowSpec, budget: RuntimeBudget) {
  const prompt = `${phase.synthesisPrompt}\n\n${taskResults.map((task) => `## ${task.taskId}\n${task.output || task.error || "No output"}`).join("\n\n")}`
  const result = await runAgentCall(config, { id: `${phase.id}_synthesis`, description: `Synthesis: ${phase.title}`, prompt }, spec, "", budget, DISABLED_EVALUATOR_TOOLS)
  return { output: result.output, ...(result.sessionId ? { sessionId: result.sessionId } : {}) }
}

function buildPhaseContext(previousPhases: PhaseResult[], extra = ""): string {
  const parts = previousPhases.map((phase) => `## Previous Phase ${phase.phaseId} (${phase.status})\n${phase.synthesisOutput || phase.taskResults.map((task) => `${task.taskId}: ${task.output || task.error || task.status}`).join("\n")}`)
  if (extra) parts.push(`## Loop Context\n${extra}`)
  return parts.join("\n\n")
}

function buildConditionPhaseResults(previousPhases: PhaseResult[], phase: WorkflowPhase, currentTaskResults: TaskResult[]): PhaseResult[] {
  if (currentTaskResults.length === 0) return previousPhases
  return [
    ...previousPhases,
    { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(currentTaskResults), taskResults: currentTaskResults, elapsedMs: 0 },
  ]
}

function claimAgentCall(budget: RuntimeBudget, description: string): void {
  if (budget.used >= budget.maxAgents) {
    throw new Error(`maxAgents exceeded before ${description}: ${budget.used}/${budget.maxAgents}`)
  }
  budget.used += 1
}

function createSkippedPhase(phase: WorkflowPhase, reason: string): PhaseResult {
  return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "skipped", taskResults: [], elapsedMs: 0, error: reason }
}

function createAbortedPhase(phase: WorkflowPhase, reason: string): PhaseResult {
  return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "aborted", taskResults: [], elapsedMs: 0, error: reason }
}

function createSkippedTask(task: WorkflowTask, reason: string): TaskResult {
  return { taskId: task.id, description: task.description, sessionId: "", status: "skipped", output: "", elapsedMs: 0, skippedReason: reason }
}

function createAbortedTask(task: WorkflowTask, reason: string, sessionId = "", output = ""): TaskResult {
  return { taskId: task.id, description: task.description, sessionId, status: "aborted", output, elapsedMs: 0, error: reason }
}

function createErroredTask(task: WorkflowTask, start: number, status: "failed" | "aborted", error: unknown, sessionId: string): TaskResult {
  return { taskId: task.id, description: task.description, sessionId, status, output: "", elapsedMs: Date.now() - start, error: error instanceof Error ? error.message : String(error) }
}

function isAborted(config: RunnerConfig): boolean {
  return config.abort?.aborted === true
}

function hasTaskFailure(tasks: TaskResult[]): boolean {
  return tasks.some((task) => task.status === "failed" || task.status === "aborted")
}

function isFailedPhase(phase: PhaseResult): boolean {
  return phase.status === "failed" || phase.status === "partial" || phase.status === "aborted"
}

function extractText(parts: unknown[]): string {
  return parts
    .filter(isTextPart)
    .filter((part) => !part.synthetic && !part.ignored)
    .map((part) => String(part.text || ""))
    .join("\n")
    .trim()
}

function isTextPart(part: unknown): part is { type: "text"; text?: unknown; synthetic?: boolean; ignored?: boolean } {
  return typeof part === "object" && part !== null && "type" in part && (part as { type?: unknown }).type === "text"
}

function parseModel(model: string) {
  const slash = model.indexOf("/")
  if (slash <= 0 || slash === model.length - 1) return undefined
  return { providerID: model.slice(0, slash), modelID: model.slice(slash + 1) }
}

function summarizePhaseStatus(tasks: TaskResult[]) {
  if (tasks.length === 0) return "skipped" as const
  if (tasks.some((task) => task.status === "aborted")) return "aborted" as const
  const completed = tasks.filter((task) => task.status === "completed").length
  const failed = tasks.filter((task) => task.status === "failed").length
  const skipped = tasks.filter((task) => task.status === "skipped").length
  if (failed === 0 && completed === 0 && skipped === tasks.length) return "skipped" as const
  if (failed === 0 && completed > 0) return "completed" as const
  if (completed === 0 && failed > 0) return "failed" as const
  return "partial" as const
}

function summarizeWorkflowStatus(phases: PhaseResult[]) {
  if (phases.some((phase) => phase.status === "aborted")) return "aborted" as const
  const runnable = phases.filter((phase) => phase.status !== "skipped")
  if (runnable.length === 0) return "completed" as const
  if (runnable.every((phase) => phase.status === "completed")) return "completed" as const
  if (runnable.every((phase) => phase.status === "failed")) return "failed" as const
  return "partial" as const
}
```

- [ ] **Step 4: Run runner tests and typecheck**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/runner.test.ts`

Expected: PASS.

Run: `npm run typecheck --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0. Fix any API typing mismatch without changing tested behavior.

- [ ] **Step 5: Run all plugin unit tests**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run`

Expected: all plugin tests pass.

## Task 6: Implement OpenCode Tools, Commands, Skill, And Config Wiring

**Files:**

- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/tools.ts`
- Create: `.opencode/plugins/teamflow-dynamic-workflows/src/commands.ts`
- Modify: `.opencode/plugins/teamflow-dynamic-workflows/src/index.ts`
- Create: `.opencode/skills/teamflow-dynamic-workflows/SKILL.md`
- Modify: `opencode.json`
- Test: `.opencode/plugins/teamflow-dynamic-workflows/tests/tools.test.ts`

- [ ] **Step 1: Write tool dry-run test first**

Create `.opencode/plugins/teamflow-dynamic-workflows/tests/tools.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { createWorkflowRunTool } from "../src/tools"

describe("workflow_run tool", () => {
  it("returns a dry-run report", async () => {
    const tool = createWorkflowRunTool({ client: {} }) as any
    const output = await tool.execute(
      {
        goal: "Audit",
        dryRun: true,
        spec: JSON.stringify({
          name: "audit",
          goal: "Audit",
          phases: [{ id: "scan", tasks: [{ id: "docs", prompt: "Read docs" }] }],
        }),
      },
      { directory: "/repo", worktree: "/repo", sessionID: "parent", agent: "general" },
    )
    expect(output.markdown).toContain("# Dry Run: audit")
    expect(output.metadata).toMatchObject({ ok: true, dryRun: true, workflowName: "audit", plannedCalls: 1 })
  })
})
```

- [ ] **Step 2: Run tool test and verify it fails**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/tools.test.ts`

Expected: FAIL because `tools.ts` does not exist.

- [ ] **Step 3: Implement commands**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/commands.ts`:

```ts
import type { Config } from "@opencode-ai/plugin"

export function injectCommands(config: Config): void {
  config.command = config.command || {}
  if (!config.command.workflow) config.command.workflow = {
    description: "Design and run a JSON-defined multi-agent workflow",
    prompt: `Create a JSON workflow specification for this task, then call workflow_run with dryRun=false after checking that the plan is bounded and safe.

Task: $ARGUMENTS

Use this schema: name, goal, optional defaults, optional limits, phases. Each phase has id, title, strategy, optional when, optional loop, tasks, and optional synthesisPrompt. Prefer structured conditions. Use natural-language conditions only when structured state is insufficient. Keep worker prompts self-contained and include required verification steps. Respect AGENTS.md and CONTEXT.md.`,
  }
  if (!config.command["deep-research"]) config.command["deep-research"] = {
    description: "Run parallel research workers with synthesis and verification",
    prompt: `Design a bounded JSON workflow for deep research, then call workflow_run.

Question: $ARGUMENTS

Use a parallel research phase with 2-5 independent task prompts, a synthesisPrompt that resolves contradictions, and a short verification phase when useful. Do not assume web search exists; workers must use available tools.`,
  }
}
```

- [ ] **Step 4: Implement tools**

Create `.opencode/plugins/teamflow-dynamic-workflows/src/tools.ts` with `workflow_run`, `workflow_list`, `workflow_show`, and `workflow_run_saved` factories. The `workflow_run` and `workflow_run_saved` factories must parse JSON, call `normalizeSpec`, enforce `validateLimits`, check `countPlannedCalls`, support `dryRun`, call `runWorkflow`, and save specs when `saveAs` is set. Every tool returns an object with `markdown` and `metadata` so callers receive a readable report plus structured status data.

```ts
import { tool } from "@opencode-ai/plugin"
import { listRuns, listSavedWorkflows, loadSpec, saveSpec } from "./persistence.js"
import { generateDryRunReport, generateListOutput, generateRunReport, generateShowOutput } from "./report.js"
import { runWorkflow } from "./runner.js"
import { countPlannedCalls, normalizeSpec, SpecValidationError, validateLimits } from "./spec-parser.js"
import type { WorkflowSpec } from "./types.js"

export interface ToolFactoryOptions {
  client: any
}

export interface WorkflowToolResult<TMetadata extends Record<string, unknown> = Record<string, unknown>> {
  markdown: string
  metadata: TMetadata
}

function toolResult<TMetadata extends Record<string, unknown>>(markdown: string, metadata: TMetadata): WorkflowToolResult<TMetadata> {
  return { markdown, metadata }
}

function errorResult(message: string): WorkflowToolResult<{ ok: false; error: string }> {
  return toolResult(message, { ok: false, error: message })
}

export function createWorkflowRunTool(opts: ToolFactoryOptions) {
  return tool({
    description: "Run a bounded JSON-defined multi-agent workflow with parallel/sequential phases, conditions, loops, and optional synthesis.",
    args: {
      goal: tool.schema.string().describe("Workflow goal"),
      spec: tool.schema.string().optional().describe("JSON workflow specification"),
      concurrency: tool.schema.number().optional().describe("Max concurrent worker sessions"),
      maxAgents: tool.schema.number().optional().describe("Max total worker/evaluator sessions"),
      saveAs: tool.schema.string().optional().describe("Save the workflow spec under this name"),
      dryRun: tool.schema.boolean().optional().describe("Validate and print the plan without running workers"),
      agent: tool.schema.string().optional().describe("Default OpenCode worker agent"),
      model: tool.schema.string().optional().describe("Default provider/model for workers"),
    },
    async execute(args, context) {
      const parsed = parseSpecArg(args.goal, args.spec)
      if (typeof parsed === "string") return errorResult(parsed)
      const defaults = { ...(parsed.defaults || {}), ...(args.agent ? { agent: args.agent } : {}), ...(args.model ? { model: args.model } : {}) }
      const requestedLimits = {
        ...(parsed.limits || {}),
        ...(typeof args.concurrency === "number" ? { concurrency: args.concurrency } : {}),
        ...(typeof args.maxAgents === "number" ? { maxAgents: args.maxAgents } : {}),
      }
      const spec: WorkflowSpec = {
        ...parsed,
        name: args.saveAs || parsed.name,
        ...(Object.keys(defaults).length > 0 ? { defaults } : {}),
        ...(Object.keys(requestedLimits).length > 0 ? { limits: requestedLimits } : {}),
      }
      const limits = validateLimits(spec.limits)
      const plannedCalls = countPlannedCalls(spec)
      if (plannedCalls > limits.maxAgents) return errorResult(`**Error:** Workflow needs ${plannedCalls} agent calls but maxAgents is ${limits.maxAgents}.`)
      if (args.dryRun) return toolResult(generateDryRunReport(spec, plannedCalls), { ok: true, dryRun: true, workflowName: spec.name, plannedCalls, limits })
      const defaultModel = args.model
      const runnerConfig = {
        client: opts.client,
        directory: context.directory,
        worktree: context.worktree,
        sessionID: context.sessionID,
        ...(args.agent || context.agent ? { defaultAgent: args.agent || context.agent } : {}),
        ...(defaultModel ? { defaultModel } : {}),
        ...(context.abort ? { abort: context.abort } : {}),
      }
      const result = await runWorkflow(spec, {
        ...runnerConfig,
      })
      if (args.saveAs) await saveSpec(context.worktree, spec)
      return toolResult(generateRunReport(result), { ok: result.status === "completed", dryRun: false, workflowName: spec.name, runId: result.runId, status: result.status, plannedCalls, limits })
    },
  })
}

export function createWorkflowListTool(_opts: ToolFactoryOptions) {
  return tool({
    description: "List saved workflow specs and recent workflow runs.",
    args: {},
    async execute(_args, context) {
      const workflows = await listSavedWorkflows(context.worktree)
      const runs = await listRuns(context.worktree)
      return toolResult(generateListOutput(workflows, runs), {
        ok: true,
        workflowCount: workflows.length,
        runCount: runs.length,
        workflows: workflows.map((workflow) => workflow.name),
        recentRuns: runs.slice(0, 10).map((run) => ({ runId: run.runId, workflowName: run.spec.name, status: run.status })),
      })
    },
  })
}

export function createWorkflowShowTool(_opts: ToolFactoryOptions) {
  return tool({
    description: "Show a saved workflow spec and recent run metadata by name.",
    args: { name: tool.schema.string().describe("Saved workflow name") },
    async execute(args, context) {
      const spec = await loadSpec(context.worktree, args.name)
      if (!spec) return errorResult(`**Error:** No saved workflow named ${args.name}.`)
      const runs = (await listRuns(context.worktree)).filter((run) => run.spec.name === spec.name).slice(0, 5)
      return toolResult(generateShowOutput(spec, runs), {
        ok: true,
        workflowName: spec.name,
        spec,
        recentRuns: runs.map((run) => ({ runId: run.runId, status: run.status, startedAt: run.startedAt, elapsedMs: run.elapsedMs })),
      })
    },
  })
}

export function createWorkflowRunSavedTool(opts: ToolFactoryOptions) {
  return tool({
    description: "Run a saved workflow spec by name.",
    args: {
      name: tool.schema.string().describe("Saved workflow name"),
      dryRun: tool.schema.boolean().optional().describe("Validate and print the plan without running workers"),
    },
    async execute(args, context) {
      const spec = await loadSpec(context.worktree, args.name)
      if (!spec) return errorResult(`**Error:** No saved workflow named ${args.name}.`)
      const limits = validateLimits(spec.limits)
      const plannedCalls = countPlannedCalls(spec)
      if (plannedCalls > limits.maxAgents) return errorResult(`**Error:** Workflow needs ${plannedCalls} agent calls but maxAgents is ${limits.maxAgents}.`)
      if (args.dryRun) return toolResult(generateDryRunReport(spec, plannedCalls), { ok: true, dryRun: true, workflowName: spec.name, plannedCalls, limits })
      const runnerConfig = {
        client: opts.client,
        directory: context.directory,
        worktree: context.worktree,
        sessionID: context.sessionID,
        ...(context.agent ? { defaultAgent: context.agent } : {}),
        ...(context.abort ? { abort: context.abort } : {}),
      }
      const result = await runWorkflow(spec, runnerConfig)
      return toolResult(generateRunReport(result), { ok: result.status === "completed", dryRun: false, workflowName: spec.name, runId: result.runId, status: result.status, plannedCalls, limits })
    },
  })
}

function parseSpecArg(goal: string, specJson: string | undefined): WorkflowSpec | string {
  if (!specJson?.trim()) {
    return normalizeSpec({
      name: goal.slice(0, 50).replace(/[^a-zA-Z0-9_-]+/g, "_"),
      goal,
      phases: [{ id: "research", tasks: [{ id: "research", prompt: goal }] }],
    })
  }
  try {
    return normalizeSpec(JSON.parse(specJson))
  } catch (error: unknown) {
    if (error instanceof SpecValidationError) return `**Validation Error:** ${error.message}\n\n${error.issues.map((issue) => `- ${issue}`).join("\n")}`
    return `**Parse Error:** ${error instanceof Error ? error.message : String(error)}`
  }
}
```

- [ ] **Step 5: Wire the plugin entrypoint**

Replace `.opencode/plugins/teamflow-dynamic-workflows/src/index.ts` with:

```ts
import type { Plugin } from "@opencode-ai/plugin"
import { injectCommands } from "./commands.js"
import { createWorkflowListTool, createWorkflowRunSavedTool, createWorkflowRunTool, createWorkflowShowTool } from "./tools.js"

const plugin = (async (ctx) => {
  const opts = { client: ctx.client }
  return {
    config: async (config) => {
      injectCommands(config)
    },
    tool: {
      workflow_run: createWorkflowRunTool(opts),
      workflow_list: createWorkflowListTool(opts),
      workflow_show: createWorkflowShowTool(opts),
      workflow_run_saved: createWorkflowRunSavedTool(opts),
    },
  }
}) satisfies Plugin

export default plugin
```

- [ ] **Step 6: Add the local skill**

Create `.opencode/skills/teamflow-dynamic-workflows/SKILL.md`:

````markdown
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
````

- [ ] **Step 7: Add the plugin to `opencode.json`**

In `opencode.json`, preserve all existing top-level fields and all existing `plugin` entries. Append the local built plugin path only if it is not already present:

```json
"./.opencode/plugins/teamflow-dynamic-workflows/dist/index.js"
```

For the current project file at the time this plan was written, the `plugin` array changes from:

```json
["superpowers@git+https://github.com/obra/superpowers.git"]
```

to:

```json
[
  "superpowers@git+https://github.com/obra/superpowers.git",
  "./.opencode/plugins/teamflow-dynamic-workflows/dist/index.js"
]
```

If the file has gained additional plugin entries by implementation time, keep those entries and add the local plugin after them. Do not replace the full array with the example above unless it still exactly matches the current file.

- [ ] **Step 8: Run tool tests, all tests, and build**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run tests/tools.test.ts`

Expected: PASS.

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run`

Expected: all plugin tests pass.

Run: `npm run build --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0 and `dist/index.js` exists.

## Task 7: Final Verification And OpenCode Restart Handoff

**Files:**

- Verify: `.opencode/plugins/teamflow-dynamic-workflows/dist/index.js`
- Verify: `.opencode/skills/teamflow-dynamic-workflows/SKILL.md`
- Verify: `opencode.json`
- Verify: `.gitignore`
- Verify: `.opencode/.gitignore`

- [ ] **Step 1: Run full plugin verification**

Run: `npm test --prefix .opencode/plugins/teamflow-dynamic-workflows -- --run`

Expected: all tests pass.

Run: `npm run typecheck --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0.

Run: `npm run build --prefix .opencode/plugins/teamflow-dynamic-workflows`

Expected: exit 0.

- [ ] **Step 2: Validate project config through OpenCode**

Run: `opencode debug config`

Expected: exit 0. The merged config includes the existing `superpowers` plugin entry and the local `./.opencode/plugins/teamflow-dynamic-workflows/dist/index.js` plugin entry. This validates against OpenCode's config loader instead of plain `JSON.parse`.

Run: `git status --short -- .gitignore .opencode/.gitignore opencode.json .opencode/plugins/teamflow-dynamic-workflows .opencode/skills/teamflow-dynamic-workflows docs/superpowers/specs/2026-06-05-teamflow-dynamic-workflows-design.md docs/superpowers/plans/2026-06-05-teamflow-dynamic-workflows.md`

Expected: only intended plugin/config/spec/plan files are listed for this workflow work, plus existing unrelated worktree changes outside this path remain untouched.

- [ ] **Step 3: Restart OpenCode**

Quit and restart OpenCode from `/Users/valentinbenner/Claude/teamflow-sales`. Config and plugin files are loaded once at startup.

- [ ] **Step 4: Run OpenCode debug checks after restart**

Run: `opencode debug config`

Expected: config includes `workflow` and `deep-research` commands.

Run: `opencode debug agent build`

Expected: available tools include `workflow_run`, `workflow_list`, `workflow_show`, and `workflow_run_saved`.

- [ ] **Step 5: Run dry-run smoke after restart**

Run: `opencode run --model openai/gpt-5.5 "Call workflow_run with dryRun=true for a one-phase workflow named smoke that has one task with prompt 'Say smoke test only'."`

Expected: output includes `# Dry Run: smoke` and no worker session is launched.

- [ ] **Step 6: Report remaining risks**

Report:

- Whether OpenCode debug commands found the commands and tools.
- Whether the local skill exists at `.opencode/skills/teamflow-dynamic-workflows/SKILL.md` before restart.
- Whether the dry-run smoke worked.
- Whether live edit-capable workflow smoke was skipped or run.
- Any OpenCode plugin API mismatch discovered during startup.

## Self-Review Checklist

Spec coverage:

- Project-local plugin path covered by Tasks 1 and 6.
- JSON DSL covered by Task 2.
- Direct tools and commands covered by Task 6.
- Conditions covered by Task 3 and runner tests in Task 5.
- Loops covered by Task 2 and Task 5.
- Edit-capable workers covered by Task 5 tool disabling and Task 6 skill prompt pattern.
- Persistence and reports covered by Task 4.
- Config/restart validation covered by Task 7.
- Runtime safety caps, abort handling, failFast behavior, loop synthesis, and same-phase sequential task conditions covered by Task 5.
- Structured tool metadata, `workflow_show` recent runs, saved-run max-agent prechecks, project-local skill path, and preserved `opencode.json` plugin entries covered by Task 6.

Unresolved-marker scan targets for the implementing agent:

- Search the final implementation and plan for unfinished marker words before completion.
- Search for ignored plugin files with `git status --ignored --short .opencode/plugins/teamflow-dynamic-workflows` if plugin files are missing from status.

Type consistency targets:

- `WorkflowSpec`, `WorkflowPhase`, `WorkflowTask`, `Condition`, and `LoopSpec` must be imported from `src/types.ts` only.
- Parser condition modes must match runner condition modes exactly: `always`, `structured`, `nl`, `taskStatus` for loop stop conditions.
- Tool names must be exactly `workflow_run`, `workflow_list`, `workflow_show`, and `workflow_run_saved` in tools, runner disabling, tests, and skill docs.
- Runtime agent calls must be checked twice: worst-case `countPlannedCalls` before execution and shared runtime budget in `runWorkflow`.
- Local skill path must be `.opencode/skills/teamflow-dynamic-workflows/SKILL.md`, not nested under the plugin package.
- Tool execute results must expose both `markdown` and `metadata` unless the OpenCode plugin type forces a different equivalent shape during typecheck.
