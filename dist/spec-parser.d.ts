import type { WorkflowLimits, WorkflowSpec } from "./types.js";
export declare const DEFAULT_CONCURRENCY = 4;
export declare const MAX_CONCURRENCY = 8;
export declare const DEFAULT_MAX_AGENTS = 30;
export declare const MAX_MAX_AGENTS = 50;
export declare const DEFAULT_MAX_LOOP_ITERATIONS = 3;
export declare const MAX_LOOP_ITERATIONS = 5;
export declare class SpecValidationError extends Error {
    issues: string[];
    constructor(message: string, issues: string[]);
}
export declare function validateLimits(limits: WorkflowLimits | undefined): Required<WorkflowLimits>;
export declare function normalizeSpec(raw: unknown): WorkflowSpec;
export declare function countPlannedCalls(spec: WorkflowSpec): number;
