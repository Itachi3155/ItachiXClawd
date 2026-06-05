import { evaluateCondition } from "./conditions.js"
import { saveRun } from "./persistence.js"
import { validateLimits } from "./spec-parser.js"
import type { PhaseResult, RunResult, TaskResult, WorkflowPhase, WorkflowSpec, WorkflowTask } from "./types.js"

export interface RunnerConfig { client: any; directory: string; worktree: string; sessionID: string; defaultAgent?: string; defaultModel?: string; abort?: AbortSignal; persist?: boolean }
interface RuntimeBudget { maxAgents: number; used: number }
type ToolDisableMap = Record<string, false>
const DISABLED_WORKFLOW_TOOLS = { workflow_run: false, workflow_list: false, workflow_show: false, workflow_run_saved: false, task: false } satisfies ToolDisableMap
const DISABLED_EVALUATOR_TOOLS = { ...DISABLED_WORKFLOW_TOOLS, edit: false, bash: false, read: false, glob: false, grep: false, list: false, todowrite: false, question: false, webfetch: false, websearch: false } satisfies ToolDisableMap

export async function runWorkflow(spec: WorkflowSpec, config: RunnerConfig): Promise<RunResult> {
  const startedAt = Date.now()
  const run: RunResult = { runId: `workflow_${startedAt}`, spec, status: "running", phaseResults: [], elapsedMs: 0, startedAt }
  const limits = validateLimits(spec.limits)
  const budget: RuntimeBudget = { maxAgents: limits.maxAgents, used: 0 }
  try {
    for (const [index, phase] of spec.phases.entries()) {
      if (isAborted(config)) { run.phaseResults.push(...spec.phases.slice(index).map((remaining) => createAbortedPhase(remaining, "Workflow aborted before phase started"))); break }
      const phaseResult = await runPhase(phase, spec, config, run.phaseResults, limits.maxLoopIterations, limits.concurrency, budget)
      run.phaseResults.push(phaseResult)
      run.elapsedMs = Date.now() - startedAt
      if (config.persist !== false) await saveRun(config.worktree, run)
      if (phaseResult.status === "aborted") { run.phaseResults.push(...spec.phases.slice(index + 1).map((remaining) => createAbortedPhase(remaining, "Workflow aborted before phase started"))); break }
      if (spec.failFast && isFailedPhase(phaseResult)) { run.phaseResults.push(...spec.phases.slice(index + 1).map((remaining) => createSkippedPhase(remaining, "Stopped by failFast after a failed phase"))); break }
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

async function runPhase(phase: WorkflowPhase, spec: WorkflowSpec, config: RunnerConfig, previousPhases: PhaseResult[], maxLoopIterations: number, concurrency: number, budget: RuntimeBudget): Promise<PhaseResult> {
  const start = Date.now()
  if (isAborted(config)) return createAbortedPhase(phase, "Workflow aborted before phase condition")
  const conditionDecision = await evaluateCondition(phase.when, { phaseResults: previousPhases }, (prompt, contextText) => runEvaluator(config, prompt, contextText, spec, budget))
  if (!conditionDecision.passed) return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "skipped", taskResults: [], conditionDecision, elapsedMs: Date.now() - start }
  if (phase.loop) {
    const maxIterations = Math.min(phase.loop.maxIterations, maxLoopIterations)
    const loopIterations: NonNullable<PhaseResult["loopIterations"]> = []
    let finalTasks: TaskResult[] = []
    let finalDecision = conditionDecision
    let stoppedByFailFast = false
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
      if (isAborted(config)) break
      const loopContext = loopIterations.map((item) => `Iteration ${item.iteration}: ${item.status}; condition ${item.conditionDecision.passed ? "passed" : "failed"} - ${item.conditionDecision.reason}`).join("\n")
      finalTasks = await runPhaseTasks(phase, spec, config, previousPhases, buildPhaseContext(previousPhases, loopContext), concurrency, budget)
      const iterationPhase: PhaseResult = { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(finalTasks), taskResults: finalTasks, elapsedMs: Date.now() - start }
      if (spec.failFast && hasTaskFailure(finalTasks)) { finalDecision = { condition: phase.loop.until, passed: false, reason: "Stopped by failFast after a failed task" }; stoppedByFailFast = true; loopIterations.push({ iteration, taskResults: finalTasks, conditionDecision: finalDecision, status: iterationPhase.status }); break }
      finalDecision = await evaluateCondition(phase.loop.until, { phaseResults: [...previousPhases, iterationPhase] }, (prompt, contextText) => runEvaluator(config, prompt, contextText, spec, budget))
      loopIterations.push({ iteration, taskResults: finalTasks, conditionDecision: finalDecision, status: iterationPhase.status })
      if (finalDecision.passed) break
    }
    const result: PhaseResult = { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: isAborted(config) || finalTasks.some((task) => task.status === "aborted") ? "aborted" : (stoppedByFailFast || finalDecision.passed) ? summarizePhaseStatus(finalTasks) : "partial", taskResults: finalTasks, loopIterations, conditionDecision, elapsedMs: Date.now() - start }
    if (phase.synthesisPrompt && !stoppedByFailFast && result.status !== "skipped" && result.status !== "aborted") await attachSynthesis(result, config, phase, finalTasks, spec, budget)
    return result
  }
  const taskResults = await runPhaseTasks(phase, spec, config, previousPhases, buildPhaseContext(previousPhases), concurrency, budget)
  const result: PhaseResult = { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(taskResults), taskResults, conditionDecision, elapsedMs: Date.now() - start }
  if (phase.synthesisPrompt && !(spec.failFast && hasTaskFailure(taskResults)) && result.status !== "skipped" && result.status !== "aborted") await attachSynthesis(result, config, phase, taskResults, spec, budget)
  return result
}

async function runPhaseTasks(phase: WorkflowPhase, spec: WorkflowSpec, config: RunnerConfig, previousPhases: PhaseResult[], phaseContext: string, concurrency: number, budget: RuntimeBudget): Promise<TaskResult[]> {
  if (phase.strategy === "sequential") {
    const results: TaskResult[] = []
    let sequentialContext = phaseContext
    for (const [index, task] of phase.tasks.entries()) {
      if (isAborted(config)) { results.push(...phase.tasks.slice(index).map((remaining) => createAbortedTask(remaining, "Workflow aborted before task started"))); break }
      const result = await runTaskWithCondition(config, phase, task, spec, previousPhases, results, sequentialContext, budget)
      results.push(result)
      if (result.output) sequentialContext += `\n\n## Previous Task Output (${task.id})\n${result.output}`
      if (result.status === "aborted") { results.push(...phase.tasks.slice(index + 1).map((remaining) => createAbortedTask(remaining, "Workflow aborted before task started"))); break }
      if (spec.failFast && result.status === "failed") { results.push(...phase.tasks.slice(index + 1).map((remaining) => createSkippedTask(remaining, "Stopped by failFast after a failed task"))); break }
    }
    return results
  }
  const results: TaskResult[] = []
  const pending = [...phase.tasks]
  let stopScheduling = false
  async function runNext() {
    while (pending.length > 0 && !stopScheduling) {
      if (isAborted(config)) { stopScheduling = true; break }
      const task = pending.shift()
      if (!task) break
      const result = await runTaskWithCondition(config, phase, task, spec, previousPhases, [], phaseContext, budget)
      results.push(result)
      if (result.status === "aborted" || (spec.failFast && result.status === "failed")) stopScheduling = true
    }
  }
  await Promise.allSettled(Array.from({ length: Math.min(concurrency, phase.tasks.length) }, runNext))
  if (pending.length > 0) results.push(...pending.splice(0).map((task) => isAborted(config) ? createAbortedTask(task, "Workflow aborted before task started") : createSkippedTask(task, "Stopped by failFast after a failed task")))
  return results
}

async function runTaskWithCondition(config: RunnerConfig, phase: WorkflowPhase, task: WorkflowTask, spec: WorkflowSpec, previousPhases: PhaseResult[], currentTaskResults: TaskResult[], phaseContext: string, budget: RuntimeBudget): Promise<TaskResult> {
  const start = Date.now()
  if (isAborted(config)) return createAbortedTask(task, "Workflow aborted before task condition")
  try {
    const decision = await evaluateCondition(task.when, { phaseResults: buildConditionPhaseResults(previousPhases, phase, currentTaskResults) }, (prompt, contextText) => runEvaluator(config, prompt, contextText, spec, budget))
    if (!decision.passed) return { taskId: task.id, description: task.description, sessionId: "", status: "skipped", output: "", elapsedMs: Date.now() - start, skippedReason: decision.reason, conditionDecision: decision }
    const result = await runAgentCall(config, task, spec, phaseContext, budget, DISABLED_WORKFLOW_TOOLS)
    result.conditionDecision = decision
    return result
  } catch (error) { return createErroredTask(task, start, isAborted(config) ? "aborted" : "failed", error, "") }
}

async function runAgentCall(config: RunnerConfig, task: WorkflowTask, spec: WorkflowSpec, phaseContext: string, budget: RuntimeBudget, tools: ToolDisableMap): Promise<TaskResult> {
  const start = Date.now()
  let sessionId = ""
  if (isAborted(config)) return createAbortedTask(task, "Workflow aborted before agent call")
  try {
    claimAgentCall(budget, task.description)
    const agent = task.agent || spec.defaults?.agent || config.defaultAgent || "general"
    const parsedModel = task.model || spec.defaults?.model || config.defaultModel ? parseModel(task.model || spec.defaults?.model || config.defaultModel || "") : undefined
    const requestOptions = config.abort ? { signal: config.abort } : undefined
    const session = await config.client.session.create({ body: { parentID: config.sessionID, title: task.description }, query: { directory: config.directory } }, requestOptions)
    sessionId = String(session.data.id)
    const prompt = `${phaseContext ? `${phaseContext}\n\n---\n\n` : ""}${task.prompt}`
    const response = await config.client.session.prompt({ path: { id: sessionId }, query: { directory: config.directory }, body: { agent, ...(parsedModel ? { model: parsedModel } : {}), tools, parts: [{ type: "text", text: prompt }] } }, requestOptions)
    const output = extractText(Array.isArray(response.data.parts) ? response.data.parts : [])
    const failed = Boolean(response.data.info?.error)
    return { taskId: task.id, description: task.description, sessionId, status: failed ? "failed" : "completed", output, elapsedMs: Date.now() - start, ...(failed ? { error: String(response.data.info.error) } : {}) }
  } catch (error) { return createErroredTask(task, start, isAborted(config) ? "aborted" : "failed", error, sessionId) }
}

async function runEvaluator(config: RunnerConfig, prompt: string, contextText: string, spec: WorkflowSpec, budget: RuntimeBudget) { const result = await runAgentCall(config, { id: "condition_evaluator", description: "Evaluate workflow condition", prompt: `Return exactly true or false on the first line, then a short reason.\n\nCondition:\n${prompt}\n\nWorkflow context:\n${contextText}` }, spec, "", budget, DISABLED_EVALUATOR_TOOLS); return { output: result.output, ...(result.sessionId ? { sessionId: result.sessionId } : {}) } }
async function attachSynthesis(result: PhaseResult, config: RunnerConfig, phase: WorkflowPhase, taskResults: TaskResult[], spec: WorkflowSpec, budget: RuntimeBudget) { const prompt = `${phase.synthesisPrompt}\n\n${taskResults.map((task) => `## ${task.taskId}\n${task.output || task.error || "No output"}`).join("\n\n")}`; const synthesis = await runAgentCall(config, { id: `${phase.id}_synthesis`, description: `Synthesis: ${phase.title}`, prompt }, spec, "", budget, DISABLED_EVALUATOR_TOOLS); result.synthesisOutput = synthesis.output; if (synthesis.sessionId) result.synthesisSessionId = synthesis.sessionId }
function buildPhaseContext(previousPhases: PhaseResult[], extra = ""): string { const parts = previousPhases.map((phase) => `## Previous Phase ${phase.phaseId} (${phase.status})\n${phase.synthesisOutput || phase.taskResults.map((task) => `${task.taskId}: ${task.output || task.error || task.status}`).join("\n")}`); if (extra) parts.push(`## Loop Context\n${extra}`); return parts.join("\n\n") }
function buildConditionPhaseResults(previousPhases: PhaseResult[], phase: WorkflowPhase, currentTaskResults: TaskResult[]): PhaseResult[] { return currentTaskResults.length === 0 ? previousPhases : [...previousPhases, { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: summarizePhaseStatus(currentTaskResults), taskResults: currentTaskResults, elapsedMs: 0 }] }
function claimAgentCall(budget: RuntimeBudget, description: string): void { if (budget.used >= budget.maxAgents) throw new Error(`maxAgents exceeded before ${description}: ${budget.used}/${budget.maxAgents}`); budget.used += 1 }
function createSkippedPhase(phase: WorkflowPhase, reason: string): PhaseResult { return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "skipped", taskResults: [], elapsedMs: 0, error: reason } }
function createAbortedPhase(phase: WorkflowPhase, reason: string): PhaseResult { return { phaseId: phase.id, title: phase.title, strategy: phase.strategy, status: "aborted", taskResults: [], elapsedMs: 0, error: reason } }
function createSkippedTask(task: WorkflowTask, reason: string): TaskResult { return { taskId: task.id, description: task.description, sessionId: "", status: "skipped", output: "", elapsedMs: 0, skippedReason: reason } }
function createAbortedTask(task: WorkflowTask, reason: string, sessionId = "", output = ""): TaskResult { return { taskId: task.id, description: task.description, sessionId, status: "aborted", output, elapsedMs: 0, error: reason } }
function createErroredTask(task: WorkflowTask, start: number, status: "failed" | "aborted", error: unknown, sessionId: string): TaskResult { return { taskId: task.id, description: task.description, sessionId, status, output: "", elapsedMs: Date.now() - start, error: error instanceof Error ? error.message : String(error) } }
function isAborted(config: RunnerConfig): boolean { return config.abort?.aborted === true }
function hasTaskFailure(tasks: TaskResult[]): boolean { return tasks.some((task) => task.status === "failed" || task.status === "aborted") }
function isFailedPhase(phase: PhaseResult): boolean { return phase.status === "failed" || phase.status === "partial" || phase.status === "aborted" }
function extractText(parts: unknown[]): string { return parts.filter(isTextPart).filter((part) => !part.synthetic && !part.ignored).map((part) => String(part.text || "")).join("\n").trim() }
function isTextPart(part: unknown): part is { type: "text"; text?: unknown; synthetic?: boolean; ignored?: boolean } { return typeof part === "object" && part !== null && "type" in part && (part as { type?: unknown }).type === "text" }
function parseModel(model: string) { const slash = model.indexOf("/"); if (slash <= 0 || slash === model.length - 1) return undefined; return { providerID: model.slice(0, slash), modelID: model.slice(slash + 1) } }
function summarizePhaseStatus(tasks: TaskResult[]) { if (tasks.length === 0) return "skipped" as const; if (tasks.some((task) => task.status === "aborted")) return "aborted" as const; const completed = tasks.filter((task) => task.status === "completed").length; const failed = tasks.filter((task) => task.status === "failed").length; const skipped = tasks.filter((task) => task.status === "skipped").length; if (failed === 0 && completed === 0 && skipped === tasks.length) return "skipped" as const; if (failed === 0 && completed > 0) return "completed" as const; if (completed === 0 && failed > 0) return "failed" as const; return "partial" as const }
function summarizeWorkflowStatus(phases: PhaseResult[]) { if (phases.some((phase) => phase.status === "aborted")) return "aborted" as const; const runnable = phases.filter((phase) => phase.status !== "skipped"); if (runnable.length === 0) return "completed" as const; if (runnable.every((phase) => phase.status === "completed")) return "completed" as const; if (runnable.every((phase) => phase.status === "failed")) return "failed" as const; return "partial" as const }
