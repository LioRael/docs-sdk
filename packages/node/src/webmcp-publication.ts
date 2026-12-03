import type { DeliveryAdapter } from "./publication-targets.js"

/** A separate experimental tool page. The ordinary documentation pages do not reference its scripts. */
export function webMcp(): DeliveryAdapter {
  return {
    id: "webmcp",
    version: "1",
    requires: ["markdown"],
    async deliver() {
      return {
        "index.html": `<!doctype html><html lang="en"><meta charset="utf-8"><title>Documentation tools</title>
<h1>Documentation tools</h1><p id="status">Read the published documentation below.</p>
<a href="../../llms.txt">Documentation index</a> · <a href="../../llms-full.txt">Full Markdown</a>
<script type="module" src="./start.js"></script></html>`,
        "start.js": `const context = document.modelContext
if (typeof context?.registerTool === "function") {
  const ready = import("./tools.js").then(module => module.register(context))
  context.waitForToolsUntil?.(ready)
  ready.then(() => { document.querySelector("#status").textContent = "Documentation tools are available." })
    .catch(() => { document.querySelector("#status").textContent = "Browser tools are unavailable. Use the documentation links below." })
}
`,
        "tools.js": `const root = new URL("../../", import.meta.url)
async function load(path) {
  const url = new URL(path, root)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) throw new Error("Invalid publication path.")
  const response = await fetch(url, { redirect: "error" })
  if (!response.ok) throw new Error("Cannot read the published documentation.")
  return response
}
export async function register(context) {
  await context.registerTool({
    name: "read_documentation", description: "List published document keys, or read Markdown for one exact key.",
    inputSchema: { type: "object", properties: { key: { type: "string" } }, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    async execute({ key }) {
      const { documents } = await (await load("manifest.json")).json()
      if (key === undefined) return JSON.stringify(documents.map(({ key, title }) => ({ key, title })))
      const entry = documents.find(document => document.key === key)
      if (!entry) throw new Error("Unknown published document key.")
      return (await load(entry.markdown)).text()
    }
  })
}
`,
      }
    },
  }
}
