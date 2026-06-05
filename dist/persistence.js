import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
export function sanitizeName(name) { return name.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "workflow"; }
export function workflowDir(worktree) { return join(worktree, ".opencode", "workflows"); }
export function runsDir(worktree) { return join(workflowDir(worktree), "runs"); }
export async function saveSpec(worktree, spec) { await mkdir(workflowDir(worktree), { recursive: true }); const filePath = join(workflowDir(worktree), `${sanitizeName(spec.name)}.json`); await writeFile(filePath, JSON.stringify(spec, null, 2), "utf8"); return filePath; }
export async function loadSpec(worktree, name) { try {
    return JSON.parse(await readFile(join(workflowDir(worktree), `${sanitizeName(name)}.json`), "utf8"));
}
catch (error) {
    if (error?.code === "ENOENT")
        return undefined;
    throw error;
} }
export async function listSavedWorkflows(worktree) { try {
    const entries = await readdir(workflowDir(worktree));
    const workflows = [];
    for (const entry of entries.filter((item) => item.endsWith(".json"))) {
        const spec = await loadSpec(worktree, entry.replace(/\.json$/, ""));
        if (spec)
            workflows.push({ name: spec.name, path: entry, updatedAt: Date.now() });
    }
    return workflows.sort((a, b) => a.name.localeCompare(b.name));
}
catch (error) {
    if (error?.code === "ENOENT")
        return [];
    throw error;
} }
export async function saveRun(worktree, run) { await mkdir(runsDir(worktree), { recursive: true }); const filePath = join(runsDir(worktree), `${sanitizeName(run.runId)}.json`); await writeFile(filePath, JSON.stringify(run, null, 2), "utf8"); return filePath; }
export async function loadRun(worktree, runId) { try {
    return JSON.parse(await readFile(join(runsDir(worktree), `${sanitizeName(runId)}.json`), "utf8"));
}
catch (error) {
    if (error?.code === "ENOENT")
        return undefined;
    throw error;
} }
export async function listRuns(worktree) { try {
    const entries = await readdir(runsDir(worktree));
    const runs = [];
    for (const entry of entries.filter((item) => item.endsWith(".json"))) {
        const run = await loadRun(worktree, entry.replace(/\.json$/, ""));
        if (run)
            runs.push(run);
    }
    return runs.sort((a, b) => b.startedAt - a.startedAt);
}
catch (error) {
    if (error?.code === "ENOENT")
        return [];
    throw error;
} }
