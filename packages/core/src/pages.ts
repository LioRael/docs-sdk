import { dimensionDirectories } from "./dimension-directories.js"
import { validateContentDerivation, type ContentDerivation } from "./content-derivation.js"
import {
  defineDimensions,
  documentKey,
  pageReference,
  type Condition,
  type DimensionDefinitions,
  type PageReference,
} from "@docs-sdk-dev/reader"
import { LineCounter, parseDocument } from "yaml"
import { decodePageEnvelope, parseContentJson } from "./content-json.js"
import type { Content, Document, NativePageView, Provenance } from "./model.js"
import {
  isComputeArguments,
  isDocumentProps,
  isDocumentStateDerivations,
  record,
  type ContentTree,
  type DocumentStateDerivations,
} from "./content-schema.js"
import { DocsError } from "./model.js"
import type { LocalizedText } from "./navigation.js"
import { isNavigationDefinition, nav, type NavigationDefinition } from "./navigation-builder.js"
import { accessRules, type AccessRule, type AccessRules } from "./access.js"
import {
  resolveFolderDefaults,
  validateFolderDefaults,
  type FolderMetadata,
  type ResolvedFolderDefaults,
  type ScopedDefaultOrigin,
} from "./folder-defaults.js"
export type {
  FolderMetadata,
  FolderDefaults,
  ResolvedFolderDefaults,
  ScopedDefaultOrigin,
} from "./folder-defaults.js"
export { applyFolderDefaults } from "./folder-defaults.js"
import type { MetadataInput } from "./metadata.js"
import {
  remainingPageFields,
  validateMetadataDisplay,
  validateMetadataInput,
} from "./metadata-authoring.js"

/**
 * Pages from files use one identity and navigation contract for Markdown, structured content and author modules. The
 * folder path is its scope and its file name its ID (`guide/configuration.md` is `guide`, `configuration`). The title
 * is the page's first `# heading`, or `title` in YAML frontmatter, which may also set `description`, `order`, `id`,
 * `slug`, `scope`, `dimensionDefinitions`, `dimensions`, `derivedFrom` and `references`, and keeps any other field as the page's `meta`. A folder's `_meta.json` may give it a `title` and list its `pages` (file IDs and subfolder names) in order;
 * the rest follow by `order`, then title. `@name=value` folders give a page an edition, as in Lenso Docs:
 * `cli/@version=v2/@locale=fr/install.md` is the v2 French edition of `cli/install`. Nothing is registered by hand.
 *
 * Frontmatter and the title heading are blanked rather than removed from the text the page compiles, so source
 * lines in diagnostics and provenance still point into the file.
 */
export interface DiscoveredPage {
  draft?: boolean
  props?: import("./content-schema.js").ContentTree["parameters"]
  state?: import("./content-schema.js").Arguments
  derivedState?: DocumentStateDerivations
  access?: AccessRule
  availability?: Record<string, string>
  when?: Condition
  inheritedAccess?: AccessRules
  defaultOrigins?: readonly ScopedDefaultOrigin[]
  contextScope?: import("./model.js").ContentScope
  navigationHidden?: boolean
  outline?: import("@docs-sdk-dev/reader").OutlineSetting
  scopedComponents?: readonly string[]
  metadataSchema?: string
  editionAccess?: AccessRule
  sectionAccess?: Readonly<Record<string, AccessRule>>
  scope: string
  id: string
  /** The URL segment, when it differs from the ID. */
  slug?: string
  /** From `@name=value` folders, such as `@version=v2/@locale=fr`, and from `dimensions` in frontmatter. */
  dimensions?: Record<string, string>
  dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions
  title: string
  description?: string
  metadata?: MetadataInput
  showMetadata?: readonly string[]
  derivedFrom?: ContentDerivation
  /** Entities the page describes, pinned to the revision it was written against (`docs check` reports drift). */
  references?: PageReference[]
  /** Frontmatter fields Docs SDK does not define, kept as they are for themes, plugins and agents. */
  meta?: Record<string, unknown>
  /** Project path of the file. */
  file: string
  /** The file's text with frontmatter and the title heading blanked out, line for line. */
  text: string
  content?: ContentTree
  parts?: readonly Content[]
  placementRoute?: string
  legacyIndex?: true
  routeParameters?: Readonly<Record<string, string>>
  routeDimensions?: Readonly<Record<string, string>>
  nativeView?: NativePageView
  provenance?: readonly Provenance[]
  sourceRevision?: string
}

export interface AuthoredPageData {
  fields: Readonly<Record<string, unknown>>
  content?: ContentTree
  parts?: readonly Content[]
  markdown?: string
  nativeView?: NativePageView
  provenance?: readonly Provenance[]
  sourceRevision?: string
  line?(field: string): number | undefined
}
export interface PageDiscoveryInput {
  pageMetadata?: Provenance & { fields: Readonly<Record<string, unknown>> }
  path: string
  source?: string
  text: string
  authored?: AuthoredPageData
  navName?: string
  /** Place documents by file path while using a stable semantic scope for top-level documents. */
  flat?: boolean
  parameterPath?: string
  routeParameters?: NonNullable<DiscoveredPage["routeParameters"]>
  routeDimensions?: NonNullable<DiscoveredPage["routeDimensions"]>
  routeAccess?: AccessRules
  routeProvenance?: readonly Provenance[]
}
export type { PageReference } from "@docs-sdk-dev/reader"
export interface FolderNavigation {
  id: string
  source: string
  scope: string
  build(
    documents: readonly Document[],
    directories: ReadonlySet<string>,
  ): readonly NavigationDefinition[]
}

export interface PageDiscovery {
  pages: DiscoveredPage[]
  /** Folder titles from `_meta.json`, by scope, for the navigation: plain text, or text per locale. */
  titles: Record<string, LocalizedText>
  folderNavigation: readonly FolderNavigation[]
  navigationFor(
    page: Pick<DiscoveredPage, "scope" | "id" | "dimensions" | "file">,
  ): FolderNavigation | undefined
  defaultsFor(scope: string, file?: string): ResolvedFolderDefaults
  documentOrder(
    documents: readonly import("./model.js").Document[],
  ): import("./model.js").Document[]
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const dimensionValue = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
export { pageFields } from "./metadata-authoring.js"
const fail = (
  message: string,
  source: string,
  extra: { field?: string; line?: number } = {},
): never => {
  throw new DocsError("DOCS_PAGE_INVALID", message, { source, ...extra })
}

/**
 * YAML frontmatter between `---` lines, as Lenso Docs and Fumadocs read it: lists, nested objects and multi-line
 * values all work. Errors name the line in the file.
 */
export function parsePageFrontmatter(lines: string[], source: string) {
  if (lines[0]?.trim() !== "---")
    return {
      values: {} as Record<string, unknown>,
      end: 0,
      line: () => undefined,
      withTitle: (title: string) => `---\ntitle: ${JSON.stringify(title)}\n---`,
      withFields: (fields: Readonly<Record<string, string>>) =>
        "---\n" +
        Object.entries(fields)
          .map(([key, value]) => key + ": " + JSON.stringify(value))
          .join("\n") +
        "\n---",
    }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---")
  if (end === -1) fail("Frontmatter is not closed with ---.", source, { line: 1 })
  const counter = new LineCounter()
  const document = parseDocument(lines.slice(1, end).join("\n") + "\n", {
    lineCounter: counter,
    uniqueKeys: true,
  })
  const [error] = document.errors
  if (error)
    fail(`Frontmatter is not valid YAML: ${error.message.split("\n")[0]}`, source, {
      line: counter.linePos(error.pos[0]).line + 1,
    })
  const value = document.toJS() as unknown
  if (value !== null && (typeof value !== "object" || Array.isArray(value)))
    fail("Frontmatter holds key: value fields.", source, { line: 2 })
  // The line a field starts on, for errors about its value.
  const line = (key: string) => {
    const node = document.getIn([key], true) as { range?: [number, number] } | undefined
    return node?.range ? counter.linePos(node.range[0]).line + 1 : undefined
  }
  return {
    values: (value ?? {}) as Record<string, unknown>,
    end: end + 1,
    line,
    withTitle(title: string) {
      document.set("title", title)
      return "---\n" + document.toString() + "---"
    },
    withFields(fields: Readonly<Record<string, string>>) {
      for (const [key, value] of Object.entries(fields)) document.set(key, value)
      return "---\n" + document.toString() + "---"
    },
  }
}

/** UTF-16 offset of the page body, preserving original CRLF and frontmatter bytes for source editors. */
export function pageBodyOffset(content: string, source: string) {
  const lines = content.split("\n")
  const { end } = parsePageFrontmatter(lines, source)
  let offset = 0
  for (let index = 0; index < end; index++)
    offset += lines[index]!.length + (index + 1 < lines.length ? 1 : 0)
  return offset
}

const text = (value: unknown) => typeof value === "string" && !!value.trim()

export function contentPageFields(text: string, source: string): Record<string, unknown> {
  const { kind, schemaVersion, blocks, parameters, ...fields } = decodePageEnvelope(text, source)
  if (kind === "overlay") {
    if (
      (schemaVersion !== undefined && schemaVersion !== 2) ||
      blocks !== undefined ||
      parameters !== undefined ||
      fields.template !== undefined
    )
      fail("A generated entry overlay accepts data and section overrides.", source)
    return { ...fields, overlay: true }
  }
  if (kind === "template") {
    if (schemaVersion !== undefined && schemaVersion !== 2)
      fail("Expected schemaVersion 2 for a template page.", source, { field: "schemaVersion" })
    if (
      typeof fields.template !== "string" ||
      !fields.template ||
      blocks !== undefined ||
      parameters !== undefined
    )
      fail("A template instance needs a template ID and data.", source)
    return fields
  }
  if (kind !== "document")
    fail("A direct JSON page needs kind document.", source, { field: "kind" })
  if ("template" in fields) fail("Use kind template to bind a JSON page to a template.", source)
  return fields
}

const pageSuffix = /(?:\.mdx?|\.doc\.json|\.tsx?)$/

/** Read one page file. `path` is relative to the pages directory; `source` is its project path. */
export function readPage(
  path: string,
  content: string,
  source: string,
  authored?: AuthoredPageData,
  flat = false,
  inheritedDefaults?: ResolvedFolderDefaults | ((scope: string) => ResolvedFolderDefaults),
  pageMetadata?: PageDiscoveryInput["pageMetadata"],
  dynamic = false,
): DiscoveredPage & { order: number } {
  const parts = path.replace(pageSuffix, "").split("/")
  const name = parts.pop()!
  const { directories: scopeParts, context: dimensions } = dimensionDirectories(parts, (message) =>
    fail(message, source),
  )
  for (const part of [...scopeParts, name])
    if (!identifier.test(part))
      fail(
        `${part} is not a valid folder or file name; use lowercase letters, digits, dots and dashes.`,
        source,
      )
  const fields =
    authored?.fields ??
    (path.endsWith(".doc.json") ? contentPageFields(content, source) : undefined)
  const native = authored
    ? authored.content
    : fields && fields.template === undefined && fields.overlay !== true
      ? parseContentJson(content, source).content
      : undefined
  const lines = authored?.markdown?.split("\n") ?? (fields ? [] : content.split("\n"))
  const {
    values: sourceFields,
    end,
    line,
  } = fields
    ? { values: fields, end: 0, line: authored?.line ?? (() => 1) }
    : parsePageFrontmatter(lines, source)
  const own = { ...pageMetadata?.fields, ...sourceFields }
  const invalid = (field: string, message: string): never =>
    !Object.hasOwn(sourceFields, field) && pageMetadata && Object.hasOwn(pageMetadata.fields, field)
      ? fail(message, pageMetadata.source, { field })
      : fail(message, source, { field, line: line(field) })
  const inherited =
    typeof inheritedDefaults === "function"
      ? inheritedDefaults(typeof own.scope === "string" ? own.scope : scopeParts.join("/"))
      : inheritedDefaults
  const scopedFields = (fields: Readonly<Record<string, unknown>>) =>
    Object.fromEntries(
      Object.entries(fields).filter(([key]) =>
        [
          "template",
          "when",
          "dimensions",
          "dimensionDefinitions",
          "layout",
          "presentation",
          "context",
          "navigation",
          "components",
          "references",
          "metadataSchema",
          "outline",
          "theme",
        ].includes(key),
      ),
    )
  const explicit = scopedFields(sourceFields)
  const companion = pageMetadata && scopedFields(pageMetadata.fields)
  for (const field of [
    "when",
    "context",
    "presentation",
    "navigation",
    "components",
    "metadataSchema",
    "outline",
    "theme",
  ] as const) {
    if (companion && Object.hasOwn(companion, field))
      validateFolderDefaults({ [field]: companion[field] }, pageMetadata.source)
    if (Object.hasOwn(explicit, field)) validateFolderDefaults({ [field]: explicit[field] }, source)
  }
  if (
    explicit.dimensions !== undefined &&
    explicit.dimensions !== null &&
    (typeof explicit.dimensions !== "object" || Array.isArray(explicit.dimensions))
  )
    invalid("dimensions", "dimensions maps names to values, such as { locale: fr }.")
  const hasDefaults =
    !!inherited?.origins.length ||
    !!(companion && Object.keys(companion).length) ||
    [
      "when",
      "context",
      "presentation",
      "navigation",
      "components",
      "metadataSchema",
      "outline",
      "theme",
    ].some((key) => Object.hasOwn(explicit, key))
  const merged = hasDefaults
    ? resolveFolderDefaults(
        [
          ...(companion ? [{ source: pageMetadata.source, defaults: companion }] : []),
          { source, defaults: explicit },
        ],
        inherited,
      )
    : undefined
  const effective = merged?.values
  const values = { ...own }
  for (const [key, setting] of Object.entries(effective ?? {})) {
    if (setting === null) delete values[key]
    else values[key] = setting
  }
  const props =
    values.props === undefined
      ? undefined
      : isDocumentProps(values.props)
        ? values.props
        : invalid("props", "Declare each document prop with a type and an optional default.")
  const state =
    values.state === undefined
      ? undefined
      : record(values.state) && isComputeArguments(values.state)
        ? values.state
        : invalid("state", "Declare state as an object of initial JSON values.")
  const derivedState =
    values.derivedState === undefined
      ? undefined
      : isDocumentStateDerivations(values.derivedState)
        ? values.derivedState
        : invalid("derivedState", "Declare derived State as named state references.")
  if (values.draft !== undefined && typeof values.draft !== "boolean")
    invalid("draft", "draft must be a boolean.")
  const access = accessRules(sourceFields.access, source)[0]
  const editionAccess = accessRules(sourceFields.editionAccess, source)[0]
  const inheritedAccess = [
    ...(inherited?.access ?? []),
    ...accessRules(pageMetadata?.fields.access, pageMetadata?.source),
    ...accessRules(pageMetadata?.fields.editionAccess, pageMetadata?.source),
  ]
  for (const field of ["metadata", "openGraph", "twitter"] as const) {
    const value = values[field]
    if (
      value !== undefined &&
      (value === null ? field === "metadata" : typeof value !== "object" || Array.isArray(value))
    )
      invalid(field, `${field} must be a metadata object.`)
  }
  const metadata =
    values.metadata !== undefined || values.openGraph !== undefined || values.twitter !== undefined
      ? validateMetadataInput(
          {
            ...(values.openGraph !== undefined && { openGraph: values.openGraph }),
            ...(values.twitter !== undefined && { twitter: values.twitter }),
            ...(values.metadata as MetadataInput | undefined),
          },
          source,
          line("metadata") ?? line("openGraph") ?? line("twitter"),
        )
      : undefined
  const sectionAccess = new Map<string, AccessRule>()
  for (const { fields, owner } of [
    { fields: pageMetadata?.fields.sectionAccess, owner: pageMetadata?.source ?? source },
    { fields: sourceFields.sectionAccess, owner: source },
  ]) {
    if (fields === undefined) continue
    if (!fields || typeof fields !== "object" || Array.isArray(fields))
      return fail("Map section IDs to access rules.", owner, { field: "sectionAccess" })
    for (const [id, value] of Object.entries(fields)) {
      const rule = accessRules(value, owner)[0]
      if (!rule) fail("A section needs an access rule.", owner, { field: "sectionAccess." + id })
      if (sectionAccess.has(id))
        fail("Declare each section access rule in one source.", owner, {
          field: "sectionAccess." + id,
        })
      sectionAccess.set(id, rule)
    }
  }
  for (const field of ["title", "description", "id", "slug"] as const)
    if (values[field] !== undefined && !text(values[field]))
      invalid(field, `${field} must be non-empty text.`)
  const id = (values.id as string | undefined)?.trim() ?? name
  if (!identifier.test(id)) invalid("id", "id must use lowercase letters, digits, dots and dashes.")
  const slug = (values.slug as string | undefined)?.trim()
  if (slug !== undefined && !identifier.test(slug))
    invalid("slug", "slug must use lowercase letters, digits, dots and dashes.")
  const order = values.order ?? 0
  if (typeof order !== "number" || !Number.isFinite(order))
    invalid("order", "order must be a number.")
  // Frontmatter dimensions add to the edition folders' and may not contradict them.
  if (values.dimensions !== undefined) {
    const given = values.dimensions
    if (typeof given !== "object" || given === null || Array.isArray(given))
      invalid("dimensions", "dimensions maps names to values, such as { locale: fr }.")
    for (const [key, value] of Object.entries(given as Record<string, unknown>)) {
      if (
        !Object.hasOwn((own.dimensions as object | undefined) ?? {}, key) &&
        Object.hasOwn(dimensions, key)
      )
        continue
      if (!identifier.test(key) || typeof value !== "string" || !dimensionValue.test(value))
        invalid("dimensions", `dimensions.${key} must be a value such as v2 or fr.`)
      if (Object.hasOwn(dimensions, key) && dimensions[key] !== value)
        invalid(
          "dimensions",
          `dimensions.${key} is ${value}, but the page's folder says ${dimensions[key]}.`,
        )
      dimensions[key] = value as string
    }
  }
  const index = name === "index" && slug === undefined && !dynamic
  if (values.scope === undefined && !scopeParts.length && !flat && !index)
    fail("Put the page in a folder or declare its semantic scope.", source)
  const scope = values.scope ?? (scopeParts.join("/") || "guide")
  if (typeof scope !== "string" || scope.split("/").some((part) => !identifier.test(part)))
    invalid("scope", "Expected a semantic document scope, such as guide or reference/components.")
  let dimensionDefinitions: DimensionDefinitions | undefined
  if (values.dimensionDefinitions !== undefined) {
    try {
      dimensionDefinitions = defineDimensions(values.dimensionDefinitions as DimensionDefinitions)
    } catch (error) {
      invalid("dimensionDefinitions", (error as Error).message)
    }
  }
  let derivedFrom: ContentDerivation | undefined
  try {
    derivedFrom = validateContentDerivation(values.derivedFrom, source)
  } catch (error) {
    invalid("derivedFrom", (error as Error).message)
  }
  let references: PageReference[] | undefined
  if (values.references !== undefined) {
    if (!Array.isArray(values.references))
      invalid(
        "references",
        "references lists entities, such as - object: api:reference/getComponent.",
      )
    references = (values.references as unknown[]).map(
      (item, index) =>
        pageReference(item) ??
        invalid(
          "references",
          `references[${index}] requires an entity ID and may include a pin with variant, domain, version and revision.`,
        ),
    )
  }
  const meta = remainingPageFields(values)
  const showMetadata = validateMetadataDisplay(values.showMetadata, source, line("showMetadata"))
  const blank = new Set<number>(Array.from({ length: end }, (_, index) => index))
  let title = (values.title as string | undefined)?.trim()
  // The first content line may be the title heading; it becomes the page title, not part of the body.
  const first = lines.findIndex((item, index) => index >= end && item.trim() !== "")
  const heading = first === -1 ? undefined : /^#\s+(.+?)\s*#*\s*$/.exec(lines[first]!)
  if (heading) {
    title ??= heading[1]!.replace(/`/g, "")
    blank.add(first)
  }
  if (!title && values.overlay === true) title = id
  if (!title && (authored || flat))
    title = name.replace(
      /(^|[.-])([a-z0-9])/g,
      (_part, separator: string, char: string) => (separator ? " " : "") + char.toUpperCase(),
    )
  const segments = [...scopeParts, ...(name === "index" && !slug ? [] : [slug ?? id])]
  const authoredRoute = values.route
  if (
    authoredRoute !== undefined &&
    (typeof authoredRoute !== "string" ||
      (authoredRoute !== "/" &&
        (!authoredRoute.startsWith("/") ||
          !authoredRoute.endsWith("/") ||
          !authoredRoute
            .slice(1, -1)
            .split("/")
            .every((segment) => identifier.test(segment)))))
  )
    invalid(
      "route",
      "Expected an absolute directory route such as /guide/start/. Edition segments are added automatically.",
    )
  const placementRoute =
    (authoredRoute as string | undefined) ??
    (flat || index ? (segments.length ? "/" + segments.join("/") + "/" : "/") : undefined)
  if (!title?.trim())
    fail("Start the page with a # heading, or set title in frontmatter.", source, { line: end + 1 })
  return {
    scope: scope as string,
    id,
    ...(values.draft === true && { draft: true }),
    ...(props && { props }),
    ...(state && { state }),
    ...(derivedState && { derivedState }),
    ...(dimensionDefinitions && { dimensionDefinitions }),
    ...(effective?.when && { when: effective.when }),
    ...(values.availability !== undefined && {
      availability: values.availability as Record<string, string>,
    }),
    ...(slug && (slug !== id || dynamic) ? { slug } : {}),
    ...(Object.keys(dimensions).length ? { dimensions } : {}),
    ...(access && { access }),
    ...(inheritedAccess.length && { inheritedAccess }),
    ...(merged?.origins.length && { defaultOrigins: merged.origins }),
    ...(effective?.components && { scopedComponents: effective.components }),
    ...(effective?.metadataSchema && { metadataSchema: effective.metadataSchema }),
    ...(effective?.outline !== undefined && { outline: effective.outline }),
    ...(effective?.navigation?.hidden && { navigationHidden: true }),
    ...(effective?.context && {
      contextScope: {
        values: Object.fromEntries(
          Object.entries(effective.context.values ?? {}).filter(
            (item): item is [string, string] => item[1] !== null,
          ),
        ),
        locked: effective.context.locked,
      },
    }),
    ...(editionAccess && { editionAccess }),
    ...(sectionAccess.size && { sectionAccess: Object.fromEntries(sectionAccess) }),
    title: title!.trim(),
    ...(derivedFrom !== undefined && { derivedFrom }),
    ...(showMetadata && { showMetadata }),
    ...(values.description ? { description: (values.description as string).trim() } : {}),
    ...(metadata && { metadata }),
    ...(references ? { references } : {}),
    ...(Object.keys(meta).length ? { meta } : {}),
    file: source,
    ...(native && { content: native }),
    ...(placementRoute && { placementRoute }),
    ...(index &&
      !flat &&
      authoredRoute === undefined &&
      (scopeParts.length > 0 || values.scope !== undefined) && { legacyIndex: true as const }),
    ...(authored?.parts && { parts: authored.parts }),
    ...(authored?.nativeView && { nativeView: authored.nativeView }),
    ...((authored?.provenance || pageMetadata) && {
      provenance: [
        ...(authored?.provenance ?? []),
        ...(pageMetadata ? [{ source: pageMetadata.source, revision: pageMetadata.revision }] : []),
      ],
    }),
    ...(authored?.sourceRevision && { sourceRevision: authored.sourceRevision }),
    text: lines.map((item, index) => (blank.has(index) ? "" : item)).join("\n"),
    order: order as number,
  }
}

/** Whether a value is text, or text per locale with locale tags as keys. */
export function localized(value: unknown): value is LocalizedText {
  if (typeof value === "string") return !!value.trim()
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return (
    entries.length > 0 &&
    entries.every(
      ([key, text]) =>
        /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/.test(key) &&
        typeof text === "string" &&
        !!text.trim(),
    )
  )
}
const trimText = (text: LocalizedText): LocalizedText =>
  typeof text === "string"
    ? text.trim()
    : Object.fromEntries(Object.entries(text).map(([key, value]) => [key, value.trim()]))

export const defineMeta = (metadata: FolderMetadata): FolderMetadata => metadata
type Meta = FolderMetadata
export function readFolderMetadata(text: string, source: string): Meta {
  const filename = source.split("/").at(-1)
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    fail(`${filename} is not valid JSON: ${(error as Error).message}`, source)
  }
  if (typeof value !== "object" || value === null || Array.isArray(value))
    fail(`${filename} holds an object.`, source)
  const meta = value as Record<string, unknown>
  for (const key of Object.keys(meta))
    if (!["title", "pages", "defaults", "params", "routeTuples"].includes(key))
      fail(
        `Unknown ${filename} field ${key}; it takes title, pages, defaults, params and routeTuples.`,
        source,
        {
          field: key,
        },
      )
  if (meta.title !== undefined && !localized(meta.title))
    fail(
      'title is non-empty text, or text per locale such as {"en": "Guides", "fr": "Guides pratiques"}.',
      source,
      { field: "title" },
    )
  if (
    meta.pages !== undefined &&
    (!Array.isArray(meta.pages) ||
      meta.pages.some(
        (item) =>
          typeof item !== "string" &&
          !isNavigationDefinition(item) &&
          (!item ||
            typeof item !== "object" ||
            item.kind !== "auto" ||
            (item.sort !== undefined && !["title", "order", "path"].includes(item.sort)) ||
            Object.keys(item).some((key) => key !== "kind" && key !== "sort")),
      ))
  )
    fail(
      "pages lists file IDs, folder names, navigation nodes and one optional automatic segment.",
      source,
      {
        field: "pages",
      },
    )
  if (meta.defaults !== undefined) validateFolderDefaults(meta.defaults, source)
  return meta as Meta
}

/**
 * Discover the pages under `directory` (a project path such as `content/pages`) from the project's files, in navigation
 * order: each folder's `_meta.json` order first, then by `order` and title, folders after their listed position.
 */
export function discoverPages(
  files: Iterable<PageDiscoveryInput>,
  directory: string,
  options: { generated?: boolean } = {},
): PageDiscovery {
  const prefix = `${directory}/`
  const pages: (DiscoveredPage & { order: number; folder: string; name: string })[] = []
  const metas = new Map<string, Meta & { source: string }>()
  const inputs = [...files]
  const foldersByFile = new Map<string, string>()
  for (const { path, source = path, text } of inputs) {
    if (!path.startsWith(prefix)) continue
    const local = path.slice(prefix.length)
    const folder = local.includes("/") ? local.slice(0, local.lastIndexOf("/")) : ""
    foldersByFile.set(source, folder)
    if (!/(?:^|\/)_?meta\.json$/.test(local)) continue
    const previous = metas.get(folder)
    // An explicitly bound edition can expand the same physical metadata into one shared identity folder.
    if (previous?.source === source) continue
    if (previous)
      fail(
        "Conflicting folder metadata: " + [previous.source, source].sort().join(", "),
        [previous.source, source].sort()[0]!,
      )
    metas.set(folder, { ...readFolderMetadata(text, source), source })
  }
  const defaultsCache = new Map<string, ResolvedFolderDefaults>()
  function defaultsFor(scope: string, file?: string, concreteFolder?: string) {
    const folder = concreteFolder ?? (file && foldersByFile.get(file))
    const layers = new Set<string>([""])
    for (const path of [folder ?? "", scope]) {
      let key = ""
      for (const segment of path.split("/").filter(Boolean)) {
        key = key ? key + "/" + segment : segment
        layers.add(key)
      }
    }
    const cacheKey = JSON.stringify([...layers])
    let result = defaultsCache.get(cacheKey)
    if (!result) {
      result = resolveFolderDefaults(
        [...layers].flatMap((key) => {
          const meta = metas.get(key)
          return meta?.defaults ? [{ source: meta.source, defaults: meta.defaults }] : []
        }),
      )
      defaultsCache.set(cacheKey, result)
    }
    return result
  }
  for (const {
    path,
    source = path,
    text,
    authored,
    flat,
    navName,
    parameterPath,
    routeParameters,
    routeDimensions,
    routeAccess,
    routeProvenance,
    pageMetadata,
  } of inputs) {
    if (!path.startsWith(prefix)) continue
    const local = path.slice(prefix.length)
    if (
      /(?:^|\/)_?meta\.json$/.test(local) ||
      (!authored && !/(?:\.mdx?|\.doc\.json)$/.test(local))
    )
      continue
    const folder = local.includes("/") ? local.slice(0, local.lastIndexOf("/")) : ""
    const page = readPage(
      local,
      text,
      source,
      authored,
      parameterPath ? false : flat,
      (scope) => defaultsFor(scope, source, folder),
      pageMetadata,
      parameterPath !== undefined,
    )
    if (routeDimensions)
      for (const [name, value] of Object.entries(routeDimensions))
        if (page.dimensions?.[name] !== undefined && page.dimensions[name] !== value)
          fail("Route parameter conflicts with the declared dimension " + name + ".", source)
    let placementRoute = page.placementRoute
    if (parameterPath && !placementRoute) {
      const parts = parameterPath.slice(prefix.length).replace(pageSuffix, "").split("/")
      const name = parts.pop()
      const { directories } = dimensionDirectories(parts, (message) => fail(message, source))
      if (name !== "index" || page.slug) directories.push(page.slug ?? name!)
      placementRoute = directories.length ? "/" + directories.join("/") + "/" : "/"
    }
    pages.push({
      ...page,
      ...(placementRoute && { placementRoute }),
      ...(routeParameters && { routeParameters }),
      ...(routeDimensions && {
        routeDimensions,
        dimensions: { ...page.dimensions, ...routeDimensions },
      }),
      ...(routeAccess?.length && {
        inheritedAccess: [...routeAccess, ...(page.inheritedAccess ?? [])],
      }),
      ...(routeProvenance?.length && {
        provenance: [...(page.provenance ?? []), ...routeProvenance],
      }),
      folder,
      name: navName ?? local.slice(folder.length ? folder.length + 1 : 0).replace(pageSuffix, ""),
    })
  }
  const seen = new Map<string, string>()
  const edition = (page: DiscoveredPage) =>
    Object.entries(page.dimensions ?? {})
      .sort()
      .map(([key, value]) => `@${key}=${value}`)
      .join("/")
  for (const page of pages) {
    const key = [page.scope, edition(page), page.id].filter(Boolean).join("/")
    if (seen.has(key))
      fail(
        `${seen.get(key)} and ${page.file} are both ${key}; set a different id in one of them.`,
        page.file,
        { field: "id" },
      )
    seen.set(key, page.file)
  }
  // Folders, including ones that only hold other folders.
  const folders = new Set<string>([""])
  for (const page of pages)
    for (
      let path = page.folder;
      path;
      path = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ""
    )
      folders.add(path)
  const ordered: DiscoveredPage[] = []
  function visit(folder: string) {
    type Item =
      | { kind: "page"; name: string; order: number; title: string; page: DiscoveredPage }
      | { kind: "folder"; name: string; order: number; title: string }
    const items: Item[] = [
      ...pages
        .filter((page) => page.folder === folder)
        .map((page) => ({
          kind: "page" as const,
          name: page.name,
          order: page.order,
          title: page.title,
          page,
        })),
      ...[...folders]
        .filter(
          (path) =>
            path && (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "") === folder,
        )
        .map((path) => ({
          kind: "folder" as const,
          name: path.slice(path.lastIndexOf("/") + 1),
          order: 0,
          title: path.slice(path.lastIndexOf("/") + 1),
        })),
    ]
    const meta = metas.get(folder)
    sortItems(items, meta)
    for (const item of items) {
      if (item.kind === "page") {
        const {
          order: _order,
          folder: _folder,
          name: _name,
          ...page
        } = item.page as DiscoveredPage & { order: number; folder: string; name: string }
        ordered.push(page)
      } else visit(folder ? `${folder}/${item.name}` : item.name)
    }
  }
  visit("")
  for (const folder of metas.keys())
    if (!options.generated && folder && !folders.has(folder))
      fail(
        `${metas.get(folder)!.source.split("/").at(-1)} is in a folder without pages.`,
        metas.get(folder)!.source,
      )
  // A folder inside edition folders names the same scope as its other editions.
  const scopeOf = (folder: string) =>
    folder
      .split("/")
      .filter((part) => !part.startsWith("@"))
      .join("/")
  // A folder outside edition folders names its scope for every edition; one inside them only when there is none.
  const ranked = [...metas].sort(
    ([left], [right]) =>
      Number(left !== scopeOf(left)) - Number(right !== scopeOf(right)) || (left < right ? -1 : 1),
  )
  const titles: Record<string, LocalizedText> = {}
  for (const [folder, meta] of ranked)
    if (scopeOf(folder) && meta.title && !Object.hasOwn(titles, scopeOf(folder)))
      titles[scopeOf(folder)] = trimText(meta.title)
  const folderNavigation = new Map<string, FolderNavigation>()
  for (const [folder, meta] of metas) {
    if (!meta.pages?.some(isNavigationDefinition)) continue
    const groupScope = scopeOf(folder) || "."
    const entries = meta.pages
    folderNavigation.set(folder, {
      id: folder ? folder + "/navigation" : "navigation",
      source: meta.source,
      scope: groupScope,
      build(documents, directories) {
        const subjects = new Set(
          documents.map(({ identity }) => identity.scope + "/" + identity.id),
        )
        const children = entries.flatMap<
          NavigationDefinition | import("./folder-defaults.js").AutomaticPages
        >((entry) => {
          if (typeof entry !== "string") return [entry]
          if (entry === "...") return [nav.auto()]
          const child = folder ? `${folder}/${entry}` : entry
          const references = new Set(
            pages
              .filter((page) => page.folder === folder && page.name === entry)
              .map(({ scope, id }) => scope + "/" + id),
          )
          for (const document of documents)
            if (
              (document.navigationDirectory ?? document.identity.scope) === scopeOf(folder) &&
              document.identity.id === entry
            )
              references.add(document.identity.scope + "/" + document.identity.id)
          const placements = [...references]
            .filter((reference) => subjects.has(reference))
            .map((reference) => nav.document(reference))
          if (directories.has(scopeOf(child))) placements.push(nav.directory(scopeOf(child)))
          return placements
        })
        if (!children.some(({ kind }) => kind === "auto")) children.push(nav.auto())
        return [nav.directory(groupScope, { title: meta.title, children })]
      },
    })
  }
  const instances = new Map(
    pages.map((page) => [
      documentKey({ scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} }),
      page,
    ]),
  )
  function navigationFor(page: Parameters<PageDiscovery["navigationFor"]>[0]) {
    if (!folderNavigation.size) return
    const authored = instances.get(documentKey({ ...page, dimensions: page.dimensions ?? {} }))
    let folder =
      authored?.file === page.file ? authored.folder : (foldersByFile.get(page.file) ?? page.scope)
    for (;;) {
      const layer = folderNavigation.get(folder)
      if (layer || !folder) return layer
      folder = folder.slice(0, Math.max(0, folder.lastIndexOf("/")))
    }
  }
  function sortItems<T extends { name: string; order: number; title: string }>(
    items: T[],
    meta?: Meta & { source: string },
    final = false,
    authoredNames?: ReadonlySet<string>,
  ) {
    if (!meta?.pages?.length) {
      if (!final)
        items.sort((left, right) => left.order - right.order || ascending(left.title, right.title))
      return
    }
    const ordering = meta.pages.filter((item) => typeof item === "string" || item.kind === "auto")
    const listed = ordering.map((item) => (typeof item === "string" ? item : "..."))
    if (new Set(listed).size !== listed.length)
      fail("Duplicate name or automatic segment in folder navigation.", meta.source, {
        field: "pages",
      })
    if (!options.generated || final)
      for (const name of listed)
        if (
          name !== "..." &&
          !authoredNames?.has(name) &&
          !items.some((item) => item.name === name)
        )
          fail(
            `${meta.source.split("/").at(-1)} lists ${name}, which is neither a page nor a folder here.`,
            meta.source,
            { field: "pages" },
          )
    const auto = listed.indexOf("...")
    const rank = (item: T) => {
      const index = listed.indexOf(item.name)
      return index === -1 ? (auto === -1 ? listed.length : auto) : index
    }
    const segment = ordering[auto]
    const sort = typeof segment === "object" && segment.kind === "auto" ? segment.sort : undefined
    items.sort(
      (left, right) =>
        rank(left) - rank(right) ||
        (final && auto === -1
          ? 0
          : sort === "path"
            ? ascending(left.name, right.name)
            : (sort === "title" ? 0 : left.order - right.order) ||
              ascending(left.title, right.title)),
    )
  }
  function documentOrder(documents: readonly import("./model.js").Document[]) {
    const navigations = [...metas].filter(([, meta]) => meta.pages?.length)
    const files = new Map(pages.map((page) => [page.file, page]))
    function authoredPage(document: import("./model.js").Document) {
      const source = document.provenance[0]?.source ?? ""
      const instance = instances.get(document.key)
      return instance?.file === source ? instance : files.get(source)
    }
    const result = documents.map((document) => {
      const authored = authoredPage(document)
      const directory = authored && scopeOf(authored.folder)
      return directory !== undefined && directory !== document.identity.scope
        ? { ...document, navigationDirectory: directory }
        : document
    })
    for (const [folder, meta] of navigations) {
      const nodes = new Map<
        string,
        { name: string; order: number; title: string; entries: typeof result }
      >()
      const positions: number[] = []
      for (const [index, document] of result.entries()) {
        const authored = authoredPage(document)
        const actual = authored?.folder ?? document.identity.scope
        const relative =
          folder && actual === folder
            ? ""
            : folder
              ? actual.startsWith(folder + "/")
                ? actual.slice(folder.length + 1)
                : undefined
              : actual
        if (relative === undefined) continue
        const name = relative.split("/")[0] || authored?.name || document.identity.id
        let node = nodes.get(name)
        if (!node) {
          node = {
            name,
            order: authored?.order ?? 0,
            title: relative ? name : document.title,
            entries: [],
          }
          nodes.set(name, node)
        }
        positions.push(index)
        node.entries.push(document)
      }
      const order = [...nodes.values()]
      const authoredNames = new Set(
        pages.flatMap((page) => {
          if (page.folder === folder) return [page.name]
          const prefix = folder ? folder + "/" : ""
          return page.folder.startsWith(prefix)
            ? [page.folder.slice(prefix.length).split("/")[0]!]
            : []
        }),
      )
      sortItems(order, meta, true, authoredNames)
      const sorted = order.flatMap((node) => node.entries)
      positions.forEach((index, offset) => {
        result[index] = sorted[offset]!
      })
    }
    return result
  }
  return {
    pages: ordered,
    titles,
    folderNavigation: [...folderNavigation.values()],
    navigationFor,
    defaultsFor,
    documentOrder,
  }
}

const ascending = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
