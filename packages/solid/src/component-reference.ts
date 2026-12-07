import { inlineSource } from "@docs-sdk-dev/core/sources"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  DocsError,
  inlineCode,
  markdown,
  type Context,
  type EntityInput,
  type Entry,
  type ExampleControl,
  type ExampleControls,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { content, parseContentMarkdown, type Inline } from "@docs-sdk-dev/core/content"
import {
  componentEntities,
  exampleProps,
  extractComponent,
  type PropFact,
} from "@docs-sdk-dev/typescript"

export type { PropFact } from "@docs-sdk-dev/typescript"
type ComponentInput = {
  source: string
  export: string
  example: string
  /** Enable the Site trace for the generated playground. */
  trace?: boolean
  summary: string
  accessibility: string
}
type Ids = { component: string; symbol: string; example: string }
type ComponentData = ComponentInput & {
  code: string
  props: PropFact[]
  revision: string
  ids: Ids
  text: PresetText
  controls?: ExampleControls
}

/**
 * The text this preset writes inside sections, per locale. `{source}`, `{name}`, `{web}` and `{revision}` are filled in
 * as inline code. Section titles are not here: entries name them with section overrides, like any template.
 */
export const englishPresetText = {
  installation: "Copy {source} into a Solid 2 project with {web}.",
  preview: "The {name} example below demonstrates the component's default state and content.",
  source: "{source} exports {name} at revision {revision}.",
  prop: "Prop",
  type: "Type",
  required: "Required",
  default: "Default",
  description: "Description",
  yes: "Yes",
  no: "No",
  deprecated: "Deprecated.",
}
export type PresetText = typeof englishPresetText
const builtInText: Record<string, PresetText> = {
  en: englishPresetText,
  fr: {
    installation: "Copiez {source} dans un projet Solid 2 avec {web}.",
    preview: "L’exemple {name} ci-dessous montre l’état et le contenu par défaut du composant.",
    source: "{source} exporte {name} à la révision {revision}.",
    prop: "Propriété",
    type: "Type",
    required: "Requise",
    default: "Par défaut",
    description: "Description",
    yes: "Oui",
    no: "Non",
    deprecated: "Obsolète.",
  },
}
/** The text for a locale: project overrides, then built-in text for the locale or its language, then English. */
export function presetTextFor(
  locale: string | undefined,
  overrides: Record<string, Partial<PresetText>> = {},
): PresetText {
  for (const [key, values] of Object.entries(overrides))
    for (const name of Object.keys(values))
      if (!Object.hasOwn(englishPresetText, name))
        throw new DocsError(
          "DOCS_TEMPLATE_INVALID_CONFIG",
          `text.${key}.${name} is not text this preset writes.`,
          { field: `text.${key}.${name}` },
        )
  const language = locale?.split("-")[0]
  const base =
    (locale && builtInText[locale]) || (language && builtInText[language]) || englishPresetText
  return { ...base, ...(language ? overrides[language] : {}), ...(locale ? overrides[locale] : {}) }
}
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? inlineCode(values[key]!) : match))

const revision = createHash("sha256")
  .update(readFileSync(new URL(import.meta.url)))
  .digest("hex")
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
function codeFence(code: string) {
  const fence = "`".repeat(
    Math.max(2, ...[...code.matchAll(/`+/g)].map((match) => match[0].length)) + 1,
  )
  return `${fence}tsx\n${code.trim()}\n${fence}`
}
/** Props table projected from extracted facts. The facts, not this text, are the source of truth. */
export const propsTable = (props: readonly PropFact[], text: PresetText = englishPresetText) => {
  // The Default column appears only when some prop declares one, so tables without defaults stay as they were.
  const defaults = props.some((prop) => prop.default !== undefined)
  const head = [
    text.prop,
    text.type,
    text.required,
    ...(defaults ? [text.default] : []),
    text.description,
  ]
  const describe = (prop: PropFact) =>
    prop.deprecated === undefined
      ? prop.description
      : [`**${text.deprecated}**`, prop.deprecated, prop.description].filter(Boolean).join(" ")
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...props.map(
      (prop) =>
        `| ${[
          inlineCode(prop.name),
          inlineCode(quote(prop.type)),
          prop.required ? text.yes : text.no,
          ...(defaults ? [prop.default ? inlineCode(quote(prop.default)) : ""] : []),
          quote(describe(prop)),
        ].join(" | ")} |`,
    ),
  ].join("\n")
}

function propsContent(data: ComponentData) {
  const { props, text } = data
  const defaults = props.some((prop) => prop.default !== undefined)
  const columns = [
    text.prop,
    text.type,
    text.required,
    ...(defaults ? [text.default] : []),
    text.description,
  ]
  const rows: (Inline | Inline[] | string)[][] = []
  for (const prop of props) {
    // Descriptions may contain authored Markdown. Preserve opaque constructs through the existing Markdown path.
    const description = [prop.deprecated, prop.description]
      .filter(Boolean)
      .join(" ")
      .replaceAll("\n", " ")
    const blocks = /[^\p{L}\p{N} .,;:!?()\-]/u.test(description)
      ? parseContentMarkdown(description).content.blocks
      : [content.paragraph(description)]
    if (blocks.length > 1 || (blocks[0] && blocks[0].type !== "paragraph"))
      return markdown(propsTable(props, text), data.source)
    const details: Inline[] = blocks[0]?.type === "paragraph" ? blocks[0].children : []
    const cell: Inline[] =
      prop.deprecated === undefined
        ? details
        : [
            { type: "strong", children: [content.text(text.deprecated)] },
            ...(details.length ? [content.text(" "), ...details] : []),
          ]
    rows.push([
      content.inlineCode(prop.name),
      content.inlineCode(prop.type),
      prop.required ? text.yes : text.no,
      ...(defaults ? [prop.default ? content.inlineCode(prop.default) : ""] : []),
      cell,
    ])
  }
  return { ...content.group([content.table({ columns, rows })]), source: data.source }
}

/**
 * The props a reader can change in the preview: those whose type a control can edit, each starting from the example's
 * value, then the documented default. Only an example that is one element of the component with literal props gets a
 * playground, so the playground opens exactly as the example does.
 */
function playground(
  props: readonly PropFact[],
  example: Record<string, string | number | boolean> | undefined,
  input: Pick<ComponentInput, "source" | "export" | "trace">,
): ExampleControls | undefined {
  if (!example) return undefined
  const literal = (value: string | undefined) => {
    if (value === undefined) return undefined
    if (value === "true" || value === "false") return value === "true"
    if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value)
    const quoted = /^(["'`])(.*)\1$/.exec(value)
    return quoted ? quoted[2] : undefined
  }
  const controls = props.flatMap((prop): ExampleControl[] => {
    const type = prop.type.replace(/\s*\|\s*undefined$/, "").trim()
    const value = example[prop.name] ?? literal(prop.default)
    const base = { name: prop.name, ...(prop.description ? { description: prop.description } : {}) }
    if (type === "boolean")
      return [{ ...base, kind: "boolean", value: typeof value === "boolean" ? value : false }]
    if (type === "number")
      return typeof value === "number" || value === undefined
        ? [{ ...base, kind: "number", ...(value !== undefined ? { value } : {}) }]
        : []
    if (type === "string")
      return [{ ...base, kind: "string", value: typeof value === "string" ? value : "" }]
    const options = type.split("|").map((item) => /^\s*"([^"]*)"\s*$/.exec(item)?.[1])
    if (options.length > 1 && options.every((option) => option !== undefined))
      return [
        {
          ...base,
          kind: "select",
          options: options as string[],
          ...(typeof value === "string" && options.includes(value) ? { value } : {}),
        },
      ]
    // Children that the example gives as text can be edited as text.
    if (prop.name === "children" && typeof value === "string")
      return [{ ...base, kind: "text", value }]
    return []
  })
  // Without a control for a required prop, changing the others could not render the component.
  if (
    props.some(
      (prop) =>
        prop.required &&
        !controls.some((control) => control.name === prop.name) &&
        example[prop.name] === undefined,
    )
  )
    return undefined
  const fixed = Object.fromEntries(
    Object.entries(example).filter(([name]) => !controls.some((control) => control.name === name)),
  )
  return controls.length
    ? {
        source: input.source,
        export: input.export,
        props: controls,
        ...(input.trace && { trace: true }),
        ...(Object.keys(fixed).length ? { fixed } : {}),
      }
    : undefined
}

async function extract(
  scope: string,
  entry: { id: string; dimensions?: Record<string, string> },
  input: ComponentInput,
  read: ReadSource,
  text: PresetText,
): Promise<{ data: ComponentData; entities: EntityInput[] }> {
  const [component, example] = await Promise.all([
    extractComponent(read, input),
    read(input.example),
  ])
  // Component facts do not vary by locale; every other dimension of the entry scopes them.
  const context: Context = Object.fromEntries(
    Object.entries(entry.dimensions ?? {}).filter(([key]) => key !== "locale"),
  )
  const extracted = componentEntities(component, { id: `component:${scope}/${entry.id}`, context })
  const ids: Ids = {
    component: extracted.ids.component,
    symbol: extracted.ids.symbol,
    example: `example:${input.example}`,
  }
  const entities: EntityInput[] = [
    ...extracted.entities,
    {
      id: ids.example,
      type: "example",
      context,
      data: { file: input.example, framework: "solid", component: input.export },
      provenance: [{ source: input.example, revision: example.revision, evidence: "declared" }],
      relations: [{ type: "demonstrates", target: ids.component }],
    },
  ]
  const props = component.props.map(({ range: _range, ...prop }) => prop)
  const controls = playground(props, exampleProps(example.text, input.example, input.export), input)
  return {
    data: {
      ...input,
      code: example.text,
      revision: component.revision,
      props,
      ids,
      text,
      ...(controls ? { controls } : {}),
    },
    entities,
  }
}

const component = defineTemplate<ComponentData>({
  id: "component-reference",
  source: "@docs-sdk-dev/solid/component-reference",
  revision,
  sections: [
    {
      id: "overview",
      required: true,
      build: ({ data, source }) => ({
        ...markdown(data.summary, source),
        derivedFrom: [data.ids.component],
      }),
    },
    {
      id: "installation",
      title: "Installation",
      build: ({ data }) =>
        markdown(fill(data.text.installation, { source: data.source, web: "@solidjs/web" })),
    },
    {
      id: "preview",
      title: "Preview",
      build: ({ data }) => ({
        markdown: data.text.preview.replace("{name}", data.export),
        source: data.example,
        example: {
          id: data.export,
          source: data.example,
          ...(data.controls ? { controls: data.controls } : {}),
        },
        evidence: "extracted",
        derivedFrom: [data.ids.example],
      }),
    },
    {
      id: "usage",
      title: "Usage",
      build: ({ data }) => ({
        ...markdown(
          codeFence(`import { ${data.export} } from "./${data.source.split("/").at(-1)}"`),
          data.source,
        ),
        evidence: "extracted",
        derivedFrom: [data.ids.symbol],
      }),
    },
    {
      id: "examples",
      title: "Examples",
      build: ({ data }) => ({
        ...markdown(codeFence(data.code), data.example),
        evidence: "extracted",
        derivedFrom: [data.ids.example],
      }),
    },
    {
      id: "props",
      title: "Props",
      required: true,
      build: ({ data }) => ({
        ...propsContent(data),
        evidence: "extracted",
        derivedFrom: [data.ids.component],
      }),
    },
    {
      id: "accessibility",
      title: "Accessibility",
      build: ({ data, source }) => ({
        ...markdown(data.accessibility, source),
        derivedFrom: [data.ids.component],
      }),
    },
    {
      id: "source",
      title: "Source",
      build: ({ data }) => ({
        ...markdown(
          fill(data.text.source, {
            source: data.source,
            name: data.export,
            revision: data.revision.slice(0, 12),
          }),
          data.source,
        ),
        evidence: "extracted",
        derivedFrom: [data.ids.symbol],
      }),
    },
  ],
})

export function componentReference(options: {
  id: string
  scope: string
  templateConfig?: string
  /** Where the entries are declared, recorded as their provenance. */
  source?: string
  entries: readonly Entry<ComponentInput>[]
  /** Replacements for the text the preset writes, by locale or language, such as `{ fr: { required: "Obligatoire" } }`. */
  text?: Record<string, Partial<PresetText>>
}) {
  presetTextFor(undefined, options.text)
  return defineCollection({
    id: options.id,
    scope: options.scope,
    templateConfig: options.templateConfig,
    template: component,
    source: options.source,
    from: inlineSource<ComponentData>(async ({ read }) => {
      return Promise.all(
        options.entries.map(async (entry): Promise<Entry<ComponentData>> => {
          if (entry.replace !== undefined) return entry
          const { data, entities } = await extract(
            options.scope,
            entry,
            entry.data,
            read,
            presetTextFor(entry.dimensions?.locale, options.text),
          )
          return { ...entry, data, entities: [...(entry.entities ?? []), ...entities] }
        }),
      )
    }),
  })
}
