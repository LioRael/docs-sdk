import {
  defineCollection,
  defineTemplate,
  markdown,
  value,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"
import { apiReference } from "@docs-sdk-dev/openapi"
import { cliCommands, cliReference } from "./cli-reference.ts"

const disclosure = {
  source: "site/disclosure.tsx",
  export: "Disclosure",
  example: "site/disclosure-example.tsx",
  summary: "Reveal supplemental content with a disclosure button.",
  accessibility:
    "Keyboard users open and close it with Enter or Space while the button has focus. The button exposes its expanded state.",
}
const releaseTemplate = defineTemplate<{ summary: string; changes: string }>({
  id: "release-note",
  source: "content/reference-collections.ts",
  sections: [
    {
      id: "summary",
      title: "Summary",
      required: true,
      build: ({ data }) => markdown(data.summary),
    },
    {
      id: "changes",
      title: "Changes",
      required: true,
      build: ({ data }) => markdown(data.changes),
    },
  ],
})
const hosts = defineCollection({
  id: "reader-hosts",
  scope: "guide",
  load: () => [{ id: "reader-host", title: "Choose a Reader host", data: {} }],
  template: defineTemplate({
    id: "reader-host",
    source: "content/reference-collections.ts",
    sections: [
      {
        id: "overview",
        build: () =>
          markdown(
            "Reader verifies the files of a published revision. Choose the runtime that will supply those files.",
          ),
      },
      {
        id: "runtime",
        title: "Read a publication",
        build: () =>
          content.tabs({
            bind: value.bind(value.context("runtime")),
            items: ({ context }) =>
              context.options("runtime").map((runtime) => ({
                value: runtime,
                label: runtime === "node" ? "Node" : "Browser",
                content: content.paragraph(
                  runtime === "node"
                    ? "Use the Node adapter to open an installed package's documentation. Resolve the package from the directory of the consuming application."
                    : "Use an HTTP byte reader with openDocs. Supply the publication's inventory digest to verify the files as Reader opens them.",
                ),
              })),
          }),
      },
    ],
  }),
})

export function referenceCollections(read: ReadSource) {
  const components = componentReference(
    {
      id: "components",
      scope: "components",
      templateConfig: "content/templates/components.json",
      source: "content/reference-collections.ts",
      entries: [
        {
          id: "disclosure",
          title: "Disclosure",
          dimensions: { version: "v1", locale: "en" },
          data: disclosure,
        },
        {
          id: "disclosure",
          title: "Disclosure (français)",
          dimensions: { version: "v1", locale: "fr" },
          // Made from this revision of the English edition's authored text; `docs check` warns when that text changes.
          translation: {
            from: { locale: "en" },
            revision: "0b435c9d9090c5a6ffde8836009c3e401471d24243bad01ad408341593865b60",
          },
          data: {
            ...disclosure,
            summary: "Afficher du contenu complémentaire avec un bouton de divulgation.",
            accessibility:
              "Les touches Entrée et Espace ouvrent ou ferment le panneau lorsque le bouton a le focus. Le bouton indique son état déplié ou replié.",
          },
          // Section titles come from the shared template in English; an edition names them in its own language.
          sections: {
            preview: { title: "Aperçu" },
            usage: { title: "Utilisation" },
            examples: { title: "Exemples" },
            accessibility: { title: "Accessibilité" },
            props: {
              title: "Propriétés",
              before: { file: "content/_notes/disclosure-fr.md" },
              after: { file: "content/_notes/disclosure-after.md" },
            },
          },
        },
        {
          id: "callout",
          title: "Callout",
          order: ["overview", "usage", "props", "examples"],
          sections: { source: { omit: false } },
          data: {
            source: "site/card.tsx",
            export: "Callout",
            example: "site/examples/callout.tsx",
            summary: "Give an instruction or prerequisite its own heading and reading space.",
            accessibility:
              "The heading and message remain in reading order without requiring interaction.",
          },
        },
        {
          id: "embedded-help",
          title: "Embedded help",
          replace: { file: "content/_notes/embedded-help.md" },
        },
      ],
    },
    read,
  )
  const releases = defineCollection({
    id: "releases",
    scope: "releases",
    template: releaseTemplate,
    load: () => [
      {
        id: "0.0.1",
        title: "Docs SDK 0.0.1",
        data: {
          summary:
            "Release 0.0.1 changed how shared documentation sections are edited and published. It introduced the local template workflow and commands to inspect, plan, and apply edits.",
          changes:
            "- Generate Solid HTML, Markdown and a manifest from shared sections.\n- Read an exact edition and section from the published artifacts.\n- Inspect, plan and apply a shared section reorder.",
        },
      },
    ],
  })
  const api = apiReference(
    { id: "api", scope: "reference", spec: "content/api/components.openapi.json" },
    read,
  )
  return {
    commands: cliCommands,
    cli: cliReference(read),
    components,
    releases,
    hosts,
    api: {
      ...api,
      template: { ...api.template, contract: { entityType: "api" } },
      cache: { revision: "2", inputs: ["content/api/components.openapi.json"] },
    },
  }
}
