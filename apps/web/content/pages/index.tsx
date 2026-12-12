import { Landing } from "./_parts/landing"

export const meta = {
  title: "Docs SDK",
  description:
    "Write docs once. Reuse content with templates and adapt it to the reader’s framework or product.",
  dimensions: { locale: "en" },
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = {
  markdown: [
    "Write once. Adapt to context.",
    "[Read the Quick Start](/get-started/quick-start/) or explore [Docs Site](/site/development/), [Docs Framework](/framework/overview/), and [Docs SDK](/sdk/overview/).",
    "[Docs SDK Documentation API](/developers/) · [Docs SDK CLI](/reference/cli/) · [Docs SDK MCP server](/mcp/) · [GitHub maintainer](https://github.com/LioRael)",
    "[Open the published Quick Start Markdown](/content/get-started/quick-start/index.md).",
  ].join("\n\n"),
}

export default function Index() {
  return <Landing language="en" />
}
