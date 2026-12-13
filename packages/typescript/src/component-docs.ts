import {
  DocsError,
  defineExample,
  inlineCode,
  isPackageModuleSpecifier,
  markdown,
  type Fragment,
  type ExamplePreview,
  type Entry,
  type Template,
  type TemplateConfig,
} from "@docs-sdk-dev/core"
import {
  defineCollection,
  defineDocumentView,
  defineTemplate,
  query,
  type DocumentViewDefinition,
} from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import {
  defineSource,
  storybook,
  type SourceContext,
  type SourceInstance,
  type SourceRecord,
} from "@docs-sdk-dev/core/sources"
import { components, type ComponentOptions, type ComponentData } from "./components.js"
import { exampleProps } from "./index.js"
import {
  codeFence,
  componentControls,
  presetTextFor,
  propsContent,
  type PresetText,
} from "./component-presentation.js"

export {
  codeFence,
  componentControls,
  englishPresetText,
  presetTextFor,
  propsContent,
  propsTable,
  type PresetText,
} from "./component-presentation.js"
export type { ComponentOptions, ComponentData, PublicComponent } from "./components.js"

export interface ComponentPage extends ComponentData {
  packageName?: string
  version?: string
  preview?: Fragment & { evidence?: "extracted" }
  code?: string
  stories?: readonly { title: string; href: string }[]
  registry?: string
  text: PresetText
}
type Override = TemplateConfig &
  Pick<Entry<ComponentPage>, "title" | "description" | "slug" | "meta"> & {
    example?: string | false | { ref: string }
  }
export interface ComponentDocsOptions extends ComponentOptions {
  scope?: string
  from?: SourceInstance<ComponentData>
  framework?: "react" | "solid"
  catalog?: false | Partial<DocumentViewDefinition>
  template?: Template<ComponentPage>
  templateConfig?: string
  overrides?: Readonly<Record<string, Partial<Override>>>
  editions?: readonly {
    dimensions: Record<string, string>
    overrides?: Readonly<Record<string, Partial<Override>>>
  }[]
  dimensions?: Record<string, string>
  text?: Record<string, Partial<PresetText>>
  storybook?: { index: string; url: string }
  registry?: string
  preview?: ExamplePreview | ((data: ComponentData) => Fragment | undefined)
}

/** A view over the resulting documents, including authored replacements. */
export function componentCatalog(
  scope = "components",
  options: Partial<DocumentViewDefinition> = {},
) {
  return defineDocumentView({
    id: scope.replaceAll("/", "-") + "-catalog",
    title: { en: "Component catalog", "zh-CN": "组件目录" },
    route: "/" + scope + "/",
    from: query.documents({ scope, recursive: true }),
    groupBy: "group",
    sortBy: "title",
    label: ({ title, description }) => (description ? title + " — " + description : title),
    ...options,
  })
}

/** The same sections can be inherited with extendTemplate or replaced on an individual entry. */
export const componentDocsTemplate = defineTemplate<ComponentPage>({
  id: "component-docs",
  source: "@docs-sdk-dev/typescript/component-docs",
  revision: "1",
  contract: { entityType: "component" },
  sections: [
    { id: "preview", build: ({ data }) => data.preview ?? null },
    {
      id: "installation",
      title: "Installation",
      build: ({ data }) =>
        data.packageName ? markdown("```sh\nnpm install " + data.packageName + "\n```") : null,
    },
    {
      id: "usage",
      title: "Import",
      build: ({ data }) => {
        const path =
          data.specifier ??
          (data.entry && !data.entry.startsWith("node_modules/") ? "./" + data.entry : undefined)
        if (!path) return null
        const name = data.component.name.split(".")[0]!
        const binding =
          name === "default" ? (data.component.declarationName ?? "Component") : "{ " + name + " }"
        return {
          ...markdown(codeFence("import " + binding + " from " + JSON.stringify(path)), data.entry),
          derivedFrom: [data.ids.symbol],
        }
      },
    },
    {
      id: "examples",
      title: "Example source",
      build: ({ data }) =>
        data.code ? markdown(codeFence(data.code), data.preview?.source) : null,
    },
    {
      id: "props",
      title: "Props",
      build: ({ data }) =>
        data.component.props.length
          ? {
              ...propsContent({
                props: data.component.props,
                text: data.text,
                source: data.component.source,
              }),
              evidence: "extracted",
              derivedFrom: [data.ids.component, ...Object.values(data.ids.props)],
            }
          : null,
    },
    {
      id: "stories",
      title: "Storybook",
      build: ({ data }) =>
        data.stories?.length
          ? markdown(
              data.stories
                .map((s) => "- [" + inlineCode(s.title) + "](<" + s.href + ">)")
                .join("\n"),
            )
          : null,
    },
    {
      id: "source",
      title: "Source",
      build: ({ data }) => ({
        ...markdown(
          [
            inlineCode(data.component.source + "#L" + data.component.range.start),
            data.version && inlineCode(data.version),
            data.registry && "Registry · " + inlineCode(data.registry),
          ]
            .filter(Boolean)
            .join(" · "),
          data.component.source,
        ),
        derivedFrom: [data.ids.symbol],
        evidence: "extracted",
      }),
    },
  ],
})

type Manifest = {
  name?: string
  version?: string
  private?: boolean
  exports?: unknown
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  workspaces?: string[] | { packages?: string[] }
}
async function manifest(ctx: SourceContext, path: string): Promise<Manifest> {
  try {
    const value: unknown = JSON.parse((await ctx.read(path)).text)
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Manifest
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
  throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Expected a package manifest.", { source: path })
}

async function discover(ctx: SourceContext, options: ComponentOptions) {
  if (options.entry || options.packageJson) return [options]
  const root = ctx.files.includes("package.json") ? await manifest(ctx, "package.json") : {}
  const patterns = Array.isArray(root.workspaces) ? root.workspaces : root.workspaces?.packages
  const workspaces = new Set(
    (patterns ?? ["packages/*"]).flatMap((pattern) =>
      ctx.glob(pattern.replace(/^\.\//, "").replace(/\/$/, "") + "/package.json"),
    ),
  )
  const inputs: ComponentOptions[] = []
  for (const path of ["package.json", ...workspaces]) {
    const pkg = path === "package.json" ? root : await manifest(ctx, path)
    const base = path.slice(0, -"package.json".length)
    const index = [
      "src/index.ts",
      "src/index.tsx",
      "index.ts",
      "index.tsx",
      "src/index.js",
      "src/index.jsx",
    ]
      .map((name) => base + name)
      .find((name) => ctx.files.includes(name))
    if (pkg.exports && pkg.name) inputs.push({ ...options, packageJson: path })
    else if (index) inputs.push({ ...options, entry: index })
  }
  if (!inputs.length)
    throw new DocsError(
      "DOCS_TYPESCRIPT_ENTRY",
      "No library entry found. Set entry to a public barrel or packageJson to a package with exports.",
    )
  return inputs
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

async function related(ctx: SourceContext, options: ComponentDocsOptions) {
  const stories = new Map<string, { title: string; href: string }[]>()
  if (options.storybook) {
    const source = storybook(options.storybook)
    const base = URL.parse(options.storybook.url)
    if (!base || !["http:", "https:"].includes(base.protocol))
      throw new DocsError("DOCS_STORYBOOK_URL", "Expected an HTTP(S) Storybook URL.")
    const result = await (ctx.readSource?.(source, { scope: ctx.scope }) ?? source.load(ctx))
    for (const { data } of result.records) {
      if (!data?.componentPath) continue
      const path = data.componentPath.replace(/^\.\//, "")
      const links = stories.get(path) ?? []
      const url = new URL(base)
      url.searchParams.set("path", "/" + data.type + "/" + data.id)
      links.push({ title: data.name, href: url.href })
      stories.set(path, links)
    }
  }
  const registry = new Map<string, string>()
  if (options.registry) {
    const invalid = () =>
      new DocsError(
        "DOCS_SOURCE_INVALID",
        "Expected shadcn registry items with names and file paths.",
        { source: options.registry },
      )
    let input: unknown
    try {
      input = JSON.parse((await ctx.read(options.registry)).text)
    } catch (error) {
      if (error instanceof SyntaxError) throw invalid()
      throw error
    }
    if (!object(input) || !Array.isArray(input.items)) throw invalid()
    for (const item of input.items) {
      if (
        !object(item) ||
        !item.name ||
        typeof item.name !== "string" ||
        !Array.isArray(item.files)
      )
        throw invalid()
      for (const file of item.files) {
        if (!object(file) || typeof file.path !== "string") throw invalid()
        const path = file.path.replace(/^\.\//, "")
        if (registry.has(path) && registry.get(path) !== item.name)
          throw new DocsError("DOCS_SOURCE_CONFLICT", "Multiple registry items own " + path, {
            source: options.registry,
          })
        registry.set(path, item.name)
      }
    }
  }
  return { registry, stories }
}

function pages(options: ComponentDocsOptions) {
  return defineSource<ComponentPage>({
    sourceId: "component-docs",
    async load(ctx) {
      const inputs = options.from ? [] : await discover(ctx, options)
      const sources = options.from
        ? [options.from]
        : inputs.map((input) =>
            components(inputs.length > 1 ? { ...input, allowMissing: true } : input),
          )
      const { registry, stories } = await related(ctx, options)
      const selected =
        !options.from && sources.length > 1 && options.select ? new Set(options.select) : undefined
      const files = new Set(ctx.files)
      const owners = ctx.files
        .filter((file) => file === "package.json" || file.endsWith("/package.json"))
        .sort((a, b) => b.length - a.length)
      const records: SourceRecord<ComponentPage>[] = []
      const manifests = new Map<string, Manifest>()
      const seen = new Map<string, string>()
      for (const source of sources) {
        const result = await (ctx.readSource?.(source, { scope: ctx.scope }) ?? source.load(ctx))
        for (const record of result.records) {
          if (!record.data) {
            records.push({ ...record, data: undefined })
            continue
          }
          const { component, entry, ids } = record.data
          const { name, source: path } = component
          if (selected) selected.delete(name)
          for (const edition of options.editions ?? [{ dimensions: {} }]) {
            const dimensions = {
              ...record.dimensions,
              ...options.dimensions,
              ...edition.dimensions,
            }
            const key = JSON.stringify([record.id, Object.entries(dimensions).sort()])
            if (seen.has(key))
              throw new DocsError(
                "DOCS_SOURCE_CONFLICT",
                "Duplicate component " +
                  record.id +
                  " in " +
                  seen.get(key) +
                  " and " +
                  path +
                  ". Set map to assign stable IDs or use separate scopes.",
                { source: path },
              )
            seen.set(key, path)
            const owner = owners.find((file) =>
              (entry ?? path).startsWith(file.slice(0, -"package.json".length)),
            )
            if (owner && !manifests.has(owner)) manifests.set(owner, await manifest(ctx, owner))
            const pkg = (owner && manifests.get(owner)) || {}
            const dependencies = { ...pkg.dependencies, ...pkg.peerDependencies }
            const framework =
              options.framework ??
              (dependencies.react && !dependencies["solid-js"] ? "react" : "solid")
            const override = { ...options.overrides?.[name], ...edition.overrides?.[name] }
            const { example, ...rest } = override
            const summary = override.description ?? record.description
            const data: ComponentPage = {
              ...record.data,
              text: presetTextFor(dimensions.locale, options.text),
              registry: registry.get(path),
              stories: stories.get(path),
              ...(pkg.name &&
                !pkg.private &&
                isPackageModuleSpecifier(pkg.name) &&
                record.data.specifier && { packageName: pkg.name }),
              ...(typeof pkg.version === "string" && { version: pkg.version }),
            }
            const entities = [...(record.entities ?? [])]
            const provenance = [...(record.provenance ?? [])]
            for (const additional of [
              owner,
              data.registry && options.registry,
              data.stories && options.storybook?.index,
            ]) {
              if (additional)
                provenance.push({
                  source: additional,
                  revision: (await ctx.stat(additional))?.revision,
                })
            }
            const exampleId = ctx.scope + "/" + record.id
            const target = "example:" + exampleId
            if (typeof example === "object") {
              data.preview = { markdown: "", exampleRef: example.ref, derivedFrom: [target] }
              entities.push({
                id: target,
                type: "example",
                data: { ref: example.ref, component: name },
                provenance: [
                  {
                    source: component.source,
                    revision: component.revision,
                    symbol: name,
                    evidence: "declared",
                  },
                ],
                relations: [{ type: "demonstrates", target: ids.component }],
              })
            } else if (example !== false) {
              if (typeof options.preview === "function") data.preview = options.preview(record.data)
              const folder = path.slice(0, path.lastIndexOf("/") + 1)
              const stem = path.replace(/\.[^.]+$/, "")
              const file =
                example ??
                [
                  stem + ".example.tsx",
                  stem + "-example.tsx",
                  folder + name + ".example.tsx",
                  "examples/" + record.id + ".tsx",
                ].find((file) => files.has(file))
              if (!data.preview && file) {
                const input = await ctx.read(file)
                const controls = componentControls(
                  component.props,
                  exampleProps(input.text, file, name),
                  { source: entry ?? path, export: name },
                )
                data.code = input.text
                data.preview = {
                  ...defineExample({
                    id: exampleId,
                    source: file,
                    execution: { framework },
                    markdown: summary || inlineCode(name) + " · " + inlineCode(file),
                    files: [file],
                    preview: {
                      tools: true,
                      ...(data.specifier && controls && { importFrom: data.specifier }),
                      ...(typeof options.preview === "object" && options.preview),
                    },
                    controls,
                  }),
                  evidence: "extracted",
                  derivedFrom: [target],
                }
                entities.push({
                  id: target,
                  type: "example",
                  context: dimensions,
                  data: { file, framework, component: name },
                  provenance: [{ source: file, revision: input.revision, evidence: "declared" }],
                  relations: [{ type: "demonstrates", target: ids.component }],
                })
              }
            }
            records.push({
              ...record,
              ...rest,
              dimensions,
              data,
              entities: entities.map((entity) => ({
                ...entity,
                context: { ...dimensions, ...entity.context },
              })),
              provenance,
            })
          }
        }
      }
      if (selected?.size)
        throw new DocsError(
          "DOCS_TYPESCRIPT_ENTRY",
          "Missing selected value exports: " + [...selected].join(", "),
        )
      return { records }
    },
  })
}

/** Discover a component library and publish references and a catalog without writing page files. */
export function componentDocs(options: ComponentDocsOptions = {}) {
  const scope = options.scope ?? "components"
  return defineExtension({
    id: "presets/component-docs/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        template: options.template ?? componentDocsTemplate,
        templateConfig: options.templateConfig,
        from: pages(options),
      }),
    ],
    views:
      options.catalog === false
        ? []
        : [
            componentCatalog(scope, {
              id: scope + "/index",
              scope,
              from: query.documents({ scope, collection: scope }),
              ...options.catalog,
            }),
          ],
  })
}
