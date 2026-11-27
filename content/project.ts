import { defineCollection, defineTemplate, markdown, type ReadSource } from "@docs-sdk-dev/core"
import { registerCollection } from "@docs-sdk-dev/cli"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"
import { apiReference } from "@docs-sdk-dev/openapi"
import { cliCommands, cliReference } from "./cli-reference.ts"

const disclosure = {
  source: "site/disclosure.tsx", export: "Disclosure", example: "site/disclosure-example.tsx",
  summary: "Reveal supplemental content with a native disclosure control.",
  accessibility: "Keyboard users open and close it with Enter or Space while the summary has focus. The browser exposes the expanded state of the summary.",
}
const releaseTemplate = defineTemplate<{ summary: string; changes: string }>({
  id: "release-note", source: "content/project.ts",
  sections: [
    { id: "summary", title: "Summary", required: true, build: ({ data }) => markdown(data.summary) },
    { id: "changes", title: "Changes", required: true, build: ({ data }) => markdown(data.changes) },
  ],
})
export function collections(read: ReadSource) {
  const components = componentReference({
    id: "components", scope: "components", templateConfig: "content/templates/components.json", source: "content/project.ts",
    entries: [
      { id: "disclosure", title: "Disclosure", dimensions: { version: "v1", locale: "en" }, data: disclosure },
      { id: "disclosure", title: "Disclosure (français)", dimensions: { version: "v1", locale: "fr" },
        // Made from this revision of the English edition's authored text; `docs check` warns when that text changes.
        translation: { from: { locale: "en" }, revision: "71b13f94e25551faaaa52f25ddb8a8fea7beba040541732cdc4a0646735ed4be" },
        data: { ...disclosure, summary: "Afficher du contenu complémentaire avec un contrôle de divulgation natif.",
          accessibility: "Les touches Entrée et Espace ouvrent ou ferment le panneau lorsque le résumé a le focus." },
        // Section titles come from the shared template in English; an edition names them in its own language.
        sections: { preview: { title: "Aperçu" }, usage: { title: "Utilisation" }, examples: { title: "Exemples" },
          accessibility: { title: "Accessibilité" },
          props: { title: "Propriétés", before: { file: "content/notes/disclosure-fr.md" },
          after: { file: "content/notes/disclosure-after.md" } } } },
      { id: "callout", title: "Callout", order: ["overview", "usage", "props", "examples"],
        sections: { source: { omit: false } },
        data: { source: "site/card.tsx", export: "Callout", example: "site/examples/callout.tsx",
          summary: "Give an instruction or prerequisite its own heading and reading space.",
          accessibility: "The heading and message remain in reading order without requiring interaction." } },
      { id: "embedded-help", title: "Embedded help", replace: { file: "content/notes/embedded-help.md" } },
    ],
  }, read)
  const releases = defineCollection({
    id: "releases", scope: "releases", template: releaseTemplate,
    load: () => [{ id: "0.0.1", title: "Docs SDK 0.0.1", data: {
      summary: "Initial local release of the template workflow.",
      changes: "- Generate Solid HTML, Markdown and a manifest from shared sections.\n- Read an exact edition and section from the published artifacts.\n- Inspect, plan and apply a shared section reorder.",
    } }],
  })
  const api = apiReference({ id: "api", scope: "reference", spec: "content/api/components.openapi.json" }, read)
  return { "cli-commands": registerCollection(cliCommands), cli: registerCollection(cliReference(read)), components: registerCollection(components),
    releases: registerCollection(releases), api: registerCollection(api, { revision: "1", inputs: ["content/api/components.openapi.json"] }) }
}


// URLs that moved. Each gets a static redirect page; `docs impact` lists old URLs that would otherwise break.
export const redirects = [
  { from: "/guide/start/", to: "/guide/getting-started/" },
]

// The site's name (page titles, header, llms.txt) and deployed URL (sitemap.xml and canonical links).
// The sample collections show what the presets generate; they do not document Docs SDK itself, so their sections say so.
export const site = { url: "https://docs-sdk.dev", title: "Docs SDK", editUrl: "https://github.com/LioRael/docs-sdk/edit/main/{path}", navigation: { titles: { cli: "CLI", components: { en: "Sample components", fr: "Composants d’exemple" }, reference: "Sample API", releases: "Sample releases" } } }

// Documentation contracts: this reference project treats an undocumented prop as a build error.
export const contracts = {
  "prop-has-description": { severity: "error" },
} as const
