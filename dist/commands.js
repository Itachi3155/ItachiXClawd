export function injectCommands(config) {
    config.command = config.command || {};
    if (!config.command.workflow)
        config.command.workflow = {
            description: "Design and run a JSON-defined multi-agent workflow",
            template: `Create a JSON workflow specification for this task, then call workflow_run with dryRun=false after checking that the plan is bounded and safe.

Task: $ARGUMENTS

Use this schema: name, goal, optional defaults, optional limits, phases. Each phase has id, title, strategy, optional when, optional loop, tasks, and optional synthesisPrompt. Prefer structured conditions. Use natural-language conditions only when structured state is insufficient. Keep worker prompts self-contained and include required verification steps. Respect AGENTS.md and CONTEXT.md.`,
        };
    if (!config.command["deep-research"])
        config.command["deep-research"] = {
            description: "Run parallel research workers with synthesis and verification",
            template: `Design a bounded JSON workflow for deep research, then call workflow_run.

Question: $ARGUMENTS

Use a parallel research phase with 2-5 independent task prompts, a synthesisPrompt that resolves contradictions, and a short verification phase when useful. Do not assume web search exists; workers must use available tools.`,
        };
}
