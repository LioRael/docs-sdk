import { inlineSource } from "@docs-sdk-dev/core/sources"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  inlineCode,
  markdown,
  type Context,
  type EntityInput,
  type Entry,
  type ExampleControls,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import {
  codeFence,
  propsContent,
  componentControls,
  presetTextFor,
  type PresetText,
} from "@docs-sdk-dev/typescript/component-docs"
export {
  englishPresetText,
  presetTextFor,
  propsTable,
  type PresetText,
} from "@docs-sdk-dev/typescript/component-docs"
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

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? inlineCode(values[key]!) : match))

const revision = createHash("sha256")
  .update(readFileSync(new URL(import.meta.url)))
  .digest("hex")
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
  const controls = componentControls(
    props,
    exampleProps(example.text, input.example, input.export),
    input,
  )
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
