import type { RunResult, WorkflowSpec } from "./types.js";
export interface RunnerConfig {
    client: any;
    directory: string;
    worktree: string;
    sessionID: string;
    defaultAgent?: string;
    defaultModel?: string;
    abort?: AbortSignal;
    persist?: boolean;
}
export declare function runWorkflow(spec: WorkflowSpec, config: RunnerConfig): Promise<RunResult>;
