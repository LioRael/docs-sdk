import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { defineCollection, defineTemplate, DocsError, inlineCode, markdown, type Context, type EntityInput, type Entry,
  type ReadSource } from "@docs-sdk-dev/core"
import { componentEntities, extractComponent, type PropFact } from "@docs-sdk-dev/typescript"

export type { PropFact } from "@docs-sdk-dev/typescript"
type ComponentInput = {
  source: string; export: string; example: string; summary: string; accessibility: string
}
type Ids = { component: string; symbol: string; example: string }
type ComponentData = ComponentInput & { code: string; props: PropFact[]; revision: string; ids: Ids; text: PresetText }

/**
 * The text this preset writes inside sections, per locale. `{source}`, `{name}`, `{web}` and `{revision}` are filled in
 * as inline code. Section titles are not here: entries name them with section overrides, like any template.
 */
export const englishPresetText = {
  installation: "Copy {source} into a Solid 2 project with {web}.",
  preview: "The {name} example below demonstrates the component's default state and content.",
  source: "{source} exports {name} at revision {revision}.",
  prop: "Prop", type: "Type", required: "Required", default: "Default", description: "Description",
  yes: "Yes", no: "No", deprecated: "Deprecated.",
}
export type PresetText = typeof englishPresetText
const builtInText: Record<string, PresetText> = {
  en: englishPresetText,
  fr: {
    installation: "Copiez {source} dans un projet Solid 2 avec {web}.",
    preview: "L’exemple {name} ci-dessous montre l’état et le contenu par défaut du composant.",
    source: "{source} exporte {name} à la révision {revision}.",
    prop: "Propriété", type: "Type", required: "Requise", default: "Par défaut", description: "Description",
    yes: "Oui", no: "Non", deprecated: "Obsolète.",
  },
}
/** The text for a locale: project overrides, then built-in text for the locale or its language, then English. */
export function presetTextFor(locale: string | undefined, overrides: Record<string, Partial<PresetText>> = {}): PresetText {
  for (const [key, values] of Object.entries(overrides)) for (const name of Object.keys(values))
    if (!Object.hasOwn(englishPresetText, name))
      throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", `text.${key}.${name} is not text this preset writes.`, { field: `text.${key}.${name}` })
  const language = locale?.split("-")[0]
  const base = (locale && builtInText[locale]) || (language && builtInText[language]) || englishPresetText
  return { ...base, ...(language ? overrides[language] : {}), ...(locale ? overrides[locale] : {}) }
}
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (match, key) => key in values ? inlineCode(values[key]!) : match)

const revision = createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex")
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
function codeFence(code: string) {
  const fence = "`".repeat(Math.max(2, ...[...code.matchAll(/`+/g)].map(match => match[0].length)) + 1)
  return `${fence}tsx\n${code.trim()}\n${fence}`
}
/** Props table projected from extracted facts. The facts, not this text, are the source of truth. */
export const propsTable = (props: readonly PropFact[], text: PresetText = englishPresetText) => {
  // The Default column appears only when some prop declares one, so tables without defaults stay as they were.
  const defaults = props.some(prop => prop.default !== undefined)
  const head = [text.prop, text.type, text.required, ...defaults ? [text.default] : [], text.description]
  const describe = (prop: PropFact) => prop.deprecated === undefined ? prop.description
    : [`**${text.deprecated}**`, prop.deprecated, prop.description].filter(Boolean).join(" ")
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...props.map(prop => `| ${[inlineCode(prop.name),
    inlineCode(quote(prop.type)), prop.required ? text.yes : text.no, ...defaults ? [prop.default ? inlineCode(quote(prop.default)) : ""] : [],
    quote(describe(prop))].join(" | ")} |`)].join("\n")
}

async function extract(scope: string, entry: { id: string; dimensions?: Record<string, string> }, input: ComponentInput,
  read: ReadSource, text: PresetText): Promise<{ data: ComponentData; entities: EntityInput[] }> {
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
  return { data: { ...input, code: example.text, revision: component.revision, props, ids, text }, entities }
}

const component = defineTemplate<ComponentData>({
  id: "component-reference", source: "@docs-sdk-dev/solid/component-reference", revision,
  sections: [
    { id: "overview", required: true, build: ({ data, source }) =>
      ({ ...markdown(data.summary, source), derivedFrom: [data.ids.component] }) },
    { id: "installation", title: "Installation", build: ({ data }) =>
      markdown(fill(data.text.installation, { source: data.source, web: "@solidjs/web" })) },
    { id: "preview", title: "Preview", build: ({ data }) => ({
      markdown: data.text.preview.replace("{name}", data.export),
      source: data.example, example: { id: data.export, source: data.example }, derivedFrom: [data.ids.example],
    }) },
    { id: "usage", title: "Usage", build: ({ data }) => ({
      ...markdown(codeFence(`import { ${data.export} } from "./${data.source.split("/").at(-1)}"`), data.source),
      derivedFrom: [data.ids.symbol] }) },
    { id: "examples", title: "Examples", build: ({ data }) =>
      ({ ...markdown(codeFence(data.code), data.example), derivedFrom: [data.ids.example] }) },
    { id: "props", title: "Props", required: true, build: ({ data }) =>
      ({ ...markdown(propsTable(data.props, data.text), data.source), derivedFrom: [data.ids.component] }) },
    { id: "accessibility", title: "Accessibility", build: ({ data, source }) =>
      ({ ...markdown(data.accessibility, source), derivedFrom: [data.ids.component] }) },
    { id: "source", title: "Source", build: ({ data }) => ({
      ...markdown(fill(data.text.source, { source: data.source, name: data.export, revision: data.revision.slice(0, 12) }), data.source),
      derivedFrom: [data.ids.symbol] }) },
  ],
})

export function componentReference(options: {
  id: string; scope: string; templateConfig?: string;
  /** Where the entries are declared, recorded as their provenance. */
  source?: string;
  entries: readonly Entry<ComponentInput>[];
  /** Replacements for the text the preset writes, by locale or language, such as `{ fr: { required: "Obligatoire" } }`. */
  text?: Record<string, Partial<PresetText>>;
}, read: ReadSource) {
  presetTextFor(undefined, options.text)
  return defineCollection({
    id: options.id, scope: options.scope, templateConfig: options.templateConfig, template: component, source: options.source,
    async load() {
      return Promise.all(options.entries.map(async (entry): Promise<Entry<ComponentData>> => {
        if (entry.replace !== undefined) return entry
        const { data, entities } = await extract(options.scope, entry, entry.data, read, presetTextFor(entry.dimensions?.locale, options.text))
        return { ...entry, data, entities: [...entry.entities ?? [], ...entities] }
      }))
    },
  })
}
