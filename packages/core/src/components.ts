import { canonicalJson } from "@docs-sdk-dev/reader"
import {
  conventionExampleFile,
  groupExamples,
  islandPreloadPolicies,
  isPackageModuleSpecifier,
  type DefinedExample,
  type IslandPreload,
} from "./source-reference.js"
import type { LiteralBlock } from "./content-schema.js"
import { validateData, type DataSchema, type OutputOf } from "./extension-schema.js"
import { DocsError } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"

/** A JSON value, the only kind of prop a page can pass: pages never run code. */
export type ComponentValue =
  null | boolean | number | string | ComponentValue[] | { [key: string]: ComponentValue }

export interface ComponentProp {
  type: "string" | "number" | "boolean" | "json"
  required?: boolean
  /** The strings a `string` prop accepts. */
  values?: readonly string[]
  description?: string
}

type PropValue<P extends ComponentProp> = P["type"] extends "string"
  ? P["values"] extends readonly (infer V)[]
    ? V
    : string
  : P["type"] extends "number"
    ? number
    : P["type"] extends "boolean"
      ? boolean
      : ComponentValue
/** The props a projection receives: required ones always, the others when the page gives them. */
export type ComponentProps<D extends Record<string, ComponentProp>> = {
  [K in keyof D as D[K]["required"] extends true ? K : never]: PropValue<D[K]>
} & { [K in keyof D as D[K]["required"] extends true ? never : K]?: PropValue<D[K]> }

/**
 * A component MDX pages can use. Its portable projection supplies published Markdown, search, agents and the Site's
 * first paint. `web` optionally names a Solid module whose default export the Site mounts in its place.
 */
export interface ComponentDefinition<
  D extends Record<string, ComponentProp> = Record<string, ComponentProp>,
  Props = ComponentProps<D>,
> {
  name: string
  exampleAssets?: ReadonlyMap<
    string,
    ReturnType<typeof import("./source-reference.js").defineExample>
  >
  /** Stable registered type shared with native content sources. */
  contentType?: string
  allowsSource?(origin: import("@docs-sdk-dev/reader/composition").BlockOrigin): boolean
  description?: string
  props?: D
  /** Markdown (not MDX) for the element. `children` is the element's content, already compiled, as Markdown. */
  schema?: DataSchema
  /** A component with no independent semantics forwards all its children. */
  decorative?: boolean
  /** Direct MDX children named Component.Slot, forwarded to the semantic projection. */
  slots?: readonly string[]
  projection?: {
    semantic?(input: {
      props: Props
      children: readonly LiteralBlock[]
      slots: Readonly<Record<string, readonly LiteralBlock[]>>
    }): readonly LiteralBlock[]
    markdown?(input: { props: Props; children: string }): string
  }
  markdown?(input: { props: Props; children: string }): string
  /** A project-relative module whose default export renders the component on the web. */
  web?:
    | string
    | import("./source-reference.js").ModuleSource
    | import("./source-reference.js").PackageModuleSource
  /** Site keeps the portable projection until this mount policy runs. Defaults to visible. */
  activation?: IslandActivation
  /** Download published browser resources ahead of activation. Defaults to auto. */
  preload?: IslandPreload
  /**
   * The framework `web` is written for: `solid` (the default), `react` (needs react and react-dom installed), `vue` (a
   * `.vue` module; needs vue and @vitejs/plugin-vue) or `svelte` (a `.svelte` module; needs svelte and
   * @sveltejs/vite-plugin-svelte).
   */
  framework?: ComponentFramework
}

export type IslandActivation =
  "static" | "never" | "visible" | "idle" | "interaction" | "manual" | "eager" | "immediate"
export type ComponentFramework = "solid" | "react" | "vue" | "svelte"
export const componentFrameworks: readonly ComponentFramework[] = [
  "solid",
  "react",
  "vue",
  "svelte",
]

/** The files each framework's `web` module may be, checked when the project loads and again by the Site. */
export const componentModules: Readonly<
  Record<ComponentFramework, { pattern: RegExp; label: string }>
> = {
  solid: {
    pattern: /\.[jt]sx?$/,
    label: "a JavaScript or TypeScript module (.js, .jsx, .ts or .tsx)",
  },
  react: {
    pattern: /\.[jt]sx?$/,
    label: "a JavaScript or TypeScript module (.js, .jsx, .ts or .tsx)",
  },
  vue: { pattern: /\.vue$/, label: "a Vue single-file component (.vue)" },
  svelte: { pattern: /\.svelte$/, label: "a Svelte component (.svelte)" },
}

export function defineComponent<S extends DataSchema>(
  definition: ComponentDefinition<{}, OutputOf<S>> & { schema: S; props?: never },
): ComponentDefinition<{}, OutputOf<S>>
export function defineComponent<const D extends Record<string, ComponentProp> = {}>(
  definition: ComponentDefinition<D>,
): ComponentDefinition<D>
export function defineComponent(
  definition: ComponentDefinition<any, any>,
): ComponentDefinition<any, any> {
  return definition
}

export type ComponentRegistry = ReadonlyMap<string, ComponentDefinition>

const propTypes = new Set(["string", "number", "boolean", "json"])

/** Check declarations once, when the project loads: names, props and modules. */
export function componentRegistry(
  definitions: readonly ComponentDefinition<any>[] = [],
  reserved: readonly string[] = [],
  source?: string,
  examples: readonly ReturnType<typeof import("./source-reference.js").defineExample>[] = [],
): ComponentRegistry {
  const registry = new Map<string, ComponentDefinition>()
  const invalid = (index: number, message: string): never => {
    throw new DocsError("DOCS_PROJECT_INVALID", message, { source, field: `components[${index}]` })
  }
  if (!Array.isArray(definitions))
    invalid(0, "components lists component definitions made with defineComponent.")
  for (const [index, definition] of definitions.entries()) {
    const name = definition?.name
    if (typeof name !== "string" || !/^[A-Z][A-Za-z0-9]*$/.test(name))
      invalid(index, "A component name is capitalized letters and digits, such as Since.")
    if (reserved.includes(name)) invalid(index, `${name} is a built-in component.`)
    if (registry.has(name)) invalid(index, `Two components are named ${name}.`)
    if (
      definition.slots &&
      (!definition.projection?.semantic ||
        !Array.isArray(definition.slots) ||
        new Set(definition.slots).size !== definition.slots.length ||
        definition.slots.some((slot) => !/^[A-Za-z][A-Za-z0-9]*$/.test(slot)))
    )
      invalid(index, `${name}.slots must declare distinct child names for a semantic projection.`)
    if (
      (definition.markdown && definition.projection) ||
      (definition.projection?.semantic && definition.projection.markdown) ||
      (definition.decorative && (definition.projection || definition.markdown))
    )
      invalid(index, `${name} must select a single authoritative projection.`)
    if (
      !definition.decorative &&
      !definition.projection?.semantic &&
      !definition.projection?.markdown &&
      typeof definition.markdown !== "function"
    )
      invalid(index, `${name} needs a markdown projection, the text agents and Markdown read.`)
    const web = definition.web
    const packageModule = typeof web === "object" && web?.kind === "package-module"
    const path = typeof web === "string" ? web : !packageModule ? web?.path : undefined
    if (
      web !== undefined &&
      ((typeof web !== "string" && (typeof web?.export !== "string" || !web.export.trim())) ||
        (packageModule
          ? !isPackageModuleSpecifier(web.specifier)
          : typeof path !== "string" ||
            !path ||
            path.startsWith("/") ||
            path.split("/").includes("..")))
    )
      invalid(
        index,
        `${name}.web needs a project-relative module or an installed public package export.`,
      )
    if (
      definition.activation !== undefined &&
      (!definition.web ||
        ![
          "static",
          "never",
          "visible",
          "idle",
          "interaction",
          "manual",
          "eager",
          "immediate",
        ].includes(definition.activation))
    )
      invalid(index, `${name}.activation requires a web module and a supported activation policy.`)
    if (
      definition.preload !== undefined &&
      (!definition.web || !islandPreloadPolicies.includes(definition.preload))
    )
      invalid(index, `${name}.preload requires a web module and a supported preload policy.`)
    if (definition.framework !== undefined && !componentFrameworks.includes(definition.framework))
      invalid(
        index,
        `${name}.framework is ${componentFrameworks.slice(0, -1).join(", ")} or ${componentFrameworks.at(-1)}.`,
      )
    if (definition.framework !== undefined && definition.web === undefined)
      invalid(index, `${name}.framework needs a web module to render.`)
    const modules = componentModules[definition.framework ?? "solid"]
    if (path !== undefined && !modules.pattern.test(path))
      invalid(
        index,
        `${name}.web is ${modules.label} for framework ${definition.framework ?? "solid"}.`,
      )
    for (const [prop, spec] of Object.entries<ComponentProp>(definition.props ?? {})) {
      if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(prop) || prop === "children")
        invalid(index, `${name} declares an invalid prop name ${prop}.`)
      if (!spec || !propTypes.has(spec.type))
        invalid(index, `${name}.${prop} needs a type: string, number, boolean or json.`)
      if (
        spec.values !== undefined &&
        (spec.type !== "string" ||
          !Array.isArray(spec.values) ||
          !spec.values.length ||
          spec.values.some((value) => typeof value !== "string"))
      )
        invalid(index, `${name}.${prop}.values lists strings for a string prop.`)
    }
    registry.set(name, definition as ComponentDefinition)
  }
  if (examples.length) {
    if (registry.has("Example"))
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "Registered examples reserve the MDX Example component.",
        { source },
      )
    const byId = new Map<string, DefinedExample[]>()
    for (const asset of examples) {
      const id = asset.example.id
      const group = byId.get(id)
      if (group) group.push(asset)
      else byId.set(id, [asset])
    }
    const assets = new Map<string, DefinedExample>()
    for (const [id, group] of byId) {
      if (group.length === 1) {
        assets.set(id, group[0]!)
        continue
      }
      // Discovery can register one wrapped variant per file. Only a separately authored group
      // fallback or a fallback shared by all the records is valid outside their contexts.
      const fallbackKey = (item: { markdown: string; fallbackBlocks?: readonly LiteralBlock[] }) =>
        canonicalJson([item.markdown, item.fallbackBlocks ?? null])
      const explicit = group.filter(
        (item) =>
          item.example.variants &&
          (item.example.variants.length > 1 ||
            fallbackKey(item) !== fallbackKey(item.example.variants[0]!)),
      )
      const defaults = explicit.length ? explicit : group
      const first = defaults[0]!
      const shared = defaults.every((item) => fallbackKey(item) === fallbackKey(first))
      if (!shared && explicit.some((item) => item.fallbackBlocks))
        throw new DocsError("DOCS_EXAMPLE_AMBIGUOUS", "Conflicting group fallbacks for " + id, {
          source,
        })
      assets.set(id, groupExamples(id, shared ? first : id, group))
    }
    registry.set("Example", {
      name: "Example",
      props: {
        ref: { type: "string", required: true },
        outline: { type: "string" },
        anchor: { type: "string" },
        context: { type: "json" },
        locked: { type: "json" },
      },
      exampleAssets: assets,
    })
  }
  return registry
}

const relativeExampleAssets = new WeakMap<
  ReadonlyMap<string, DefinedExample>,
  Map<string, DefinedExample | null>
>()

export function resolveExampleAsset(
  assets: ComponentDefinition["exampleAssets"],
  ref: string,
  location: { source: string; section?: string; line?: number },
) {
  if (!assets || !ref.startsWith("./")) return assets?.get(ref)
  const { source } = location
  const relative = ref.slice(2)
  if (!isSourceAssetPath(source) || !isSourceAssetPath(relative)) return
  const path = source.slice(0, source.lastIndexOf("/") + 1) + relative
  let bySource = relativeExampleAssets.get(assets)
  if (!bySource) {
    bySource = new Map()
    for (const asset of assets.values()) {
      const files = (asset.example.variants ?? [asset.example]).map((module) =>
        conventionExampleFile(module.source),
      )
      const logicalStems = new Set(
        files.map((file) =>
          file?.stem
            .split("/")
            .filter((part) => !part.startsWith("@"))
            .join("/"),
        ),
      )
      for (const file of files) {
        if (!file) continue
        const existing = bySource.get(file.stem)
        const sameOwner = logicalStems.size === 1 && (existing === undefined || existing === asset)
        bySource.set(file.stem, sameOwner ? asset : null)
      }
    }
    relativeExampleAssets.set(assets, bySource)
  }
  const result = bySource.get(path)
  if (result === null)
    throw new DocsError(
      "DOCS_EXAMPLE_AMBIGUOUS",
      "Several registered example sources match " + ref + ". Choose an explicit ID.",
      location,
    )
  return result
}

type Attribute = { type: string; name?: string; value?: unknown }

/**
 * An element's props from literal attributes: strings, bare attributes (true) and JSON in braces. Anything that would
 * need to run code is refused with its line, and props are checked against the declaration.
 */
export function componentProps(
  definition: ComponentDefinition,
  attributes: readonly Attribute[] = [],
  location: { source: string; section?: string; line?: number },
): Record<string, ComponentValue> {
  const fail = (message: string): never => {
    throw new DocsError("DOCS_COMPONENT_PROPS", message, location)
  }
  const declared = definition.props ?? {}
  const props: Record<string, ComponentValue> = Object.create(null)
  for (const attribute of attributes) {
    if (attribute.type !== "mdxJsxAttribute" || !attribute.name)
      fail(`<${definition.name}> takes named literal props, not a spread.`)
    const name = attribute.name!
    if (!definition.schema && !Object.hasOwn(declared, name))
      fail(
        `<${definition.name}> has no prop ${name}.${Object.keys(declared).length ? ` It takes ${Object.keys(declared).join(", ")}.` : ""}`,
      )
    let value: ComponentValue
    if (attribute.value === null || attribute.value === undefined) value = true
    else if (typeof attribute.value === "string") value = attribute.value
    else {
      const expression = (attribute.value as { value?: string }).value ?? ""
      try {
        value = JSON.parse(expression.trim()) as ComponentValue
      } catch {
        value = fail(
          `<${definition.name}> ${name}={${expression.trim()}} is not a literal. Use a string, number, boolean, null or JSON.`,
        )
      }
    }
    if (definition.schema) {
      props[name] = value
      continue
    }
    const spec = declared[name]!
    const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value
    const accepted = spec.type === "json" || kind === spec.type
    if (!accepted)
      fail(
        `<${definition.name}> ${name} is a ${spec.type}, not ${kind === "array" || kind === "object" ? "an" : "a"} ${kind}.`,
      )
    if (spec.values && !spec.values.includes(value as string))
      fail(`<${definition.name}> ${name} is one of ${spec.values.join(", ")}.`)
    props[name] = value
  }
  for (const [name, spec] of Object.entries(declared))
    if (spec.required && !Object.hasOwn(props, name)) fail(`<${definition.name}> needs ${name}.`)
  if (definition.schema) {
    let validated
    try {
      validated = validateData(definition.schema, props, definition.name)
    } catch (error) {
      return fail((error as Error).message)
    }
    if (!validated || typeof validated !== "object" || Array.isArray(validated))
      fail("A component props schema returns a JSON object.")
    return validated
  }
  return props
}

/** Project package entries used by a delivered document. */
export function hasPackageIslands(
  document: Pick<import("./model.js").Document, "sections">,
): boolean {
  return document.sections.some(({ artifacts }) =>
    artifacts.some(({ islands }) => islands?.some((island) => island.packageModule)),
  )
}
