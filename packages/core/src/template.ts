import { projectCallbackContent } from "./bound-tabs.js"
import { dimensionContext, documentDimensions } from "./dimension-context.js"
import { createDimensionRegistry, type RegisteredDimension } from "@docs-sdk-dev/reader"
import { projectExample, type DefinedExample } from "./source-reference.js"
import { projectBlockValues } from "./markdown.js"
import { hasValueToken, resolveValue, type ValueEnvironment, type ValueReference } from "./values.js"
import { isContentTree, type ContentTree, type LiteralBlock } from "./content-schema.js"
import { blockLosses, composeContent, composeView } from "@docs-sdk-dev/reader/composition"
import type { ComponentRegistry } from "./components.js"
import { bindingMarkup, compileMarkdown, prepareIncludes, type ResolveMdxFact, type ResolveDocumentInclude, type ResolvePackageInclude, projectContentBlocks, type ResolveLink } from "./markdown.js"
import { DocsError, type Collection, type Content, type Contents, type Document, type Identity,
  type Provenance, type ReadSource, type SectionOverride, type Template, type TemplateConfig, type Widget } from "./model.js"
import { isSoftwarePackageName } from "@docs-sdk-dev/reader"
import { isEntityId } from "./semantic.js"
import { createSemanticReader, documentKey } from "./reader.js"

export interface PageInput {
  id: string
  scope: string
  title: string
  file: string
  /** Revision supplied by the producer for a virtual native document. */
  sourceRevision?: string
  description?: string
  dimensions?: Record<string, string>
  dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  slug?: string
  placementRoute?: string
  meta?: Document["meta"]
  references?: Document["references"]
  translatedFrom?: string
  translation?: Document["translation"]
  git?: Provenance["git"]
  /** Prepared source with the original line numbers, e.g. after blanking frontmatter. */
  text?: string
  content?: ContentTree
  /** Upstream facts that supplied the native body. */
  derivedFrom?: readonly string[]
  /** Ordered producer-side fragments used by an authored document view. */
  parts?: readonly Content[]
}

export const markdown = (text: string, source?: string) => ({ markdown: text, source })

/**
 * A Markdown code span that shows `text` exactly: the backtick run around it is longer than any run inside, and a
 * space pads text that starts or ends with a backtick (CommonMark strips one such space on each side).
 */
export function inlineCode(text: string) {
  const fence = "`".repeat(Math.max(0, ...[...text.matchAll(/`+/g)].map(match => match[0].length)) + 1)
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : ""
  return `${fence}${pad}${text}${pad}${fence}`
}
export const defineTemplate = <Data>(template: Template<Data>) => template
export const defineCollection = <Data>(collection: Collection<Data>) => collection

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const dimensionValue = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function invalid(message: string, source: string, field?: string): never {
  throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", message, { source, field })
}

function validateTemplateContract(contract: unknown, source: string) {
  if (contract === undefined) return
  if (!object(contract)) invalid("Expected a template contract object.", source, "contract")
  if (contract.entityType !== undefined && (typeof contract.entityType !== "string" || !contract.entityType.trim()))
    invalid("Expected a non-empty entity type.", source, "contract.entityType")
  const targets = contract.requiredProjections
  if (targets !== undefined && (!Array.isArray(targets)
    || targets.some(target => target !== "web" && target !== "markdown") || new Set(targets).size !== targets.length))
    invalid("Expected distinct projection targets (web or markdown).", source, "contract.requiredProjections")
}

function checkContent(value: unknown) {
  if (object(value) && ("include" in value || "reference" in value)) {
    if (value.source !== undefined && typeof value.source !== "string") return false
    const kind = "include" in value ? "include" : "reference"
    const target = value[kind]
    if (!object(target) || Object.keys(value).some(key => key !== kind && key !== "source")) return false
    const only = (...keys: string[]) => Object.keys(target).every(key => keys.includes(key))
    if (kind === "reference") return only("entity", "select", "factRevision")
      && typeof target.entity === "string" && isEntityId(target.entity)
      && (target.select === undefined || typeof target.select === "string")
      && (target.factRevision === undefined || typeof target.factRevision === "string")
    if ("package" in target) return only("package", "export") && typeof target.package === "string"
      && isSoftwarePackageName(target.package) && typeof target.export === "string" && !!target.export.trim()
    return only("scope", "id", "section") && typeof target.scope === "string" && target.scope.split("/").every(part => identifier.test(part))
      && typeof target.id === "string" && identifier.test(target.id)
      && (target.section === undefined || typeof target.section === "string" && identifier.test(target.section))
  }
  return object(value) && (
    isContentTree(value) || (typeof value.file === "string" && value.file.length > 0 && Object.keys(value).length === 1)
    || (typeof value.markdown === "string" && (value.source === undefined || typeof value.source === "string")
      && Object.keys(value).every(key => key === "markdown" || key === "source"))
  )
}

export function resolveOrder(ids: readonly string[], order: unknown, source: string) {
  if (!Array.isArray(order)) invalid("Expected a section ID array.", source, "order")
  const valid = new Set(ids)
  const encountered = new Set<string>()
  for (const [index, id] of order.entries()) {
    if (!valid.has(id)) throw new DocsError("DOCS_SECTION_UNKNOWN", `Unknown section ${String(id)}.`, { source, field: `order.${index}` })
    if (encountered.has(id)) throw new DocsError("DOCS_SECTION_DUPLICATE", `Repeated section ${id}.`, { source, section: id, field: `order.${index}` })
    encountered.add(id)
  }
  return [...encountered, ...ids.filter(id => !encountered.has(id))]
}

export function validateConfig(ids: readonly string[], value: unknown, source: string): TemplateConfig {
  if (!object(value) || Object.keys(value).some(key => key !== "order" && key !== "sections"))
    invalid("Expected a template configuration with order and/or sections.", source)
  if (value.order !== undefined) resolveOrder(ids, value.order, source)
  if (value.sections !== undefined) {
    if (!object(value.sections)) invalid("Expected an object of section overrides.", source, "sections")
    const valid = new Set(ids)
    for (const [id, patch] of Object.entries(value.sections)) {
      if (!valid.has(id)) throw new DocsError("DOCS_SECTION_UNKNOWN", `Unknown section ${id}.`, { source, section: id })
      if (!object(patch)) invalid("Expected a section override.", source, `sections.${id}`)
      for (const [key, field] of Object.entries(patch)) {
        const accepted = key === "omit" ? typeof field === "boolean"
          : key === "title" ? field === null || typeof field === "string"
            : key === "replace" ? field === null || field === false || checkContent(field)
              : (key === "before" || key === "after") && (field === null
                || (Array.isArray(field) ? field.every(checkContent) : checkContent(field)))
        if (!accepted && !(field === undefined && ["before", "after", "replace", "omit", "title"].includes(key))) {
          invalid("Invalid section override field.", source, `sections.${id}.${key}`)
        }
      }
    }
  }
  return value as TemplateConfig
}

/** The dimensions an edition's URL names first, in this order, as Lenso Docs does; others follow alphabetically. */
export const defaultDimensions = ["version", "locale"] as const

/**
 * How edition URLs spell an edition, resolved from the project's `dimensions`, `urls` and `editions` settings.
 *
 * - `order`: the order dimensions appear in; defaults to version, then locale. Others follow alphabetically.
 * - `editions`: `"pairs"` (the default) names each dimension and value after the scope, `/cli/version/v2/locale/fr/install/`;
 *   `"values"` puts only the values first, `/v2/fr/cli/install/`.
 * - `omit`: dimension values canonical URLs leave out, such as `{ locale: "en" }` for `/v2/cli/install/`.
 */
export interface RouteStyle {
  order?: readonly string[]
  editions?: "pairs" | "values"
  omit?: Readonly<Record<string, string>>
}

const routeStyleOf = (style: readonly string[] | RouteStyle | undefined): RouteStyle =>
  style === undefined ? {} : Array.isArray(style) ? { order: style as readonly string[] } : style as RouteStyle

/** An edition's dimensions in URL order: the style's order first, the rest alphabetically. */
export function editionEntries(dimensions: Readonly<Record<string, string>>, order: readonly string[] = defaultDimensions) {
  const rank = (key: string) => { const index = order.indexOf(key); return index === -1 ? order.length : index }
  return Object.entries(dimensions).sort(([left], [right]) => rank(left) - rank(right) || (left < right ? -1 : left > right ? 1 : 0))
}

/**
 * The leading path of an edition in the values style, such as `/fr/v2` (empty for pairs, or with every value omitted).
 * Pages of that edition, its scope roots and its home sit below it.
 */
export function editionPrefix(dimensions: Readonly<Record<string, string>>, style?: readonly string[] | RouteStyle) {
  const { order, editions, omit } = routeStyleOf(style)
  if (editions !== "values") return ""
  return editionEntries(dimensions, order).filter(([key, value]) => omit?.[key] !== value).map(([, value]) => `/${value}`).join("")
}

/**
 * An edition's URL names each dimension and its value as path segments, in the project's dimension order:
 * `/cli/version/v2/locale/fr/install/`. A page without editions is `/<scope>/<slug>/`. With the values style the
 * values lead instead, `/v2/fr/cli/install/`, and `omit` leaves default values out.
 */
export function editionRoute(identity: Identity, slug: string, style: readonly string[] | RouteStyle = defaultDimensions, placementRoute?: string) {
  return routeFor(identity, slug, "", routeStyleOf(style), placementRoute)
}
function routeFor(identity: Identity, slug: string, source: string, style: RouteStyle, placementRoute?: string) {
  if (!identity.scope.split("/").every(part => identifier.test(part)) || !identifier.test(identity.id) || !identifier.test(slug))
    invalid("Invalid scope, ID or slug.", source)
  const edition = editionEntries(identity.dimensions ?? {}, style.order)
  if (edition.some(([key, value]) => !identifier.test(key) || !dimensionValue.test(value)))
    invalid("Invalid dimension name or value.", source)
  let prefix = "/" + identity.scope
  if (placementRoute !== undefined) {
    const parts = placementRoute.split("/")
    if (parts.shift() !== "" || parts.pop() !== "" || !parts.length || !parts.every(part => identifier.test(part)))
      invalid("Expected an absolute directory route for the view.", source)
    slug = parts.pop()!
    prefix = parts.length ? "/" + parts.join("/") : ""
  }
  const kept = edition.filter(([key, value]) => style.omit?.[key] !== value)
  if (style.editions === "values") return `${kept.map(([, value]) => `/${value}`).join("")}${prefix}/${slug}/`
  const path = kept.map(([key, value]) => `/${key}/${value}`).join("")
  return `${prefix}${path}/${slug}/`
}

function array(contents: Contents | null | undefined): readonly Content[] {
  return contents == null ? [] : Array.isArray(contents) ? contents : [contents as Content]
}

function checkWidget(widget: Widget, markdown: string, source: string, section?: string) {
  const location = { source, section }
  if (!object(widget) || typeof widget.name !== "string" || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(widget.name))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "A widget name is lowercase words joined by hyphens, such as api-request.", location)
  if (!object(widget.props) || typeof widget.description !== "string" || !widget.description.trim())
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", `The ${widget.name} widget needs props and a description.`, location)
  // A fragment without text is dropped from its section, so the widget would vanish without a trace.
  if (!markdown.trim()) throw new DocsError("DOCS_PROJECTION_MISSING", `The ${widget.name} widget needs Markdown text around it.`, location)
}
const attribute = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
/** The empty element the Site mounts a widget into. Its props are JSON in an attribute, so the page's text never holds them. */
const widgetHtml = (widget: Widget) =>
  `\n<div data-docs-widget="${widget.name}" data-docs-props="${attribute(JSON.stringify(widget.props))}"></div>`

type Projection = ReturnType<typeof compileMarkdown>
export interface ProjectionCache {
  get(key: string): Projection | undefined
  set(key: string, value: Projection): unknown
}

/** Reuse Markdown projections across compilations in one host, retaining the most recently used entries. */
export function createProjectionCache(capacity = 2048) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Expected a positive projection cache capacity.")
  const entries = new Map<string, ReturnType<typeof compileMarkdown>>()
  let hits = 0, misses = 0
  return {
    get(key: string) {
      const value = entries.get(key)
      if (value) {
        hits++
        entries.delete(key)
        entries.set(key, value)
      } else misses++
      return value
    },
    set(key: string, value: ReturnType<typeof compileMarkdown>) {
      entries.delete(key)
      entries.set(key, value)
      if (entries.size > capacity) entries.delete(entries.keys().next().value!)
    },
    stats: () => ({ hits, misses, size: entries.size }),
  }
}

export function createCompiler(read: ReadSource,
  cache: ProjectionCache = new Map(),
  resolveLink?: ResolveLink,
  options: { /** Dimension order in edition URLs; defaults to version, then locale. */ dimensions?: readonly string[];
    /** How edition URLs spell dimensions (pairs or values) and which default values they omit; see `RouteStyle`. */
    routes?: Pick<RouteStyle, "editions" | "omit">;
    /** Revision of all inputs used by resolveLink. Omit for a resolver whose decisions cannot be cached. */
    linkRevision?: string
    /** Components MDX pages may use, with their Markdown projections. */
    facts?: Pick<ReturnType<typeof createSemanticReader>, "resolve">
    projections?: import("@docs-sdk-dev/reader/composition").ContentProjections
    components?: ComponentRegistry
    /** Revision of the code that defines `components`. Omit when it is unknown, and projections are not reused. */
    resolveFact?: ResolveMdxFact
    resolveDocumentInclude?: ResolveDocumentInclude
    resolvePackageInclude?: ResolvePackageInclude
    dimensionDefinitions?: (identity: Identity) => readonly RegisteredDimension[]
    contextBridge?: import("./context.js").PublishedContext
    sectionGeneration?: { cache: ReturnType<typeof import("./generation.js").createGenerationCache<Contents | null>>; revision: string }
    values?: ValueEnvironment
    renderPlan?: boolean
    componentsRevision?: string } = {}) {
  const configuredDimensions = options.dimensionDefinitions
  const sectionGeneration = options.sectionGeneration
  const components = options.components?.size ? options.components : undefined
  const registeredAssets = components?.get("Example")?.exampleAssets
  const grouped = registeredAssets && [...registeredAssets.values()].some(asset => asset.example.variants)
  const scopedRegistries = new Map<string, ComponentRegistry>()
  const preparedAssets = new Map<DefinedExample, DefinedExample>()
  const compiledVariants = new WeakSet<NonNullable<DefinedExample["example"]["variants"]>>()
  function selectExample(asset: DefinedExample, effective: Record<string,string>) {
    if (!asset.example.variants) return asset
    if (compiledVariants.has(asset.example.variants)) return projectExample(asset, effective)
    let prepared = preparedAssets.get(asset)
    if (!prepared) {
      function fallbackHtml(markdown: string, blocks: readonly LiteralBlock[] | undefined, source: string) {
        return blocks ? projectContentBlocks(blocks, undefined, source, [], undefined, resolveLink).html
          : compileMarkdown(markdown, source + ".md").html
      }
      const variants = asset.example.variants.map(variant => ({...variant, fallbackHtml: fallbackHtml(variant.markdown, variant.fallbackBlocks, variant.source)}))
      const groupFallbackHtml = fallbackHtml(asset.markdown, asset.fallbackBlocks, asset.source ?? asset.example.source)
      compiledVariants.add(variants)
      prepared = {...asset, example: {...asset.example, groupFallbackHtml, variants}}
      preparedAssets.set(asset, prepared)
    }
    return projectExample(prepared, effective)
  }
  const style: RouteStyle = { order: options.dimensions ?? defaultDimensions, ...options.routes }
  function projection(identity: Identity, definitions = options.dimensionDefinitions?.(identity)) {
    const dimensions = definitions ?? []
    return {
      context: { ...Object.fromEntries(dimensions.filter(axis => axis.default !== undefined).map(axis => [axis.name, axis.default!])), ...identity.dimensions },
      bridge: dimensionContext(dimensions, options.contextBridge),
    }
  }
  function valueProjection(context: Record<string, string>, source: string) {
    const provenance: Provenance[] = []
    const entities = new Set<string>()
    const reads: import("./values.js").ValueObservation[] = []
    function readValue(ref: ValueReference, line?: number, params?: import("./content-schema.js").Arguments, local?: Record<string,string>) {
      const result = resolveValue(ref, { ...options.values, params: {...options.values?.params, ...params}, context: { ...options.values?.context, ...context, ...local } }, { source, line }, (id, select) => {
        const fact = options.facts?.resolve(id, {...context,...local})
        if (fact?.status !== "exact") throw new DocsError("DOCS_VALUE_MISSING", id + ": " + (fact?.status ?? "not-found"), { source, line })
        const selected = select ? resolveValue({ kind: "data", key: select }, { data: fact.value.data as import("./content-schema.js").JsonValue }, { source, line }).value : fact.value.data
        return { value: selected as import("./content-schema.js").JsonValue, variant: fact.value.variantId, provenance: fact.value.provenance, entities: [id] }
      })
      reads.push(...result.reads ?? [])
      provenance.push(...result.provenance ?? [])
      for (const id of result.entities ?? []) entities.add(id)
      return result.value
    }
    const projections = { ...options.projections,
      observeValue(ref: ValueReference,value: import("./content-schema.js").JsonValue,variant?:string) {
        reads.push({ref,value,...(variant && {variant})})
        options.projections?.observeValue?.(ref,value,variant)
      }, value: (ref: ValueReference, args: import("./content-schema.js").Arguments) => readValue(ref, undefined, args) }
    return { readValue, provenance, entities, projections, reads }
  }
  /** `text`, when given, replaces a file's text (such as a page with its frontmatter blanked); the file's revision stays. */
  async function fragment(content: Content, assembly: Provenance, section?: string, headingLevel?: number, text?: string, footnoteScope?: string, context: Record<string, string> = {}, bridge = options.contextBridge): Promise<import("./model.js").Artifact> {
    const placement = content.contextScope
    if (placement) context = {...context, ...placement.values}
    const effective = {...Object.fromEntries(Object.entries(options.values?.context ?? {}).filter((entry): entry is [string,string] => typeof entry[1] === "string")), ...context}
    let localComponents = components
    if (grouped && components) {
      const key = JSON.stringify(Object.entries(effective).sort(([a], [b]) => a.localeCompare(b)))
      localComponents = scopedRegistries.get(key)
      if (!localComponents) {
        const entry = components.get("Example")!
        localComponents = new Map(components).set("Example", {...entry, exampleAssets: new Map([...registeredAssets!].map(([id, asset]) => [id, selectExample(asset, effective)]))})
        scopedRegistries.set(key, localComponents)
      }
    }
    if ("exampleRef" in content && content.exampleRef) {
      const asset = localComponents?.get("Example")?.exampleAssets?.get(content.exampleRef)
      if (!asset) throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown example: " + content.exampleRef, {source: assembly.source})
      content = placement ? selectExample({...asset,example:{...asset.example,contextScope:placement}}, effective) : asset
    } else if ("example" in content && content.example?.variants) content = selectExample(placement ? {...content,example:{...content.example,contextScope:placement}} : content as DefinedExample, effective)
    const declaredExample = "example" in content && content.example ? content as DefinedExample : undefined
    const fallback = declaredExample?.fallbackBlocks
    const source = "file" in content ? content.file : content.source ?? (fallback && declaredExample?.example.source) ?? assembly.source
    if ("boundTabs" in content || "dynamicBody" in content) {
      return projectCallbackContent(content, source, placement, effective, bridge, variant => valueProjection(variant, source), async (tree, variant) =>
        fragment(tree, assembly, section, headingLevel, undefined, footnoteScope, variant, bridge))
    }
    if ("blocks" in content) {
      const values = valueProjection(context, source)
      const result = composeContent(content, { kind: "placement", placement: source }, context, values.projections, options.facts)
      const blocks = projectBlockValues(result.content.blocks, values.readValue)
      const losses = blocks.flatMap(blockLosses)
      const rendered = projectContentBlocks(blocks, undefined, source, losses, undefined, resolveLink, { section, headingLevel, footnoteScope, renderPlan: options.renderPlan, templateTable: true, renderGroups: result.content.renderGroups })
      const derivedFrom = [...new Set([...content.derivedFrom ?? [], ...result.dependencies.map(dep => dep.entity), ...values.entities])]
      return { ...rendered, ...(values.reads.length && {valueReads:values.reads}), losses: [...rendered.losses, ...losses], ...(derivedFrom.length && { derivedFrom }),
        example: undefined, provenance: [{ source }, assembly, ...values.provenance, ...result.dependencies.flatMap(dep => dep.provenance)] }
    }
    const file = "file" in content ? await read(source) : undefined
    const binding = "include" in content || "reference" in content ? bindingMarkup(content) : undefined
    const loaded = file ? { text: text ?? file.text, revision: file.revision } : { text: binding ?? (content as { markdown: string }).markdown, revision: undefined }
    const values = valueProjection(context, source)
    const includes = binding !== undefined || source.endsWith(".mdx") && /<(?:Include|Value|Reference|APIReference)\b|=\{\s*ref\(|\bbind:[\w-]+=/.test(loaded.text)
    const included = !fallback && (includes || hasValueToken(loaded.text) || /^:::(?:scope|example)\s/m.test(loaded.text))
      ? await prepareIncludes(loaded.text, source, headingLevel ?? 1, context, options.resolvePackageInclude, options.resolveDocumentInclude, options.resolveFact, binding ? undefined : localComponents, (ref,line,local) => values.readValue(ref,line,undefined,local), !includes && !source.endsWith(".mdx"), (component, key, line) => {
        const grant = bridge?.grants[component]
        const spec = bridge?.keys.find(item => item.id === key)
        if (!spec || spec.writable === false || !grant?.read.includes(key) || !grant.write?.includes(key) || grant.scope?.locked?.includes(key))
          throw new DocsError("DOCS_CONTEXT_UNAUTHORIZED", "Cannot bind " + component + " to " + key, { source, line })
      }) : undefined
    // Only MDX consults registered components while compiling an unprepared tree. Prepared trees can contain live reads.
    const usesRegistry = source.endsWith(".mdx") && !!components
    const reusable = !fallback && !included && (!resolveLink || options.linkRevision !== undefined) && (!usesRegistry || options.componentsRevision !== undefined)
    const key = JSON.stringify([source, loaded.text, section, headingLevel, resolveLink ? options.linkRevision : null, footnoteScope,
      usesRegistry ? options.componentsRevision : null, !!options.renderPlan, ...(grouped ? [effective] : [])])
    let rendered = reusable ? cache.get(key) : undefined
    if (!rendered) {
      if (fallback) {
        const losses = fallback.flatMap(blockLosses)
        const projected = projectContentBlocks(fallback, undefined, source, losses, undefined, resolveLink, {section, headingLevel, footnoteScope, renderPlan:options.renderPlan})
        rendered = {...projected, losses:[...projected.losses, ...losses]}
      } else rendered = compileMarkdown(loaded.text, source, section, headingLevel, resolveLink, footnoteScope, localComponents, included?.tree, options.renderPlan)
      if (reusable) cache.set(key, rendered)
    }
    const widget = "widget" in content ? content.widget : undefined
    if (widget) checkWidget(widget, rendered.markdown, source, section)
    const receipts = included?.receipts ?? []
    const derivedFrom = [...("derivedFrom" in content ? content.derivedFrom ?? [] : []), ...receipts.flatMap(item => item.derivedFrom ?? []), ...values.entities,
      ...[..."example" in content && content.example ? [content.example] : [], ...rendered.embeddedExamples ?? []].flatMap(example => example.variants?.flatMap(variant => variant.resource?.id ?? []) ?? [])]
    const externalReferences = receipts.flatMap(item => [...item.reference ? [item.reference] : [], ...item.references ?? []])
    const losses = [
      ...("losses" in content ? content.losses ?? [] : []),
      ...receipts.flatMap(item => item.losses ?? []),
      ...rendered.losses,
      ...("example" in content && content.example ? [{ target: "markdown" as const, kind: "interactive-example" as const,
        severity: "info" as const, source: content.example.source,
        message: `The interactive ${content.example.id} example appears in Markdown as its description and source only.` }] : []),
      ...(widget ? [{ target: "markdown" as const, kind: "interactive-example" as const, severity: "info" as const, source,
        message: `The interactive ${widget.description} appears on the web only.` }] : []),
    ]
    const { losses: _losses, ...output } = rendered
    return {
      ...output, ...("outline" in content && content.outline && { outline: content.outline }), ...(widget && { html: output.html + widgetHtml(widget) }),
      ...(values.reads.length && {valueReads:values.reads}),
      example: "example" in content ? content.example : undefined, ...(losses.length ? { losses } : {}),
      ...(derivedFrom.length && { derivedFrom }), ...(externalReferences.length && { externalReferences }),
      provenance: [{ source, ...(loaded.revision !== undefined && { revision: loaded.revision }) }, assembly, ...values.provenance, ...receipts.flatMap(item => item.provenance)],
    }
  }

  function baseDocument(scope: string, entry: { id: string; title: string; description?: string; slug?: string; placementRoute?: string;
    dimensionDeclarations?: Document["dimensionDeclarations"]; dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions; dimensions?: Record<string, string>; source?: string; entities?: Document["entities"]; translation?: Document["translation"]; provenance?: readonly Provenance[] },
    fallback: string) {
    const source = entry.source ?? fallback
    if (typeof entry.title !== "string" || !entry.title.trim()) invalid("A document needs a title.", source)
    if (entry.description !== undefined && (typeof entry.description !== "string" || !entry.description.trim()))
      invalid("A description must be non-empty text.", source, "description")
    const translation = entry.translation
    if (translation !== undefined && (!object(translation) || !object(translation.from) || !Object.keys(translation.from).length
      || Object.values(translation.from).some(value => typeof value !== "string") || typeof translation.revision !== "string" || !translation.revision))
      invalid("A translation needs from (the differing dimensions) and the source revision it was made from.", source, "translation")
    const identity = { scope, id: entry.id, dimensions: entry.dimensions ?? {} }
    const declarations = documentDimensions(scope, entry, source)
    return { identity, key: documentKey(identity), route: routeFor(identity, entry.slug ?? entry.id, source, style, entry.placementRoute),
      ...(entry.placementRoute && {placementRoute:entry.placementRoute}),
      ...(declarations.length && {dimensionDeclarations: declarations}),
      title: entry.title, ...(entry.description ? { description: entry.description.trim() } : {}),
      ...(translation ? { translation } : {}),
      provenance: [{ source, layer: "entry" as const }, ...entry.provenance ?? []],
      ...(entry.entities?.length ? { entities: entry.entities } : {}) }
  }

  async function nativeBody(page: PageInput, content: ContentTree, context: Record<string,string>, facts?: ReturnType<typeof createSemanticReader>) {
    const blocks: LiteralBlock[] = []
    let renderGroups: import("@docs-sdk-dev/reader/composition").ContentRenderGroup[] | undefined
    const dependencies = [...page.derivedFrom ?? []]
    const values = valueProjection(context, page.file)
    if (facts) {
      const result = composeView({ id: page.file, document: "fragment:" + page.scope + "/" + page.id, context }, facts, values.projections)
      blocks.push(...result.content.blocks)
      renderGroups = result.content.renderGroups
      dependencies.push(...result.dependencies.map(item => item.entity))
      for (const item of result.dependencies) if (item.entity !== "fragment:" + page.scope + "/" + page.id)
        values.provenance.push(...item.provenance)
    } else for (const block of content.blocks) {
      if (block.type === "value") {
        const output = values.readValue(block.ref)
        if (output !== null && typeof output === "object") throw new DocsError("DOCS_VALUE_TYPE", "Native text needs a scalar.", {source: page.file})
        blocks.push({type: "paragraph", children: [{type: "text", value: String(output)}]})
        continue
      }
      if (block.type === "reference" || block.type === "include" || block.type === "custom" || block.type === "slot")
        throw new DocsError("DOCS_CONTENT_REFERENCE", `Compose the ${block.type} block with a semantic reader before publishing this page.`, { source: page.file })
      blocks.push(block)
    }
    const projected = projectBlockValues(blocks, values.readValue)
    const losses = projected.flatMap(blockLosses)
    const rendered = projectContentBlocks(projected, undefined, page.file, losses, undefined, resolveLink, { renderPlan: options.renderPlan, renderGroups })
    return { ...rendered, ...(values.reads.length && {valueReads:values.reads}), derivedFrom: [...new Set([...dependencies, ...values.entities])], losses: [...rendered.losses, ...losses], provenance: [{ source: page.file,
      revision: page.sourceRevision ?? (await read(page.file)).revision, layer: "entry" as const }, ...values.provenance] }
  }

  return {
    async page(page: PageInput, facts?: ReturnType<typeof createSemanticReader>): Promise<Document> {
      const base = baseDocument(page.scope, page, page.file)
      const origin = { source: page.file, layer: "entry" as const }
      const local = !options.dimensionDefinitions && base.dimensionDeclarations ? createDimensionRegistry([base], base.dimensionDeclarations) : undefined
      const {context, bridge} = projection(base.identity, local?.definitions(base.identity))
      const artifacts = page.parts
        ? await Promise.all(page.parts.map(part => fragment(part, origin, "body", 1, undefined, undefined, context, bridge)))
        : [page.content ? await nativeBody(page, page.content, context, facts) : await fragment({ file: page.file }, origin, "body", 1, page.text, undefined, context, bridge)]
      if (page.git) for (const artifact of artifacts) for (const item of artifact.provenance)
        if (item.source === page.file) Object.assign(item, { git: page.git })
      return { ...base, ...(page.git && { provenance: base.provenance.map(item => ({ ...item, git: page.git })) }), ...page.meta && Object.keys(page.meta).length ? { meta: page.meta } : {},
        ...page.references?.length ? { references: page.references } : {}, mode: "markdown", sections: [{ id: "body", artifacts }], omitted: [] }
    },
    async collection<Data>(collection: Collection<Data>, entries: Awaited<ReturnType<Collection<Data>["load"]>>,
      options: { config?: unknown; definitionRevision: string; authoredSections?: { source: string; sections?: TemplateConfig["sections"] } }): Promise<Document[]> {
      const { template } = collection
      validateTemplateContract(template.contract, template.source)
      const contract = template.contract
      const ids = template.sections.map(section => section.id)
      if (new Set(ids).size !== ids.length)
        throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated template section ID.", { source: template.source })
      if (ids.some(id => !identifier.test(id))) invalid("Invalid section ID.", template.source)
      const configSource = collection.templateConfig ?? template.source
      const config = validateConfig(ids, options.config === undefined ? {} : options.config, configSource)
      const definitions = new Map(template.sections.map(section => [section.id, section]))
      const sharedOrder = resolveOrder(ids, config.order ?? [], configSource)
      const bases = entries.map(entry => baseDocument(collection.scope, entry, entry.source ?? collection.source ?? template.source))
      const declarations = bases.flatMap(base => base.dimensionDeclarations ?? [])
      const localDimensions = !configuredDimensions && declarations.length ? createDimensionRegistry(bases, declarations) : undefined
      return Promise.all(entries.map(async (entry, index) => {
        const source = entry.source ?? collection.source ?? template.source
        const base = bases[index]!
        const {context, bridge} = projection(base.identity, localDimensions?.definitions(base.identity))
        const common = { ...base, binding: collection.id, template: { id: template.id, revision: options.definitionRevision },
          provenance: [...base.provenance, ...template.ancestors?.map(parent => ({ source: parent.source, revision: parent.revision, layer: "template" as const })) ?? [], { source: template.source, revision: options.definitionRevision, layer: "template" as const },
            ...(collection.templateConfig ? [{ source: configSource, layer: "collection" as const }] : [])] }
        if (entry.replace !== undefined) {
          if (entry.sections !== undefined || entry.order !== undefined) invalid("Whole-page replacement cannot specify sections or order.", source)
          const body = await fragment(entry.replace, { source, layer: "entry", position: "body" }, "body", 1, undefined, undefined, context, bridge)
          return { ...common, mode: "replacement" as const, sections: [{ id: "body", artifacts: [body] }], omitted: [] }
        }
        const entityType = contract?.entityType
        if (entityType !== undefined && !entry.entities?.some(entity => entity.type === entityType)) {
          throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", `Template ${template.id} requires an entity of type ${entityType}.`,
            { source, field: "entities", document: base.key })
        }
        let data = entry.data
        if (template.schema) {
          const result = await template.schema["~standard"].validate(data)
          if (result.issues) {
            const issue = result.issues[0]
            const path = issue?.path?.map(segment => String(typeof segment === "object" ? segment.key : segment)) ?? []
            invalid(issue?.message ?? "Invalid template data.", source, ["data", ...path].join("."))
          }
          data = result.value
        }
        if (template.validateData && !template.validateData(data)) invalid("Entry data does not match the template contract.", source, "data")
        const own = validateConfig(ids, { order: entry.order, sections: entry.sections }, source)
        const order = own.order === undefined ? sharedOrder : resolveOrder(ids, own.order, source)
        const omitted: Document["omitted"] = []
        const sections: Document["sections"] = []
        for (const id of order) {
          const definition = definitions.get(id)!
          const shared = config.sections && Object.hasOwn(config.sections, id) ? config.sections[id] : undefined
          const local = own.sections && Object.hasOwn(own.sections, id) ? own.sections[id] : undefined
          function select<Key extends keyof SectionOverride>(key: Key) {
            if (local?.[key] !== undefined) return { value: local[key], source: options.authoredSections?.sections?.[id]?.[key] !== undefined ? options.authoredSections.source : source, layer: "entry" as const }
            if (shared?.[key] !== undefined) return { value: shared[key], source: configSource, layer: "collection" as const }
            return { value: undefined, source: template.source, layer: "template" as const }
          }
          const omit = select("omit")
          const title = select("title").value ?? definition.title
          let generation: import("./generation.js").GenerationPlan | undefined
          const artifacts: Document["sections"][number]["artifacts"] = []
          if (!omit.value) {
            const before = select("before")
            const replace = select("replace")
            const after = select("after")
            const defaultBody = replace.value == null
            const sectionInput = { data, source, context }
            let body: Contents | null
            if (!defaultBody) body = replace.value === false ? null : replace.value!
            else if (definition.prepare) {
              const prepared = definition.prepare(sectionInput)
              if (prepared.plan) generation = {...prepared.plan,generator:template.id+"/"+id,
                inputs:[...prepared.plan.inputs,...(options.definitionRevision ? [{source:template.source,revision:options.definitionRevision}] : [])]}
              try {
                body = sectionGeneration ? await sectionGeneration.cache.run(JSON.stringify([sectionGeneration.revision,template.source,template.id,options.definitionRevision,collection.id,id,prepared.key]),prepared.generate) : prepared.generate()
              } catch (error) {throw new DocsError("DOCS_TEMPLATE_GENERATION",error instanceof Error ? error.message : String(error),{source:template.source,document:base.key,section:id})}
            } else body = definition.build(sectionInput)
            for (const [contents, origin, position] of [
              [before.value, before, "before"],
              [body, defaultBody ? { source: template.source, layer: "template" as const } : replace, "body"],
              [after.value, after, "after"],
            ] as const) {
              for (const item of array(contents)) {
                const result = await fragment(item, { source: origin.source, layer: origin.layer, position },
                  id, title ? 2 : 1, undefined, id + "--" + artifacts.length, context, bridge)
                const loss = result.losses?.find(loss => loss.severity === "warning" && contract?.requiredProjections?.includes(loss.target))
                if (loss) throw new DocsError("DOCS_PROJECTION_MISSING", `Template ${template.id} requires the ${loss.target} projection. ${loss.message}`,
                  { source: loss.source, line: loss.line, section: id, document: base.key })
                if (result.markdown) artifacts.push(result)
                else if (result.example) throw new DocsError("DOCS_PROJECTION_MISSING", "Example has no text projection.", { source, section: id })
              }
            }
          }
          if (!artifacts.length && definition.required) throw new DocsError("DOCS_REQUIRED_SECTION_EMPTY",
            `Required section ${id} must have content.`, { source: omit.value ? omit.source : source, section: id, document: base.key })
          if (artifacts.length) sections.push({ id, title, artifacts, ...(generation && {generation}) })
          if (omit.value) omitted.push({ id, provenance: [{ source: omit.source, layer: omit.layer }] })
        }
        return { ...common, mode: "template" as const, customOrder: own.order !== undefined, sections, omitted }
      }))
    },
  }
}
