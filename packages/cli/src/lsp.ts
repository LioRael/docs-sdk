import { projectDerivationOptions } from "@docs-sdk-dev/node/internal/derivations"
import { readFileSync } from "node:fs"
import { realpath } from "node:fs/promises"
import { isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import {
  documentationDiagnostics,
  buildSemanticIndex,
  createProjectionCache,
  duplicateAnchors,
  inspectMdx,
  isDocsError,
  markdownLinks,
  pageBodyOffset,
  semanticComponents,
  type ComponentDefinition,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import { checkContracts } from "@docs-sdk-dev/core"
import { createSemanticReader, semanticOutline } from "@docs-sdk-dev/reader"
import { discoverConfig, type ProjectDefinition } from "@docs-sdk-dev/node/internal/load-config"
import {
  capture,
  digest,
  loadProject,
  project,
  snapshotFiles,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import { brokenLinkMessage } from "./web.js"
import {
  authoringReferences,
  type AuthoringReference,
} from "@docs-sdk-dev/node/internal/authoring-references"
import {
  componentProps,
  projectSymbols,
  type ProjectSymbol,
} from "@docs-sdk-dev/node/internal/project-symbols"
import { previewRefactor, type RefactorInput } from "./refactor.js"

/**
 * `docs lsp`: a Language Server Protocol adapter over the project model, for documentation authors. It speaks
 * Content-Length framed JSON-RPC on stdio. The project compiles once per saved snapshot, page by page, without Vite;
 * an unsaved page is compiled on its own against that result, so a keystroke never rebuilds the site.
 */

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

type Id = string | number
interface Message {
  jsonrpc?: string
  id?: Id | null
  method?: string
  params?: any
  result?: unknown
  error?: unknown
}
interface Position {
  line: number
  character: number
}
interface Range {
  start: Position
  end: Position
}
interface Diagnostic {
  range: Range
  severity: 1 | 2 | 3 | 4
  code?: string
  source: "docs-sdk"
  message: string
}
type Model = ReturnType<typeof project>

/** A project compiled from the files on disk; recaptured after a save or a watched file change. */
interface Base {
  snapshot?: Snapshot
  definition?: ProjectDefinition
  model?: Model
  documents: Document[]
  /** Why the project could not load at all. */
  error?: unknown
  index?: SemanticIndex | null
  symbols?: readonly ProjectSymbol[]
  /** How long the last contract check took, to decide whether it is cheap enough to run per keystroke. */
  contractMs?: number
}

interface OpenDocument {
  uri: string
  file?: string
  text: string
  version: number
  timer?: ReturnType<typeof setTimeout>
  /** The last unsaved compile that succeeded, for anchors of the current page. */
  document?: Document
  contracts?: Diagnostic[]
}

const severities = { error: 1, warning: 2, info: 3 } as const
const ignored = (path: string) =>
  /(^|\/)(node_modules|dist|\.git|\.docs-sdk|test-results|playwright-report)(\/|$)/.test(path)
const isPage = (file: string) =>
  file.startsWith("content/") &&
  /\.mdx?$/.test(file) &&
  !/^content\/(?:assets|collections|components|connections|contexts|extensions|fixtures|outlines|providers|resources|sources|templates|views)\//.test(
    file,
  )
const isAuthoring = (file: string) =>
  isPage(file) || /^content\/.+\.(?:json|[cm]?[jt]sx?)$/.test(file) || file === "docs.config.ts"
const sourceOf = (document: Document) => document.provenance[0]?.source
const external = /^(?:[a-z][a-z0-9+.-]*:|[/?#])/i

/** UTF-16 line starts, matching the protocol's default position encoding. */
function lineIndex(text: string) {
  const starts = [0]
  for (let index = 0; index < text.length; index++) if (text[index] === "\n") starts.push(index + 1)
  const position = (offset: number): Position => {
    let low = 0,
      high = starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (starts[middle]! <= offset) low = middle
      else high = middle - 1
    }
    return { line: low, character: offset - starts[low]! }
  }
  const offset = (position: Position) =>
    Math.min(text.length, (starts[position.line] ?? text.length) + position.character)
  const lineText = (line: number) =>
    text
      .slice(starts[line] ?? text.length, (starts[line + 1] ?? text.length + 1) - 1)
      .replace(/\r$/, "")
  /** A whole line, for diagnostics whose column is unknown. `line` is 1-based, as in Docs SDK diagnostics. */
  const line = (number = 1): Range => {
    const index = Math.max(0, Math.min(starts.length - 1, number - 1))
    return {
      start: { line: index, character: 0 },
      end: { line: index, character: lineText(index).length },
    }
  }
  return {
    position,
    offset,
    lineText,
    line,
    range: (start: number, end: number): Range => ({ start: position(start), end: position(end) }),
    count: starts.length,
  }
}

/** Blank the frontmatter but keep every offset, so Markdown positions are positions in the buffer. */
function maskFrontmatter(text: string, file: string) {
  let end = 0
  try {
    end = pageBodyOffset(text, file)
  } catch {
    const close = text.startsWith("---") ? text.indexOf("\n---", 3) : -1
    end =
      close === -1
        ? 0
        : text.indexOf("\n", close + 4) === -1
          ? text.length
          : text.indexOf("\n", close + 4)
  }
  return end ? text.slice(0, end).replace(/[^\r\n]/g, " ") + text.slice(end) : text
}

/** The closing `---` line of the frontmatter, or -1 when the page has none. */
function frontmatterEnd(lines: ReturnType<typeof lineIndex>) {
  if (lines.lineText(0).trim() !== "---") return -1
  for (let line = 1; line < lines.count; line++)
    if (lines.lineText(line).trim() === "---") return line
  return lines.count
}

function componentMarkdown(name: string, definition?: ComponentDefinition) {
  if (!definition)
    return `**<${name}>** · built-in component\n\nA Docs SDK component with a built-in text projection.`
  const props = Object.entries(componentProps(definition)).map(
    ([prop, spec]) =>
      `- \`${prop}\`: ${spec.type}${spec.required ? ", required" : ""}${spec.values ? ` (${spec.values.map((value) => JSON.stringify(value)).join(" | ")})` : ""}${spec.description ? ` — ${spec.description}` : ""}`,
  )
  const web = definition.web
  const module =
    typeof web === "string"
      ? web
      : web && (web.kind === "package-module" ? web.specifier : web.path) + "#" + web.export
  return [
    `**<${name}>** · project component`,
    definition.description,
    props.length ? `Props:\n\n${props.join("\n")}` : "No props.",
    module
      ? `Interactive on the web: \`${module}\`${definition.framework === "react" ? " (React)" : ""}.`
      : undefined,
  ]
    .filter(Boolean)
    .join("\n\n")
}

function propSnippet(name: string, type: string) {
  return type === "boolean" ? name : type === "string" ? `${name}="$1"` : `${name}={$1}`
}

/** Anchors a page offers, with the heading text when there is one. */
function anchorsOf(document: Document) {
  const anchors = new Map(semanticOutline(document).map(({ anchor, text }) => [anchor, text]))
  for (const section of document.sections) {
    if (!anchors.has(section.id)) anchors.set(section.id, section.title ?? `${section.id} section`)
    for (const artifact of section.artifacts) {
      for (const anchor of artifact.anchors ?? [])
        if (!anchors.has(anchor)) anchors.set(anchor, anchor)
    }
  }
  return anchors
}

/** The 0-based line of the heading that produces `anchor` in a page's source, or 0. */
function headingLine(text: string, anchor: string | undefined, document: Document) {
  if (!anchor) return 0
  const title = anchorsOf(document).get(anchor)
  const lines = text.split("\n")
  const plain = (value: string) =>
    value
      .replace(/[`*_]/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]*>/g, "")
      .replace(/\s*\{#[^}]*\}\s*$/, "")
      .trim()
  const found = lines.findIndex(
    (line) =>
      /^#{1,6}\s/.test(line) &&
      (line.includes(`{#${anchor}}`) ||
        (title !== undefined &&
          plain(line.replace(/^#{1,6}\s+/, "").replace(/\s+#+\s*$/, "")) === plain(title))),
  )
  return Math.max(0, found)
}

export interface LanguageServerOptions {
  /** The project. Without it, the editor's workspace folder is used, then `cwd`. */
  root?: string
  cwd: string
  /** Messages from the server: responses, notifications and its own requests. */
  send(message: object): void
  /** Milliseconds to wait after a change before diagnosing. */
  debounce?: number
}

export function createLanguageServer(options: LanguageServerOptions) {
  let root = options.root ?? options.cwd
  let realRoot = root
  const debounce = options.debounce ?? 150
  const documents = new Map<string, OpenDocument>()
  const projections = createProjectionCache()
  let base: Promise<Base> | undefined
  let generation = 0
  let snippets = false
  let watchRegistration = false
  let versionedEdits = false
  let resourceOperations = new Set<string>()
  let shuttingDown = false
  let requests = 0

  const notify = (method: string, params: unknown) =>
    options.send({ jsonrpc: "2.0", method, params })
  const fileOf = (uri: string) => {
    if (!uri.startsWith("file:")) return undefined
    const path = fileURLToPath(uri)
    for (const directory of [root, realRoot]) {
      const local = relative(directory, path)
      if (local && !local.startsWith("..") && !isAbsolute(local)) return local.split(sep).join("/")
    }
  }
  const uriOf = (file: string) => pathToFileURL(resolve(root, file)).href
  const textOf = (current: Base, file: string) =>
    [...documents.values()].find((document) => document.file === file)?.text ??
    current.snapshot?.files.get(file)?.text

  async function build(): Promise<Base> {
    let snapshot: Snapshot | undefined
    try {
      snapshot = await capture(root)
      const definition = await loadProject(root, snapshot)
      // A page that cannot be read is left out, so the rest of the site still gives routes, anchors and links.
      let files = snapshot
      let model: Model
      for (;;) {
        try {
          model = project(files, definition, undefined, projections)
          break
        } catch (error) {
          const source = isDocsError(error) ? error.location.source : undefined
          if (!source || !isPage(source) || !files.files.has(source)) throw error
          files = { ...files, files: new Map([...files.files].filter(([path]) => path !== source)) }
        }
      }
      const { documents } = await model.compileEach()
      return { snapshot, definition, model, documents }
    } catch (error) {
      return { snapshot, documents: [], error }
    }
  }

  function current() {
    const started = generation
    base ??= build().then((result) => {
      // A project module edited while it loaded: try again with a fresh snapshot.
      if (
        started === generation &&
        isDocsError(result.error) &&
        result.error.code === "DOCS_PLAN_STALE"
      )
        base = undefined
      return result
    })
    return base
  }

  function invalidate() {
    generation++
    base = undefined
    for (const document of documents.values()) schedule(document, "save")
  }

  function semanticIndex(current: Base) {
    if (current.index !== undefined) return current.index ?? undefined
    try {
      current.index = buildSemanticIndex(current.documents, {
        digest,
        registry: current.definition?.registry,
        entities: current.definition?.entities,
        relations: current.definition?.relations,
      }).index
    } catch {
      current.index = null
    }
    return current.index ?? undefined
  }

  /** Every check that can run on one page without a site build, on the text in the editor. */
  async function diagnose(
    open: OpenDocument,
    reason: "open" | "change" | "save",
  ): Promise<Diagnostic[]> {
    const file = open.file
    if (!file || !isAuthoring(file)) return []
    const text = open.text
    const lines = lineIndex(text)
    const found: (Diagnostic & { precise?: boolean })[] = []
    const add = (
      code: string | undefined,
      message: string,
      range: Range,
      severity: Diagnostic["severity"] = 1,
      precise = false,
    ) =>
      found.push({ range, severity, ...(code && { code }), source: "docs-sdk", message, precise })
    const report = (error: unknown) => {
      if (isDocsError(error)) {
        const { source, line } = error.location
        if (source && source !== file)
          add(error.code, `${source}${line ? `:${line}` : ""}: ${error.message}`, lines.line(1))
        else add(error.code, error.message, lines.line(line))
        return
      }
      // A syntax error from the MDX parser names its line and column.
      const place = error as { line?: number; column?: number; reason?: string; message?: string }
      if (typeof place.line === "number") {
        const start = { line: place.line - 1, character: Math.max(0, (place.column ?? 1) - 1) }
        add(undefined, place.reason ?? place.message ?? String(error), {
          start,
          end: { line: start.line, character: lines.lineText(start.line).length },
        })
      } else add(undefined, error instanceof Error ? error.message : String(error), lines.line(1))
    }

    const project = await current()
    if (!project.model) {
      const error = project.error
      add(
        isDocsError(error) ? error.code : undefined,
        `The project did not load: ${
          isDocsError(error) && error.location.source
            ? `${error.location.source}${error.location.line ? `:${error.location.line}` : ""}: `
            : ""
        }${error instanceof Error ? error.message : String(error)}`,
        lines.line(1),
      )
      return found.map(({ precise: _, ...item }) => item)
    }
    if (!isPage(file)) {
      const candidates = symbols(project)
      for (const reference of authoringReferences(file, text)) {
        if (!reference.id || reference.kind === "component" || reference.kind === "url") continue
        if (
          reference.kind === "dimension-value" &&
          !candidates.some((symbol) => symbol.kind === "dimension" && symbol.id === reference.owner)
        )
          continue
        if (!lookupReference(project, reference))
          add(
            "DOCS_REFERENCE_UNKNOWN",
            `Unknown ${reference.kind} ${reference.id} in this project.`,
            lines.range(reference.start, reference.end),
          )
      }
      return found.map(({ precise: _, ...item }) => item)
    }
    if (
      project.snapshot?.files.has(file) &&
      !snapshotFiles(project.snapshot).some((input) => input.source === file)
    )
      return []
    const model = project.model
    const mdx = file.endsWith(".mdx")
    const masked = maskFrontmatter(text, file)
    let links: ReturnType<typeof markdownLinks> = []
    try {
      links = markdownLinks(masked, { mdx, sourceRanges: true })
    } catch {
      /* The compile below reports the syntax error. */
    }

    // Relative file links resolve to pages here; report each one that does not, at its destination. The page then
    // compiles with an external placeholder of the same length in its place, so its other links are still checked.
    let draftText = text
    const placeholders = new Set<string>()
    for (const link of [...links].reverse()) {
      if (link.media || external.test(link.url) || !link.range) continue
      try {
        model.resolveLink(file, link.url)
      } catch (error) {
        if (!isDocsError(error)) continue
        add(error.code, error.message, lines.range(link.range.start, link.range.end), 1, true)
        const length = link.range.end - link.range.start
        if (length < 2) continue
        const placeholder = "a:" + "x".repeat(length - 2)
        placeholders.add(placeholder)
        draftText =
          draftText.slice(0, link.range.start) + placeholder + draftText.slice(link.range.end)
      }
    }
    if (mdx) {
      try {
        for (const construct of inspectMdx(masked, { components: model.components }))
          if (!construct.supported)
            add(
              "DOCS_PROJECTION_MISSING",
              construct.kind === "jsx"
                ? `<${construct.name}> has no text projection. Declare it with defineComponent in the project configuration, or use a built-in component.`
                : `${construct.kind === "esm" ? "Imports and exports" : "Expressions"} do not run in pages, so ${construct.name} has no text projection.`,
              lines.line(construct.line),
            )
      } catch {
        /* Reported by the compile below. */
      }
    }

    let compiled: Awaited<ReturnType<Model["draft"]>> | undefined
    try {
      compiled = await model.draft(file, draftText)
    } catch (error) {
      report(error)
    }
    if (compiled) {
      const document = compiled.document
      open.document = document
      const at = project.documents.findIndex((item) => sourceOf(item) === file)
      const others = project.documents.filter((item) => sourceOf(item) !== file)
      const site =
        at === -1 ? [...others, document] : [...others.slice(0, at), document, ...others.slice(at)]
      for (const other of others)
        if (
          other.key === document.key ||
          other.route.toLowerCase() === document.route.toLowerCase()
        )
          add(
            "DOCS_DOCUMENT_DUPLICATE",
            `${sourceOf(other) ?? other.key} has the same identity or route (${document.route}); set a different id or slug.`,
            lines.line(1),
          )
      for (const broken of model.siteLinks(site, (item) => item === document)) {
        if (broken.source !== file || placeholders.has(broken.url)) continue
        const link = links.find(
          (item) => item.url === broken.url && item.line === broken.line && item.range,
        )
        add(
          "DOCS_LINK_BROKEN",
          brokenLinkMessage(broken),
          link?.range ? lines.range(link.range.start, link.range.end) : lines.line(broken.line),
          1,
          !!link,
        )
      }
      for (const duplicate of duplicateAnchors([document]))
        add(
          "DOCS_ANCHOR_DUPLICATE",
          `The anchor #${duplicate.anchor} appears twice on this page, so links to it are ambiguous. Rename the heading.`,
          lines.line(headingLine(text, duplicate.anchor, document) + 1),
        )
      // Contracts need the semantic index of the whole site: per keystroke only while that stays fast.
      if (reason !== "change" || (project.contractMs ?? 0) < 200)
        open.contracts = contracts(project, site, file, lines)
    }
    found.push(...(open.contracts ?? []))

    // One diagnostic per problem and line; a precise range wins over a whole line.
    const seen = new Set<string>()
    return found
      .sort((left, right) => Number(!!right.precise) - Number(!!left.precise))
      .filter((item) => {
        const key = `${item.code}:${item.range.start.line}:${item.code === "DOCS_LINK_BROKEN" ? item.message : ""}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map(({ precise: _, ...item }) => item)
      .sort((left, right) => left.range.start.line - right.range.start.line)
  }

  function contracts(
    project: Base,
    site: Document[],
    file: string,
    lines: ReturnType<typeof lineIndex>,
  ): Diagnostic[] {
    const started = performance.now()
    const definition = project.definition!
    const result: Diagnostic[] = []
    try {
      const { index, diagnostics, derivations } = buildSemanticIndex(site, {
        digest,
        registry: definition.registry,
        entities: definition.entities,
        derivations: projectDerivationOptions(project.snapshot, definition),
        relations: definition.relations,
      })
      const only = new Set(
        index.entities.flatMap((entity) =>
          entity.variants
            .filter((variant) => variant.provenance.some((item) => item.source === file))
            .map((variant) => variant.variantId),
        ),
      )
      const report = checkContracts(index, createSemanticReader(index), {
        config: definition.contracts,
        additionalContracts: definition.contractRules,
        derivations: derivations?.rows,
        only,
      })
      const findings = report.findings.filter((item) => !item.waived && only.has(item.entity))
      const page = site.find((item) => sourceOf(item) === file)
      const issues = documentationDiagnostics({
        findings,
        semantic: diagnostics,
        providers: definition.providerReceipts,
        documents: page ? [page] : [],
      })
      for (const issue of issues) {
        if (
          issue.location?.source !== file &&
          !(issue.domain === "contract" && issue.related?.some((item) => item.source === file))
        )
          continue
        const evidence = issue.related?.find((item) => item.source === file && item.range)
        result.push({
          range: lines.line(issue.location?.line ?? evidence?.range?.start),
          severity: severities[issue.severity],
          code: issue.code,
          source: "docs-sdk",
          message: issue.message,
        })
      }
    } catch (error) {
      if (isDocsError(error))
        result.push({
          range: lines.line(1),
          severity: 1,
          code: error.code,
          source: "docs-sdk",
          message: error.message,
        })
    }
    project.contractMs = performance.now() - started
    return result
  }

  function schedule(open: OpenDocument, reason: "open" | "change" | "save") {
    clearTimeout(open.timer)
    const version = open.version
    open.timer = setTimeout(
      async () => {
        try {
          const diagnostics = await diagnose(open, reason)
          // A newer edit has its own run; only the result for the text on screen is published.
          if (documents.get(open.uri) === open && open.version === version)
            notify("textDocument/publishDiagnostics", { uri: open.uri, version, diagnostics })
        } catch (error) {
          process.stderr.write(
            `docs-sdk lsp: ${error instanceof Error ? error.stack : String(error)}\n`,
          )
        }
      },
      reason === "change" ? debounce : 0,
    )
  }

  /** The page a link names, from the current page, by site route, relative file or a redirect. */
  function target(project: Base, open: OpenDocument, url: string) {
    const hash = url.indexOf("#")
    const path = (hash === -1 ? url : url.slice(0, hash)).split("?")[0]!
    let fragment: string | undefined
    try {
      fragment = hash === -1 ? undefined : decodeURIComponent(url.slice(hash + 1))
    } catch {
      fragment = url.slice(hash + 1)
    }
    const own = open.document ?? project.documents.find((item) => sourceOf(item) === open.file)
    if (!path) return own && { document: own, fragment }
    let route: string | undefined
    if (path.startsWith("/"))
      route = path.endsWith("/") || /\.[a-z0-9]+$/i.test(path) ? path : path + "/"
    else if (!external.test(path)) {
      try {
        route = project.model?.resolveLink(open.file!, path).split(/[?#]/)[0]
      } catch {
        return undefined
      }
    }
    if (!route) return undefined
    const redirect = project.definition?.redirects?.find(
      (item) => item.from === route || item.from + "/" === route,
    )
    if (redirect) route = redirect.to.split(/[?#]/)[0]!
    if (route === "/" && project.documents[0]) return { document: project.documents[0], fragment }
    const document = project.documents.find(
      (item) => item.route.toLowerCase() === route!.toLowerCase(),
    )
    return document && { document, fragment }
  }

  function linkAt(open: OpenDocument, offset: number) {
    try {
      return markdownLinks(maskFrontmatter(open.text, open.file!), {
        mdx: open.file!.endsWith(".mdx"),
        sourceRanges: true,
      }).find((link) => link.range && link.range.start <= offset && offset <= link.range.end)
    } catch {
      return undefined
    }
  }

  /** A component name under the cursor, in an opening or closing tag. */
  function componentAt(text: string, offset: number) {
    let start = offset,
      end = offset
    while (start > 0 && /[A-Za-z0-9]/.test(text[start - 1]!)) start--
    while (end < text.length && /[A-Za-z0-9]/.test(text[end]!)) end++
    const name = text.slice(start, end)
    if (!/^[A-Z]/.test(name) || !/<\/?$/.test(text.slice(Math.max(0, start - 2), start)))
      return undefined
    return { name, start, end }
  }

  /** An entity ID in the `references` list of the frontmatter. */
  function referenceAt(open: OpenDocument, position: Position) {
    const lines = lineIndex(open.text)
    const end = frontmatterEnd(lines)
    if (position.line <= 0 || position.line >= end) return undefined
    let key = position.line
    while (
      key > 0 &&
      /^\s|^$/.test(lines.lineText(key)) &&
      !/^references\s*:/.test(lines.lineText(key))
    )
      key--
    if (!/^references\s*:/.test(lines.lineText(key))) return undefined
    const line = lines.lineText(position.line)
    for (const match of line.matchAll(/[a-z]+:[^\s"',\]]+/g)) {
      if (
        match.index! <= position.character &&
        position.character <= match.index! + match[0].length &&
        !/^(?:object|revision|references):/.test(match[0])
      )
        return { id: match[0], start: match.index!, end: match.index! + match[0].length }
    }
  }

  function symbols(current: Base) {
    if (!current.snapshot || !current.definition) return []
    return (current.symbols ??= projectSymbols({
      snapshot: current.snapshot,
      definition: current.definition,
      documents: current.documents,
      index: semanticIndex(current),
    }))
  }

  function referenceChoices(
    current: Base,
    reference: AuthoringReference,
  ): readonly ProjectSymbol[] {
    const choices = symbols(current)
    if (reference.kind === "dimension-value") {
      const axis = choices.find(
        (symbol) => symbol.kind === "dimension" && symbol.id === reference.owner,
      )
      return axis?.values?.map((id) => ({ ...axis, id: String(id), owner: axis.id })) ?? []
    }
    return choices.filter(
      (symbol) =>
        (symbol.kind === reference.kind ||
          (reference.kind === "context" && symbol.kind === "dimension")) &&
        (reference.owner === undefined || symbol.owner === reference.owner),
    )
  }

  function lookupReference(current: Base, reference: AuthoringReference) {
    return referenceChoices(current, reference).find((symbol) => symbol.id === reference.id)
  }

  function authoringReference(open: OpenDocument, offset: number) {
    return authoringReferences(open.file!, open.text, { allowIncomplete: true }).find(
      (item) => item.start <= offset && offset <= item.end,
    )
  }

  function symbolLocation(current: Base, symbol: ProjectSymbol) {
    const file = symbol.file
    if (!file || !current.snapshot?.files.has(file)) return null
    const content = textOf(current, file) ?? ""
    const lines = lineIndex(content)
    if (symbol.line) return { uri: uriOf(file), range: lines.line(symbol.line) }
    for (let index = 0; index < lines.count; index++) {
      const line = lines.lineText(index)
      const location = [String.fromCharCode(34), "'", "`"]
        .map((quote) => line.indexOf(quote + symbol.id + quote))
        .find((index) => index >= 0)
      if (location !== undefined) {
        return {
          uri: uriOf(file),
          range: lines.range(
            lines.offset({ line: index, character: location + 1 }),
            lines.offset({ line: index, character: location + 1 + symbol.id.length }),
          ),
        }
      }
    }
    return { uri: uriOf(file), range: lines.line(1) }
  }

  function symbolForLink(current: Base, open: OpenDocument, url: string) {
    const result = target(current, open, url)
    if (!result) return
    const owner = result.document.identity.scope + "/" + result.document.identity.id
    return result.fragment
      ? ({ kind: "section", id: result.fragment, owner } as const)
      : ({ kind: "document", id: owner } as const)
  }

  async function references(params: any) {
    const found = documents.get(params.textDocument?.uri)
    if (!found?.file || !isAuthoring(found.file)) return null
    const base = await current()
    if (!base.snapshot) return null
    const open = { ...found, file: found.file }
    const offset = lineIndex(open.text).offset(params.position)
    const reference = authoringReference(open, offset)
    const link = isPage(open.file) ? linkAt(open, offset) : undefined
    const selected = reference
      ? reference.kind === "url"
        ? symbolForLink(base, open, reference.id)
        : lookupReference(base, reference)
      : link && symbolForLink(base, open, link.url)
    if (!selected) return []
    const same = (item: { id: string; kind: string; owner?: string } | undefined) =>
      item?.id === selected.id &&
      item.kind === selected.kind &&
      item.owner === ("owner" in selected ? selected.owner : undefined)
    const locations: { uri: string; range: Range }[] = []
    const files = new Map(
      [...base.snapshot.files]
        .filter(([file, content]) => isAuthoring(file) && !content.git)
        .map(([file, content]) => [file, content.text]),
    )
    for (const buffer of documents.values())
      if (buffer.file && isAuthoring(buffer.file)) files.set(buffer.file, buffer.text)
    for (const [file, text] of files) {
      const buffer = { file, text, uri: uriOf(file), version: 0 }
      const lines = lineIndex(text)
      const add = ({ start, end }: { start: number; end: number }) =>
        locations.push({ uri: buffer.uri, range: lines.range(start, end) })
      for (const item of authoringReferences(file, text)) {
        const target =
          item.kind === "url"
            ? symbolForLink(base, buffer, item.id)
            : item.id === selected.id
              ? lookupReference(base, item)
              : undefined
        if (same(target)) add(item)
      }
      if (isPage(file)) {
        let links: ReturnType<typeof markdownLinks>
        try {
          links = markdownLinks(maskFrontmatter(text, file), {
            mdx: file.endsWith(".mdx"),
            sourceRanges: true,
          })
        } catch {
          continue
        }
        for (const item of links)
          if (item.range && !item.media && same(symbolForLink(base, buffer, item.url)))
            add(item.range)
      }
    }
    if (params.context?.includeDeclaration) {
      const declaration = symbols(base).find(same)
      const location = declaration && symbolLocation(base, declaration)
      if (location) locations.unshift(location)
    }
    return locations
  }

  async function renameTarget(params: any) {
    const buffer = documents.get(params.textDocument?.uri)
    if (!buffer?.file || !isAuthoring(buffer.file)) return
    const open = { ...buffer, file: buffer.file }
    const base = await current()
    const lines = lineIndex(open.text)
    const offset = lines.offset(params.position)
    const literal = authoringReference(open, offset)
    if (literal && lookupReference(base, literal)) {
      const range = lines.range(literal.start, literal.end)
      switch (literal.kind) {
        case "document":
        case "context":
          return { base, range, id: literal.id, kind: literal.kind } as const
        case "dimension-value":
          return {
            base,
            range,
            id: literal.id,
            kind: "dimension",
            dimension: literal.owner,
          } as const
        case "template":
        case "collection":
        case "component":
        case "extension":
          return { base, range, id: literal.id, kind: "resource", resource: literal.kind } as const
      }
    }
    const link =
      literal?.kind === "url"
        ? {
            url: literal.id,
            pathRange: {
              start: literal.start,
              end: literal.start + literal.id.split(/[?#]/)[0]!.length,
            },
          }
        : isPage(open.file)
          ? linkAt(open, offset)
          : undefined
    if (link?.pathRange && link.pathRange.start <= offset && offset <= link.pathRange.end) {
      const document = target(base, open, link.url)?.document
      const file = document && sourceOf(document)
      if (document && file && base.snapshot?.files.has(file))
        return {
          base,
          range: lines.range(link.pathRange.start, link.pathRange.end),
          id: document.identity.scope + "/" + document.identity.id,
          kind: "document",
        } as const
    }
  }

  class RenameFailure extends Error {}

  async function rename(params: any) {
    const selection = await renameTarget(params)
    if (!selection)
      throw new RenameFailure(
        "Select a resolved document, resource, context key or dimension value.",
      )
    if (!versionedEdits)
      throw new RenameFailure(
        "This editor does not support versioned workspace edits. Use docs move or docs rename.",
      )
    const { base, kind, id } = selection
    const newName: string = params.newName ?? ""
    const to =
      kind === "document" && !newName.includes("/")
        ? id.slice(0, id.lastIndexOf("/") + 1) + newName
        : newName
    const from = kind === "resource" ? selection.resource + ":" + id : id
    const input: RefactorInput = {
      kind,
      from,
      to,
      ...(kind === "dimension" && { dimension: selection.dimension }),
    }
    const checkBuffers = () => {
      for (const { file, text } of documents.values()) {
        if (!file || !isAuthoring(file) || base.snapshot?.files.get(file)?.text === text) continue
        throw new RenameFailure("Save or close project edits before renaming.")
      }
    }
    checkBuffers()
    const plan = await previewRefactor(root, input)
    checkBuffers()
    if (plan.snapshot !== base.snapshot?.revision)
      throw new RenameFailure(
        "Project sources changed during rename. Refresh the editor and retry.",
      )
    if (plan.findings.length)
      throw new RenameFailure(
        plan.findings.map(({ source, message }) => source + " — " + message).join("\n"),
      )
    const phase = ({ before, after }: (typeof plan.files)[number]) =>
      before === null ? 0 : after === null ? 2 : 1
    const ordered = [...plan.files].sort((a, b) => phase(a) - phase(b))
    const documentChanges = ordered.flatMap(({ file, before, after }) => {
      const uri = uriOf(file)
      const open = [...documents.values()].find((buffer) => buffer.file === file)
      if (open && open.text !== before)
        throw new RenameFailure("Save or close project edits before renaming.")
      if (
        (before === null && !resourceOperations.has("create")) ||
        (after === null && !resourceOperations.has("delete"))
      )
        throw new RenameFailure(
          "This editor cannot apply the reviewed file moves. Use docs move or docs rename.",
        )
      if (after === null) return [{ kind: "delete", uri }]
      const change = {
        textDocument: { uri, version: open?.version ?? null },
        edits: [{ range: lineIndex(before ?? "").range(0, before?.length ?? 0), newText: after }],
      }
      return before === null ? [{ kind: "create", uri }, change] : [change]
    })
    return { documentChanges }
  }

  function entityMarkdown(index: SemanticIndex | undefined, id: string) {
    const entity = index?.entities.find((item) => item.id === id)
    if (!entity) return `**${id}**\n\nNo entity has this ID in the current project.`
    const [variant] = entity.variants
    const origin = variant?.provenance.find((item) => item.range) ?? variant?.provenance[0]
    return [
      `**${id}** · ${entity.type}`,
      origin
        ? `Source: \`${origin.source}${origin.range ? `:${origin.range.start}-${origin.range.end}` : ""}\``
        : undefined,
      entity.variants.length > 1
        ? `${entity.variants.length} editions: ${entity.variants.map((item) => item.variantId).join(", ")}`
        : undefined,
    ]
      .filter(Boolean)
      .join("\n\n")
  }

  async function complete(params: any) {
    const found = documents.get(params.textDocument?.uri)
    if (!found?.file || !isAuthoring(found.file)) return null
    // The text this request was made against, even if a later change arrives while the project compiles.
    const open = { ...found, file: found.file }
    const project = await current()
    const lines = lineIndex(open.text)
    const position: Position = params.position
    const offset = lines.offset(position)
    const prefix = lines.lineText(position.line).slice(0, position.character)
    const edit = (start: number, label: string) => ({
      range: { start: { line: position.line, character: start }, end: position },
      newText: label,
    })

    const authoring = authoringReference(open, offset)
    if (authoring?.kind === "url") {
      const query = open.text.slice(authoring.start, offset)
      const hash = query.indexOf("#")
      const page = hash >= 0 ? target(project, open, query)?.document : undefined
      const choices = page
        ? [...anchorsOf(page)].map(([id, title]) => ({ id, title }))
        : project.documents.map(({ route: id, title }) => ({ id, title }))
      const part = page ? query.slice(hash + 1) : query
      return {
        isIncomplete: false,
        items: choices
          .filter(({ id }) => id.startsWith(part))
          .map(({ id, title }) => ({
            label: id,
            kind: page ? 18 : 17,
            detail: title,
            textEdit: {
              range: lines.range(
                page ? authoring.start + hash + 1 : authoring.start,
                authoring.end,
              ),
              newText: id,
            },
          })),
      }
    }
    if (authoring && authoring.kind !== "component") {
      const query = open.text.slice(authoring.start, offset).toLowerCase()
      return {
        isIncomplete: false,
        items: referenceChoices(project, authoring)
          .filter((symbol) => symbol.id.toLowerCase().startsWith(query))
          .map((symbol) => ({
            label: symbol.id,
            kind: 18,
            detail: [symbol.title ?? authoring.kind, symbol.extension].filter(Boolean).join(" · "),
            ...(symbol.file && { documentation: `Source: ${symbol.file}` }),
            textEdit: { range: lines.range(authoring.start, authoring.end), newText: symbol.id },
          })),
      }
    }
    if (!isPage(open.file)) return { isIncomplete: false, items: [] }

    // Entity IDs in the frontmatter's references.
    const fence = frontmatterEnd(lines)
    if (position.line > 0 && position.line < fence) {
      const item =
        /^(\s*-\s*(?:object:\s*)?["']?)([^\s"']*)$/.exec(prefix) ??
        /^(\s+object:\s*["']?)([^\s"']*)$/.exec(prefix)
      let key = position.line - 1
      while (key > 0 && /^\s|^$/.test(lines.lineText(key))) key--
      if (!item || !/^references\s*:/.test(lines.lineText(key)))
        return { isIncomplete: false, items: [] }
      const index = semanticIndex(project)
      return {
        isIncomplete: false,
        items: (index?.entities ?? []).map((entity) => {
          const origin = entity.variants[0]?.provenance[0]
          return {
            label: entity.id,
            kind: 18,
            detail: entity.type,
            ...(origin && { documentation: `Source: ${origin.source}` }),
            textEdit: edit(item[1]!.length, entity.id),
          }
        }),
      }
    }

    const link = /\]\(\s*<?([^()\s>]*)$/.exec(prefix) ?? /\bhref=["']([^"']*)$/.exec(prefix)
    if (link) {
      const partial = link[1]!
      const start = position.character - partial.length
      const hash = partial.indexOf("#")
      if (hash !== -1) {
        const found = target(project, open, partial.slice(0, hash))
        if (!found) return { isIncomplete: false, items: [] }
        return {
          isIncomplete: false,
          items: [...anchorsOf(found.document)].map(([anchor, title]) => ({
            label: anchor,
            kind: 18,
            detail: title,
            filterText: anchor,
            textEdit: edit(start + hash + 1, anchor),
          })),
        }
      }
      if (!partial.startsWith("/")) return { isIncomplete: false, items: [] }
      return {
        isIncomplete: false,
        items: project.documents.map((document) => ({
          label: document.route,
          kind: 17,
          detail: document.title,
          ...(document.description && { documentation: document.description }),
          filterText: document.route,
          textEdit: edit(start, document.route),
        })),
      }
    }

    if (!open.file.endsWith(".mdx")) return { isIncomplete: false, items: [] }
    const components = project.model?.components ?? new Map<string, ComponentDefinition>()
    const name = /<([A-Z][A-Za-z0-9]*)?$/.exec(prefix)
    if (name) {
      const start = position.character - (name[1]?.length ?? 0)
      return {
        isIncomplete: false,
        items: [
          ...[...components.values()].map((definition) => ({
            label: definition.name,
            kind: 7,
            detail: "project component",
            documentation: {
              kind: "markdown",
              value: componentMarkdown(definition.name, definition),
            },
            textEdit: edit(start, definition.name),
          })),
          ...semanticComponents.map((component) => ({
            label: component,
            kind: 7,
            detail: "built-in component",
            textEdit: edit(start, component),
          })),
        ],
      }
    }

    // Props inside an opening tag of a project component.
    const open_ = open.text.lastIndexOf("<", offset - 1)
    const inside = open_ === -1 || offset - open_ > 4000 ? "" : open.text.slice(open_, offset)
    const tag = /^<([A-Z][A-Za-z0-9]*)(\s[^]*)$/.exec(inside)
    const definition = tag && !inside.includes(">") ? components.get(tag[1]!) : undefined
    if (!tag || !definition) return { isIncomplete: false, items: [] }
    const attributes = tag[2]!
    const value = /\s([A-Za-z_][\w-]*)=(["'])([^"']*)$/.exec(attributes)
    if (value) {
      const spec = componentProps(definition)[value[1]!]
      return {
        isIncomplete: false,
        items: (spec?.values ?? []).map((option) => ({
          label: option,
          kind: 12,
          textEdit: edit(position.character - value[3]!.length, option),
        })),
      }
    }
    const quotes =
      ((attributes.match(/"/g)?.length ?? 0) % 2) + ((attributes.match(/'/g)?.length ?? 0) % 2)
    const braces = (attributes.match(/\{/g)?.length ?? 0) - (attributes.match(/\}/g)?.length ?? 0)
    const word = /\s([A-Za-z_][\w-]*)?$/.exec(attributes)
    if (quotes || braces || !word) return { isIncomplete: false, items: [] }
    // Props given anywhere in the tag, before or after the cursor.
    const close = open.text.indexOf(">", offset)
    const rest = close === -1 || close - offset > 4000 ? "" : open.text.slice(offset, close)
    const used = new Set(
      [...(attributes + " " + rest).matchAll(/\s([A-Za-z_][\w-]*)(?==|\s|$|\/)/g)].map(
        (match) => match[1],
      ),
    )
    const start = position.character - (word[1]?.length ?? 0)
    return {
      isIncomplete: false,
      items: Object.entries(componentProps(definition))
        .filter(([prop]) => !used.has(prop) || prop === word[1])
        .map(([prop, spec]) => ({
          label: prop,
          kind: 10,
          detail: `${spec.type}${spec.required ? ", required" : ""}`,
          ...(spec.description || spec.values
            ? {
                documentation: [
                  spec.description,
                  spec.values && `One of ${spec.values.join(", ")}.`,
                ]
                  .filter(Boolean)
                  .join("\n\n"),
              }
            : {}),
          ...(snippets
            ? { insertTextFormat: 2, textEdit: edit(start, propSnippet(prop, spec.type)) }
            : { textEdit: edit(start, prop) }),
        })),
    }
  }

  async function hover(params: any) {
    const found = documents.get(params.textDocument?.uri)
    if (!found?.file || !isAuthoring(found.file)) return null
    // The text this request was made against, even if a later change arrives while the project compiles.
    const open = { ...found, file: found.file }
    const project = await current()
    const lines = lineIndex(open.text)
    const offset = lines.offset(params.position)
    const reply = (value: string, start: number, end: number) => ({
      contents: { kind: "markdown", value },
      range: lines.range(start, end),
    })

    const authoring = authoringReference(open, offset)
    if (authoring && authoring.kind !== "component" && authoring.kind !== "url") {
      const symbol = lookupReference(project, authoring)
      return reply(
        authoring.kind === "entity"
          ? entityMarkdown(semanticIndex(project), authoring.id)
          : symbol
            ? [
                `**${symbol.id}** · ${authoring.kind}`,
                symbol.title,
                symbol.file && `Source: \`${symbol.file}\``,
                symbol.extension && `Extension: \`${symbol.extension}\``,
              ]
                .filter(Boolean)
                .join("\n\n")
            : `Unknown ${authoring.kind} \`${authoring.id}\``,
        authoring.start,
        authoring.end,
      )
    }
    if (authoring?.kind === "url") {
      const location = target(project, open, authoring.id)
      if (!location) return null
      const { document, fragment } = location
      const anchor = fragment && anchorsOf(document).get(fragment)
      return reply(
        [`**${document.title}**`, `\`${document.route}\``, anchor].filter(Boolean).join("\n\n"),
        authoring.start,
        authoring.end,
      )
    }
    if (!isPage(open.file)) return null

    const reference = referenceAt(open, params.position)
    if (reference) {
      const start = lines.offset({ line: params.position.line, character: reference.start })
      return reply(
        entityMarkdown(semanticIndex(project), reference.id),
        start,
        start + reference.id.length,
      )
    }
    const link = linkAt(open, offset)
    if (link?.range) {
      const found = target(project, open, link.url)
      if (!found)
        return reply(
          external.test(link.url) && !/^[/?#]/.test(link.url)
            ? `External link: ${link.url}`
            : `No page answers \`${link.url}\`.`,
          link.range.start,
          link.range.end,
        )
      const { document, fragment } = found
      const anchor = fragment === undefined ? undefined : anchorsOf(document).get(fragment)
      return reply(
        [
          `**${document.title}**`,
          document.description,
          `\`${document.route}\` · \`${sourceOf(document) ?? document.key}\``,
          fragment === undefined
            ? undefined
            : anchor
              ? `Section: ${anchor} (\`#${fragment}\`)`
              : `This page has no anchor \`#${fragment}\`.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        link.range.start,
        link.range.end,
      )
    }
    const component = open.file.endsWith(".mdx") ? componentAt(open.text, offset) : undefined
    if (component) {
      const definition = project.model?.components.get(component.name)
      if (!definition && !(semanticComponents as readonly string[]).includes(component.name))
        return null
      return reply(componentMarkdown(component.name, definition), component.start, component.end)
    }
    return null
  }

  async function definition(params: any) {
    const found = documents.get(params.textDocument?.uri)
    if (!found?.file || !isAuthoring(found.file)) return null
    // The text this request was made against, even if a later change arrives while the project compiles.
    const open = { ...found, file: found.file }
    const project = await current()
    const lines = lineIndex(open.text)
    const offset = lines.offset(params.position)
    const location = (file: string, line = 0) => ({
      uri: uriOf(file),
      range: { start: { line, character: 0 }, end: { line, character: 0 } },
    })

    const authoring = authoringReference(open, offset)
    if (authoring?.kind === "url") {
      const found = target(project, open, authoring.id)
      const source = found && sourceOf(found.document)
      if (!found || !source || !project.snapshot?.files.has(source)) return null
      return location(
        source,
        headingLine(textOf(project, source) ?? "", found.fragment, found.document),
      )
    }
    if (authoring && authoring.kind !== "component") {
      const symbol = lookupReference(project, authoring)
      if (symbol) return symbolLocation(project, symbol)
    }
    if (!isPage(open.file)) return null

    const reference = referenceAt(open, params.position)
    if (reference) {
      const entity = semanticIndex(project)?.entities.find((item) => item.id === reference.id)
      const origin =
        entity?.variants[0]?.provenance.find((item) => item.range) ??
        entity?.variants[0]?.provenance[0]
      return origin ? location(origin.source, Math.max(0, (origin.range?.start ?? 1) - 1)) : null
    }
    const link = linkAt(open, offset)
    if (link) {
      const found = target(project, open, link.url)
      const source = found && sourceOf(found.document)
      if (!found || !source) return null
      const text = textOf(project, source)
      return location(
        source,
        text === undefined ? 0 : headingLine(text, found.fragment, found.document),
      )
    }
    const component = open.file.endsWith(".mdx") ? componentAt(open.text, offset) : undefined
    const declared = component && project.model?.components.get(component.name)
    if (!declared || !project.snapshot) return null
    const entry =
      project.definition?.componentSources?.get(declared.name) ??
      discoverConfig(project.snapshot.files).entry
    const locations = []
    if (entry) {
      const text = project.snapshot.files.get(entry)?.text ?? ""
      const pattern = new RegExp(`name\\s*:\\s*["'\`]${declared.name}["'\`]`)
      locations.push(
        location(
          entry,
          Math.max(
            0,
            text.split("\n").findIndex((line) => pattern.test(line)),
          ),
        ),
      )
    }
    if (typeof declared.web === "string") locations.push(location(declared.web))
    else if (declared.web?.kind === "module") locations.push(location(declared.web.path))
    return locations
  }

  /** Handle one message. Requests return a response; notifications return undefined. */
  async function handle(message: Message): Promise<object | undefined> {
    if (message?.jsonrpc !== "2.0")
      return message?.id != null
        ? {
            jsonrpc: "2.0",
            id: message.id,
            error: { code: -32600, message: "Invalid JSON-RPC request." },
          }
        : undefined
    // A response to one of the server's own requests.
    if (message.method === undefined) return undefined
    const id = message.id
    const params = message.params ?? {}
    const reply = (result: unknown) => (id == null ? undefined : { jsonrpc: "2.0", id, result })
    switch (message.method) {
      case "initialize": {
        const folder = params.workspaceFolders?.[0]?.uri ?? params.rootUri
        if (!options.root && typeof folder === "string" && folder.startsWith("file:"))
          root = fileURLToPath(folder)
        else if (!options.root && typeof params.rootPath === "string") root = params.rootPath
        realRoot = await realpath(root).catch(() => root)
        snippets = !!params.capabilities?.textDocument?.completion?.completionItem?.snippetSupport
        versionedEdits = !!params.capabilities?.workspace?.workspaceEdit?.documentChanges
        resourceOperations = new Set(
          params.capabilities?.workspace?.workspaceEdit?.resourceOperations ?? [],
        )
        watchRegistration =
          !!params.capabilities?.workspace?.didChangeWatchedFiles?.dynamicRegistration
        return reply({
          capabilities: {
            positionEncoding: "utf-16",
            textDocumentSync: { openClose: true, change: 2, save: { includeText: false } },
            completionProvider: { triggerCharacters: ["/", "#", "<", " ", "(", '"', ":"] },
            hoverProvider: true,
            definitionProvider: true,
            referencesProvider: true,
            ...(versionedEdits && { renameProvider: { prepareProvider: true } }),
          },
          serverInfo: { name: "docs-sdk", version },
        })
      }
      case "initialized":
        if (watchRegistration)
          options.send({
            jsonrpc: "2.0",
            id: `docs-sdk-${++requests}`,
            method: "client/registerCapability",
            params: {
              registrations: [
                {
                  id: "docs-sdk-watch",
                  method: "workspace/didChangeWatchedFiles",
                  registerOptions: {
                    watchers: [
                      { globPattern: "**/*.{md,mdx,json,ts,tsx,js,mjs,cjs,mts,cts,yaml,yml,css}" },
                      { globPattern: "public/**" },
                    ],
                  },
                },
              ],
            },
          })
        return undefined
      case "shutdown":
        shuttingDown = true
        for (const open of documents.values()) clearTimeout(open.timer)
        return reply(null)
      case "textDocument/didOpen": {
        const { uri, text, version } = params.textDocument
        const open: OpenDocument = { uri, text, version, file: fileOf(uri) }
        documents.set(uri, open)
        // A page the last snapshot did not have was probably just created on disk.
        if (open.file && isPage(open.file) && base) {
          const snapshot = (await base).snapshot
          if (snapshot && !snapshot.files.has(open.file)) {
            generation++
            base = undefined
          }
        }
        schedule(open, "open")
        return undefined
      }
      case "textDocument/didChange": {
        const open = documents.get(params.textDocument?.uri)
        if (!open) return undefined
        for (const change of params.contentChanges ?? []) {
          if (!change.range) open.text = change.text
          else {
            const lines = lineIndex(open.text)
            open.text =
              open.text.slice(0, lines.offset(change.range.start)) +
              change.text +
              open.text.slice(lines.offset(change.range.end))
          }
        }
        open.version = params.textDocument.version ?? open.version + 1
        schedule(open, "change")
        return undefined
      }
      case "textDocument/didSave":
        invalidate()
        return undefined
      case "workspace/didChangeWatchedFiles": {
        const changed = (params.changes ?? [])
          .map((change: { uri: string }) => fileOf(change.uri))
          .filter((file: string | undefined) => file && !ignored(file))
        if (changed.length) invalidate()
        return undefined
      }
      case "textDocument/didClose": {
        const open = documents.get(params.textDocument?.uri)
        if (open) clearTimeout(open.timer)
        documents.delete(params.textDocument?.uri)
        notify("textDocument/publishDiagnostics", {
          uri: params.textDocument?.uri,
          diagnostics: [],
        })
        return undefined
      }
      case "textDocument/completion":
        return reply(await complete(params))
      case "textDocument/hover":
        return reply(await hover(params))
      case "textDocument/definition":
        return reply(await definition(params))
      case "textDocument/references":
        return reply(await references(params))
      case "textDocument/prepareRename": {
        const target = versionedEdits && (await renameTarget(params))
        return reply(target ? { range: target.range, placeholder: target.id } : null)
      }
      case "textDocument/rename":
        try {
          return reply(await rename(params))
        } catch (error) {
          if (id == null) return undefined
          if (!(error instanceof RenameFailure) && !isDocsError(error)) throw error
          return {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32803,
              message: error.message,
              ...(isDocsError(error) && { data: { code: error.code } }),
            },
          }
        }
      case "exit":
        return undefined
      default:
        return id == null
          ? undefined
          : {
              jsonrpc: "2.0",
              id,
              error: { code: -32601, message: `Method ${message.method} is not supported.` },
            }
    }
  }
  return { handle, shuttingDown: () => shuttingDown }
}

/** Serve on stdio until the client sends exit or closes stdin. Only protocol messages go to stdout. */
export async function serveLsp(options: Omit<LanguageServerOptions, "send">) {
  const write = (message: object) => {
    const body = JSON.stringify(message)
    process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
  }
  const server = createLanguageServer({ ...options, send: write })
  let buffer = Buffer.alloc(0)
  // Messages are handled in order: a change must apply before the completion request that follows it.
  let queue = Promise.resolve()
  const dispatch = (message: Message) => {
    queue = queue.then(async () => {
      if (message.method === "exit") process.exit(server.shuttingDown() ? 0 : 1)
      const isRequest = message.id != null && message.method !== undefined
      try {
        const response = server.handle(message)
        // Requests answer when ready; later notifications need not wait for a slow first compile.
        if (isRequest)
          void response.then(
            (result) => {
              if (result) write(result)
            },
            (error) => {
              process.stderr.write(
                `docs-sdk lsp: ${error instanceof Error ? error.stack : String(error)}\n`,
              )
              write({
                jsonrpc: "2.0",
                id: message.id,
                error: { code: -32603, message: "Internal error." },
              })
            },
          )
        else await response
      } catch (error) {
        process.stderr.write(
          `docs-sdk lsp: ${error instanceof Error ? error.stack : String(error)}\n`,
        )
      }
    })
  }
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    buffer = Buffer.concat([buffer, chunk])
    for (;;) {
      const header = buffer.indexOf("\r\n\r\n")
      if (header === -1) break
      const length = /Content-Length:\s*(\d+)/i.exec(buffer.subarray(0, header).toString("ascii"))
      if (!length) {
        buffer = buffer.subarray(header + 4)
        continue
      }
      const end = header + 4 + Number(length[1])
      if (buffer.length < end) break
      const body = buffer.subarray(header + 4, end).toString("utf8")
      buffer = buffer.subarray(end)
      let message: Message
      try {
        message = JSON.parse(body)
      } catch {
        write({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error." } })
        continue
      }
      dispatch(message)
    }
  }
  await queue
  process.exit(server.shuttingDown() ? 0 : 1)
}
