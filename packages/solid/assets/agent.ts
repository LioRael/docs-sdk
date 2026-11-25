import { createAgent } from "@ui-sdk/solid/agent"

// Agents may open example previews and use search; nothing on the site changes data, so no step needs a person.
const allowed = new Set(["collapsible", "dialog", "command"])

export function connect() {
  const agent = createAgent({ allow: ({ component }) => allowed.has(component) })
  Object.defineProperty(window, "docsAgent", { value: agent })
  Object.defineProperty(window, "docsExamples", { value: agent })
  return agent
}
