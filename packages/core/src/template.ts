import { resolveExampleAsset } from "./example-convention.js"
import { initialDocumentState } from "./context.js"
import type { DocumentStateDerivations } from "./content-schema.js"
import {
  createGenerationExecutor,
  isPreparedSection,
  type GenerationExecutor,
} from "./generation.js"
import { validateContentDerivation } from "./content-derivation.js"
import { projectCallbackContent } from "./bound-tabs.js"
import { dimensionContext, documentDimensions, scopedContext } from "./dimension-context.js"
import {
  canonicalJson,
  conditionReferences,
  type Condition,
  createDimensionRegistry,
  matchesCondition,
  type RegisteredDimension,
} from "@docs-sdk-dev/reader"
import { projectExample, type DefinedExample } from "./source-reference.js"
import { projectBlockValues } from "./markdown.js"
import { copyPlainParagraph } from "./markdown-parser.js"
import {
  hasValueToken,
  resolveValue,
  type ValueEnvironment,
  type ValueReference,
} from "./values.js"
import {
  bindArguments,
  type Arguments,
  type DocumentInputs,
  isComputeArguments,
  isDocumentProps,
  isContentTree,
  type DocumentProp,
  record,
  type ContentTree,
  type LiteralBlock,
} from "./content-schema.js"
import { blockLosses, composeContent, composeView } from "@docs-sdk-dev/reader/composition"
import { type ComponentRegistry } from "./components.js"
import {
  bindingMarkup,
  compileMarkdown,
  prepareIncludes,
  type ResolveMdxFact,
  type ResolveDocumentInclude,
  type ResolvePackageInclude,
  projectContentBlocks,
  type ResolveLink,
} from "./markdown.js"
import {
  DocsError,
  type AccessOrigin,
  type Artifact,
  type Collection,
  type Content,
  type ContentScope,
  type Contents,
  type Document,
  type Entry,
  type Identity,
  type ProjectionLoss,
  type Provenance,
  type ReadSource,
  type SectionOverride,
  type Template,
  type TemplateConfig,
  type Widget,
} from "./model.js"
import { accessRules, type AccessRule, type AccessRules } from "./access.js"
import { contentAccessSegments, markdownAccessSegments, sectionAccess } from "./access-content.js"
import {
  mergePagePresentation,
  presentationItemsProblem,
  validDocumentMotion,
  type ScopedDefaultOrigin,
} from "./folder-defaults.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { parsePageFrontmatter } from "./pages.js"
import { isSoftwarePackageName } from "@docs-sdk-dev/reader"
import { isEntityId, type Context } from "./semantic.js"
import { createSemanticReader, documentKey } from "@docs-sdk-dev/reader"
import {
  splitDocumentMetadata,
  validateMetadataDisplay,
  validateMetadataInput,
} from "./metadata-authoring.js"
import { isRecord } from "./is-record.js"

function availabilityRequirements(input: unknown, source: string): Context {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !Object.keys(input).length ||
    Object.entries(input).some(([key, value]) => !key || typeof value !== "string" || !value)
  )
    throw new DocsError(
      "DOCS_PAGE_AVAILABILITY_INVALID",
      "Map Dimension names to required values.",
      {
        source,
        field: "availability",
      },
    )
  return input as Context
}

type DocumentValues = Pick<ValueEnvironment, "props" | "state" | "data"> & {
  inputs?: DocumentInputs
  derivedState?: DocumentStateDerivations
}

export interface PageInput {
  draft?: boolean
  props?: Record<string, DocumentProp> | StandardSchemaV1<unknown, Arguments>
  state?: Arguments
  derivedState?: DocumentStateDerivations
  availability?: Record<string, string>
  when?: Condition
  access?: AccessRule
  editionAccess?: AccessRule
  inheritedAccess?: AccessRules
  contextScope?: ContentScope
  defaultOrigins?: readonly ScopedDefaultOrigin[]
  navigationHidden?: boolean
  outline?: import("@docs-sdk-dev/reader").OutlineSetting
  scopedComponents?: readonly string[]
  metadataSchema?: string
  accessOrigins?: readonly AccessOrigin[]
  sectionAccess?: Readonly<Record<string, AccessRule>>
  id: string
  scope: string
  title: string
  file: string
  /** Revision supplied by the producer for a virtual native document. */
  sourceRevision?: string
  provenance?: readonly Provenance[]
  nativeView?: Document["nativeView"]
  description?: string
  metadata?: Document["metadata"]
  showMetadata?: readonly string[]
  dimensions?: Record<string, string>
  dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  slug?: string
  placementRoute?: string
  legacyIndex?: true
  routeParameters?: Readonly<Record<string, string>>
  routeDimensions?: Readonly<Record<string, string>>
  meta?: Record<string, unknown>
  references?: Document["references"]
  derivedFrom?: Document["derivedFrom"]
  git?: Provenance["git"]
  /** Prepared source with the original line numbers, e.g. after blanking frontmatter. */
  text?: string
  /** Display the body as written, without value tokens, includes or directives. Use for content the project did not author. */
  literal?: boolean
  content?: ContentTree
  /** Upstream facts that supplied the native body. */
  contentDependencies?: readonly string[]
  /** Ordered producer-side fragments used by an authored document view. */
  parts?: readonly Content[]
}

function withNativeView(
  document: Document,
  { nativeView, file }: Pick<PageInput, "nativeView" | "file">,
): Document {
  if (!nativeView) return document
  const portable =
    nativeView.semantic ||
    document.sections.some((section) =>
      section.artifacts.some((artifact) => artifact.markdown.trim()),
    )
  const first = document.sections.find((section) => section.artifacts.length > 0)
  const [artifact, ...rest] = first?.artifacts ?? []
  if (!first || !artifact) return { ...document, nativeView }
  const loss: ProjectionLoss = {
    kind: "native-view",
    target: "markdown",
    severity: portable ? "info" : "warning",
    source: file,
    message: portable
      ? "The native Web view may include presentation and interactions outside the authored projection."
      : "The native Web view has no portable body or Markdown projection.",
  }
  const sections = document.sections.map((section) =>
    section === first
      ? {
          ...section,
          artifacts: [{ ...artifact, losses: [...(artifact.losses ?? []), loss] }, ...rest],
        }
      : section,
  )
  return { ...document, nativeView, sections }
}

export const markdown = (text: string, source?: string) => ({ markdown: text, source })
export async function bindDocumentProps(
  page: Pick<PageInput, "props" | "content" | "file">,
  args?: Arguments,
  location: { source: string; line?: number; field?: string } = {
    source: page.file,
    field: "props",
  },
): Promise<Arguments | undefined> {
  if (page.props && page.content?.parameters)
    throw new DocsError("DOCS_CONTENT_ARGUMENT", "Declare props once for a document.", location)
  const declaration = page.props ?? page.content?.parameters
  if (!declaration && args === undefined) return
  if (!declaration || isDocumentProps(declaration))
    return bindArguments(page.file, declaration, args, location)
  if ("~standard" in declaration && typeof declaration["~standard"].validate === "function") {
    const result = await declaration["~standard"].validate(args ?? {})
    if (result.issues)
      throw new DocsError(
        "DOCS_CONTENT_ARGUMENT",
        result.issues.map(({ message }) => message).join(", "),
        location,
      )
    if (record(result.value) && isComputeArguments(result.value)) return result.value
  }
  throw new DocsError(
    "DOCS_CONTENT_ARGUMENT",
    "Document props must declare JSON fields or validate to a JSON object.",
    location,
  )
}

export const defineDocument = <const Page extends PageInput>(page: Page): Page => page

/**
 * A Markdown code span that shows `text` exactly: the backtick run around it is longer than any run inside, and a
 * space pads text that starts or ends with a backtick (CommonMark strips one such space on each side).
 */
export function inlineCode(text: string) {
  const fence = "`".repeat(
    Math.max(0, ...[...text.matchAll(/`+/g)].map((match) => match[0].length)) + 1,
  )
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : ""
  return `${fence}${pad}${text}${pad}${fence}`
}
type TemplateSection<Data> = Template<Data>["sections"][number]
type SectionInput<Data> = Parameters<TemplateSection<Data>["build"]>[0]
type SectionValue = Contents | string | null
type SectionContent<Data> = SectionValue | ((input: SectionInput<Data>) => SectionValue)
type ContentSection<Data> = Omit<TemplateSection<Data>, "build" | "prepare"> & {
  content: SectionContent<Data>
}
type OpenSection<Data> = TemplateSection<Data> | ContentSection<Data>

type TemplateSource = string | import("./source-reference.js").FileSource
export type TemplateDefinition<Data> = Omit<Template<Data>, "id" | "source"> & {
  id?: string
  source?: string
  extends?: TemplateDefinition<Data>
  order?: readonly string[]
}
type TemplateDeclaration<Data> = Omit<TemplateDefinition<Data>, "sections" | "source"> & {
  source?: TemplateSource
  sections:
    | readonly OpenSection<Data>[]
    | Readonly<
        Record<
          string,
          | SectionContent<Data>
          | Omit<TemplateSection<Data>, "id">
          | Omit<ContentSection<Data>, "id">
        >
      >
}

function sectionBody<Data>(part: SectionContent<Data>): TemplateSection<Data>["build"] {
  const project = (value: SectionValue) => (typeof value === "string" ? markdown(value) : value)
  return typeof part === "function" ? (input) => project(part(input)) : () => project(part)
}

function normalizeSection<Data>(section: OpenSection<Data>): TemplateSection<Data> {
  if ("build" in section) return section
  const { content, ...metadata } = section
  return { ...metadata, build: sectionBody(content) }
}

function hasTemplateIdentity<Data>(template: TemplateDefinition<Data>): template is Template<Data> {
  return (
    template.id !== undefined &&
    template.source !== undefined &&
    template.extends === undefined &&
    template.order === undefined
  )
}

/** Declare sections by name, with static content, a callback, or the full section contract. */
export function defineTemplate<
  Schema extends StandardSchemaV1,
  Data = NonNullable<Schema["~standard"]["types"]>["output"],
>(
  declaration: TemplateDeclaration<Data> & {
    schema: Schema & StandardSchemaV1<unknown, Data>
    id: string
    source: TemplateSource
    extends?: Template<Data>
  },
): Template<Data> & { schema: Schema }
export function defineTemplate<
  Schema extends StandardSchemaV1,
  Data = NonNullable<Schema["~standard"]["types"]>["output"],
>(
  declaration: TemplateDeclaration<Data> & { schema: Schema & StandardSchemaV1<unknown, Data> },
): TemplateDefinition<Data> & { schema: Schema }
export function defineTemplate<Data>(
  declaration: TemplateDeclaration<Data> & {
    id: string
    source: TemplateSource
    extends?: Template<Data>
  },
): Template<Data>
export function defineTemplate<Data>(
  declaration: TemplateDeclaration<Data>,
): TemplateDefinition<Data>
export function defineTemplate<Data>(
  declaration: TemplateDeclaration<Data>,
): TemplateDefinition<Data> {
  const { sections: parts, source, ...metadata } = declaration
  const sections = Array.isArray(parts)
    ? parts.map((part: OpenSection<Data>) => normalizeSection(part))
    : Object.entries(parts).map(([id, part]) => {
        if (part && typeof part === "object" && ("build" in part || "content" in part))
          return normalizeSection<Data>({ ...part, id })
        return { id, build: sectionBody<Data>(part) }
      })
  const definition = {
    ...metadata,
    source: typeof source === "string" ? source : source?.path,
    sections,
  }
  return definition.id !== undefined &&
    definition.source !== undefined &&
    (!definition.extends || hasTemplateIdentity(definition.extends))
    ? resolveTemplateDefinition(definition, { id: definition.id, source: definition.source })
    : definition
}

/** Supply the identity and provenance of a convention-discovered definition. */
export function resolveTemplateDefinition<Data>(
  definition: TemplateDefinition<Data>,
  inferred: { id: string; source: string },
  resolveBase?: (base: TemplateDefinition<Data>) => Template<Data>,
): Template<Data> {
  const { extends: base, order, sections, ...metadata } = definition
  const info = {
    ...metadata,
    id: metadata.id ?? inferred.id,
    source: metadata.source ?? inferred.source,
  }
  if (info.motion !== undefined && !validDocumentMotion(info.motion))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Invalid document motion policy.", {
      source: info.source,
      field: "motion",
    })
  if (info.presentation !== undefined) {
    const problem = !isRecord(info.presentation)
      ? "presentation must be an object with items."
      : Object.keys(info.presentation).some((key) => key !== "items")
        ? "A template presentation only sets items."
        : presentationItemsProblem(info.presentation.items)
    if (problem)
      throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", problem, {
        source: info.source,
        field: "presentation",
      })
  }
  if (base) {
    const parent = resolveBase ? resolveBase(base) : hasTemplateIdentity(base) ? base : undefined
    if (!parent)
      throw new DocsError(
        "DOCS_TEMPLATE_UNKNOWN",
        "Discover the base template or declare its ID and source.",
        { source: info.source },
      )
    const presentation = mergePagePresentation(parent.presentation, info.presentation)
    return {
      ...extendTemplate(parent, { ...info, sections, order }),
      ...info,
      ...(presentation && { presentation }),
    }
  }
  const ids = sections.map((section) => section.id)
  if (new Set(ids).size !== ids.length)
    throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated section in template definition.", {
      source: info.source,
    })
  const byId = new Map(sections.map((section) => [section.id, section]))
  return {
    ...info,
    sections: order ? resolveOrder(ids, order, info.source).map((id) => byId.get(id)!) : sections,
  }
}

/** Replace named sections in place and append new sections, with the same ordering rules as template configuration. */
export function extendTemplate<Data>(
  base: Template<Data>,
  extension: {
    id?: string
    source: string
    revision?: string
    sections: Template<Data>["sections"]
    order?: readonly string[]
  },
): Template<Data> {
  const ancestors = [
    ...(base.ancestors ?? []),
    { id: base.id, source: base.source, revision: base.revision },
  ]
  if (ancestors.some((parent) => parent.id === extension.id && parent.source === extension.source))
    throw new DocsError(
      "DOCS_TEMPLATE_INVALID_CONFIG",
      "Template inheritance repeats the same definition.",
      { source: extension.source },
    )
  const sections = new Map(base.sections.map((section) => [section.id, section]))
  for (const group of [base.sections, extension.sections]) {
    if (new Set(group.map((section) => section.id)).size !== group.length)
      throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated section in template definition.", {
        source: extension.source,
      })
  }
  for (const section of extension.sections) {
    const previous = sections.get(section.id)
    const inheritedAccess = [
      ...(previous?.inheritedAccess ?? []),
      ...accessRules(previous?.access, base.source),
      ...(section.inheritedAccess ?? []),
    ]
    sections.set(section.id, inheritedAccess.length ? { ...section, inheritedAccess } : section)
  }
  const order = resolveOrder([...sections.keys()], extension.order ?? [], extension.source)
  return {
    ...base,
    ancestors,
    id: extension.id ?? base.id,
    source: extension.source,
    revision: extension.revision,
    sections: order.map((id) => sections.get(id)!),
  }
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const dimensionValue = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/

function invalid(message: string, source: string, field?: string): never {
  throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", message, { source, field })
}

function validateTemplateContract(contract: unknown, source: string) {
  if (contract === undefined) return
  if (!isRecord(contract)) invalid("Expected a template contract object.", source, "contract")
  if (
    contract.entityType !== undefined &&
    (typeof contract.entityType !== "string" || !contract.entityType.trim())
  )
    invalid("Expected a non-empty entity type.", source, "contract.entityType")
  const targets = contract.requiredProjections
  if (
    targets !== undefined &&
    (!Array.isArray(targets) ||
      targets.some((target) => target !== "web" && target !== "markdown") ||
      new Set(targets).size !== targets.length)
  )
    invalid(
      "Expected distinct projection targets (web or markdown).",
      source,
      "contract.requiredProjections",
    )
}

function checkContent(value: unknown) {
  if (isRecord(value)) accessRules(value.access)
  if (isRecord(value) && ("include" in value || "reference" in value)) {
    if (value.source !== undefined && typeof value.source !== "string") return false
    const kind = "include" in value ? "include" : "reference"
    const target = value[kind]
    if (
      !isRecord(target) ||
      Object.keys(value).some(
        (key) =>
          key !== kind &&
          key !== "source" &&
          key !== "access" &&
          !(kind === "include" && ["with", "key", "dimensions"].includes(key)),
      )
    )
      return false
    const only = (...keys: string[]) => Object.keys(target).every((key) => keys.includes(key))
    if (kind === "reference")
      return (
        only("entity", "select", "factRevision") &&
        typeof target.entity === "string" &&
        isEntityId(target.entity) &&
        (target.select === undefined || typeof target.select === "string") &&
        (target.factRevision === undefined || typeof target.factRevision === "string")
      )
    if (
      (value.with !== undefined && !isComputeArguments(value.with)) ||
      (value.key !== undefined && (typeof value.key !== "string" || !/^[\w-]+$/.test(value.key))) ||
      (value.dimensions !== undefined &&
        (!isRecord(value.dimensions) ||
          Object.entries(value.dimensions).some(
            ([name, pin]) => !name.trim() || typeof pin !== "string" || !pin.trim(),
          )))
    )
      return false
    if ("package" in target)
      return (
        only("package", "export") &&
        typeof target.package === "string" &&
        isSoftwarePackageName(target.package) &&
        typeof target.export === "string" &&
        !!target.export.trim()
      )
    return (
      only("scope", "id", "section") &&
      typeof target.scope === "string" &&
      target.scope.split("/").every((part) => identifier.test(part)) &&
      typeof target.id === "string" &&
      identifier.test(target.id) &&
      (target.section === undefined ||
        (typeof target.section === "string" && identifier.test(target.section)))
    )
  }
  return (
    isRecord(value) &&
    (isContentTree(value) ||
      (typeof value.file === "string" &&
        value.file.length > 0 &&
        Object.keys(value).every((key) => key === "file" || key === "access")) ||
      (typeof value.markdown === "string" &&
        (value.source === undefined || typeof value.source === "string") &&
        Object.keys(value).every(
          (key) =>
            key === "markdown" ||
            key === "source" ||
            key === "access" ||
            (key === "literal" && typeof value.literal === "boolean"),
        )))
  )
}

export function resolveOrder(ids: readonly string[], order: unknown, source: string) {
  if (!Array.isArray(order)) invalid("Expected a section ID array.", source, "order")
  const valid = new Set(ids)
  const encountered = new Set<string>()
  for (const [index, id] of (order as unknown[]).entries()) {
    if (typeof id !== "string" || !valid.has(id))
      throw new DocsError("DOCS_SECTION_UNKNOWN", `Unknown section ${String(id)}.`, {
        source,
        field: `order.${index}`,
      })
    if (encountered.has(id))
      throw new DocsError("DOCS_SECTION_DUPLICATE", `Repeated section ${id}.`, {
        source,
        section: id,
        field: `order.${index}`,
      })
    encountered.add(id)
  }
  return [...encountered, ...ids.filter((id) => !encountered.has(id))]
}

function insertSections(order: readonly string[], config: TemplateConfig) {
  const before = new Map<string, string[]>()
  const after = new Map<string, string[]>()
  for (const [id, { position }] of Object.entries(config.sections ?? {})) {
    if (!position) continue
    const anchor = position.before ?? position.after!
    const positions = position.before === undefined ? after : before
    const siblings = positions.get(anchor) ?? []
    siblings.push(id)
    positions.set(anchor, siblings)
  }
  return order.flatMap((id) => [...(before.get(id) ?? []), id, ...(after.get(id) ?? [])])
}

export function validateConfig(
  ids: readonly string[],
  value: unknown,
  source: string,
): TemplateConfig {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "order" && key !== "sections"))
    invalid("Expected a template configuration with order and/or sections.", source)
  if (value.order !== undefined) resolveOrder(ids, value.order, source)
  if (value.sections !== undefined) {
    if (!isRecord(value.sections))
      invalid("Expected an object of section overrides.", source, "sections")
    const valid = new Set(ids)
    for (const [id, patch] of Object.entries(value.sections)) {
      if (!isRecord(patch)) invalid("Expected a section override.", source, `sections.${id}`)
      const position = patch.position
      if (position === undefined && !valid.has(id))
        throw new DocsError("DOCS_SECTION_UNKNOWN", `Unknown section ${id}.`, {
          source,
          section: id,
        })
      if (position !== undefined) {
        const field = `sections.${id}.position`
        if (valid.has(id) || !identifier.test(id) || !isRecord(position))
          invalid("Only a new section may declare its position.", source, field)
        const fields = Object.keys(position)
        const anchor = position.before ?? position.after
        if (
          fields.length !== 1 ||
          !["before", "after"].includes(fields[0]!) ||
          typeof anchor !== "string" ||
          !valid.has(anchor)
        )
          invalid("Choose before or after an existing section.", source, field)
        if (!checkContent(patch.replace))
          invalid("A new section requires replacement content.", source, `sections.${id}.replace`)
      }
      for (const [key, field] of Object.entries(patch)) {
        if (key === "position") continue
        if (key === "access") {
          accessRules(field, source)
          continue
        }
        const accepted =
          key === "omit"
            ? typeof field === "boolean"
            : key === "title"
              ? field === null || typeof field === "string"
              : key === "replace"
                ? field === null || field === false || checkContent(field)
                : (key === "before" || key === "after") &&
                  (field === null ||
                    (Array.isArray(field) ? field.every(checkContent) : checkContent(field)))
        if (
          !accepted &&
          !(field === undefined && ["before", "after", "replace", "omit", "title"].includes(key))
        ) {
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
  style === undefined
    ? {}
    : Array.isArray(style)
      ? { order: style as readonly string[] }
      : (style as RouteStyle)

/** An edition's dimensions in URL order: the style's order first, the rest alphabetically. */
export function editionEntries(
  dimensions: Readonly<Record<string, string>>,
  order: readonly string[] = defaultDimensions,
) {
  const rank = (key: string) => {
    const index = order.indexOf(key)
    return index === -1 ? order.length : index
  }
  return Object.entries(dimensions).sort(
    ([left], [right]) => rank(left) - rank(right) || (left < right ? -1 : left > right ? 1 : 0),
  )
}

/**
 * The leading path of an edition in the values style, such as `/fr/v2` (empty for pairs, or with every value omitted).
 * Pages of that edition, its scope roots and its home sit below it.
 */
export function editionPrefix(
  dimensions: Readonly<Record<string, string>>,
  style?: readonly string[] | RouteStyle,
) {
  const { order, editions, omit } = routeStyleOf(style)
  if (editions !== "values") return ""
  return editionEntries(dimensions, order)
    .filter(([key, value]) => omit?.[key] !== value)
    .map(([, value]) => `/${value}`)
    .join("")
}

/**
 * An edition's URL names each dimension and its value as path segments, in the project's dimension order:
 * `/cli/version/v2/locale/fr/install/`. A page without editions is `/<scope>/<slug>/`. With the values style the
 * values lead instead, `/v2/fr/cli/install/`, and `omit` leaves default values out.
 */
export function editionRoute(
  identity: Identity,
  slug: string,
  style: readonly string[] | RouteStyle = defaultDimensions,
  placementRoute?: string,
  routeDimensions?: Readonly<Record<string, string>>,
) {
  return routeFor(identity, slug, "", routeStyleOf(style), placementRoute, routeDimensions)
}
function routeFor(
  identity: Identity,
  slug: string,
  source: string,
  style: RouteStyle,
  placementRoute?: string,
  routeDimensions?: Readonly<Record<string, string>>,
) {
  if (
    !identity.scope.split("/").every((part) => identifier.test(part)) ||
    !identifier.test(identity.id) ||
    !identifier.test(slug)
  )
    invalid("Invalid scope, ID or slug.", source)
  const edition = editionEntries(identity.dimensions ?? {}, style.order).filter(
    ([key]) => !Object.hasOwn(routeDimensions ?? {}, key),
  )
  if (edition.some(([key, value]) => !identifier.test(key) || !dimensionValue.test(value)))
    invalid("Invalid dimension name or value.", source)
  let prefix = "/" + identity.scope
  if (placementRoute === "/") {
    const kept = edition.filter(([key, value]) => style.omit?.[key] !== value)
    const parts = kept.flatMap(([key, value]) =>
      style.editions === "values" ? [value] : [key, value],
    )
    return parts.length ? "/" + parts.join("/") + "/" : "/"
  }
  if (placementRoute !== undefined) {
    const parts = placementRoute.split("/")
    if (
      parts.shift() !== "" ||
      parts.pop() !== "" ||
      !parts.length ||
      !parts.every((part) => identifier.test(part))
    )
      invalid("Expected an absolute directory route for the view.", source)
    slug = parts.pop()!
    prefix = parts.length ? "/" + parts.join("/") : ""
  }
  const kept = edition.filter(([key, value]) => style.omit?.[key] !== value)
  if (style.editions === "values")
    return `${kept.map(([, value]) => `/${value}`).join("")}${prefix}/${slug}/`
  const path = kept.map(([key, value]) => `/${key}/${value}`).join("")
  return `${prefix}${path}/${slug}/`
}

function array(contents: Contents | null | undefined): readonly Content[] {
  return contents == null
    ? []
    : Array.isArray(contents)
      ? (contents as readonly Content[])
      : [contents as Content]
}

function checkWidget(widget: Widget, markdown: string, source: string, section?: string) {
  const location = { source, section }
  if (
    !isRecord(widget) ||
    typeof widget.name !== "string" ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(widget.name)
  )
    throw new DocsError(
      "DOCS_TEMPLATE_INVALID_CONFIG",
      "A widget name is lowercase words joined by hyphens, such as api-request.",
      location,
    )
  if (
    !isRecord(widget.props) ||
    typeof widget.description !== "string" ||
    !widget.description.trim()
  )
    throw new DocsError(
      "DOCS_TEMPLATE_INVALID_CONFIG",
      `The ${widget.name} widget needs props and a description.`,
      location,
    )
  // A fragment without text is dropped from its section, so the widget would vanish without a trace.
  if (!markdown.trim())
    throw new DocsError(
      "DOCS_PROJECTION_MISSING",
      `The ${widget.name} widget needs Markdown text around it.`,
      location,
    )
}
const attribute = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
/** The empty element a Web host mounts a widget into. Its props are JSON in an attribute, so the page's text never holds them. */
const widgetHtml = (widget: Widget) =>
  `\n<div data-docs-widget="${widget.name}" data-docs-props="${attribute(JSON.stringify(widget.props))}"></div>`

type Projection = ReturnType<typeof compileMarkdown>
export interface ProjectionCache {
  get(key: string): Projection | undefined
  set(key: string, value: Projection): unknown
}

/** Reuse Markdown projections across compilations in one host, retaining the most recently used entries. */
export function createProjectionCache(capacity = 2048) {
  if (!Number.isSafeInteger(capacity) || capacity < 1)
    throw new RangeError("Expected a positive projection cache capacity.")
  const entries = new Map<string, ReturnType<typeof compileMarkdown>>()
  let hits = 0,
    misses = 0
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

export function createCompiler(
  read: ReadSource,
  cache: ProjectionCache = new Map(),
  resolveLink?: ResolveLink,
  options: {
    /** Dimension order in edition URLs; defaults to version, then locale. */ dimensions?: readonly string[]
    /** How edition URLs spell dimensions (pairs or values) and which default values they omit; see `RouteStyle`. */
    routes?: Pick<RouteStyle, "editions" | "omit">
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
    resolveCode?: import("./markdown-includes.js").ResolveCodeSource
    dimensionDefinitions?: (identity: Identity) => readonly RegisteredDimension[]
    dimensionProjections?: ReturnType<typeof createDimensionRegistry>["projections"]
    contextBridge?: import("./context.js").PublishedContext
    sectionGeneration?: {
      executor: GenerationExecutor
      authority?: string
      revision?: string
    }
    values?: ValueEnvironment
    namedValues?(source: string): Pick<ValueEnvironment, "named" | "namedOrigins">
    documentProps?: Arguments
    validateAccess?(rules: AccessRules, source: string): void
    recordAccessContexts?: boolean
    renderPlan?: boolean
    editorSource?: boolean
    captureTree?: (tree: ReturnType<typeof import("./markdown-mdx.js").parseMdx>) => void
    parsePlainMarkdown?: Parameters<typeof compileMarkdown>[10]
    componentsRevision?: string
    includeDrafts?: boolean
    entryDefaults?<Data>(scope: string, entry: Entry<Data>): Entry<Data>
    validateEntryMetadata?<Data>(scope: string, entry: Entry<Data>): Promise<Entry<Data>>
  } = {},
) {
  function includeEntry(entry: Entry<unknown>, source?: string) {
    if (entry.draft !== undefined && typeof entry.draft !== "boolean")
      throw new DocsError("DOCS_PAGE_INVALID", "draft must be a boolean.", {
        source: entry.source ?? source,
        field: "draft",
      })
    return options.includeDrafts === true || entry.draft !== true
  }
  const entryDefaults = options.entryDefaults
  const validateEntryMetadata = options.validateEntryMetadata
  const configuredDimensions = options.dimensionDefinitions
  const conditionProjections = options.dimensionProjections
  function validateAccess(rules: AccessRules, source: string) {
    if (rules.length) options.validateAccess?.(rules, source)
  }
  function declaration(value: unknown, source: string) {
    const rules = accessRules(value, source)
    validateAccess(rules, source)
    return rules
  }
  function validateOrigins(origins: readonly AccessOrigin[] | undefined, source: string) {
    for (const origin of origins ?? []) validateAccess(origin.rules, source)
    return origins ?? []
  }
  function dependencyContexts(
    known: Iterable<readonly [string, Context]>,
    unknown: Iterable<string> = [],
  ): Pick<Artifact, "dependencyContexts"> {
    if (!options.recordAccessContexts) return {}
    const excluded = new Set(unknown)
    const entries = new Map<string, Context[]>()
    for (const [id, context] of known) {
      if (excluded.has(id)) continue
      const contexts = entries.get(id) ?? []
      contexts.push(context)
      entries.set(id, contexts)
    }
    return entries.size ? { dependencyContexts: Object.fromEntries(entries) } : {}
  }
  function compositionContexts(
    dependencies: ReturnType<typeof composeContent>["dependencies"],
    facts: typeof options.facts,
    context: Context,
  ) {
    if (!options.recordAccessContexts) return []
    return dependencies.flatMap(({ entity }) => {
      const result = facts?.resolve(entity, context)
      return result?.status === "exact" ? [[entity, result.value.context] as const] : []
    })
  }
  const sectionGeneration = options.sectionGeneration
  const components = options.components?.size ? options.components : undefined
  const registeredAssets = components?.get("Example")?.exampleAssets
  const grouped =
    registeredAssets && [...registeredAssets.values()].some((asset) => asset.example.variants)
  const scopedRegistries = new Map<string, ComponentRegistry>()
  const preparedAssets = new Map<DefinedExample, DefinedExample>()
  const compiledVariants = new WeakSet<NonNullable<DefinedExample["example"]["variants"]>>()
  function selectExample(asset: DefinedExample, effective: Record<string, string>) {
    if (!asset.example.variants) return asset
    if (compiledVariants.has(asset.example.variants)) return projectExample(asset, effective)
    let prepared = preparedAssets.get(asset)
    if (!prepared) {
      function fallbackHtml(
        markdown: string,
        blocks: readonly LiteralBlock[] | undefined,
        source: string,
      ) {
        if (blocks)
          return projectContentBlocks(blocks, undefined, source, [], undefined, resolveLink).html
        // Page compilers share projections. Only plain fallbacks are independent of the route resolver.
        const key = JSON.stringify(["example-fallback", source, markdown])
        const cached = cache.get(key)
        if (cached) return cached.html
        const projection = compileMarkdown(markdown, source + ".md")
        cache.set(key, projection)
        return projection.html
      }
      const variants = asset.example.variants.map((variant) => ({
        ...variant,
        fallbackHtml: fallbackHtml(variant.markdown, variant.fallbackBlocks, variant.source),
      }))
      const groupFallbackHtml = fallbackHtml(
        asset.markdown,
        asset.fallbackBlocks,
        asset.source ?? asset.example.source,
      )
      compiledVariants.add(variants)
      prepared = { ...asset, example: { ...asset.example, groupFallbackHtml, variants } }
      preparedAssets.set(asset, prepared)
    }
    return projectExample(prepared, effective)
  }
  const style: RouteStyle = { order: options.dimensions ?? defaultDimensions, ...options.routes }
  function projection(
    identity: Identity,
    definitions = options.dimensionDefinitions?.(identity),
    scope?: ContentScope,
    source?: string,
  ) {
    const dimensions = definitions ?? []
    return {
      context: {
        ...Object.fromEntries(
          dimensions
            .filter((axis) => axis.default !== undefined)
            .map((axis) => [axis.name, axis.default!]),
        ),
        ...scope?.values,
        ...identity.dimensions,
      },
      bridge: scopedContext(dimensionContext(dimensions, options.contextBridge), scope, source),
    }
  }
  function valueProjection(
    context: Record<string, string>,
    source: string,
    documentValues?: DocumentValues,
  ) {
    const provenance: Provenance[] = []
    const entities = new Set<string>()
    const reads: import("./values.js").ValueObservation[] = []
    const named = options.namedValues?.(source) ?? options.values
    const data = documentValues?.data ?? options.values?.data
    function readValue(
      ref: ValueReference,
      line?: number,
      params?: import("./content-schema.js").Arguments,
      local?: Record<string, string>,
    ) {
      const reference =
        ref.kind === "value" &&
        !Object.hasOwn(named?.named ?? {}, ref.key) &&
        record(data) &&
        Object.hasOwn(data, ref.key)
          ? { ...ref, kind: "data" as const }
          : ref
      const result = resolveValue(
        reference,
        {
          ...options.values,
          ...named,
          params: params ?? options.values?.params,
          props: documentValues?.props ?? options.values?.props,
          state: documentValues?.state ?? options.values?.state,
          data,
          context: { ...options.values?.context, ...context, ...local },
        },
        { source, line },
        (id, select) => {
          const fact = options.facts?.resolve(id, { ...context, ...local })
          if (fact?.status !== "exact")
            throw new DocsError("DOCS_VALUE_MISSING", id + ": " + (fact?.status ?? "not-found"), {
              source,
              line,
            })
          const selected = select
            ? resolveValue(
                { kind: "data", key: select },
                { data: fact.value.data as import("./content-schema.js").JsonValue },
                { source, line },
              ).value
            : fact.value.data
          return {
            value: selected as import("./content-schema.js").JsonValue,
            variant: fact.value.variantId,
            provenance: fact.value.provenance,
            entities: [id],
          }
        },
      )
      reads.push(...(result.reads ?? []))
      provenance.push(...(result.provenance ?? []))
      for (const id of result.entities ?? []) entities.add(id)
      return result.value
    }
    const projections = {
      ...options.projections,
      observeValue(
        ref: ValueReference,
        value: import("./content-schema.js").JsonValue,
        variant?: string,
      ) {
        reads.push({ ref, value, ...(variant && { variant }) })
        options.projections?.observeValue?.(ref, value, variant)
      },
      value: (ref: ValueReference, args: import("./content-schema.js").Arguments) =>
        readValue(ref, undefined, args),
    }
    return { readValue, provenance, entities, projections, reads, named: named?.named }
  }

  function fileAccess(text: string, source: string) {
    if (!/^(?:\ufeff)?---[ \t]*\r?\n/.test(text)) return undefined
    const header = /^(?:\ufeff)?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)?.[1]
    if (
      header === undefined
        ? !/^[ \t]*["']?(?:access|editionAccess|sectionAccess)["']?[ \t]*:/m.test(text)
        : !/[:{}]/.test(header)
    )
      return undefined
    const lines = text.split("\n")
    const { values, end } = parsePageFrontmatter(lines, source)
    if (
      values.access === undefined &&
      values.editionAccess === undefined &&
      values.sectionAccess === undefined
    )
      return undefined
    const access = declaration(values.access, source)
    const editionAccess = declaration(values.editionAccess, source)
    const sections = sectionAccess(
      values.sectionAccess as PageInput["sectionAccess"],
      ["body"],
      source,
    )
    for (const rules of sections.values()) validateAccess(rules, source)
    return {
      access,
      editionAccess,
      sectionAccess: sections.get("body") ?? [],
      text: "\n".repeat(end) + lines.slice(end).join("\n"),
    }
  }

  async function fragments(
    content: Content,
    assembly: Provenance,
    section?: string,
    headingLevel?: number,
    text?: string,
    footnoteScope?: string,
    context: Record<string, string> = {},
    bridge = options.contextBridge,
    captured?: Awaited<ReturnType<ReadSource>>,
    settings?: {
      scopedComponents?: readonly string[]
      contextScope?: ContentScope
      documentValues?: DocumentValues
      onExampleCondition?: (when: Condition, source: string) => void
      editorSource?: boolean
      literal?: boolean
    },
  ): Promise<Artifact[]> {
    const source = "file" in content ? content.file : (content.source ?? assembly.source)
    const example =
      "exampleRef" in content && content.exampleRef
        ? resolveExampleAsset(registeredAssets, content.exampleRef, { source })?.example
        : "example" in content
          ? content.example
          : undefined
    if (example?.when) {
      settings?.onExampleCondition?.(example.when, source)
      const local = Object.fromEntries(
        Object.entries(content.contextScope?.values ?? {}).filter(
          ([key]) => !settings?.contextScope?.locked?.includes(key),
        ),
      )
      if (
        !matchesCondition(example.when, { ...context, ...settings?.contextScope?.values, ...local })
      )
        return []
    }
    const rules = declaration(content.access, source)
    const file = "file" in content ? (captured ?? (await read(source))) : undefined
    const input = text ?? file?.text ?? ("markdown" in content ? content.markdown : undefined)
    // Literal Markdown declares no access of its own. Its directives stay visible text.
    const literal = ("literal" in content && content.literal === true) || settings?.literal === true
    const own =
      text === undefined && input !== undefined && !literal ? fileAccess(input, source) : undefined
    const inherited = own
      ? [...rules, ...own.access, ...own.editionAccess, ...own.sectionAccess]
      : rules
    const markdown =
      input === undefined || literal
        ? undefined
        : markdownAccessSegments(own?.text ?? input, source)
    const blocks = "blocks" in content ? contentAccessSegments(content, source) : undefined
    const addAccess = (
      artifact: Artifact,
      additional: AccessRules = [],
      blockId?: string,
    ): Artifact => {
      const access = [...inherited, ...additional, ...(artifact.access ?? [])]
      validateAccess(additional, source)
      return access.length ? { ...artifact, access, ...(blockId && { blockId }) } : artifact
    }
    if (
      markdown &&
      (("example" in content && content.example) || ("widget" in content && content.widget))
    )
      throw new DocsError(
        "DOCS_ACCESS_UNSUPPORTED",
        "Apply access to the whole fragment that owns the widget or example.",
        { source },
      )
    if (markdown)
      return Promise.all(
        markdown.map(async ({ text, access }, index) =>
          addAccess(
            await fragment(
              content,
              assembly,
              section,
              headingLevel,
              text,
              `${footnoteScope ?? section ?? "body"}-${index}`,
              context,
              bridge,
              file,
              settings && { ...settings, editorSource: false },
            ),
            access,
          ),
        ),
      )
    if (blocks)
      return Promise.all(
        blocks.map(async ({ content: tree, access, blockId }, index) =>
          addAccess(
            await fragment(
              { ...content, ...tree },
              assembly,
              section,
              headingLevel,
              undefined,
              `${footnoteScope ?? section ?? "body"}-${index}`,
              context,
              bridge,
              undefined,
              settings,
            ),
            access,
            blockId,
          ),
        ),
      )
    return [
      addAccess(
        await fragment(
          content,
          assembly,
          section,
          headingLevel,
          text ?? own?.text,
          footnoteScope,
          context,
          bridge,
          file,
          settings,
        ),
      ),
    ]
  }

  /** `text`, when given, replaces a file's text (such as a page with its frontmatter blanked); the file's revision stays. */
  async function fragment(
    content: Content,
    assembly: Provenance,
    section?: string,
    headingLevel?: number,
    text?: string,
    footnoteScope?: string,
    context: Record<string, string> = {},
    bridge = options.contextBridge,
    file?: Awaited<ReturnType<ReadSource>>,
    settings?: {
      scopedComponents?: readonly string[]
      contextScope?: ContentScope
      documentValues?: DocumentValues
      editorSource?: boolean
      literal?: boolean
    },
  ): Promise<Artifact> {
    const locked = settings?.contextScope?.locked
    const localPlacement = content.contextScope
    const placement = localPlacement && {
      values: Object.fromEntries(
        Object.entries(localPlacement.values).filter(([key]) => !locked?.includes(key)),
      ),
      locked: localPlacement.locked,
    }
    if (placement) context = { ...context, ...placement.values }
    const effective = {
      ...Object.fromEntries(
        Object.entries(options.values?.context ?? {}).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      ),
      ...context,
    }
    let localComponents = components
    if (grouped && components) {
      const key = JSON.stringify(Object.entries(effective).sort(([a], [b]) => a.localeCompare(b)))
      localComponents = scopedRegistries.get(key)
      if (!localComponents) {
        const entry = components.get("Example")!
        localComponents = new Map(components).set("Example", {
          ...entry,
          exampleAssets: new Map(
            [...registeredAssets!].map(([id, asset]) => [id, selectExample(asset, effective)]),
          ),
        })
        scopedRegistries.set(key, localComponents)
      }
    }
    if (settings?.scopedComponents) {
      for (const name of settings.scopedComponents)
        if (!components?.has(name))
          invalid(
            "Unknown component " + name + " in scoped defaults.",
            assembly.source,
            "components",
          )
      const allowed = new Set(settings.scopedComponents)
      localComponents =
        localComponents &&
        new Map(
          [...localComponents].filter(
            ([name, component]) => allowed.has(name) || component.exampleAssets,
          ),
        )
    }
    if ("exampleRef" in content && content.exampleRef) {
      const location = { source: content.source ?? assembly.source }
      const asset = resolveExampleAsset(
        localComponents?.get("Example")?.exampleAssets,
        content.exampleRef,
        location,
      )
      if (!asset)
        throw new DocsError(
          "DOCS_EXAMPLE_INVALID",
          "Unknown example: " + content.exampleRef,
          location,
        )
      content = placement
        ? selectExample(
            { ...asset, example: { ...asset.example, contextScope: placement } },
            effective,
          )
        : asset
    } else if ("example" in content && content.example?.variants)
      content = selectExample(
        placement
          ? { ...content, example: { ...content.example, contextScope: placement } }
          : (content as DefinedExample),
        effective,
      )
    const declaredExample =
      "example" in content && content.example ? (content as DefinedExample) : undefined
    const fallback = declaredExample?.fallbackBlocks
    const source =
      "file" in content
        ? content.file
        : (content.source ?? (fallback && declaredExample?.example.source) ?? assembly.source)
    if ("boundTabs" in content || "dynamicBody" in content) {
      return projectCallbackContent(
        content,
        source,
        placement,
        effective,
        bridge,
        (variant) => valueProjection(variant, source, settings?.documentValues),
        async (tree, variant) => {
          if (contentAccessSegments(tree, source))
            throw new DocsError(
              "DOCS_ACCESS_UNSUPPORTED",
              "Apply access to the enclosing content callback.",
              { source },
            )
          return fragment(
            tree,
            assembly,
            section,
            headingLevel,
            undefined,
            footnoteScope,
            variant,
            bridge,
          )
        },
      )
    }
    if ("blocks" in content) {
      const values = valueProjection(context, source, settings?.documentValues)
      const result = composeContent(
        content,
        { kind: "placement", placement: source },
        context,
        values.projections,
        options.facts,
      )
      const blocks = projectBlockValues(result.content.blocks, values.readValue)
      const losses = blocks.flatMap(blockLosses)
      const rendered = projectContentBlocks(
        blocks,
        undefined,
        source,
        losses,
        undefined,
        resolveLink,
        {
          section,
          headingLevel,
          footnoteScope,
          renderPlan: options.renderPlan,
          templateTable: true,
          renderGroups: result.content.renderGroups,
        },
      )
      const derivedFrom = [
        ...new Set([
          ...(content.derivedFrom ?? []),
          ...result.dependencies.map((dep) => dep.entity),
          ...values.entities,
        ]),
      ]
      return {
        ...rendered,
        ...(values.reads.length && { valueReads: values.reads }),
        losses: [...rendered.losses, ...losses],
        ...(derivedFrom.length && { derivedFrom }),
        ...dependencyContexts(compositionContexts(result.dependencies, options.facts, context), [
          ...(content.derivedFrom ?? []),
          ...values.entities,
        ]),
        example: undefined,
        provenance: [
          { source, ...(content.evidence && { evidence: content.evidence }) },
          assembly,
          ...values.provenance,
          ...result.dependencies.flatMap((dep) => dep.provenance),
        ],
      }
    }
    const binding =
      "include" in content || "reference" in content ? bindingMarkup(content) : undefined
    const loaded = {
      text: text ?? file?.text ?? binding ?? (content as { markdown: string }).markdown,
      revision: file?.revision,
    }
    const values = valueProjection(context, source, settings?.documentValues)
    const data = settings?.documentValues?.data ?? options.values?.data
    const dataKeys = record(data) ? new Set(Object.keys(data)) : undefined
    const includes =
      binding !== undefined ||
      (source.endsWith(".mdx") &&
        /<(?:Include|When|Value|Reference|APIReference)\b|<CodeBlock\s[^>]*\bsrc\s*=|=\{\s*ref\(|\bbind:[\w-]+=/.test(
          loaded.text,
        ))
    const literal = ("literal" in content && content.literal === true) || settings?.literal === true
    const included =
      !fallback &&
      !literal &&
      (includes ||
        hasValueToken(loaded.text, !!dataKeys?.size || !!Object.keys(values.named ?? {}).length) ||
        /^:::(?:scope|example)\s/m.test(loaded.text))
        ? await prepareIncludes(
            loaded.text,
            source,
            headingLevel ?? 1,
            context,
            options.resolvePackageInclude,
            options.resolveDocumentInclude,
            options.resolveFact,
            binding ? undefined : localComponents,
            (ref, line, local) => values.readValue(ref, line, undefined, local),
            !includes && !source.endsWith(".mdx"),
            (component, key, line) => {
              const grant = bridge?.grants[component]
              const spec = bridge?.keys.find((item) => item.id === key)
              if (
                !spec ||
                spec.writable === false ||
                !grant?.read.includes(key) ||
                !grant.write?.includes(key) ||
                grant.scope?.locked?.includes(key)
              )
                throw new DocsError(
                  "DOCS_CONTEXT_UNAUTHORIZED",
                  "Cannot bind " + component + " to " + key,
                  { source, line },
                )
            },
            settings?.documentValues?.state ?? options.values?.state,
            settings?.documentValues?.inputs,
            bridge && new Set(bridge.keys.map(({ id }) => id)),
            dataKeys,
            settings?.documentValues?.derivedState,
            undefined,
            options.resolveCode,
          )
        : undefined
    // Only MDX consults registered components while compiling an unprepared tree. Prepared trees can contain live reads.
    const usesRegistry = source.endsWith(".mdx") && !!localComponents
    // Literal examples of value tokens also trigger preparation. Only expanded
    // external content can introduce positions from another source file.
    const editorRevision =
      settings?.editorSource &&
      !included?.receipts.length &&
      !fallback &&
      file?.revision &&
      /^[a-f0-9]{64}$/.test(file.revision)
        ? file.revision
        : undefined
    const reusable =
      !options.captureTree &&
      !fallback &&
      !included &&
      (!resolveLink || options.linkRevision !== undefined) &&
      (!usesRegistry || options.componentsRevision !== undefined)
    const key = JSON.stringify([
      source,
      loaded.text,
      section,
      headingLevel,
      resolveLink ? options.linkRevision : null,
      footnoteScope,
      usesRegistry
        ? [
            options.componentsRevision,
            assembly.source,
            [...localComponents!.keys()].sort(),
            Object.entries(effective).sort(([a], [b]) => a.localeCompare(b)),
          ]
        : null,
      !!options.renderPlan,
      ...(editorRevision ? ["editor-source", editorRevision] : []),
    ])
    let rendered = reusable ? cache.get(key) : undefined
    if (!rendered) {
      if (fallback) {
        const losses = fallback.flatMap(blockLosses)
        const projected = projectContentBlocks(
          fallback,
          undefined,
          source,
          losses,
          undefined,
          resolveLink,
          { section, headingLevel, footnoteScope, renderPlan: options.renderPlan },
        )
        rendered = { ...projected, losses: [...projected.losses, ...losses] }
      } else
        rendered = compileMarkdown(
          loaded.text,
          source,
          section,
          headingLevel,
          resolveLink,
          footnoteScope,
          localComponents,
          included?.tree,
          options.renderPlan,
          options.captureTree,
          source.endsWith(".md") ? options.parsePlainMarkdown : undefined,
          editorRevision,
        )
      if (reusable) cache.set(key, rendered)
    }
    const widget = "widget" in content ? content.widget : undefined
    if (widget) checkWidget(widget, rendered.markdown, source, section)
    const receipts = included?.receipts ?? []
    const valueReads = [...values.reads, ...receipts.flatMap((receipt) => receipt.valueReads ?? [])]
    const derivedFrom = [
      ...("derivedFrom" in content ? (content.derivedFrom ?? []) : []),
      ...receipts.flatMap((item) => [
        ...(item.derivedFrom ? [item.derivedFrom] : []),
        ...(item.dependencies ?? []),
      ]),
      ...values.entities,
      ...[
        ...("example" in content && content.example ? [content.example] : []),
        ...(rendered.embeddedExamples ?? []),
      ].flatMap(
        (example) => example.variants?.flatMap((variant) => variant.resource?.id ?? []) ?? [],
      ),
    ]
    const externalReferences = receipts.flatMap((item) => [
      ...(item.reference ? [item.reference] : []),
      ...(item.references ?? []),
    ])
    const losses = [
      ...("losses" in content ? (content.losses ?? []) : []),
      ...receipts.flatMap((item) => item.losses ?? []),
      ...rendered.losses,
      ...("example" in content && content.example
        ? [
            {
              target: "markdown" as const,
              kind: "interactive-example" as const,
              severity: "info" as const,
              source: content.example.source,
              message: `The interactive ${content.example.id} example appears in Markdown as its description and source only.`,
            },
          ]
        : []),
      ...(widget
        ? [
            {
              target: "markdown" as const,
              kind: "interactive-example" as const,
              severity: "info" as const,
              source,
              message: `The interactive ${widget.description} appears on the web only.`,
            },
          ]
        : []),
    ]
    const { losses: _losses, ...output } = rendered
    const exact = receipts.flatMap(({ derivedFrom, dependencyContext }) =>
      derivedFrom && dependencyContext ? [[derivedFrom, dependencyContext] as const] : [],
    )
    return copyPlainParagraph(rendered, {
      ...output,
      ...("outline" in content &&
        content.outline && { outline: [...content.outline, ...(output.outline ?? [])] }),
      ...(widget && { html: output.html + widgetHtml(widget) }),
      ...(valueReads.length && { valueReads }),
      example: "example" in content ? content.example : undefined,
      ...(losses.length ? { losses } : {}),
      ...(derivedFrom.length && { derivedFrom }),
      ...(externalReferences.length && { externalReferences }),
      ...dependencyContexts(exact, [
        ...("derivedFrom" in content ? (content.derivedFrom ?? []) : []),
        ...values.entities,
      ]),
      provenance: [
        {
          source,
          ...(loaded.revision !== undefined && { revision: loaded.revision }),
          ...(content.evidence && { evidence: content.evidence }),
        },
        assembly,
        ...values.provenance,
        ...receipts.flatMap((item) => item.provenance),
      ],
    })
  }

  function baseDocument(
    scope: string,
    entry: {
      id: string
      title: string
      description?: string
      metadata?: Document["metadata"]
      showMetadata?: readonly string[]
      slug?: string
      placementRoute?: string
      legacyIndex?: true
      routeDimensions?: Readonly<Record<string, string>>
      access?: AccessRule
      editionAccess?: AccessRule
      inheritedAccess?: AccessRules
      defaultOrigins?: readonly ScopedDefaultOrigin[]
      contextScope?: ContentScope
      navigationHidden?: boolean
      outline?: import("@docs-sdk-dev/reader").OutlineSetting
      meta?: Record<string, unknown>
      references?: Document["references"]
      accessOrigins?: readonly AccessOrigin[]
      dimensionDeclarations?: Document["dimensionDeclarations"]
      dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions
      dimensions?: Record<string, string>
      source?: string
      entities?: Document["entities"]
      derivedFrom?: Document["derivedFrom"]
      derivationOverlay?: Document["derivationOverlay"]
      provenance?: readonly Provenance[]
      availability?: Context
      routeParameters?: Document["routeParameters"]
      when?: Condition
    },
    fallback: string,
  ) {
    const source = entry.source ?? fallback
    if (typeof entry.title !== "string" || !entry.title.trim())
      invalid("A document needs a title.", source)
    if (
      entry.description !== undefined &&
      (typeof entry.description !== "string" || !entry.description.trim())
    )
      invalid("A description must be non-empty text.", source, "description")
    const showMetadata = validateMetadataDisplay(entry.showMetadata, source)
    const derivedFrom = validateContentDerivation(entry.derivedFrom, source)
    const identity = { scope, id: entry.id, dimensions: entry.dimensions ?? {} }
    const contextScope = entry.contextScope && {
      ...entry.contextScope,
      values: Object.fromEntries(
        Object.entries(entry.contextScope.values).map(([name, value]) => {
          const explicit = identity.dimensions[name]
          if (
            explicit !== undefined &&
            explicit !== value &&
            entry.contextScope!.locked?.includes(name)
          )
            throw new DocsError(
              "DOCS_CONTEXT_INVALID",
              "An edition cannot override the locked context key " + name + ".",
              {
                source,
                field: "context." + name,
              },
            )
          return [name, explicit ?? value]
        }),
      ),
    }

    const declarations = documentDimensions(scope, entry, source)
    const route = routeFor(
      identity,
      entry.slug ?? entry.id,
      source,
      style,
      entry.placementRoute,
      entry.routeDimensions,
    )
    const accessOrigins = [...validateOrigins(entry.accessOrigins, source)]
    for (const kind of ["document", "edition"] as const) {
      const rules = declaration(kind === "document" ? entry.access : entry.editionAccess, source)
      if (rules.length) accessOrigins.push({ resource: { kind, identity, route }, rules })
    }
    if (entry.inheritedAccess?.length) validateAccess(entry.inheritedAccess, source)
    return {
      identity,
      key: documentKey(identity),
      route,
      ...(accessOrigins.length && { accessOrigins }),
      ...(entry.inheritedAccess?.length && { access: entry.inheritedAccess }),
      ...(entry.defaultOrigins?.length && { defaultOrigins: entry.defaultOrigins }),
      ...(contextScope && { contextScope }),
      ...(entry.when !== undefined && { when: entry.when }),
      ...(entry.availability !== undefined && {
        availability: availabilityRequirements(entry.availability, source),
      }),
      ...(entry.outline !== undefined && { outline: entry.outline }),
      ...(entry.navigationHidden && { navigationHidden: true }),
      ...(entry.meta && splitDocumentMetadata(entry.meta, source)),
      ...(showMetadata?.length && { showMetadata }),
      ...(entry.references?.length ? { references: entry.references } : {}),
      ...(entry.placementRoute && { placementRoute: entry.placementRoute }),
      ...(entry.routeParameters && { routeParameters: entry.routeParameters }),
      ...(entry.legacyIndex && { legacyIndex: entry.legacyIndex }),
      ...(declarations.length && { dimensionDeclarations: declarations }),
      title: entry.title,
      ...(entry.description ? { description: entry.description.trim() } : {}),
      ...(entry.metadata !== undefined && {
        metadata: validateMetadataInput(entry.metadata, source),
        metadataSource: source,
      }),
      ...(derivedFrom !== undefined && { derivedFrom }),
      ...(entry.derivationOverlay && { derivationOverlay: entry.derivationOverlay }),
      provenance: [
        { source, layer: "entry" as const },
        ...(entry.provenance ?? []),
        ...Array.from(
          new Set(
            entry.defaultOrigins?.map((origin) => origin.source).filter((file) => file !== source),
          ),
          (file) => ({ source: file, layer: "entry" as const }),
        ),
      ],
      ...(entry.entities?.length ? { entities: entry.entities } : {}),
    }
  }

  async function nativeBody(
    page: PageInput,
    content: ContentTree,
    context: Record<string, string>,
    facts?: ReturnType<typeof createSemanticReader>,
    split = false,
    documentValues?: DocumentValues,
  ) {
    const blocks: LiteralBlock[] = []
    let renderGroups: import("@docs-sdk-dev/reader/composition").ContentRenderGroup[] | undefined
    const dependencies = [...(page.contentDependencies ?? [])]
    let exact: ReturnType<typeof compositionContexts> = []
    const values = valueProjection(context, page.file, documentValues)
    if (facts) {
      const bound = documentValues?.props
      const result =
        split || page.props
          ? composeContent(
              page.props && bound
                ? {
                    ...content,
                    parameters: Object.fromEntries(
                      Object.entries(bound).map(([name, value]) => [
                        name,
                        {
                          type:
                            value === null ? "null" : Array.isArray(value) ? "array" : typeof value,
                          default: value,
                        } as DocumentProp,
                      ]),
                    ),
                  }
                : content,
              { kind: "placement", placement: page.file },
              context,
              values.projections,
              facts,
              bound,
            )
          : composeView(
              {
                id: page.file,
                document: "fragment:" + page.scope + "/" + page.id,
                context,
                arguments: bound,
              },
              facts,
              values.projections,
            )
      blocks.push(...result.content.blocks)
      renderGroups = result.content.renderGroups
      dependencies.push(...result.dependencies.map((item) => item.entity))
      exact = compositionContexts(result.dependencies, facts, context)
      for (const item of result.dependencies)
        if (item.entity !== "fragment:" + page.scope + "/" + page.id)
          values.provenance.push(...item.provenance)
    } else
      for (const block of content.blocks) {
        if (block.type === "value") {
          const output = values.readValue(block.ref)
          if (output !== null && typeof output === "object")
            throw new DocsError("DOCS_VALUE_TYPE", "Native text needs a scalar.", {
              source: page.file,
            })
          blocks.push({ type: "paragraph", children: [{ type: "text", value: String(output) }] })
          continue
        }
        if (
          block.type === "reference" ||
          block.type === "include" ||
          block.type === "custom" ||
          block.type === "slot"
        )
          throw new DocsError(
            "DOCS_CONTENT_REFERENCE",
            `Compose the ${block.type} block with a semantic reader before publishing this page.`,
            { source: page.file },
          )
        blocks.push(block)
      }
    const projected = projectBlockValues(blocks, values.readValue)
    const losses = projected.flatMap(blockLosses)
    const rendered = projectContentBlocks(
      projected,
      undefined,
      page.file,
      losses,
      undefined,
      resolveLink,
      { renderPlan: options.renderPlan || !!page.nativeView, renderGroups },
    )
    return {
      ...rendered,
      ...(values.reads.length && { valueReads: values.reads }),
      derivedFrom: [...new Set([...dependencies, ...values.entities])],
      losses: [...rendered.losses, ...losses],
      ...dependencyContexts(exact, [...(page.contentDependencies ?? []), ...values.entities]),
      provenance: [
        {
          source: page.file,
          revision: page.sourceRevision ?? (await read(page.file)).revision,
          layer: "entry" as const,
        },
        ...values.provenance,
      ],
    }
  }

  return {
    withNativeView,
    /** Resolve the navigation metadata of a page without executing its body or template. */
    describe(scope: string, entry: Parameters<typeof baseDocument>[1], source: string): Document {
      return { ...baseDocument(scope, entry, source), mode: "markdown", sections: [], omitted: [] }
    },
    includeEntry,
    entryDefaults: entryDefaults ?? (<Data>(_scope: string, entry: Entry<Data>) => entry),
    async page(
      page: PageInput,
      facts?: ReturnType<typeof createSemanticReader>,
      args?: Arguments,
      inputs?: DocumentInputs,
    ): Promise<Document> {
      const documentValues = {
        props: options.documentProps ?? (await bindDocumentProps(page, args)),
        state: initialDocumentState(page.state, page.derivedState),
        derivedState: page.derivedState,
        inputs,
      }
      if (
        page.meta &&
        ["access", "editionAccess", "sectionAccess"].some((field) =>
          Object.hasOwn(page.meta!, field),
        )
      )
        throw new DocsError("DOCS_ACCESS_INVALID", "Declare access alongside page metadata.", {
          source: page.file,
          field: "access",
        })
      const base = baseDocument(page.scope, page, page.file)
      const origin = { source: page.file, layer: "entry" as const }
      const local =
        !options.dimensionDefinitions && base.dimensionDeclarations
          ? createDimensionRegistry([base], base.dimensionDeclarations)
          : undefined
      const { context, bridge } = projection(
        base.identity,
        local?.definitions(base.identity),
        base.contextScope,
        page.file,
      )
      const body = sectionAccess(page.sectionAccess, ["body"], page.file).get("body") ?? []
      validateAccess(body, page.file)
      const file = !page.parts && !page.content ? await read(page.file) : undefined
      const raw = file && !page.literal ? fileAccess(page.text ?? file.text, page.file) : undefined
      if (raw) {
        const origins: AccessOrigin[] = [...(base.accessOrigins ?? [])]
        for (const kind of ["document", "edition"] as const) {
          const rules = kind === "document" ? raw.access : raw.editionAccess
          if (rules.length)
            origins.push({ resource: { kind, identity: base.identity, route: base.route }, rules })
        }
        if (origins.length) base.accessOrigins = origins
      }
      const segments = page.content && contentAccessSegments(page.content, page.file)
      const artifacts = page.parts
        ? (
            await Promise.all(
              page.parts.map((part) =>
                fragments(
                  part,
                  origin,
                  "body",
                  1,
                  undefined,
                  undefined,
                  context,
                  bridge,
                  undefined,
                  { ...page, documentValues },
                ),
              ),
            )
          ).flat()
        : segments
          ? await Promise.all(
              segments.map(async ({ content, access, blockId }) => {
                validateAccess(access, page.file)
                return {
                  ...(await nativeBody(page, content, context, facts, true, documentValues)),
                  ...(access.length && { access }),
                  ...(blockId && { blockId }),
                }
              }),
            )
          : page.content
            ? [await nativeBody(page, page.content, context, facts, false, documentValues)]
            : await fragments(
                { file: page.file },
                origin,
                "body",
                1,
                raw?.text ?? page.text,
                undefined,
                context,
                bridge,
                file,
                {
                  ...page,
                  documentValues,
                  editorSource: options.editorSource && !page.git && !page.nativeView,
                },
              )
      if (page.git)
        for (const artifact of artifacts)
          for (const item of artifact.provenance)
            if (item.source === page.file) Object.assign(item, { git: page.git })
      return withNativeView(
        {
          ...base,
          ...(page.git && {
            provenance: base.provenance.map((item) => ({ ...item, git: page.git })),
          }),
          mode: "markdown",
          sections: [
            {
              id: "body",
              artifacts,
              ...(body.length || raw?.sectionAccess.length
                ? { access: [...body, ...(raw?.sectionAccess ?? [])] }
                : {}),
            },
          ],
          omitted: [],
        },
        page,
      )
    },
    async collection<Data>(
      collection: Collection<Data>,
      suppliedEntries: readonly Entry<NoInfer<Data>>[],
      options: {
        config?: unknown
        definitionRevision: string
        conditionContext?: Context
        onExampleCondition?: (when: Condition, source: string) => void
        authoredSections?: { source: string; sections?: TemplateConfig["sections"] }
      },
    ): Promise<Document[]> {
      const { template } = collection
      const included = suppliedEntries.filter((entry) => includeEntry(entry, collection.source))
      const defaultsApplied = entryDefaults
        ? included.map((entry) => entryDefaults(collection.scope, entry))
        : included
      const entries =
        validateEntryMetadata && defaultsApplied.some((entry) => entry.metadataSchema)
          ? await Promise.all(
              defaultsApplied.map((entry) => validateEntryMetadata(collection.scope, entry)),
            )
          : defaultsApplied
      const collectionAccess = declaration(collection.access, collection.source ?? collection.id)
      validateTemplateContract(template.contract, template.source)
      const contract = template.contract
      const ids = template.sections.map((section) => section.id)
      if (new Set(ids).size !== ids.length)
        throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated template section ID.", {
          source: template.source,
        })
      if (ids.some((id) => !identifier.test(id))) invalid("Invalid section ID.", template.source)
      const configSource = collection.templateConfig ?? template.source
      const config = validateConfig(
        ids,
        options.config === undefined ? {} : options.config,
        configSource,
      )
      const definitions = new Map(template.sections.map((section) => [section.id, section]))
      const inheritedIds = insertSections(ids, config)
      const sharedOrder = insertSections(
        resolveOrder(ids, config.order ?? [], configSource),
        config,
      )
      const sectionDefaults = new Map(
        sharedOrder.map((id) => {
          const section = definitions.get(id)
          const inherited = section?.inheritedAccess ?? []
          validateAccess(inherited, template.source)
          return [
            id,
            [
              ...inherited,
              ...declaration(section?.access, template.source),
              ...declaration(config.sections?.[id]?.access, configSource),
            ],
          ]
        }),
      )
      const bases = entries.map((entry) =>
        baseDocument(collection.scope, entry, entry.source ?? collection.source ?? template.source),
      )
      const declarations = bases.flatMap((base) => base.dimensionDeclarations ?? [])
      const localDimensions =
        !configuredDimensions && declarations.length
          ? createDimensionRegistry(bases, declarations)
          : undefined
      return Promise.all(
        entries.map(async (entry, index) => {
          const source = entry.source ?? collection.source ?? template.source
          const base = bases[index]!
          const dimensions =
            configuredDimensions?.(base.identity) ?? localDimensions?.definitions(base.identity)
          const { context: defaults, bridge } = projection(
            base.identity,
            dimensions,
            base.contextScope,
            source,
          )
          const axes = new Map(dimensions?.map((axis) => [axis.name, axis]))
          const keys = new Set<string>()
          function declareCondition(
            when: Condition | undefined,
            owner: { source: string; section?: string },
            label: "Section" | "Example",
          ) {
            const invalidCondition = (message: string): never => {
              throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, {
                ...owner,
                document: base.key,
              })
            }
            conditionReferences(when, invalidCondition, (name, values) => {
              const axis = axes.get(name)
              if (!axis || values.some((value) => !axis.values.includes(value)))
                invalidCondition(label + " condition needs declared values for " + name + ".")
              keys.add(name)
            })
          }
          function observeExample(when: Condition, source: string) {
            declareCondition(when, { source }, "Example")
            options.onExampleCondition?.(when, source)
          }
          for (const section of template.sections)
            declareCondition(
              section.when,
              { source: template.source, section: section.id },
              "Section",
            )

          const projectConditions =
            options.conditionContext === undefined
              ? (conditionProjections ?? localDimensions?.projections)
              : undefined
          const fixed = { ...base.contextScope?.values, ...base.identity.dimensions }
          const assembled = new Map<string, Promise<Document>>()
          function build(selection?: Context) {
            const context = { ...defaults }
            if (selection) {
              for (const name of keys) delete context[name]
              Object.assign(context, selection)
            }
            const key = canonicalJson(context)
            let document = assembled.get(key)
            if (!document) {
              document = assemble(context)
              assembled.set(key, document)
            }
            return document
          }
          for (;;) {
            const keyCount = keys.size
            const projected = keys.size && projectConditions?.(base.identity, keys, fixed)
            const initial = await build(
              options.conditionContext ?? (projected || undefined)?.current,
            )
            if (projectConditions && keys.size !== keyCount) continue
            if (projected && projected.variants.length) {
              const variants = await Promise.all(
                projected.variants.map(async ({ context }) => ({
                  context,
                  document: await build(context),
                })),
              )
              if (keys.size !== keyCount) continue
              const contextual = {
                ...initial,
                contextDefaults: projected.current,
                contextVariants: variants,
              }
              return contextual
            }
            return initial
          }

          async function assemble(context: Context): Promise<Document> {
            const accessOrigins: AccessOrigin[] = [...(base.accessOrigins ?? [])]
            if (collectionAccess.length)
              accessOrigins.push({
                resource: { kind: "collection", id: collection.id, scope: collection.scope },
                rules: collectionAccess,
              })
            const common = {
              ...base,
              ...((template.presentation?.items ||
                (base.presentation?.motion === undefined && template.motion !== undefined)) && {
                presentation: {
                  ...(base.presentation?.motion === undefined &&
                    template.motion !== undefined && { motion: template.motion }),
                  ...mergePagePresentation(template.presentation, base.presentation),
                },
              }),
              ...(accessOrigins.length && { accessOrigins }),
              binding: collection.id,
              template: { id: template.id, revision: options.definitionRevision },
              provenance: [
                ...base.provenance,
                ...(template.ancestors?.map((parent) => ({
                  source: parent.source,
                  revision: parent.revision,
                  layer: "template" as const,
                })) ?? []),
                {
                  source: template.source,
                  revision: options.definitionRevision,
                  layer: "template" as const,
                },
                ...(collection.templateConfig
                  ? [{ source: configSource, layer: "collection" as const }]
                  : []),
              ],
            }
            if (entry.replace !== undefined) {
              if (entry.sections !== undefined || entry.order !== undefined)
                invalid("Whole-page replacement cannot specify sections or order.", source)
              const body = await fragments(
                entry.replace,
                { source, layer: "entry", position: "body" },
                "body",
                1,
                undefined,
                undefined,
                context,
                bridge,
                undefined,
                {
                  ...entry,
                  onExampleCondition: observeExample,
                  documentValues: isComputeArguments(entry.data) ? { data: entry.data } : undefined,
                },
              )
              const declared =
                sectionAccess(entry.sectionAccess, ["body"], source).get("body") ?? []
              validateAccess(declared, source)
              const inherited = [...sectionDefaults.values()].flat()
              const access = [...inherited, ...declared]
              return {
                ...common,
                mode: "replacement" as const,
                sections: [{ id: "body", artifacts: body, ...(access.length && { access }) }],
                omitted: [],
              }
            }
            const entityType = contract?.entityType
            if (
              entityType !== undefined &&
              !entry.entities?.some((entity) => entity.type === entityType)
            ) {
              throw new DocsError(
                "DOCS_TEMPLATE_INVALID_CONFIG",
                `Template ${template.id} requires an entity of type ${entityType}.`,
                { source, field: "entities", document: base.key },
              )
            }
            let data = entry.data
            if (template.schema) {
              const result = await template.schema["~standard"].validate(data)
              if (result.issues) {
                const issue = result.issues[0]
                const path =
                  issue?.path?.map((segment) =>
                    String(typeof segment === "object" ? segment.key : segment),
                  ) ?? []
                invalid(
                  issue?.message ?? "Invalid template data.",
                  source,
                  ["data", ...path].join("."),
                )
              }
              data = result.value
            }
            const own = validateConfig(
              inheritedIds,
              { order: entry.order, sections: entry.sections },
              source,
            )
            const order = insertSections(
              own.order === undefined ? sharedOrder : resolveOrder(inheritedIds, own.order, source),
              own,
            )
            const entrySections = sectionAccess(entry.sectionAccess, order, source)
            for (const rules of entrySections.values()) validateAccess(rules, source)
            const omitted: Document["omitted"] = []
            const sections: Document["sections"] = []
            for (const id of order) {
              const definition = definitions.get(id)
              if (!matchesCondition(definition?.when, context)) continue
              const shared =
                config.sections && Object.hasOwn(config.sections, id)
                  ? config.sections[id]
                  : undefined
              const local =
                own.sections && Object.hasOwn(own.sections, id) ? own.sections[id] : undefined
              const access = [
                ...(sectionDefaults.get(id) ?? []),
                ...(entrySections.get(id) ?? []),
                ...declaration(local?.access, options.authoredSections?.source ?? source),
              ]
              function select<Key extends keyof SectionOverride>(key: Key) {
                if (local?.[key] !== undefined)
                  return {
                    value: local[key],
                    source:
                      options.authoredSections?.sections?.[id]?.[key] !== undefined
                        ? options.authoredSections.source
                        : source,
                    layer: "entry" as const,
                  }
                if (shared?.[key] !== undefined)
                  return { value: shared[key], source: configSource, layer: "collection" as const }
                return { value: undefined, source: template.source, layer: "template" as const }
              }
              const omit = select("omit")
              const title =
                select("title").value ??
                (typeof definition?.title === "function"
                  ? definition.title({ data, source })
                  : definition?.title)
              let generation: import("./generation.js").GenerationPlan | undefined
              const artifacts: Document["sections"][number]["artifacts"] = []
              if (!omit.value) {
                const before = select("before")
                const replace = select("replace")
                const after = select("after")
                const defaultBody = replace.value == null
                const sectionInput = { data, source, context, meta: base.meta }
                let body: Contents | null
                if (!defaultBody) body = replace.value === false ? null : replace.value!
                else {
                  const result = (await definition?.build(sectionInput)) ?? null
                  if (isPreparedSection(result)) {
                    generation = {
                      ...result.plan,
                      generator: template.id + "/" + id,
                      inputs: [
                        ...result.plan.inputs,
                        ...(options.definitionRevision
                          ? [{ source: template.source, revision: options.definitionRevision }]
                          : []),
                      ],
                    }
                    try {
                      const executor = sectionGeneration?.executor ?? createGenerationExecutor()
                      body = await executor.run(
                        "content",
                        {
                          ...generation,
                          revision: {
                            ...generation.revision,
                            configuration: canonicalJson([
                              generation.revision.configuration,
                              sectionGeneration?.revision,
                              template.source,
                              collection.id,
                            ]),
                          },
                          target: { context, inputs: generation.target },
                        },
                        sectionGeneration?.authority,
                        result.generate,
                        read.signal,
                      )
                    } catch (error) {
                      throw new DocsError(
                        "DOCS_TEMPLATE_GENERATION",
                        error instanceof Error ? error.message : String(error),
                        { source: template.source, document: base.key, section: id },
                      )
                    }
                  } else body = result
                }
                for (const [contents, origin, position] of [
                  [before.value, before, "before"],
                  [
                    body,
                    defaultBody ? { source: template.source, layer: "template" as const } : replace,
                    "body",
                  ],
                  [after.value, after, "after"],
                ] as const) {
                  for (const item of array(contents)) {
                    const results = await fragments(
                      item,
                      { source: origin.source, layer: origin.layer, position },
                      id,
                      title ? 2 : 1,
                      undefined,
                      id + "--" + artifacts.length,
                      context,
                      bridge,
                      undefined,
                      {
                        ...entry,
                        onExampleCondition: observeExample,
                        documentValues: isComputeArguments(entry.data)
                          ? { data: entry.data }
                          : undefined,
                      },
                    )
                    for (const result of results) {
                      const loss = result.losses?.find(
                        (loss) =>
                          loss.severity === "warning" &&
                          contract?.requiredProjections?.includes(loss.target),
                      )
                      if (loss)
                        throw new DocsError(
                          "DOCS_PROJECTION_MISSING",
                          `Template ${template.id} requires the ${loss.target} projection. ${loss.message}`,
                          { source: loss.source, line: loss.line, section: id, document: base.key },
                        )
                      if (result.markdown) artifacts.push(result)
                      else if (result.example)
                        throw new DocsError(
                          "DOCS_PROJECTION_MISSING",
                          "Example has no text projection.",
                          { source, section: id },
                        )
                    }
                  }
                }
              }
              if (!artifacts.length && definition?.required)
                throw new DocsError(
                  "DOCS_REQUIRED_SECTION_EMPTY",
                  `Required section ${id} must have content.`,
                  { source: omit.value ? omit.source : source, section: id, document: base.key },
                )
              if (artifacts.length)
                sections.push({
                  id,
                  title,
                  artifacts,
                  ...(access.length && { access }),
                  ...(generation && { generation }),
                })
              if (omit.value)
                omitted.push({ id, provenance: [{ source: omit.source, layer: omit.layer }] })
            }
            return {
              ...common,
              mode: "template" as const,
              customOrder: own.order !== undefined,
              sections,
              omitted,
            }
          }
        }),
      )
    },
  }
}
