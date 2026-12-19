import { packageInstallCommands } from "./package-install.js"
import {
  DocsError,
  conditionReferences,
  canonicalJson,
  type Condition,
  contextKey,
  resolveContext,
  isPublicationPath,
  isSoftwarePackageName,
} from "@docs-sdk-dev/reader"
import { isLiteralProjection, type LiteralBlock } from "./content-schema.js"
import { projectTargets } from "./content.js"
import type {
  Fragment,
  ExampleControl,
  ExamplePreview,
  ExampleControls,
  ExampleVariant,
  ExampleVerification,
} from "./model.js"

export const islandPreloadPolicies = [
  "auto",
  "eager",
  "near-viewport",
  "idle",
  "intent",
  "none",
] as const
export type IslandPreload = (typeof islandPreloadPolicies)[number]

export interface FileSource {
  kind: "file"
  path: string
}
export interface ModuleSource {
  kind: "module"
  path: string
  export: string
}
export interface PackageModuleSource {
  kind: "package-module"
  specifier: string
  export: string
}
export interface PackageSource {
  kind: "package"
  package: string
  version: string
  export: string
}
export type SourceReference = FileSource | ModuleSource | PackageSource

function localPath(value: string) {
  const path = value.replace(/^\.\//, "")
  if (!isPublicationPath(path) || /[?#]/.test(path))
    throw new DocsError("DOCS_SOURCE_REFERENCE", "Expected a project-relative source path.", {
      source: value,
    })
  return path
}
export function isPackageModuleSpecifier(specifier: string): boolean {
  const parts = specifier.split("/")
  const name = parts.splice(0, specifier.startsWith("@") ? 2 : 1).join("/")
  return (
    isSoftwarePackageName(name) && parts.every((part) => /^[a-z0-9_-][a-z0-9._-]*$/i.test(part))
  )
}
function exportName(name: string) {
  if (!name?.trim()) throw new DocsError("DOCS_SOURCE_REFERENCE", "Expected an exported name.")
  return name
}

export const source = {
  file(path: string): FileSource {
    return { kind: "file", path: localPath(path) }
  },
  module(path: string, options: { export: string }): ModuleSource {
    return { kind: "module", path: localPath(path), export: exportName(options.export) }
  },
  packageModule(specifier: string, options: { export?: string } = {}): PackageModuleSource {
    if (!isPackageModuleSpecifier(specifier))
      throw new DocsError(
        "DOCS_SOURCE_REFERENCE",
        "Expected an installed package or public module subpath.",
        { source: specifier },
      )
    return { kind: "package-module", specifier, export: exportName(options.export ?? "default") }
  },
  package(name: string, options: { version: string; export: string }): PackageSource {
    if (!isSoftwarePackageName(name) || !options.version?.trim())
      throw new DocsError(
        "DOCS_SOURCE_REFERENCE",
        "Expected an installed package name and version.",
      )
    return {
      kind: "package",
      package: name,
      version: options.version,
      export: exportName(options.export),
    }
  },
}

/** A loader key identifies the executable, independently of the example's document-local display identity. */
export function exampleModuleKey(example: NonNullable<Fragment["example"]>) {
  return (
    "example:" +
    JSON.stringify([
      example.framework ?? "solid",
      example.source,
      example.export ?? "default",
      ...(example.controls && example.framework
        ? [example.controls.source, example.controls.export]
        : []),
    ])
  )
}

function verification(
  value: ExampleVerification | undefined,
  id: string,
): ExampleVerification | undefined {
  if (value === undefined) return
  const invalid = () =>
    new DocsError(
      "DOCS_EXAMPLE_INVALID",
      "Expected a verification object with boolean types, build or render fields.",
      { source: id, field: "verify" },
    )
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid()
  const prototype = Object.getPrototypeOf(value) as object | null
  if (prototype !== null && prototype !== Object.prototype) throw invalid()
  const result: { types?: boolean; build?: boolean; render?: boolean } = {}
  for (const key of Reflect.ownKeys(value)) {
    if (key !== "types" && key !== "build" && key !== "render") throw invalid()
    const property = Object.getOwnPropertyDescriptor(value, key)!
    if (!property.enumerable || typeof property.value !== "boolean") throw invalid()
    result[key] = property.value
  }
  return result
}

export interface ExampleProjectionInput {
  readonly id: string
  readonly context: Readonly<Record<string, string>>
  readonly props: Readonly<Record<string, string | number | boolean>>
}

export type ExampleProjection =
  | {
      semantic:
        readonly LiteralBlock[] | ((input: ExampleProjectionInput) => readonly LiteralBlock[])
      markdown?: never
    }
  | { markdown: string | ((input: ExampleProjectionInput) => string); semantic?: never }

interface ExampleFallbackDefinition {
  projection?: ExampleProjection
  /** Compatibility shorthand for projection.markdown. */
  markdown?: string
}

interface ExampleFallback {
  markdown: string
  fallbackBlocks?: readonly LiteralBlock[]
}
const originalFallback = Symbol("example group fallback")

function resolveFallback(
  definition: ExampleFallbackDefinition,
  input: ExampleProjectionInput,
): ExampleFallback {
  const { projection, markdown } = definition
  if (projection === undefined) {
    if (typeof markdown !== "string" || !markdown.trim())
      throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected a portable example projection.", {
        source: input.id,
        field: "projection",
      })
    return { markdown }
  }
  try {
    if (
      markdown !== undefined ||
      !projection ||
      typeof projection !== "object" ||
      (projection.semantic !== undefined) === (projection.markdown !== undefined)
    )
      throw new Error("Choose one of projection.semantic, projection.markdown or legacy markdown.")
    if (projection.semantic !== undefined) {
      const blocks =
        typeof projection.semantic === "function" ? projection.semantic(input) : projection.semantic
      if (!isLiteralProjection(blocks))
        throw new Error("Expected nonempty portable content blocks.")
      const text = projectTargets({ schemaVersion: 1, blocks }, ["markdown"], { source: input.id })
        .outputs.markdown
      if (!text.trim()) throw new Error("Expected readable fallback content.")
      return { markdown: text, fallbackBlocks: blocks }
    }
    const text =
      typeof projection.markdown === "function" ? projection.markdown(input) : projection.markdown
    if (typeof text !== "string" || !text.trim())
      throw new Error("Expected nonempty Markdown text.")
    return { markdown: text }
  } catch (error) {
    throw new DocsError(
      "DOCS_EXAMPLE_INVALID",
      "Invalid projection for " +
        input.id +
        ": " +
        (error instanceof Error ? error.message : String(error)),
      { source: input.id, field: "projection" },
    )
  }
}

/** A versioned example remains ordinary template content with a portable first paint. */
export interface ExampleDefinition extends ExampleFallbackDefinition {
  preview?: ExamplePreview
  preload?: IslandPreload
  verify?: ExampleVerification
  id: string
  source: string | ModuleSource
  /** Project-relative files readers can inspect alongside the running example. */
  files?: readonly string[]
  propsSchema?: import("./schema.js").PortableSchema<unknown, unknown>
  initialProps?: Record<string, string | number | boolean>
  execution?: {
    framework: "solid" | "react" | "vue" | "svelte"
    /** Skip the automatic Site preview for a browser-only module. */
    serverPreview?: false
  }
  /**
   * Installation shown beside the sources. Omit `packages` to let the producer infer them from the
   * package imports of the example's files.
   */
  setup?: { environment: string; packages?: readonly string[] }
  controls?: ExampleControls
  context?: Record<string, string>
  when?: Condition
}
export type DefinedExample = Fragment &
  ExampleFallback & {
    [originalFallback]?: ExampleFallback & { source?: string }
    example: NonNullable<Fragment["example"]>
  }
export interface ExampleVariantDefinition extends Omit<
  ExampleDefinition,
  "id" | "context" | "markdown" | "when"
> {
  when: Record<string, string>
  markdown?: string
}
export interface ExampleGroupDefinition extends ExampleFallbackDefinition {
  preview?: ExamplePreview
  preload?: IslandPreload
  id: string
  verify?: ExampleVerification
  when?: Condition
  variants: readonly ExampleVariantDefinition[]
}
export function defineExample(
  definition: ExampleDefinition | ExampleGroupDefinition,
): DefinedExample {
  if (!definition.id?.trim())
    throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected an example identity.")
  const { id, preload, when } = definition
  conditionReferences(
    when,
    (message) => {
      throw new DocsError("DOCS_EXAMPLE_INVALID", message, { source: id, field: "when" })
    },
    () => {},
  )
  if (preload !== undefined && !islandPreloadPolicies.includes(preload))
    throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected a supported island preload policy.", {
      source: id,
      field: "preload",
    })
  const { preview } = definition
  if (preview !== undefined) {
    const invalid = (field: string): never => {
      throw new DocsError("DOCS_EXAMPLE_INVALID", "Invalid preview option " + field + ".", {
        source: id,
        field: "preview." + field,
      })
    }
    if (!preview || typeof preview !== "object" || Array.isArray(preview)) invalid("options")
    for (const [key, value] of Object.entries(preview)) {
      if (value === undefined) continue
      switch (key) {
        case "layout":
          if (!["tabs", "preview", "code", "split", "stack"].includes(value)) invalid(key)
          break
        case "theme":
          if (value !== "inherit") invalid(key)
          break
        case "tools":
        case "isolated":
          if (typeof value !== "boolean") invalid(key)
          break
        case "group":
        case "importFrom":
        case "localDimension":
          if (typeof value !== "string" || !value.trim()) invalid(key)
          break
        case "tokens":
          if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value) ||
            Object.entries(value).some(
              ([token, css]) =>
                !["background", "foreground", "inset", "minHeight"].includes(token) ||
                typeof css !== "string" ||
                /[;{}]|url\s*\(/i.test(css),
            )
          )
            invalid(key)
          break
        default:
          invalid(key)
      }
    }
  }
  if ("variants" in definition) {
    const fallback = resolveFallback(definition, { id, context: {}, props: {} })
    const variants = definition.variants.map(({ when: context, ...variant }) => {
      const inherited =
        variant.markdown === undefined && variant.projection === undefined
          ? { markdown: definition.markdown, projection: definition.projection }
          : {}
      return defineExample({
        ...variant,
        ...inherited,
        preview: preview ? { ...preview, ...variant.preview } : variant.preview,
        preload: variant.preload ?? preload,
        id,
        context,
      })
    })
    return groupExamples(id, fallback, variants, definition.verify, when)
  }
  const { context } = definition
  const fallback = resolveFallback(definition, {
    id,
    context: context ?? {},
    props: definition.initialProps ?? {},
  })
  const verify = verification(definition.verify, id)
  const module =
    typeof definition.source === "string"
      ? source.module(definition.source, { export: "default" })
      : definition.source
  const setup = definition.setup
  if (
    setup !== undefined &&
    (!setup ||
      typeof setup.environment !== "string" ||
      !setup.environment.trim() ||
      (setup.packages !== undefined &&
        (!Array.isArray(setup.packages) ||
          !setup.packages.length ||
          !setup.packages.every(
            (name) => typeof name === "string" && isSoftwarePackageName(name),
          ))))
  ) {
    throw new DocsError(
      "DOCS_EXAMPLE_INVALID",
      "Declare an environment and unpinned registry packages.",
      {
        source: module.path,
        field: "setup",
      },
    )
  }
  // An empty list asks the producer to infer the packages from the example's imports.
  const packages = setup && [...new Set(setup.packages ?? [])]
  const framework = definition.execution?.framework
  const files = definition.files?.map(localPath)
  let controls = definition.controls
  if (definition.propsSchema) {
    const properties = definition.propsSchema.jsonSchema.properties
    if (!properties)
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "A playground props schema must describe an object.",
        { source: module.path },
      )
    const edits = new Map(controls?.props.map((control) => [control.name, control]))
    const props: ExampleControl[] = []
    for (const [name, schema] of Object.entries(properties)) {
      const override = edits.get(name)
      edits.delete(name)
      const options = schema.enum?.every((item) => typeof item === "string")
        ? (schema.enum as readonly string[])
        : undefined
      const kind = options?.length ? "select" : schema.type === "integer" ? "number" : schema.type
      if (override) props.push(override)
      else if (kind === "string" || kind === "boolean" || kind === "number" || kind === "select")
        props.push({
          name,
          kind,
          ...(options && { options }),
          ...(schema.description && { description: schema.description }),
          ...(definition.initialProps &&
            Object.hasOwn(definition.initialProps, name) && {
              value: definition.initialProps[name],
            }),
        })
    }
    if (edits.size)
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "Unknown playground control " + [...edits.keys()][0],
        { source: module.path },
      )
    if (props.length) controls = { source: module.path, export: module.export, ...controls, props }
  }
  return {
    ...fallback,
    source: module.path,
    example: {
      id,
      ...(preview && { preview }),
      ...(preload && { preload }),
      ...(verify && { verify }),
      ...(setup &&
        packages && {
          setup: {
            environment: setup.environment.trim(),
            packages,
            installCommands: packageInstallCommands(packages),
          },
        }),
      ...(framework && framework !== "solid" && { framework }),
      ...(definition.execution?.serverPreview === false && { serverPreview: false }),
      source: module.path,
      export: module.export,
      ...(files?.length
        ? { files: [...new Set(files)] }
        : preview && preview.layout !== "preview"
          ? { files: [module.path] }
          : {}),
      ...(context && { context }),
      ...(when && { when }),
      ...(controls && { controls }),
    },
  }
}

export function groupExamples(
  id: string,
  fallback: string | ExampleFallback,
  assets: readonly DefinedExample[],
  verify?: ExampleVerification,
  condition?: Condition,
): DefinedExample {
  const group =
    typeof fallback === "string"
      ? { markdown: fallback }
      : {
          markdown: fallback.markdown,
          ...(fallback.fallbackBlocks && { fallbackBlocks: fallback.fallbackBlocks }),
        }
  if (!id.trim() || !group.markdown.trim() || !assets.length)
    throw new DocsError(
      "DOCS_EXAMPLE_INVALID",
      "Expected a named example with variants and a portable fallback.",
    )
  const when = condition ?? assets[0]?.example.when
  if (
    condition === undefined &&
    assets.some(
      ({ example }) => canonicalJson(example.when ?? null) !== canonicalJson(when ?? null),
    )
  )
    throw new DocsError(
      "DOCS_EXAMPLE_AMBIGUOUS",
      "Conflicting reading conditions for " + id + ".",
      { source: id, field: "when" },
    )
  const defaults = verification(verify, id)
  const variants = assets
    .flatMap((asset) => {
      const inherited = verification(asset.example.verify, id)
      const members = asset.example.variants ?? [
        {
          ...asset.example,
          markdown: asset.markdown,
          ...(asset.fallbackBlocks && { fallbackBlocks: asset.fallbackBlocks }),
          context: asset.example.context ?? {},
        },
      ]
      return members.map((member) => {
        const own = verification(member.verify, id)
        return defaults || inherited || own
          ? { ...member, verify: { ...defaults, ...inherited, ...own } }
          : member
      })
    })
    .sort((a, b) => contextKey(a.context).localeCompare(contextKey(b.context)))
  const contexts = new Set<string>()
  for (const variant of variants) {
    const key = contextKey(variant.context)
    if (contexts.has(key))
      throw new DocsError("DOCS_EXAMPLE_INVALID", "Duplicate example variant " + id + " " + key, {
        source: variant.source,
      })
    contexts.add(key)
  }
  return {
    ...group,
    example: {
      id,
      source: variants[0]!.source,
      variants,
      ...(when && { when }),
      ...(defaults && { verify: defaults }),
    },
  }
}

export function projectExample(
  asset: DefinedExample,
  context: Record<string, string>,
): DefinedExample {
  if (!asset.example.variants) return asset
  const effective = { ...context, ...asset.example.contextScope?.values }
  const selected = resolveContext(asset.example.variants, effective)
  const projected = { ...asset, example: { ...asset.example, projectionContext: effective } }
  if (selected.status === "ambiguous")
    throw new DocsError(
      "DOCS_EXAMPLE_AMBIGUOUS",
      "Ambiguous example " +
        asset.example.id +
        ": " +
        selected.candidates.map(contextKey).join(", "),
    )
  const group = asset[originalFallback] ?? {
    markdown: asset.markdown,
    fallbackBlocks: asset.fallbackBlocks,
    source: asset.source,
  }
  const fallback = selected.status === "exact" ? selected.value : group
  return {
    ...projected,
    [originalFallback]: group,
    source: selected.status === "exact" ? selected.value.source : group.source,
    markdown: fallback.markdown,
    fallbackBlocks: fallback.fallbackBlocks,
  }
}

export function webExampleVariants(variants?: readonly ExampleVariant[]) {
  return variants?.map(({ verify: _verify, fallbackBlocks: _blocks, setup, ...variant }) => ({
    ...variant,
    ...(setup?.packages.length && { setup }),
    ...(variant.framework && { island: exampleModuleKey(variant) }),
  }))
}

export function contentScope(values: unknown, locked?: unknown): import("./model.js").ContentScope {
  if (
    !values ||
    typeof values !== "object" ||
    Array.isArray(values) ||
    Object.entries(values).some(([k, v]) => !k || typeof v !== "string") ||
    (locked !== undefined &&
      (!Array.isArray(locked) || locked.some((key) => typeof key !== "string")))
  )
    throw new DocsError(
      "DOCS_CONTEXT_SCOPE",
      "A placement scope needs string-valued context and optional locked key names.",
    )
  return {
    values: { ...values } as Record<string, string>,
    ...(locked !== undefined && { locked: [...(locked as string[])] }),
  }
}
export function mergeContentScope(
  parent: import("./model.js").ContentScope | undefined,
  local: import("./model.js").ContentScope,
) {
  for (const id of parent?.locked ?? [])
    if (Object.hasOwn(local.values, id) && local.values[id] !== parent?.values[id])
      throw new DocsError("DOCS_CONTEXT_READ_ONLY", "Cannot override locked context key " + id, {
        field: id,
      })
  return {
    values: { ...parent?.values, ...local.values },
    locked: [...new Set([...(parent?.locked ?? []), ...(local.locked ?? [])])],
  }
}
