import type { SavedWorkflowInfo } from "./persistence.js";
import type { RunResult, WorkflowSpec } from "./types.js";
export declare function generateDryRunReport(spec: WorkflowSpec, plannedCalls: number): string;
export declare function generateRunReport(run: RunResult): string;
export declare function generateListOutput(workflows: SavedWorkflowInfo[], runs: RunResult[]): string;
export declare function generateShowOutput(spec: WorkflowSpec, runs: RunResult[]): string;
