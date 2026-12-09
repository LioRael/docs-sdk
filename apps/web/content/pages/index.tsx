import { Landing } from "./_parts/landing"

export const meta = {
  title: "Docs SDK",
  description:
    "Write in Markdown. Publish a documentation site, embed guides in an app, or distribute portable documentation.",
  dimensions: { locale: "en" },
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = {
  markdown: [
    "Write in Markdown. Publish anywhere.",
    "[Read the Quick Start](/get-started/quick-start/) or explore [Docs Site](/site/development/), [Docs Framework](/framework/overview/), and [Docs SDK](/sdk/overview/).",
    "[Open the published Quick Start Markdown](/content/get-started/quick-start/index.md).",
  ].join("\n\n"),
}

export default function Index() {
  return <Landing language="en" />
}
