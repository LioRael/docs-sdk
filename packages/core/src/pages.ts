import { defineDimensions, type DimensionDefinitions } from "@docs-sdk-dev/reader"
import { LineCounter, parseDocument } from "yaml"
import { decodePageEnvelope, parseContentJson } from "./content-json.js"
import type { Content, NativePageView, Provenance } from "./model.js"
import type { ContentTree } from "./content-schema.js"
import { DocsError } from "./model.js"
import type { LocalizedText } from "./navigation.js"
import { accessRules, type AccessRule } from "./access.js"
import type { MetadataInput } from "./metadata.js"
import { validateMetadataInput } from "./metadata-authoring.js"

/**
 * Pages from files use one identity and navigation contract for Markdown, structured content and author modules. The
 * folder path is its scope and its file name its ID (`guide/configuration.md` is `guide`, `configuration`). The title
 * is the page's first `# heading`, or `title` in YAML frontmatter, which may also set `description`, `order`, `id`,
 * `slug`, `scope`, `dimensionDefinitions`, `dimensions`, `translatedFrom` and `references`, and keeps any other field as the page's `meta`. A folder's `_meta.json` may give it a `title` and list its `pages` (file IDs and subfolder names) in order;
 * the rest follow by `order`, then title. `@name=value` folders give a page an edition, as in Lenso Docs:
 * `cli/@version=v2/@locale=fr/install.md` is the v2 French edition of `cli/install`. Nothing is registered by hand.
 *
 * Frontmatter and the title heading are blanked rather than removed from the text the page compiles, so source
 * lines in diagnostics and provenance still point into the file.
 */
export interface DiscoveredPage {
  access?: AccessRule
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
  /**
   * For a translation: the authored revision of the original it was made from, as `docs translations` reports it.
   * The original is the same page in the project's default locale.
   */
  translatedFrom?: string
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
  path: string
  source?: string
  text: string
  authored?: AuthoredPageData
  navName?: string
  /** Place documents by file path while using a stable semantic scope for top-level documents. */
  flat?: boolean
}
/** A page's pin on an entity, such as `api:reference/getComponent`, and the entity revision it was written against. */
export interface PageReference {
  object: string
  revision?: string
}
export interface PageDiscovery {
  pages: DiscoveredPage[]
  /** Folder titles from `_meta.json`, by scope, for the navigation: plain text, or text per locale. */
  titles: Record<string, LocalizedText>
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const dimensionValue = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
/** The frontmatter fields Docs SDK reads; any other field is kept as the page's `meta`. */
export const pageFields = [
  "title",
  "description",
  "order",
  "id",
  "slug",
  "dimensions",
  "dimensionDefinitions",
  "scope",
  "translatedFrom",
  "references",
  "access",
  "editionAccess",
  "sectionAccess",
  "metadata",
  "openGraph",
  "twitter",
] as const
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
): DiscoveredPage & { order: number } {
  const parts = path.replace(pageSuffix, "").split("/")
  const name = parts.pop()!
  // `@name=value` folders give the page an edition; the other folders are its scope.
  const dimensions: Record<string, string> = {}
  for (const part of parts.filter((item) => item.startsWith("@"))) {
    const match = /^@([a-z0-9]+(?:[.-][a-z0-9]+)*)=([a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*)$/.exec(part)
    if (!match)
      fail(`${part} is not an edition folder; write @name=value, such as @locale=fr.`, source)
    if (Object.hasOwn(dimensions, match![1]!)) fail(`The path names ${match![1]} twice.`, source)
    dimensions[match![1]!] = match![2]!
  }
  const scopeParts = parts.filter((item) => !item.startsWith("@"))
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
  const { values, end, line } = fields
    ? { values: fields, end: 0, line: authored?.line ?? (() => 1) }
    : parsePageFrontmatter(lines, source)
  const invalid = (field: string, message: string): never =>
    fail(message, source, { field, line: line(field) })
  const access = accessRules(values.access, source)[0]
  const editionAccess = accessRules(values.editionAccess, source)[0]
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
  let sectionAccess: Record<string, AccessRule> | undefined
  if (values.sectionAccess !== undefined) {
    if (
      !values.sectionAccess ||
      typeof values.sectionAccess !== "object" ||
      Array.isArray(values.sectionAccess)
    )
      invalid("sectionAccess", "Map section IDs to access rules.")
    sectionAccess = Object.fromEntries(
      Object.entries(values.sectionAccess as object).map(([id, value]) => [
        id,
        accessRules(value, source)[0] ??
          invalid("sectionAccess", "A section needs an access rule."),
      ]),
    )
  }
  for (const field of ["title", "description", "id", "slug", "translatedFrom"] as const)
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
  if (values.scope === undefined && !scopeParts.length && !flat)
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
  const translatedFrom = (values.translatedFrom as string | undefined)?.trim()
  if (translatedFrom !== undefined && !dimensions.locale)
    invalid(
      "translatedFrom",
      "translatedFrom records the revision a translation was made from, so it belongs on a page with a locale.",
    )
  let references: PageReference[] | undefined
  if (values.references !== undefined) {
    if (!Array.isArray(values.references))
      invalid(
        "references",
        "references lists entities, such as - object: api:reference/getComponent.",
      )
    references = (values.references as unknown[]).map((item, index) => {
      const reference =
        typeof item === "string" ? { object: item } : (item as Record<string, unknown>)
      if (
        typeof reference !== "object" ||
        reference === null ||
        !text(reference.object) ||
        !/^[a-z]+:\S+$/.test(reference.object as string) ||
        (reference.revision !== undefined && !text(reference.revision)) ||
        Object.keys(reference).some((key) => key !== "object" && key !== "revision")
      )
        invalid(
          "references",
          `references[${index}] names an entity ID as object, such as api:reference/getComponent, and optionally the revision it was written against.`,
        )
      return {
        object: (reference.object as string).trim(),
        ...(reference.revision ? { revision: (reference.revision as string).trim() } : {}),
      }
    })
  }
  const meta = Object.fromEntries(
    Object.entries(values).filter(([key]) => !(pageFields as readonly string[]).includes(key)),
  )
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
  if (!title && authored)
    title = name.replace(
      /(^|[.-])([a-z0-9])/g,
      (_part, separator: string, char: string) => (separator ? " " : "") + char.toUpperCase(),
    )
  const segments = [...scopeParts, ...(name === "index" && !slug ? [] : [slug ?? id])]
  const placementRoute = flat ? (segments.length ? "/" + segments.join("/") + "/" : "/") : undefined
  if (!title?.trim())
    fail("Start the page with a # heading, or set title in frontmatter.", source, { line: end + 1 })
  return {
    scope: scope as string,
    id,
    ...(dimensionDefinitions && { dimensionDefinitions }),
    ...(slug && slug !== id ? { slug } : {}),
    ...(Object.keys(dimensions).length ? { dimensions } : {}),
    ...(access && { access }),
    ...(editionAccess && { editionAccess }),
    ...(sectionAccess && { sectionAccess }),
    title: title!.trim(),
    ...(translatedFrom ? { translatedFrom } : {}),
    ...(values.description ? { description: (values.description as string).trim() } : {}),
    ...(metadata && { metadata }),
    ...(references ? { references } : {}),
    ...(Object.keys(meta).length ? { meta } : {}),
    file: source,
    ...(native && { content: native }),
    ...(placementRoute && { placementRoute }),
    ...(authored?.parts && { parts: authored.parts }),
    ...(authored?.nativeView && { nativeView: authored.nativeView }),
    ...(authored?.provenance && { provenance: authored.provenance }),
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

export interface FolderMetadata {
  title?: LocalizedText
  pages?: readonly string[]
}
export const defineMeta = (metadata: FolderMetadata): FolderMetadata => metadata
type Meta = FolderMetadata
function readMeta(text: string, source: string): Meta {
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
    if (key !== "title" && key !== "pages")
      fail(`Unknown ${filename} field ${key}; it takes title and pages.`, source, { field: key })
  if (meta.title !== undefined && !localized(meta.title))
    fail(
      'title is non-empty text, or text per locale such as {"en": "Guides", "fr": "Guides pratiques"}.',
      source,
      { field: "title" },
    )
  if (
    meta.pages !== undefined &&
    (!Array.isArray(meta.pages) || meta.pages.some((item) => typeof item !== "string"))
  )
    fail("pages lists file IDs and folder names.", source, { field: "pages" })
  return meta as Meta
}

/**
 * Discover the pages under `directory` (a project path such as `content/pages`) from the project's files, in navigation
 * order: each folder's `_meta.json` order first, then by `order` and title, folders after their listed position.
 */
export function discoverPages(
  files: Iterable<PageDiscoveryInput>,
  directory: string,
): PageDiscovery {
  const prefix = `${directory}/`
  const pages: (DiscoveredPage & { order: number; folder: string; name: string })[] = []
  const metas = new Map<string, Meta & { source: string }>()
  for (const { path, source = path, text, authored, flat, navName } of files) {
    if (!path.startsWith(prefix)) continue
    const local = path.slice(prefix.length)
    const folder = local.includes("/") ? local.slice(0, local.lastIndexOf("/")) : ""
    if (/(?:^|\/)_?meta\.json$/.test(local)) {
      const previous = metas.get(folder)
      if (previous)
        fail(
          "Conflicting folder metadata: " + [previous.source, source].sort().join(", "),
          [previous.source, source].sort()[0]!,
        )
      metas.set(folder, { ...readMeta(text, source), source })
    } else if (authored || /(?:\.mdx?|\.doc\.json)$/.test(local))
      pages.push({
        ...readPage(local, text, source, authored, flat),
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
    const listed = meta?.pages ?? []
    if (new Set(listed).size !== listed.length)
      fail("Duplicate name in folder navigation.", meta!.source, { field: "pages" })
    for (const name of listed)
      if (name !== "..." && !items.some((item) => item.name === name))
        fail(
          `${meta!.source.split("/").at(-1)} lists ${name}, which is neither a page nor a folder here.`,
          meta!.source,
          { field: "pages" },
        )
    const rank = (item: Item) => {
      const index = listed.indexOf(item.name)
      return index === -1 ? (listed.includes("...") ? listed.indexOf("...") : listed.length) : index
    }
    items.sort(
      (left, right) =>
        rank(left) - rank(right) ||
        left.order - right.order ||
        (left.title < right.title ? -1 : left.title > right.title ? 1 : 0),
    )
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
    if (folder && !folders.has(folder))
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
  return { pages: ordered, titles }
}
