declare const plugin: (ctx: import("@opencode-ai/plugin").PluginInput) => Promise<{
    config: (config: import("@opencode-ai/plugin").Config) => Promise<void>;
    tool: {
        workflow_run: {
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
        workflow_list: {
            description: string;
            args: {};
            execute(args: Record<string, never>, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
        };
        workflow_show: {
            description: string;
            args: {
                name: import("zod").ZodString;
            };
            execute(args: {
                name: string;
            }, context: import("@opencode-ai/plugin").ToolContext): Promise<import("@opencode-ai/plugin").ToolResult>;
        };
        workflow_run_saved: {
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
    };
}>;
export default plugin;
