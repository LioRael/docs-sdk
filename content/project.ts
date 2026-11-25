import ts from "typescript"
import { DocsError, defineCollection, defineTemplate, markdown, type Entry, type ReadSource } from "@docs-sdk/core"

import { registerCollection } from "../src/project.ts"

type ComponentInput = {
  source: string; export: string; example: string; summary: string; accessibility: string
}
type ComponentData = ComponentInput & { code: string; properties: string; revision: string }
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
function codeFence(code: string) {
  const fence = "`".repeat(Math.max(2, ...[...code.matchAll(/`+/g)].map(match => match[0].length)) + 1)
  return `${fence}tsx\n${code.trim()}\n${fence}`
}

async function extract(input: ComponentInput, read: ReadSource): Promise<ComponentData> {
  const [component, example] = await Promise.all([read(input.source), read(input.example)])
  const file = ts.createSourceFile(input.source, component.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const fn = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === input.export
    && node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) as ts.FunctionDeclaration | undefined
  const type = fn?.parameters[0]?.type?.getText(file)
  const props = file.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === type) as ts.InterfaceDeclaration | undefined
  if (!props) throw new DocsError("DOCS_COMPONENT_PROPS", "Expected an exported component with a local props interface.", { source: input.source })
  const rows = props.members.filter(ts.isPropertySignature).map(property => {
    const doc = ts.getJSDocCommentsAndTags(property).find(ts.isJSDoc)?.comment
    return `| \`${property.name.getText(file)}\` | \`${quote(property.type?.getText(file) ?? "unknown")}\` | ${property.questionToken ? "No" : "Yes"} | ${quote(typeof doc === "string" ? doc : "")} |`
  })
  return { ...input, code: example.text, revision: component.revision,
    properties: ["| Prop | Type | Required | Description |", "| --- | --- | --- | --- |", ...rows].join("\n") }
}

const component = defineTemplate<ComponentData>({
  id: "component-reference", source: "content/project.ts",
  sections: [
    { id: "overview", required: true, build: ({ data }) => markdown(data.summary) },
    { id: "installation", title: "Installation", build: ({ data }) =>
      markdown(`Copy \`${data.source}\` into a Solid 2 project with \`@solidjs/web\`.`) },
    { id: "preview", title: "Preview", build: ({ data }) => ({
      markdown: `The ${data.export} example below demonstrates the component's default state and content.`,
      source: data.example, example: { id: data.export, source: data.example },
    }) },
    { id: "usage", title: "Usage", build: ({ data }) =>
      markdown(codeFence(`import { ${data.export} } from "./${data.source.split("/").at(-1)}"`), data.source) },
    { id: "examples", title: "Examples", build: ({ data }) => markdown(codeFence(data.code), data.example) },
    { id: "props", title: "Props", required: true, build: ({ data }) => markdown(data.properties, data.source) },
    { id: "accessibility", title: "Accessibility", build: ({ data }) => markdown(data.accessibility) },
    { id: "source", title: "Source", build: ({ data }) =>
      markdown(`\`${data.source}\` exports \`${data.export}\` at revision \`${data.revision.slice(0, 12)}\`.`, data.source) },
  ],
})

export function componentReference(options: {
  id: string; scope: string; templateConfig?: string;
  entries: readonly Entry<ComponentInput>[];
}, read: ReadSource) {
  return defineCollection({
    id: options.id, scope: options.scope, templateConfig: options.templateConfig, template: component,
    async load() {
      return Promise.all(options.entries.map(async (entry): Promise<Entry<ComponentData>> =>
        entry.replace !== undefined ? entry : { ...entry, data: await extract(entry.data, read) }))
    },
  })
}

const disclosure = {
  source: "site/disclosure.tsx", export: "Disclosure", example: "site/disclosure-example.tsx",
  summary: "Reveal supplemental content with a native disclosure control.",
  accessibility: "The browser exposes the expanded state of the summary. Enter and Space toggle it while it has focus.",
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
    id: "components", scope: "components", templateConfig: "content/templates/components.json",
    entries: [
      { id: "disclosure", title: "Disclosure", dimensions: { version: "v1", locale: "en" }, data: disclosure },
      { id: "disclosure", title: "Disclosure (français)", dimensions: { version: "v1", locale: "fr" },
        data: { ...disclosure, summary: "Afficher du contenu complémentaire avec un contrôle de divulgation natif.",
          accessibility: "Les touches Entrée et Espace ouvrent ou ferment le panneau lorsque le résumé a le focus." },
        sections: { props: { title: "Propriétés", before: { file: "content/notes/disclosure-fr.md" },
          after: { file: "content/notes/disclosure-after.md" } } } },
      { id: "callout", title: "Callout", order: ["overview", "usage", "props", "examples"],
        sections: { source: { omit: false } },
        data: { source: "site/card.tsx", export: "Callout", example: "site/callout-example.tsx",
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
  return { components: registerCollection(components), releases: registerCollection(releases) }
}

export const pages = [
  { scope: "guide", id: "getting-started", title: "Getting started", file: "content/guides/getting-started.md" },
  { scope: "guide", id: "authoring", title: "Authoring", file: "content/guides/authoring.mdx" },
]
