import type { RunResult, WorkflowSpec } from "./types.js";
export interface SavedWorkflowInfo {
    name: string;
    path: string;
    updatedAt: number;
}
export declare function sanitizeName(name: string): string;
export declare function workflowDir(worktree: string): string;
export declare function runsDir(worktree: string): string;
export declare function saveSpec(worktree: string, spec: WorkflowSpec): Promise<string>;
export declare function loadSpec(worktree: string, name: string): Promise<WorkflowSpec | undefined>;
export declare function listSavedWorkflows(worktree: string): Promise<SavedWorkflowInfo[]>;
export declare function saveRun(worktree: string, run: RunResult): Promise<string>;
export declare function loadRun(worktree: string, runId: string): Promise<RunResult | undefined>;
export declare function listRuns(worktree: string): Promise<RunResult[]>;
