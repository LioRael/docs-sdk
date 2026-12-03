import test from "node:test"
import assert from "node:assert/strict"
import { llmsFullText, llmsText } from "@docs-sdk-dev/core"

test("llms-full.txt holds every page's Markdown in order, each after its URL and edition", () => {
  const text = llmsFullText(
    [
      { route: "/guide/start/", dimensions: {}, markdown: "# Start\n\nInstall it.\n" },
      {
        route: "/cli/version/v2/locale/fr/install/",
        dimensions: { version: "v2", locale: "fr" },
        markdown: "# Installer\n",
      },
    ],
    "Acme",
  )
  assert.equal(
    text,
    [
      "# Acme",
      "",
      "> Every page of Acme in Markdown, in navigation order. Each page follows a --- line and its URL.",
      "",
      "---",
      "",
      "URL: /guide/start/",
      "",
      "# Start\n\nInstall it.",
      "",
      "---",
      "",
      "URL: /cli/version/v2/locale/fr/install/ (fr · v2)",
      "",
      "# Installer",
      "",
    ].join("\n"),
  )
})

test("llms.txt links the full text when the site publishes one", () => {
  const manifest = {
    documents: [
      {
        identity: { scope: "guide", id: "start", dimensions: {} },
        title: "Start",
        markdown: "content/guide/start/index.md",
      },
    ],
  }
  assert.match(
    llmsText(manifest as never, "Acme", undefined, "/llms-full.txt"),
    /^# Acme\n\n> Every page in one file: \[llms-full\.txt\]\(\/llms-full\.txt\)\n\n## Guide$/m,
  )
  assert.doesNotMatch(llmsText(manifest as never, "Acme"), /llms-full/)
})
