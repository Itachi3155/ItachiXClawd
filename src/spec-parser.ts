import type { Condition, LoopCondition, LoopSpec, PhaseStrategy, TaskStatus, WorkflowLimits, WorkflowPhase, WorkflowSpec, WorkflowTask } from "./types.js"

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
  const phases = Array.isArray(raw.phases) ? raw.phases.map((phase, index) => normalizePhase(phase, index, issues)) : []
  if (!Array.isArray(raw.phases)) issues.push("phases must be an array")
  if (phases.length === 0) issues.push("spec must have at least one phase")
  if (phases.reduce((sum, phase) => sum + phase.tasks.length, 0) === 0) issues.push("spec must have at least one task across all phases")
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
  if (issues.length > 0) throw new SpecValidationError(`Invalid workflow spec: ${issues.join("; ")}`, issues)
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
    const perIterationCalls = phase.tasks.length + phase.tasks.filter((task) => task.when?.mode === "nl").length + (phase.loop?.until.mode === "nl" ? 1 : 0)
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
    return { mode: "structured", source: source || "", ...(Object.prototype.hasOwnProperty.call(raw, "equals") ? { equals: raw.equals } : {}), ...(Object.prototype.hasOwnProperty.call(raw, "notEquals") ? { notEquals: raw.notEquals } : {}), ...(typeof raw.exists === "boolean" ? { exists: raw.exists } : {}), ...(typeof raw.gt === "number" ? { gt: raw.gt } : {}), ...(typeof raw.gte === "number" ? { gte: raw.gte } : {}), ...(typeof raw.lt === "number" ? { lt: raw.lt } : {}), ...(typeof raw.lte === "number" ? { lte: raw.lte } : {}) }
  }
  if (raw.mode === "nl") {
    const prompt = readString(raw.prompt)
    if (!prompt) issues.push(`${path}.prompt is required`)
    return { mode: "nl", prompt: prompt || "", ...(raw.failOnConditionError === true ? { failOnConditionError: true } : {}) }
  }
  issues.push(`${path}.mode must be always, structured, or nl`)
  return undefined
}

function normalizeDefaults(raw: unknown) { if (!isRecord(raw)) return undefined; const agent = readString(raw.agent); const model = readString(raw.model); return agent || model ? { ...(agent ? { agent } : {}), ...(model ? { model } : {}) } : undefined }
function normalizeLimits(raw: unknown): WorkflowLimits | undefined { if (!isRecord(raw)) return undefined; return { ...(typeof raw.concurrency === "number" ? { concurrency: raw.concurrency } : {}), ...(typeof raw.maxAgents === "number" ? { maxAgents: raw.maxAgents } : {}), ...(typeof raw.maxLoopIterations === "number" ? { maxLoopIterations: raw.maxLoopIterations } : {}) } }
function readRequiredString(raw: Record<string, unknown>, key: string, issues: string[]): string { const value = readString(raw[key]); if (!value) issues.push(`${key} is required and must be a non-empty string`); return value || "" }
function readString(value: unknown): string { return typeof value === "string" && value.trim() ? value.trim() : "" }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value) }
function clampNumber(value: number | undefined, fallback: number, min: number, max: number): number { if (typeof value !== "number" || !Number.isFinite(value)) return fallback; return Math.max(min, Math.min(max, Math.floor(value))) }
