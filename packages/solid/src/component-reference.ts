import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import ts from "typescript"
import { DocsError, defineCollection, defineTemplate, markdown, type Context, type EntityInput, type Entry,
  type Provenance, type ReadSource } from "@docs-sdk-dev/core"

type ComponentInput = {
  source: string; export: string; example: string; summary: string; accessibility: string
}
export interface PropFact { name: string; type: string; required: boolean; description: string }
type Ids = { component: string; symbol: string; example: string }
type ComponentData = ComponentInput & { code: string; props: PropFact[]; revision: string; ids: Ids }

const revision = createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex")
const extractor = { name: "@docs-sdk-dev/solid/component-reference", version: revision.slice(0, 12) }
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
function codeFence(code: string) {
  const fence = "`".repeat(Math.max(2, ...[...code.matchAll(/`+/g)].map(match => match[0].length)) + 1)
  return `${fence}tsx\n${code.trim()}\n${fence}`
}
/** Props table projected from extracted facts. The facts, not this text, are the source of truth. */
export const propsTable = (props: readonly PropFact[]) => ["| Prop | Type | Required | Description |", "| --- | --- | --- | --- |",
  ...props.map(prop => `| \`${prop.name}\` | \`${quote(prop.type)}\` | ${prop.required ? "Yes" : "No"} | ${quote(prop.description)} |`)].join("\n")

async function extract(scope: string, entry: { id: string; dimensions?: Record<string, string> }, input: ComponentInput,
  read: ReadSource): Promise<{ data: ComponentData; entities: EntityInput[] }> {
  const [component, example] = await Promise.all([read(input.source), read(input.example)])
  const file = ts.createSourceFile(input.source, component.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const fn = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === input.export
    && node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) as ts.FunctionDeclaration | undefined
  const type = fn?.parameters[0]?.type?.getText(file)
  const props = file.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === type) as ts.InterfaceDeclaration | undefined
  if (!fn || !props) throw new DocsError("DOCS_COMPONENT_PROPS", "Expected an exported component with a local props interface.", { source: input.source })
  const lines = (node: ts.Node) => ({ start: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
    end: file.getLineAndCharacterOfPosition(node.getEnd()).line + 1 })
  const at = (node: ts.Node, symbol: string): Provenance =>
    ({ source: input.source, revision: component.revision, symbol, range: lines(node), extractor, evidence: "extracted" })

  // Component facts do not vary by locale; every other dimension of the entry scopes them.
  const context: Context = Object.fromEntries(Object.entries(entry.dimensions ?? {}).filter(([key]) => key !== "locale"))
  const ids: Ids = { component: `component:${scope}/${entry.id}`, symbol: `symbol:${input.source}#${input.export}`,
    example: `example:${input.example}` }
  const members = props.members.filter(ts.isPropertySignature)
  const facts = members.map(property => {
    const doc = ts.getJSDocCommentsAndTags(property).find(ts.isJSDoc)?.comment
    return { name: property.name.getText(file), type: property.type?.getText(file) ?? "unknown",
      required: !property.questionToken, description: typeof doc === "string" ? doc : "" }
  })
  const propId = (name: string) => `prop:${scope}/${entry.id}#${name}`
  const entities: EntityInput[] = [
    { id: ids.symbol, type: "symbol", context, data: { name: input.export, kind: "function", file: input.source, propsType: type },
      provenance: [at(fn, input.export)] },
    { id: ids.component, type: "component", context, data: { name: input.export, source: input.source },
      provenance: [at(fn, input.export)],
      relations: [{ type: "derivedFrom", target: ids.symbol, evidence: "extracted" },
        ...facts.map((prop, order) => ({ type: "contains" as const, target: propId(prop.name), evidence: "extracted" as const, order }))] },
    ...facts.map((prop, index): EntityInput => ({ id: propId(prop.name), type: "prop", context, data: prop,
      provenance: [at(members[index]!, `${type}.${prop.name}`)],
      relations: [{ type: "derivedFrom", target: ids.symbol, evidence: "extracted" }] })),
    { id: ids.example, type: "example", context, data: { file: input.example, framework: "solid", component: input.export },
      provenance: [{ source: input.example, revision: example.revision, evidence: "declared" }],
      relations: [{ type: "demonstrates", target: ids.component }] },
  ]
  return { data: { ...input, code: example.text, revision: component.revision, props: facts, ids }, entities }
}

const component = defineTemplate<ComponentData>({
  id: "component-reference", source: "@docs-sdk-dev/solid/component-reference", revision,
  sections: [
    { id: "overview", required: true, build: ({ data, source }) =>
      ({ ...markdown(data.summary, source), derivedFrom: [data.ids.component] }) },
    { id: "installation", title: "Installation", build: ({ data }) =>
      markdown(`Copy \`${data.source}\` into a Solid 2 project with \`@solidjs/web\`.`) },
    { id: "preview", title: "Preview", build: ({ data }) => ({
      markdown: `The ${data.export} example below demonstrates the component's default state and content.`,
      source: data.example, example: { id: data.export, source: data.example }, derivedFrom: [data.ids.example],
    }) },
    { id: "usage", title: "Usage", build: ({ data }) => ({
      ...markdown(codeFence(`import { ${data.export} } from "./${data.source.split("/").at(-1)}"`), data.source),
      derivedFrom: [data.ids.symbol] }) },
    { id: "examples", title: "Examples", build: ({ data }) =>
      ({ ...markdown(codeFence(data.code), data.example), derivedFrom: [data.ids.example] }) },
    { id: "props", title: "Props", required: true, build: ({ data }) =>
      ({ ...markdown(propsTable(data.props), data.source), derivedFrom: [data.ids.component] }) },
    { id: "accessibility", title: "Accessibility", build: ({ data, source }) =>
      ({ ...markdown(data.accessibility, source), derivedFrom: [data.ids.component] }) },
    { id: "source", title: "Source", build: ({ data }) => ({
      ...markdown(`\`${data.source}\` exports \`${data.export}\` at revision \`${data.revision.slice(0, 12)}\`.`, data.source),
      derivedFrom: [data.ids.symbol] }) },
  ],
})

export function componentReference(options: {
  id: string; scope: string; templateConfig?: string;
  /** Where the entries are declared, recorded as their provenance. */
  source?: string;
  entries: readonly Entry<ComponentInput>[];
}, read: ReadSource) {
  return defineCollection({
    id: options.id, scope: options.scope, templateConfig: options.templateConfig, template: component, source: options.source,
    async load() {
      return Promise.all(options.entries.map(async (entry): Promise<Entry<ComponentData>> => {
        if (entry.replace !== undefined) return entry
        const { data, entities } = await extract(options.scope, entry, entry.data, read)
        return { ...entry, data, entities: [...entry.entities ?? [], ...entities] }
      }))
    },
  })
}
