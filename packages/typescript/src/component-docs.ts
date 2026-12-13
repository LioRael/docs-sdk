import {
  DocsError,
  all,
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
import { content } from "@docs-sdk-dev/core/content"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import {
  defineSource,
  type SourceContext,
  type SourceInstance,
  type SourceRecord,
} from "@docs-sdk-dev/core/sources"
import { components, type ComponentOptions, type ComponentData } from "./components.js"
import { related, type RegistryItem, type ComponentStory } from "./component-links.js"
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

const frameworks = ["react", "solid", "vue", "svelte"] as const
type Framework = (typeof frameworks)[number]
export interface ComponentPage extends ComponentData {
  framework?: Framework
  registryItem?: RegistryItem
  packageName?: string
  version?: string
  preview?: Fragment & { evidence?: "extracted" }
  code?: string
  stories?: readonly ComponentStory[]
  registry?: string
  text: PresetText
}
type Override = TemplateConfig &
  Pick<Entry<ComponentPage>, "title" | "description" | "slug" | "meta"> & {
    example?: string | false | { ref: string }
  }
type Implementation = ComponentOptions & {
  overrides?: Readonly<Record<string, Partial<Override>>>
}
type FrameworkEditions = {
  /** An existing edition dimension with one value per implementation. */
  dimension: string
  /** Omit the entries to infer related workspace packages from their names and dependencies. */
  react?: Implementation
  solid?: Implementation
  vue?: Implementation
  svelte?: Implementation
}
export interface ComponentDocsOptions extends ComponentOptions {
  scope?: string
  from?: SourceInstance<ComponentData>
  framework?: Framework | FrameworkEditions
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
  storybook?: { index: string; url: string; examples?: Readonly<Record<string, string>> }
  registry?:
    | string
    | {
        index: string
        /** HTTPS directory containing the published item JSON files. */
        url: string
      }
  preview?: ExamplePreview | ((data: ComponentPage) => Fragment | undefined)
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
  revision: "3",
  contract: { entityType: "component" },
  sections: [
    { id: "preview", build: ({ data }) => data.preview ?? null },
    {
      id: "installation",
      title: "Installation",
      build: ({ data }) => {
        const commands = [
          data.packageName && "npm install " + data.packageName,
          data.registryItem?.install,
        ].filter(Boolean)
        return commands.length
          ? markdown(commands.map((command) => "```sh\n" + command + "\n```").join("\n\n"))
          : null
      },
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
        data.code
          ? markdown(
              codeFence(
                data.code,
                data.framework === "svelte" || data.framework === "vue" ? data.framework : "tsx",
              ),
              data.preview?.source,
            )
          : null,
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
    ...(["events", "slots"] as const).map((id) => ({
      id,
      title: id === "events" ? "Events" : "Slots",
      build: ({ data }: { data: ComponentPage }) => {
        const props = data.component[id]
        if (!props?.length) return null
        return {
          ...content.group([
            content.table({
              columns: [id === "events" ? "Event" : "Slot", data.text.type, data.text.description],
              rows: props.map((member) => [
                content.inlineCode(member.name),
                content.inlineCode(member.type),
                member.description,
              ]),
            }),
          ]),
          source: data.component.source,
          evidence: "extracted" as const,
          derivedFrom: [data.ids.component],
        }
      },
    })),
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
      id: "registry",
      title: "Registry",
      build: ({ data: { registryItem: item } }) => {
        if (!item) return null
        const list = (title: string, values: readonly string[]) =>
          values.length
            ? "- " + title + " · " + values.map((value) => inlineCode(value)).join(", ")
            : undefined
        return markdown(
          [
            list("Files", item.files),
            list("Dependencies", item.dependencies),
            list("Registry dependencies", item.registryDependencies),
          ]
            .filter(Boolean)
            .join("\n"),
        )
      },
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

function inferredFramework(pkg: Manifest): Framework | undefined {
  const deps = { ...pkg.dependencies, ...pkg.peerDependencies }
  const matches = frameworks.filter((name) => deps[name === "solid" ? "solid-js" : name])
  return matches.length === 1 ? matches[0] : undefined
}

/** Keep presentation callbacks and template overrides out of the TypeScript extraction cache key. */
function extraction(options: ComponentOptions): ComponentOptions {
  const keys: (keyof ComponentOptions)[] = [
    "entry",
    "packageJson",
    "exclude",
    "tsconfig",
    "select",
    "allowMissing",
    "props",
    "onUncertain",
    "id",
    "filter",
    "classify",
    "map",
  ]
  return Object.fromEntries(
    keys.filter((key) => options[key] !== undefined).map((key) => [key, options[key]]),
  )
}

async function implementations(
  ctx: SourceContext,
  options: ComponentDocsOptions,
  axis?: FrameworkEditions,
) {
  const declared = frameworks.filter((name) => axis?.[name])
  if (axis && declared.length) {
    if (options.from || options.entry || options.packageJson)
      throw new DocsError(
        "DOCS_TYPESCRIPT_ENTRY",
        "Choose either a shared source or framework-specific entries.",
      )
    return declared.map((framework) => {
      const implementation = axis[framework]!
      if (!implementation.entry && !implementation.packageJson)
        throw new DocsError(
          "DOCS_TYPESCRIPT_ENTRY",
          "Set entry or packageJson for " + framework + ".",
        )
      return {
        framework,
        implementation,
        source: components(
          extraction({
            ...options,
            ...implementation,
            allowMissing:
              implementation.allowMissing ?? (!implementation.select && declared.length > 1),
          }),
        ),
      }
    })
  }
  const framework = typeof options.framework === "string" ? options.framework : undefined
  if (options.from) return [{ source: options.from, framework, implementation: undefined }]
  const inputs = await discover(ctx, extraction(options))
  return inputs.map((input) => ({
    source: components(inputs.length > 1 ? { ...input, allowMissing: true } : input),
    framework,
    implementation: undefined,
  }))
}

/** Infer pairs only for matching public exports from sibling packages such as @lib/react and @lib/solid. */
function family(pkg: Manifest, framework: Framework, data: ComponentData) {
  if (!pkg.name) return
  const normalized = pkg.name.replace(
    new RegExp("(^|[/_-])" + framework + "(?=$|[-_])"),
    "$1{framework}",
  )
  if (normalized === pkg.name) return
  return JSON.stringify([
    normalized,
    data.specifier?.slice(pkg.name.length),
    data.component.name === "default" ? data.component.declarationName : data.component.name,
  ])
}

function pages(options: ComponentDocsOptions) {
  return defineSource<ComponentPage>({
    sourceId: "component-docs",
    async load(ctx) {
      const axis = typeof options.framework === "object" ? options.framework : undefined
      const sources = await implementations(ctx, options, axis)
      const { registry, registryPath, stories } = await related(ctx, options)
      const families = new Map<string, { key?: string; source: string }>()
      const selected =
        !options.from && sources.length > 1 && options.select && !options.allowMissing
          ? new Set(options.select)
          : undefined
      const files = new Set(ctx.files)
      const owners = ctx.files
        .filter((file) => file === "package.json" || file.endsWith("/package.json"))
        .sort((a, b) => b.length - a.length)
      const records: SourceRecord<ComponentPage>[] = []
      const manifests = new Map<string, Manifest>()
      const seen = new Map<string, string>()
      for (const { source, framework: declared, implementation } of sources) {
        const result = await (ctx.readSource?.(source, { scope: ctx.scope }) ?? source.load(ctx))
        // A co-located file identifies one component only if its source is unambiguous.
        const declarations = new Map<string, number>()
        for (const { data } of result.records) {
          if (data)
            declarations.set(
              data.component.source,
              (declarations.get(data.component.source) ?? 0) + 1,
            )
        }
        for (const record of result.records) {
          if (!record.data) {
            records.push({ ...record, data: undefined })
            continue
          }
          const { component, entry, ids } = record.data
          const { name, source: path } = component
          const single = declarations.get(path) === 1
          if (selected) selected.delete(name)
          const owner = owners.find((file) =>
            (entry ?? path).startsWith(file.slice(0, -"package.json".length)),
          )
          if (owner && !manifests.has(owner)) manifests.set(owner, await manifest(ctx, owner))
          const pkg = (owner && manifests.get(owner)) || {}
          const framework = declared ?? component.framework ?? inferredFramework(pkg)
          if (declared && component.framework && declared !== component.framework)
            throw new DocsError(
              "DOCS_SOURCE_CONFLICT",
              name +
                " uses the " +
                component.framework +
                " component contract in a " +
                declared +
                " entry. Check framework entries.",
              { source: path },
            )
          if (axis) {
            if (!axis.dimension.trim() || !framework)
              throw new DocsError(
                "DOCS_TYPESCRIPT_ENTRY",
                "Cannot determine framework for " +
                  path +
                  ". Set framework.dimension and declare each implementation entry explicitly.",
                { source: path },
              )
            if (!implementation) {
              const key = family(pkg, framework, record.data)
              const previous = families.get(record.id)
              if (previous && (!key || previous.key !== key))
                throw new DocsError(
                  "DOCS_SOURCE_CONFLICT",
                  "Cannot pair " +
                    record.id +
                    " from " +
                    previous.source +
                    " and " +
                    path +
                    ". Set explicit framework entries to confirm the pair or use map to separate them.",
                  { source: path },
                )
              families.set(record.id, { key, source: path })
            }
          }
          for (const edition of options.editions ?? [{ dimensions: {} }]) {
            const dimensions = {
              ...record.dimensions,
              ...options.dimensions,
              ...edition.dimensions,
            }
            if (axis && framework) {
              if (dimensions[axis.dimension] && dimensions[axis.dimension] !== framework)
                throw new DocsError(
                  "DOCS_SOURCE_CONFLICT",
                  "Conflicting " +
                    axis.dimension +
                    " edition for " +
                    path +
                    ". Remove the duplicate dimension assignment.",
                  { source: path },
                )
              dimensions[axis.dimension] = framework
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
            const layers = [
              options.overrides?.[name],
              implementation?.overrides?.[name],
              edition.overrides?.[name],
            ]
            const override = { ...layers[0], ...layers[1], ...layers[2] }
            const sections: NonNullable<TemplateConfig["sections"]> = {}
            for (const layer of layers)
              for (const [key, value] of Object.entries(layer?.sections ?? {}))
                sections[key] = { ...sections[key], ...value }
            if (Object.keys(sections).length) override.sections = sections
            const linked = single
              ? (stories.get(path)?.flatMap((story) => (story.example ? [story.example] : [])) ??
                [])
              : []
            if (override.example === undefined && new Set(linked).size > 1)
              throw new DocsError(
                "DOCS_SOURCE_CONFLICT",
                "Several linked Storybook examples for " + name + ". Choose one in overrides.",
                { source: path },
              )
            const { example = linked[0] ? { ref: linked[0] } : undefined, ...rest } = override
            const summary = override.description ?? record.description
            const data: ComponentPage = {
              ...record.data,
              text: presetTextFor(dimensions.locale, options.text),
              framework,
              registry: registry.get(path)?.name,
              registryItem: registry.get(path),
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
              data.registry && registryPath,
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
              if (typeof options.preview === "function") data.preview = options.preview(data)
              const folder = path.slice(0, path.lastIndexOf("/") + 1)
              const stem = path.replace(/(?:\.(?:svelte|vue))?(?:\.d)?\.[^.]+$/, "")
              const extension =
                framework === "vue" || framework === "svelte" ? "." + framework : ".tsx"
              const file =
                example ??
                [
                  folder + name + ".example" + extension,
                  ...(single ? [stem + ".example" + extension, stem + "-example" + extension] : []),
                  ...(framework ? ["examples/" + record.id + "." + framework + extension] : []),
                  ...(!axis ? ["examples/" + record.id + extension] : []),
                ].find((file) => files.has(file))
              if (!data.preview && file) {
                const input = await ctx.read(file)
                const controls =
                  framework === "vue" ||
                  framework === "svelte" ||
                  (entry && /\.d\.[cm]?ts$/.test(entry))
                    ? undefined
                    : componentControls(component.props, exampleProps(input.text, file, name), {
                        source: entry ?? path,
                        export: name,
                      })
                data.code = input.text
                data.preview = {
                  ...defineExample({
                    id: exampleId,
                    source: file,
                    execution: { framework: framework ?? "solid" },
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
                  data: { file, framework: framework ?? "solid", component: name },
                  provenance: [{ source: file, revision: input.revision, evidence: "declared" }],
                  relations: [{ type: "demonstrates", target: ids.component }],
                })
              }
            }
            // Keep directory navigation from falling back to an unrelated runtime for sparse editions.
            const match = axis && framework ? { [axis.dimension]: framework } : undefined
            records.push({
              ...record,
              ...rest,
              ...(match && { when: record.when ? all(record.when, match) : match }),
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
    version: "3",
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
