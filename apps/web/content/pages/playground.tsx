import { Playground } from "./_parts/playground"

export const meta = {
  title: "Playground",
  description:
    "Edit Markdown, JSON or a shared template and inspect the preview, portable Markdown and semantic graph.",
  dimensions: { locale: "en" },
  scope: "site",
  id: "playground",
  route: "/playground/",
}
export const layout = false
export const interactive = true
export const projection = {
  markdown: [
    "Open the [interactive playground](/playground/) in a browser. Choose Markdown, JSON or Template, then edit the source. The template generates two guides.",
    "Switch between Solid and React, or choose a local package.json to infer your framework and package manager. Only the selected preferences enter shared links.",
    "Preview shows the rendered text. Agent shows the compiled Markdown. Semantic lists document IDs and relations. A shared link includes the active draft. Download the starter for a local site.",
    "[Create a site](/get-started/installation/) · [Compose templates](/sdk/composition/)",
  ].join("\n\n"),
}

export default function Index() {
  return <Playground language="en" />
}
