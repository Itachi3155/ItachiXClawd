import { tool } from "@opencode-ai/plugin"
import { listRuns, listSavedWorkflows, loadSpec, saveSpec } from "./persistence.js"
import { generateDryRunReport, generateListOutput, generateRunReport, generateShowOutput } from "./report.js"
import { runWorkflow } from "./runner.js"
import { countPlannedCalls, normalizeSpec, SpecValidationError, validateLimits } from "./spec-parser.js"
import type { WorkflowSpec } from "./types.js"

export interface ToolFactoryOptions { client: any }
export interface WorkflowToolResult<TMetadata extends Record<string, unknown> = Record<string, unknown>> { output: string; metadata: TMetadata }
function toolResult<TMetadata extends Record<string, unknown>>(output: string, metadata: TMetadata): WorkflowToolResult<TMetadata> { return { output, metadata } }
function errorResult(message: string): WorkflowToolResult<{ ok: false; error: string }> { return toolResult(message, { ok: false, error: message }) }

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
      const requestedLimits = { ...(parsed.limits || {}), ...(typeof args.concurrency === "number" ? { concurrency: args.concurrency } : {}), ...(typeof args.maxAgents === "number" ? { maxAgents: args.maxAgents } : {}) }
      const spec: WorkflowSpec = { ...parsed, name: args.saveAs || parsed.name, ...(Object.keys(defaults).length > 0 ? { defaults } : {}), ...(Object.keys(requestedLimits).length > 0 ? { limits: requestedLimits } : {}) }
      const limits = validateLimits(spec.limits)
      const plannedCalls = countPlannedCalls(spec)
      if (plannedCalls > limits.maxAgents) return errorResult(`**Error:** Workflow needs ${plannedCalls} agent calls but maxAgents is ${limits.maxAgents}.`)
      if (args.dryRun) return toolResult(generateDryRunReport(spec, plannedCalls), { ok: true, dryRun: true, workflowName: spec.name, plannedCalls, limits })
      const result = await runWorkflow(spec, { client: opts.client, directory: context.directory, worktree: context.worktree, sessionID: context.sessionID, ...(args.agent || context.agent ? { defaultAgent: args.agent || context.agent } : {}), ...(args.model ? { defaultModel: args.model } : {}), ...(context.abort ? { abort: context.abort } : {}) })
      if (args.saveAs) await saveSpec(context.worktree, spec)
      return toolResult(generateRunReport(result), { ok: result.status === "completed", dryRun: false, workflowName: spec.name, runId: result.runId, status: result.status, plannedCalls, limits })
    },
  })
}

export function createWorkflowListTool(_opts: ToolFactoryOptions) {
  return tool({ description: "List saved workflow specs and recent workflow runs.", args: {}, async execute(_args, context) { const workflows = await listSavedWorkflows(context.worktree); const runs = await listRuns(context.worktree); return toolResult(generateListOutput(workflows, runs), { ok: true, workflowCount: workflows.length, runCount: runs.length, workflows: workflows.map((workflow) => workflow.name), recentRuns: runs.slice(0, 10).map((run) => ({ runId: run.runId, workflowName: run.spec.name, status: run.status })) }) } })
}

export function createWorkflowShowTool(_opts: ToolFactoryOptions) {
  return tool({ description: "Show a saved workflow spec and recent run metadata by name.", args: { name: tool.schema.string().describe("Saved workflow name") }, async execute(args, context) { const spec = await loadSpec(context.worktree, args.name); if (!spec) return errorResult(`**Error:** No saved workflow named ${args.name}.`); const runs = (await listRuns(context.worktree)).filter((run) => run.spec.name === spec.name).slice(0, 5); return toolResult(generateShowOutput(spec, runs), { ok: true, workflowName: spec.name, spec, recentRuns: runs.map((run) => ({ runId: run.runId, status: run.status, startedAt: run.startedAt, elapsedMs: run.elapsedMs })) }) } })
}

export function createWorkflowRunSavedTool(opts: ToolFactoryOptions) {
  return tool({ description: "Run a saved workflow spec by name.", args: { name: tool.schema.string().describe("Saved workflow name"), dryRun: tool.schema.boolean().optional().describe("Validate and print the plan without running workers") }, async execute(args, context) { const spec = await loadSpec(context.worktree, args.name); if (!spec) return errorResult(`**Error:** No saved workflow named ${args.name}.`); const limits = validateLimits(spec.limits); const plannedCalls = countPlannedCalls(spec); if (plannedCalls > limits.maxAgents) return errorResult(`**Error:** Workflow needs ${plannedCalls} agent calls but maxAgents is ${limits.maxAgents}.`); if (args.dryRun) return toolResult(generateDryRunReport(spec, plannedCalls), { ok: true, dryRun: true, workflowName: spec.name, plannedCalls, limits }); const result = await runWorkflow(spec, { client: opts.client, directory: context.directory, worktree: context.worktree, sessionID: context.sessionID, ...(context.agent ? { defaultAgent: context.agent } : {}), ...(context.abort ? { abort: context.abort } : {}) }); return toolResult(generateRunReport(result), { ok: result.status === "completed", dryRun: false, workflowName: spec.name, runId: result.runId, status: result.status, plannedCalls, limits }) } })
}

function parseSpecArg(goal: string, specJson: string | undefined): WorkflowSpec | string {
  if (!specJson?.trim()) return normalizeSpec({ name: goal.slice(0, 50).replace(/[^a-zA-Z0-9_-]+/g, "_"), goal, phases: [{ id: "research", tasks: [{ id: "research", prompt: goal }] }] })
  try { return normalizeSpec(JSON.parse(specJson)) } catch (error: unknown) { if (error instanceof SpecValidationError) return `**Validation Error:** ${error.message}\n\n${error.issues.map((issue) => `- ${issue}`).join("\n")}`; return `**Parse Error:** ${error instanceof Error ? error.message : String(error)}` }
}
