import type { ReadSource } from "@docs-sdk-dev/core"
import { registerCollection } from "@docs-sdk-dev/cli"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"

export function collections(read: ReadSource) {
  return {
    components: registerCollection(componentReference({
      id: "components",
      scope: "components",
      templateConfig: "content/templates/components.json",
      source: "content/project.ts",
      entries: [
        { id: "disclosure", title: "Disclosure", data: {
          source: "site/disclosure.tsx", export: "Disclosure", example: "site/disclosure-example.tsx",
          summary: "Reveal supplemental content with a native disclosure control.",
          accessibility: "Enter and Space toggle the summary when it has focus.",
        } },
        { id: "callout", title: "Callout", data: {
          source: "site/card.tsx", export: "Callout", example: "site/examples/callout.tsx",
          summary: "Give a note its own heading and reading space.",
          accessibility: "The heading and message are available without interaction.",
        } },
      ],
    }, read)),
  }
}

export const pages = [
  { scope: "guide", id: "getting-started", title: "Getting started", file: "content/guides/getting-started.md" },
]
