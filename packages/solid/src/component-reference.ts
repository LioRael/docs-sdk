import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { defineCollection, defineTemplate, inlineCode, markdown, type Context, type EntityInput, type Entry,
  type ReadSource } from "@docs-sdk-dev/core"
import { componentEntities, extractComponent, type PropFact } from "@docs-sdk-dev/typescript"

export type { PropFact } from "@docs-sdk-dev/typescript"
type ComponentInput = {
  source: string; export: string; example: string; summary: string; accessibility: string
}
type Ids = { component: string; symbol: string; example: string }
type ComponentData = ComponentInput & { code: string; props: PropFact[]; revision: string; ids: Ids }

const revision = createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex")
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
function codeFence(code: string) {
  const fence = "`".repeat(Math.max(2, ...[...code.matchAll(/`+/g)].map(match => match[0].length)) + 1)
  return `${fence}tsx\n${code.trim()}\n${fence}`
}
/** Props table projected from extracted facts. The facts, not this text, are the source of truth. */
export const propsTable = (props: readonly PropFact[]) => {
  // The Default column appears only when some prop declares one, so tables without defaults stay as they were.
  const defaults = props.some(prop => prop.default !== undefined)
  const head = ["Prop", "Type", "Required", ...defaults ? ["Default"] : [], "Description"]
  const describe = (prop: PropFact) => prop.deprecated === undefined ? prop.description
    : ["**Deprecated.**", prop.deprecated, prop.description].filter(Boolean).join(" ")
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...props.map(prop => `| ${[inlineCode(prop.name),
    inlineCode(quote(prop.type)), prop.required ? "Yes" : "No", ...defaults ? [prop.default ? inlineCode(quote(prop.default)) : ""] : [],
    quote(describe(prop))].join(" | ")} |`)].join("\n")
}

async function extract(scope: string, entry: { id: string; dimensions?: Record<string, string> }, input: ComponentInput,
  read: ReadSource): Promise<{ data: ComponentData; entities: EntityInput[] }> {
  const [component, example] = await Promise.all([extractComponent(read, input), read(input.example)])
  // Component facts do not vary by locale; every other dimension of the entry scopes them.
  const context: Context = Object.fromEntries(Object.entries(entry.dimensions ?? {}).filter(([key]) => key !== "locale"))
  const extracted = componentEntities(component, { id: `component:${scope}/${entry.id}`, context })
  const ids: Ids = { component: extracted.ids.component, symbol: extracted.ids.symbol, example: `example:${input.example}` }
  const entities: EntityInput[] = [...extracted.entities,
    { id: ids.example, type: "example", context, data: { file: input.example, framework: "solid", component: input.export },
      provenance: [{ source: input.example, revision: example.revision, evidence: "declared" }],
      relations: [{ type: "demonstrates", target: ids.component }] }]
  const props = component.props.map(({ range: _range, ...prop }) => prop)
  return { data: { ...input, code: example.text, revision: component.revision, props, ids }, entities }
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
