import type { Condition, ConditionDecision, LoopCondition, PhaseResult } from "./types.js";
export interface ConditionContext {
    phaseResults: PhaseResult[];
}
export type NaturalLanguageEvaluator = (prompt: string, contextText: string) => Promise<{
    output: string;
    sessionId?: string;
}>;
export declare function evaluateCondition(condition: Condition | LoopCondition | undefined, context: ConditionContext, evaluateNl?: NaturalLanguageEvaluator): Promise<ConditionDecision>;
export declare function parseNlDecision(output: string): {
    passed: boolean;
    reason: string;
};
export declare function renderConditionContext(phaseResults: PhaseResult[]): string;
