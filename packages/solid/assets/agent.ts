import { createAgent } from "@ui-sdk/solid/agent"

// Search, chapter navigation, and example previews do not change project data.
const allowed = new Set(["collapsible", "dialog", "command"])

export function connect() {
  const agent = createAgent({ allow: ({ component }) => allowed.has(component) ||
    component === "slider" && document.documentElement.dataset.docsPreset === "scrub" })
  Object.defineProperty(window, "docsAgent", { value: agent })
  Object.defineProperty(window, "docsExamples", { value: agent })
  return agent
}
