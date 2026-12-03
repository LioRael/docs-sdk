import { defineConfig } from "@docs-sdk-dev/cli/config"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"

export default defineConfig({
  collections: (read) => [
    componentReference(
      {
        id: "components",
        scope: "components",
        templateConfig: "content/templates/components.json",
        source: "docs.config.ts",
        entries: [
          {
            id: "disclosure",
            title: "Disclosure",
            data: {
              source: "site/disclosure.tsx",
              export: "Disclosure",
              example: "site/disclosure-example.tsx",
              summary: "Reveal supplemental content with a disclosure button.",
              accessibility: "Enter and Space toggle the panel when the button has focus.",
            },
          },
          {
            id: "callout",
            title: "Callout",
            data: {
              source: "site/card.tsx",
              export: "Callout",
              example: "site/examples/callout.tsx",
              summary: "Give a note its own heading and reading space.",
              accessibility: "The heading and message are available without interaction.",
            },
          },
        ],
      },
      read,
    ),
  ],
})
