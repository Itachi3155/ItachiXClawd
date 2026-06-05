export type PhaseStrategy = "parallel" | "sequential";
export type TaskStatus = "running" | "completed" | "failed" | "skipped" | "aborted";
export type PhaseStatus = "running" | "completed" | "failed" | "partial" | "skipped" | "aborted";
export type WorkflowStatus = "running" | "completed" | "failed" | "partial" | "aborted";
export interface AlwaysCondition {
    mode?: "always";
}
export interface StructuredCondition {
    mode: "structured";
    source: string;
    equals?: unknown;
    notEquals?: unknown;
    exists?: boolean;
    gt?: number;
    gte?: number;
    lt?: number;
    lte?: number;
}
export interface NaturalLanguageCondition {
    mode: "nl";
    prompt: string;
    failOnConditionError?: boolean;
}
export interface TaskStatusCondition {
    mode: "taskStatus";
    task: string;
    status: TaskStatus;
}
export type Condition = AlwaysCondition | StructuredCondition | NaturalLanguageCondition;
export type LoopCondition = Condition | TaskStatusCondition;
export interface LoopSpec {
    until: LoopCondition;
    maxIterations: number;
}
export interface WorkflowDefaults {
    agent?: string;
    model?: string;
}
export interface WorkflowLimits {
    concurrency?: number;
    maxAgents?: number;
    maxLoopIterations?: number;
}
export interface WorkflowTask {
    id: string;
    description: string;
    prompt: string;
    agent?: string;
    model?: string;
    when?: Condition;
}
export interface WorkflowPhase {
    id: string;
    title: string;
    strategy: PhaseStrategy;
    when?: Condition;
    loop?: LoopSpec;
    tasks: WorkflowTask[];
    synthesisPrompt?: string;
}
export interface WorkflowSpec {
    name: string;
    goal: string;
    defaults?: WorkflowDefaults;
    limits?: WorkflowLimits;
    failFast: boolean;
    phases: WorkflowPhase[];
}
export interface ConditionDecision {
    condition: Condition | LoopCondition;
    passed: boolean;
    reason: string;
    evaluatorSessionId?: string;
}
export interface TaskResult {
    taskId: string;
    description: string;
    sessionId: string;
    status: TaskStatus;
    output: string;
    elapsedMs: number;
    error?: string;
    skippedReason?: string;
    conditionDecision?: ConditionDecision;
}
export interface LoopIterationResult {
    iteration: number;
    taskResults: TaskResult[];
    conditionDecision: ConditionDecision;
    status: PhaseStatus;
}
export interface PhaseResult {
    phaseId: string;
    title: string;
    strategy: PhaseStrategy;
    status: PhaseStatus;
    taskResults: TaskResult[];
    loopIterations?: LoopIterationResult[];
    synthesisOutput?: string;
    synthesisSessionId?: string;
    conditionDecision?: ConditionDecision;
    elapsedMs: number;
    error?: string;
}
export interface WorkflowProgress {
    runId: string;
    status: WorkflowStatus;
    message: string;
    phaseIndex: number;
    phaseTotal: number;
    taskCompleted: number;
    taskRunning: number;
    taskFailed: number;
    taskSkipped: number;
    taskTotal: number;
    updatedAt: number;
}
export interface RunResult {
    runId: string;
    spec: WorkflowSpec;
    status: WorkflowStatus;
    phaseResults: PhaseResult[];
    elapsedMs: number;
    startedAt: number;
    finishedAt?: number;
    progress?: WorkflowProgress;
    error?: string;
}
