export function generateDryRunReport(spec, plannedCalls) {
    const lines = [`# Dry Run: ${spec.name}`, "", `**Goal:** ${spec.goal}`, `**Planned agent calls:** ${plannedCalls}`, ""];
    for (const phase of spec.phases) {
        lines.push(`## Phase: ${phase.title}`, `- ID: \`${phase.id}\``, `- Strategy: ${phase.strategy === "parallel" ? "Parallel" : "Sequential"}`);
        if (phase.when)
            lines.push(`- Condition: ${phase.when.mode || "always"}`);
        if (phase.loop)
            lines.push(`- Loop: max ${phase.loop.maxIterations} iterations`);
        if (phase.synthesisPrompt)
            lines.push("- Synthesis: yes");
        lines.push("", "### Tasks");
        for (const task of phase.tasks)
            lines.push(`- \`${task.id}\`: ${task.description}`);
        lines.push("");
    }
    return lines.join("\n");
}
export function generateRunReport(run) {
    const lines = [`# Workflow ${run.status}: ${run.spec.name}`, "", `**Run ID:** \`${run.runId}\``, `**Goal:** ${run.spec.goal}`, `**Elapsed:** ${run.elapsedMs}ms`, ""];
    for (const phase of run.phaseResults) {
        lines.push(`## ${phase.title} (${phase.status})`, `- Strategy: ${phase.strategy}`, `- Elapsed: ${phase.elapsedMs}ms`);
        if (phase.error)
            lines.push(`- Error: ${phase.error}`);
        if (phase.conditionDecision)
            lines.push(`- Condition: ${phase.conditionDecision.passed ? "passed" : "failed"} - ${phase.conditionDecision.reason}`);
        if (phase.loopIterations?.length) {
            lines.push(`- Loop iterations: ${phase.loopIterations.length}`, "", "### Loop Iterations");
            for (const iteration of phase.loopIterations)
                lines.push(`- Iteration ${iteration.iteration}: ${iteration.status}`, `  Condition: ${iteration.conditionDecision.passed ? "passed" : "failed"} - ${iteration.conditionDecision.reason}`);
        }
        lines.push("", "### Tasks");
        for (const task of phase.taskResults) {
            lines.push(`- \`${task.taskId}\` ${task.status} (${task.elapsedMs}ms)${task.sessionId ? ` - session \`${task.sessionId}\`` : ""}`);
            if (task.error)
                lines.push(`  Error: ${task.error}`);
            if (task.output)
                lines.push(`  Output: ${task.output.slice(0, 1000)}`);
        }
        if (phase.synthesisOutput)
            lines.push("", "### Synthesis", phase.synthesisOutput);
        lines.push("");
    }
    return lines.join("\n");
}
export function generateListOutput(workflows, runs) {
    const lines = ["# Saved Workflows", ""];
    if (workflows.length === 0)
        lines.push("No saved workflows.");
    for (const workflow of workflows)
        lines.push(`- **${workflow.name}** - \`${workflow.path}\``);
    lines.push("", "# Recent Runs", "");
    if (runs.length === 0)
        lines.push("No recent runs.");
    for (const run of runs.slice(0, 10))
        lines.push(`- **${run.spec.name}** - \`${run.runId}\` - ${run.status}`);
    return lines.join("\n");
}
export function generateShowOutput(spec, runs) {
    const matchingRuns = runs.filter((run) => run.spec.name === spec.name).slice(0, 5);
    const lines = ["# Workflow: " + spec.name, "", "## Spec", "", "```json", JSON.stringify(spec, null, 2), "```", "", "# Recent Runs", ""];
    if (matchingRuns.length === 0)
        lines.push("No recent runs for this workflow.");
    for (const run of matchingRuns)
        lines.push(`- \`${run.runId}\` - ${run.status} - ${run.elapsedMs}ms`);
    return lines.join("\n");
}
