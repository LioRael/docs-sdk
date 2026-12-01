import { createAgent } from "@ui-sdk/solid/agent"
import { pageContext } from "./package-manager.ts"
import { readClientLabels } from "./labels.ts"

// Agents may open example previews and use search; nothing on the site changes data, so no step needs a person.
const allowed = new Set(["collapsible", "dialog", "command"])

export function connect() {
  const agent = createAgent({ allow: ({ component, label, action }) => allowed.has(component)
    || (component === "tabs" && action === "setValue")
    || (component === "select" && action === "setValue" && label === readClientLabels().searchLanguage) })
  const context = () => ({
    url: location.href,
    dimensions: pageContext(),
    buildRevision: document.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content,
    markdown: document.querySelector<HTMLElement>("[data-docs-markdown]")?.dataset.docsMarkdown,
  })
  Object.defineProperty(window, "docsAgent", { value: Object.assign(agent, { context }) })
  Object.defineProperty(window, "docsExamples", { value: agent })
  return agent
}
