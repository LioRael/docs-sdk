import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import ts from "typescript"
import { DocsError, defineCollection, defineTemplate, markdown, type Entry, type ReadSource } from "@docs-sdk-dev/core"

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
  id: "component-reference", source: "@docs-sdk-dev/solid/component-reference",
  revision: createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex"),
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
