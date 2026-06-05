import type { Plugin } from "@opencode-ai/plugin"
import { injectCommands } from "./commands.js"
import { createWorkflowListTool, createWorkflowRunSavedTool, createWorkflowRunTool, createWorkflowShowTool } from "./tools.js"

const plugin = (async (ctx) => {
  const opts = { client: ctx.client }
  return {
    config: async (config) => {
      injectCommands(config)
    },
    tool: {
      workflow_run: createWorkflowRunTool(opts),
      workflow_list: createWorkflowListTool(opts),
      workflow_show: createWorkflowShowTool(opts),
      workflow_run_saved: createWorkflowRunSavedTool(opts),
    },
  }
}) satisfies Plugin

export default plugin
