import type { Condition, ConditionDecision, LoopCondition, PhaseResult } from "./types.js"

export interface ConditionContext { phaseResults: PhaseResult[] }
export type NaturalLanguageEvaluator = (prompt: string, contextText: string) => Promise<{ output: string; sessionId?: string }>

export async function evaluateCondition(condition: Condition | LoopCondition | undefined, context: ConditionContext, evaluateNl?: NaturalLanguageEvaluator): Promise<ConditionDecision> {
  const effective = condition || { mode: "always" as const }
  if (effective.mode === undefined || effective.mode === "always") return { condition: effective, passed: true, reason: "always" }
  if (effective.mode === "structured") return evaluateStructuredCondition(effective, context)
  if (effective.mode === "taskStatus") {
    const task = findTask(context.phaseResults, effective.task)
    const passed = task?.status === effective.status
    return { condition: effective, passed, reason: task ? `task.${effective.task}.status is ${task.status}` : `task.${effective.task} was not found` }
  }
  if (effective.mode !== "nl") return { condition: effective, passed: false, reason: "Unsupported condition mode" }
  const nlCondition = effective as Extract<Condition, { mode: "nl" }>
  if (!evaluateNl) return { condition: effective, passed: false, reason: "No natural-language evaluator was provided" }
  try {
    const response = await evaluateNl(nlCondition.prompt, renderConditionContext(context.phaseResults))
    const parsed = parseNlDecision(response.output)
    return { condition: effective, passed: parsed.passed, reason: parsed.reason, ...(response.sessionId ? { evaluatorSessionId: response.sessionId } : {}) }
  } catch (error) {
    if (nlCondition.failOnConditionError) throw error
    return { condition: effective, passed: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

export function parseNlDecision(output: string): { passed: boolean; reason: string } {
  const trimmed = output.trim()
  const lower = trimmed.toLowerCase()
  if (lower === "true" || lower.startsWith("true\n")) return { passed: true, reason: trimmed.slice(4).trim() || "Evaluator returned true" }
  if (lower === "false" || lower.startsWith("false\n")) return { passed: false, reason: trimmed.slice(5).trim() || "Evaluator returned false" }
  return { passed: false, reason: "Evaluator did not return true or false" }
}

export function renderConditionContext(phaseResults: PhaseResult[]): string {
  if (phaseResults.length === 0) return "No previous workflow results."
  return phaseResults.map((phase) => {
    const tasks = phase.taskResults.map((task) => `- Task ${task.taskId}: ${task.status}${task.output ? `\n  Output: ${task.output.slice(0, 1200)}` : ""}`).join("\n")
    return `## Phase ${phase.phaseId}: ${phase.status}\n${tasks}`
  }).join("\n\n")
}

function evaluateStructuredCondition(condition: Extract<Condition, { mode: "structured" }>, context: ConditionContext): ConditionDecision {
  const value = readSource(condition.source, context.phaseResults)
  const checks: boolean[] = []
  const reasons: string[] = []
  if (Object.prototype.hasOwnProperty.call(condition, "equals")) { checks.push(value === condition.equals); reasons.push(`${condition.source} equals ${String(condition.equals)}`) }
  if (Object.prototype.hasOwnProperty.call(condition, "notEquals")) { checks.push(value !== condition.notEquals); reasons.push(`${condition.source} does not equal ${String(condition.notEquals)}`) }
  if (typeof condition.exists === "boolean") { checks.push((value !== undefined) === condition.exists); reasons.push(`${condition.source} exists is ${condition.exists}`) }
  if (typeof condition.gt === "number") { checks.push(typeof value === "number" && value > condition.gt); reasons.push(`${condition.source} > ${condition.gt}`) }
  if (typeof condition.gte === "number") { checks.push(typeof value === "number" && value >= condition.gte); reasons.push(`${condition.source} >= ${condition.gte}`) }
  if (typeof condition.lt === "number") { checks.push(typeof value === "number" && value < condition.lt); reasons.push(`${condition.source} < ${condition.lt}`) }
  if (typeof condition.lte === "number") { checks.push(typeof value === "number" && value <= condition.lte); reasons.push(`${condition.source} <= ${condition.lte}`) }
  const passed = checks.length > 0 ? checks.every(Boolean) : value !== undefined
  return { condition, passed, reason: reasons.join(" and ") || `${condition.source} is present` }
}

function readSource(source: string, phases: PhaseResult[]): unknown {
  const phaseId = source.match(/^phase\.([^.]+)\.status$/)?.[1]
  if (phaseId) return phases.find((phase) => phase.phaseId === phaseId)?.status
  const taskStatusId = source.match(/^task\.([^.]+)\.status$/)?.[1]
  if (taskStatusId) return findTask(phases, taskStatusId)?.status
  const taskOutputId = source.match(/^task\.([^.]+)\.outputPresent$/)?.[1]
  if (taskOutputId) return Boolean(findTask(phases, taskOutputId)?.output.trim())
  if (source === "workflow.failedCount") return phases.flatMap((phase) => phase.taskResults).filter((task) => task.status === "failed").length
  if (source === "workflow.completedCount") return phases.flatMap((phase) => phase.taskResults).filter((task) => task.status === "completed").length
  return undefined
}

function findTask(phases: PhaseResult[], taskId: string) { return phases.flatMap((phase) => phase.taskResults).find((task) => task.taskId === taskId) }
