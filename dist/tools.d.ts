export interface ToolFactoryOptions {
    client: any;
}
export interface WorkflowToolResult<TMetadata extends Record<string, unknown> = Record<string, unknown>> {
    output: string;
    metadata: TMetadata;
}
export declare function createWorkflowRunTool(opts: ToolFactoryOptions): {
    description: string;
    args: {
        goal: import("zod").ZodString;
        spec: import("zod").ZodOptional<import("zod").ZodString>;
        concurrency: import("zod").ZodOptional<import("zod").ZodNumber>;
        maxAgents: import("zod").ZodOptional<import("zod").ZodNumber>;
        saveAs: import("zod").ZodOptional<import("zod").ZodString>;
        dryRun: import("zod").ZodOptional<import("zod").ZodBoolean>;
        agent: import("zod").ZodOptional<import("zod").ZodString>;
        model: import("zod").ZodOptional<import("zod").ZodString>;
    };
    execute(args: {
        goal: string;
        spec?: string | undefined;
        concurrency?: number | undefined;
        maxAgents?: number | undefined;
        saveAs?: string | undefined;
        dryRun?: boolean | undefined;
        agent?: string | undefined;
        model?: string | undefined;
    }, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
};
export declare function createWorkflowListTool(_opts: ToolFactoryOptions): {
    description: string;
    args: {};
    execute(args: Record<string, never>, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
};
export declare function createWorkflowShowTool(_opts: ToolFactoryOptions): {
    description: string;
    args: {
        name: import("zod").ZodString;
    };
    execute(args: {
        name: string;
    }, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
};
export declare function createWorkflowRunSavedTool(opts: ToolFactoryOptions): {
    description: string;
    args: {
        name: import("zod").ZodString;
        dryRun: import("zod").ZodOptional<import("zod").ZodBoolean>;
    };
    execute(args: {
        name: string;
        dryRun?: boolean | undefined;
    }, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
};
