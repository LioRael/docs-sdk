import { editableMdxElements, markdownValueSpans } from "@docs-sdk-dev/core/edit"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { posix, resolve } from "node:path"
import {
  buildSemanticIndex,
  canonicalJson,
  DocsError,
  editionRoute,
  documentEntityId,
  variantId,
  isSourceAssetPath,
  markdownLinks,
  markdownFileReferences,
  pageBodyOffset,
  type Document,
} from "@docs-sdk-dev/core"
import { diffSemanticIndexes } from "@docs-sdk-dev/core"
import { projectResourceFile } from "@docs-sdk-dev/core/resources"
import {
  capture,
  captureExpected,
  digest,
  editSnapshotInputs,
  materializeSnapshot,
  prepareProjectAnalysis,
  type project,
  projectRouteStyle,
  sectionCompanion,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import { compileProjectNavigation } from "@docs-sdk-dev/node/internal/publication"
import { publicationOptions, validateSemantics } from "@docs-sdk-dev/node/internal/site-build"
import {
  moduleImportEdits,
  navigationAnchorEdits,
  readSourceLiterals,
  stringLiteralEdit,
  writeDocumentFields,
  type SourceEdit,
} from "@docs-sdk-dev/node/internal/authoring"
import { authoringReferences } from "@docs-sdk-dev/node/internal/authoring"
import { withSourceLock } from "@docs-sdk-dev/node/internal/authoring"
import {
  currentRefactorBytes,
  readRefactorJournal,
  writeRefactor,
  type RefactorFile,
} from "@docs-sdk-dev/node/internal/authoring"

export interface RefactorInput {
  kind: "document" | "resource" | "context" | "dimension"
  from: string
  to: string
  dimension?: string
  redirect?: boolean
}

export interface RefactorFinding {
  code: string
  source: string
  message: string
  line?: number
}
export interface RefactorRouteChange {
  identity: string
  before: string
  after: string
}

const dimensionValue = /^[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*$/
const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const edition = /^@[a-z0-9.-]+=[a-zA-Z0-9._-]+$/
const sourceExtension = /\.(?:mdx?|(?:doc\.)?json|[cm]?[jt]sx?)$/
const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i
const logicalId = (document: Document) => document.identity.scope + "/" + document.identity.id
const authoredFile = (document: Document) =>
  document.origin?.authored ??
  (document.origin?.kind === "generated" ? undefined : document.provenance[0]?.source)

function invalid(message: string, source?: string): never {
  throw new DocsError("DOCS_REFACTOR_INPUT", message, { source })
}

function routeKey(path: string) {
  return path.endsWith("/") ? path : path + "/"
}

function accessReceipt(document: Document) {
  return canonicalJson([
    document.access ?? [],
    document.accessOrigins?.map((origin) => origin.rules) ?? [],
    document.sections.flatMap((section) => [
      ...(section.access?.length ? [[section.id, section.access]] : []),
      ...section.artifacts.flatMap((artifact, index) =>
        artifact.access?.length ? [[section.id, index, artifact.access]] : [],
      ),
    ]),
  ])
}

function rewrite(text: string, edits: readonly SourceEdit[]) {
  let end = text.length
  let after = ""
  for (const { start, end: stop, text: replacement } of [...edits].sort(
    (a, b) => b.start - a.start,
  )) {
    if (stop > end || start < 0 || stop < start)
      throw new DocsError(
        "DOCS_REFACTOR_CONFLICT",
        "Two semantic edits address overlapping source.",
      )
    after = replacement + text.slice(stop, end) + after
    end = start
  }
  return text.slice(0, end) + after
}

function planEditor(snapshot: Snapshot) {
  const files = new Map<string, string | null>()
  const moves = new Map<string, string>()
  const edits = new Map<string, SourceEdit[]>()
  let references = 0
  const execute = (file: string, replacement: SourceEdit, reference = false) => {
    const current = edits.get(file) ?? []
    if (
      !current.some(
        ({ start, end, text }) =>
          start === replacement.start && end === replacement.end && text === replacement.text,
      )
    ) {
      current.push(replacement)
      if (reference) references++
    }
    edits.set(file, current)
  }
  const move = (before: string, after: string) => {
    if (before === after) invalid("Choose a new source destination.", before)
    const planned = moves.get(before)
    if (planned === after) return
    if (
      planned !== undefined ||
      !isSourceAssetPath(after) ||
      snapshot.files.has(after) ||
      [...moves.values()].includes(after)
    )
      throw new DocsError("DOCS_WRITE_CONFLICT", "The source destination is invalid or occupied.", {
        source: after,
      })
    moves.set(before, after)
  }
  function finish() {
    const binary = new Set<string>()
    for (const [file, destination] of moves) {
      const source = snapshot.files.get(file)!
      if (!isEditable(source)) {
        binary.add(file)
        binary.add(destination)
        files.set(
          destination,
          Buffer.from(source.bytes?.() ?? Buffer.from(source.text)).toString("base64"),
        )
      } else files.set(destination, rewrite(source.text, edits.get(file) ?? []))
    }
    for (const [file, replacements] of edits)
      if (!moves.has(file)) files.set(file, rewrite(snapshot.files.get(file)!.text, replacements))
    for (const file of moves.keys()) files.set(file, null)
    return [...files]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([file, after]): RefactorFile => ({
        file,
        before:
          binary.has(file) && snapshot.files.has(file)
            ? Buffer.from(
                snapshot.files.get(file)!.bytes?.() ?? Buffer.from(snapshot.files.get(file)!.text),
              ).toString("base64")
            : (snapshot.files.get(file)?.text ?? null),
        after,
        ...(binary.has(file) && { encoding: "base64" as const }),
      }))
      .filter((entry) => entry.before !== entry.after)
  }
  return { execute, files, move, moves, finish, referenceCount: () => references }
}

type Editor = ReturnType<typeof planEditor>
type Model = ReturnType<typeof project>

function destinationFor(old: string, to: string) {
  if (!old.startsWith("content/"))
    invalid("The document is not in a writable project content root.", old)
  const root = old.startsWith("content/pages/") ? "content/pages/" : "content/"
  const extension = sourceExtension.exec(old)?.[0]
  if (!extension) invalid("This authored format cannot be moved automatically.", old)
  const input = to.replace(/^\//, "").replace(/\/$/, "")
  const path = input.startsWith("content/") ? input : root + input
  const suffix = sourceExtension.exec(path)?.[0]
  if (suffix && suffix !== extension)
    invalid("Keep the document's authored format when moving it.", to)
  const targetRoot = path.startsWith("content/pages/") ? "content/pages/" : "content/"
  const parts = (suffix ? path.slice(0, -suffix.length) : path).slice(targetRoot.length).split("/")
  if (!parts.length || parts.some((segment) => !identifier.test(segment) && !edition.test(segment)))
    invalid("Use lowercase document path segments and valid edition folders.", to)
  const name = parts.pop()!
  if (!identifier.test(name)) invalid("Expected a document filename.", to)
  const declaredEditions = old.split("/").filter((segment) => edition.test(segment))
  const nextEditions = parts.filter((segment) => edition.test(segment))
  if (
    nextEditions.length &&
    canonicalJson([...nextEditions].sort()) !== canonicalJson([...declaredEditions].sort())
  )
    invalid(
      "Move the document without changing its edition, or rename the dimension value separately.",
      to,
    )
  if (!nextEditions.length) parts.push(...declaredEditions)
  const segments = [
    ...parts.filter((part) => !edition.test(part)),
    ...(name === "index" ? [] : [name]),
  ]
  return {
    file: targetRoot + [...parts, name + extension].join("/"),
    placement: segments.length ? "/" + segments.join("/") + "/" : "/",
  }
}

function editNavigation(
  snapshot: Snapshot,
  editor: Editor,
  old: string,
  next: string,
  findings: RefactorFinding[],
) {
  const folder = posix.dirname(old)
  const previous = posix.basename(old).replace(sourceExtension, "")
  const target =
    posix.dirname(next) === folder ? posix.basename(next).replace(sourceExtension, "") : undefined
  for (const name of ["_meta.json", "meta.json", "_meta.ts", "meta.ts"]) {
    const file = folder + "/" + name
    const metadata = snapshot.files.get(file)
    if (!metadata) continue
    try {
      if (!isEditable(metadata)) invalid("This navigation belongs to a read-only source.", file)
      for (const edit of navigationAnchorEdits({ file, text: metadata.text }, previous, target))
        editor.execute(file, edit)
    } catch {
      findings.push({
        code: "DOCS_REFACTOR_NAVIGATION_REVIEW",
        source: file,
        message: "Check authored navigation anchors for this move.",
      })
    }
  }
}

function rewriteLinks(
  snapshot: Snapshot,
  editor: Editor,
  model: Model,
  routes: Map<string, string>,
  findings: RefactorFinding[],
) {
  const oldPaths = new Map([...routes].map(([old, next]) => [routeKey(old), next]))
  function rebaseFile(file: string, asset: string) {
    const owner = editor.moves.get(file) ?? file
    const target = editor.moves.get(asset) ?? asset
    if (posix.dirname(owner) === posix.dirname(file) && target === asset) return
    const relative = posix.relative(posix.dirname(owner), target)
    return relative.startsWith("../") ? relative : "./" + relative
  }
  function rebaseExample(file: string, ref: string) {
    const prefix = /^(?:\.\/|(?:\.\.\/)+)/.exec(ref)?.[0]
    if (!prefix || !isSourceAssetPath(ref.slice(prefix.length))) return
    const stem = posix.normalize(posix.join(posix.dirname(file), ref))
    if (isSourceAssetPath(stem)) return rebaseFile(file, stem)
  }
  function nextPath(file: string, url: string) {
    if (!url || external.test(url) || url.startsWith("#") || url.startsWith("?")) return
    const path = url.split(/[?#]/, 1)[0]!
    let route = path
    if (!path.startsWith("/")) {
      try {
        route = model.resolveLink(file, path).split(/[?#]/)[0]!
      } catch {
        return
      }
    }
    const moved = editor.moves.get(file)
    const asset = !path.startsWith("/") && model.authoredAssetSource(route)
    if (asset) return rebaseFile(file, asset)?.split("/").map(encodeURIComponent).join("/")
    const destination =
      oldPaths.get(routeKey(route)) ?? (!path.startsWith("/") && moved ? route : undefined)
    if (destination !== path) return destination
  }
  function report(file: string, readOnly: boolean, line?: number) {
    findings.push({
      code: readOnly ? "DOCS_REFACTOR_READ_ONLY" : "DOCS_REFACTOR_DYNAMIC",
      source: file,
      line,
      message: "Update this link at its owning source or keep a redirect.",
    })
  }
  const discovered = new Set(model.pages.map((page) => page.file))
  for (const [file, source] of snapshot.files) {
    if (!belongsToProject(file) && !discovered.has(file) && !source.git) continue
    const editable = isEditable(source)
    if (!/\.mdx?$/.test(file)) {
      if (!sourceExtension.test(file)) continue
      for (const ref of authoringReferences(file, source.text)) {
        if (ref.kind !== "url") continue
        const destination = nextPath(file, ref.id)
        if (!destination) continue
        if (!editable) {
          report(file, true)
          continue
        }
        const suffix = /[?#].*$/.exec(ref.id)?.[0] ?? ""
        editor.execute(
          file,
          stringLiteralEdit({ start: ref.start - 1, end: ref.end + 1 }, destination + suffix),
          true,
        )
      }
      continue
    }
    let offset: number
    let links: ReturnType<typeof markdownLinks>
    let resources: ReturnType<typeof markdownFileReferences> = []
    try {
      offset = pageBodyOffset(source.text, file)
      const body = source.text.slice(offset)
      const mdx = file.endsWith(".mdx")
      const lineOffset = source.text.slice(0, offset).split("\n").length - 1
      links = markdownLinks(body, { mdx, sourceRanges: true, lineOffset })
      if (mdx && /<(?:CodeBlock|Include)[\s>]/.test(body))
        resources = markdownFileReferences(body, lineOffset)
    } catch {
      report(file, false)
      continue
    }
    if (editable && editor.moves.has(file)) {
      const body = source.text.slice(offset)
      if (file.endsWith(".mdx") && /<Example[\s>]/.test(body)) {
        for (const element of editableMdxElements(body, { allowCustomElements: true })) {
          if (element.component !== "Example") continue
          const ref = element.attributes.find(({ name }) => name === "ref")
          const relative = ref && rebaseExample(file, ref.value)
          if (ref && relative && relative !== ref.value) {
            editor.execute(
              file,
              {
                start: offset + ref.start,
                end: offset + ref.end,
                text:
                  'ref="' +
                  relative
                    .replaceAll("&", "&amp;")
                    .replaceAll("<", "&lt;")
                    .replaceAll('"', "&quot;") +
                  '"',
              },
              true,
            )
          }
        }
      } else if (file.endsWith(".md") && body.includes(":::example")) {
        for (const { start, end } of markdownValueSpans(body, { file })) {
          const directive = /^(:::example[ \t]+)([^\s]+)[ \t]*\r?\n:::[ \t]*$/.exec(
            body.slice(start, end),
          )
          const relative = directive && rebaseExample(file, directive[2]!)
          if (relative && directive) {
            const from = offset + start + directive[1]!.length
            editor.execute(
              file,
              { start: from, end: from + directive[2]!.length, text: relative },
              true,
            )
          }
        }
      }
    }
    for (const { path, start, end, quote, line } of resources) {
      const asset = posix.normalize(posix.join(posix.dirname(file), path))
      if (posix.isAbsolute(path) || !isSourceAssetPath(asset) || !snapshot.files.has(asset))
        continue
      const rebased = rebaseFile(file, asset)
      if (!rebased || rebased === path) continue
      if (!editable) {
        report(file, true, line)
        continue
      }
      const text = rebased
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(quote, quote === '"' ? "&quot;" : "&#39;")
      editor.execute(file, { start: offset + start, end: offset + end, text }, true)
    }
    for (const link of links) {
      const destination = nextPath(file, link.url)
      if (!destination) continue
      if (!editable || !link.pathRange) {
        report(file, !editable, link.line)
        continue
      }
      const { start, end } = link.pathRange
      editor.execute(file, { start: offset + start, end: offset + end, text: destination }, true)
    }
  }
}

function rewriteRedirects(
  snapshot: Snapshot,
  editor: Editor,
  redirects: readonly { from: string; to: string }[],
  routes: ReadonlyMap<string, string>,
) {
  if (!routes.size || !redirects.length) return
  const paths = new Map([...routes].map(([before, after]) => [routeKey(before), after]))
  const found = new Map(redirects.map(({ from, to }) => [from, to]))
  for (const [file, source] of snapshot.files) {
    if (!belongsToProject(file) || !/\.[cm]?[jt]s$/.test(file) || !isEditable(source)) continue
    const { literals } = readSourceLiterals({ file, text: source.text })
    for (const literal of literals) {
      if (literal.property || literal.path.at(-1) !== "to" || literal.path.at(-3) !== "redirects")
        continue
      const from = literals.find(
        (entry) =>
          !entry.property &&
          entry.owner === literal.owner &&
          canonicalJson(entry.path) === canonicalJson([...literal.path.slice(0, -1), "from"]),
      )
      if (!from || found.get(from.value) !== literal.value) continue
      const [path, suffix = ""] = /^([^?#]*)(.*)$/.exec(literal.value)!.slice(1)
      const target = path && paths.get(routeKey(path))
      if (target) editor.execute(file, stringLiteralEdit(literal, target + suffix), true)
    }
  }
}

function belongsToProject(file: string) {
  return file.startsWith("content/") || file.startsWith("site/") || file === "docs.config.ts"
}

function isEditable(source: { git?: unknown; text: string; revision: string }) {
  return !source.git && digest(source.text) === source.revision
}

function addRedirects(
  editor: Editor,
  snapshot: Snapshot,
  redirects: readonly { from: string; to: string }[],
) {
  if (!redirects.length) return
  const name = digest(canonicalJson(redirects)).slice(0, 12)
  const file = "content/extensions/move-" + name + ".extension.ts"
  if (snapshot.files.has(file))
    throw new DocsError(
      "DOCS_WRITE_CONFLICT",
      "A redirect extension already occupies the reviewed file.",
      { source: file },
    )
  editor.files.set(
    file,
    [
      'import { defineExtension } from "@docs-sdk-dev/core/extensions"',
      "",
      "export default defineExtension(" +
        JSON.stringify({ id: "move-" + name, version: "1.0.0", redirects }, null, 2) +
        ")",
      "",
    ].join("\n"),
  )
}

async function proveCandidate(root: string, snapshot: Snapshot, files: readonly RefactorFile[]) {
  const path = resolve(root, ".docs-sdk")
  await mkdir(path, { recursive: true })
  const stage = await mkdtemp(resolve(path, "refactor-"))
  try {
    const candidate = editSnapshotInputs(
      snapshot,
      files.map(({ file, after, encoding }) => [
        file,
        after !== null && encoding ? Buffer.from(after, encoding) : after,
      ]),
    )
    await materializeSnapshot(stage, candidate, root)
    const { definition, model } = await prepareProjectAnalysis(root, candidate, {
      moduleDirectory: stage,
    })
    const documents = await model.compile({ checkLinks: false })
    const { index } = validateSemantics(documents, {
      ...publicationOptions(definition),
      snapshot: candidate,
    })
    compileProjectNavigation(definition, documents, index, candidate)
    return {
      documents,
      index,
      resources: definition.resourceOrigins?.() ?? [],
      broken: model.siteLinks(documents),
    }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

const resourceConstructors: Record<string, readonly string[]> = {
  template: ["defineTemplate"],
  connection: ["defineConnection"],
  source: ["defineSource"],
  collection: ["defineCollection", "defineExtractedCollection", "defineDocumentCollection"],
  view: ["defineView", "defineSourceView", "defineDocumentView"],
  component: ["defineComponent"],
  context: ["defineContextKey", "defineDerivedContext"],
  extension: ["defineExtension"],
}
const dimensionOwners = [
  "defineDimensions",
  "defineConfig",
  "defineDocsConfig",
  "defineExtension",
  "meta",
  "defineMeta",
  "defineDocument",
]

function renameDefinitions(
  snapshot: Snapshot,
  definition: Awaited<ReturnType<typeof prepareProjectAnalysis>>["definition"],
  model: Model,
  editor: Editor,
  input: RefactorInput,
  findings: RefactorFinding[],
) {
  const { from, to, dimension } = input
  const resources = definition.resourceOrigins?.() ?? []
  if (input.kind === "dimension") {
    const declarations = [
      ...(definition.dimensionDeclarations ?? []).map((axis) => axis.definitions),
      ...model.pages.flatMap((page) =>
        page.dimensionDefinitions ? [page.dimensionDefinitions] : [],
      ),
    ]
    if (!dimension || !declarations.some((axis) => axis[dimension]?.values?.includes(from)))
      invalid("Select a dimension and one of its declared values.", dimension)
    if (declarations.some((axis) => axis[dimension]?.values?.includes(to)))
      invalid("That dimension value already exists.", dimension)
    if (!dimensionValue.test(to)) invalid("Use a valid dimension value.", dimension)
    for (const [file, content] of snapshot.files) {
      const parts = file.split("/")
      if (!parts.includes("@" + dimension + "=" + from)) continue
      if (!isEditable(content)) invalid("An edition is owned by a read-only source.", file)
      editor.move(
        file,
        parts
          .map((part) =>
            part === "@" + dimension + "=" + from ? "@" + dimension + "=" + to : part,
          )
          .join("/"),
      )
    }
  }
  let name = from
  let kind = input.kind === "context" ? "context" : ""
  let owner: string | undefined
  if (input.kind !== "dimension") {
    const matches = resources.filter((resource) =>
      input.kind === "context"
        ? resource.kind === "context" && resource.id === from
        : resource.file === from || resource.kind + ":" + resource.id === from,
    )
    if (matches.length !== 1)
      invalid("Choose one resource by its qualified ID, context key or definition file.", from)
    const resource = matches[0]!
    name = resource.id
    kind = resource.kind
    owner = resource.file
    if (
      resource.restricted ||
      (resource.extension && resource.kind !== "extension") ||
      !snapshot.files.get(owner) ||
      !isEditable(snapshot.files.get(owner)!)
    )
      invalid(
        "This resource is owned by restricted or external code. Rename it at its definition.",
        owner,
      )
    const valid =
      kind === "component"
        ? /^[A-Z][A-Za-z0-9]*$/.test(to)
        : to.split("/").every((part) => identifier.test(part))
    if (!valid || name === to)
      invalid("Choose a new identifier valid for this resource kind.", from)
    if (resources.some((resource) => resource.kind === kind && resource.id === to))
      invalid("The target resource already exists.", to)
  }

  let declarationEdits = 0
  for (const [file, source] of snapshot.files) {
    if (!belongsToProject(file) || !sourceExtension.test(file)) continue
    const isMarkdown = /\.mdx?$/.test(file)
    const references = authoringReferences(file, source.text)
    for (const ref of references) {
      const matches =
        ref.id === name &&
        (ref.kind === kind ||
          (input.kind === "dimension" && ref.kind === "dimension-value" && ref.owner === dimension))
      if (!matches) continue
      if (!isEditable(source)) {
        findings.push({
          code: "DOCS_REFACTOR_READ_ONLY",
          source: file,
          message: "The reference belongs to a read-only source.",
        })
        continue
      }
      const text = isMarkdown ? to : JSON.stringify(to).slice(1, -1)
      editor.execute(file, { start: ref.start, end: ref.end, text }, true)
    }
    if (isMarkdown || !isEditable(source)) continue
    for (const literal of readSourceLiterals({ file, text: source.text }).literals) {
      if (literal.value !== name) continue
      const last = literal.path.at(-1)
      const keys = literal.path.filter((key): key is string => typeof key === "string")
      const declaration =
        file === owner &&
        (last === "id" || (kind === "component" && last === "name")) &&
        (resourceConstructors[kind]?.includes(literal.owner ?? "") ||
          (file.endsWith(".template.json") && literal.path.length === 1)) &&
        !literal.property
      const metadata =
        literal.owner === "defineMeta" ||
        literal.owner === "defineDocument" ||
        literal.owner === "meta" ||
        file.endsWith(".json")
      const grant =
        kind === "context" &&
        ((!literal.property &&
          literal.owner === "defineContext" &&
          keys.includes("grants") &&
          ["read", "write"].includes(keys.at(-1) ?? "")) ||
          (metadata &&
            ((literal.property && keys.at(-2) === "values" && keys.at(-3) === "context") ||
              (!literal.property && keys.at(-1) === "locked" && keys.at(-2) === "context"))))
      const axis =
        input.kind === "dimension" &&
        !literal.property &&
        (dimensionOwners.includes(literal.owner ?? "") || metadata || file === "docs.config.ts") &&
        ((keys.at(-2) === dimension && (last === "default" || keys.at(-1) === "values")) ||
          (last === dimension &&
            keys
              .slice(0, -1)
              .some((key) => ["dimensions", "when", "context", "values", "omit"].includes(key))))
      if (!declaration && !grant && !axis) continue
      if (declaration || (axis && (keys.at(-1) === "values" || last === "default")))
        declarationEdits++
      // Previously analyzed references can address the inside of the same string.
      if (
        references.some(
          (ref) =>
            ref.start === literal.start + 1 &&
            ref.end === literal.end - 1 &&
            ref.id === name &&
            (ref.kind === kind ||
              (input.kind === "dimension" &&
                ref.kind === "dimension-value" &&
                ref.owner === dimension)),
        )
      )
        continue
      editor.execute(file, stringLiteralEdit(literal, to), !declaration)
    }
  }
  if (owner && !declarationEdits) {
    const convention = projectResourceFile(owner)
    if (convention?.kind === kind && convention.id === name && !("directory" in convention)) {
      const suffix = owner.slice(owner.lastIndexOf("." + kind + "."))
      const prefix = owner.slice(0, -suffix.length - name.length)
      editor.move(owner, prefix + to + suffix)
    } else invalid("The declaration is dynamic or cannot be renamed automatically.", owner)
  }
  if (input.kind === "dimension" && !declarationEdits)
    invalid("The dimension declaration is dynamic or owned by an external source.", dimension)
  if (owner) return { kind, from: name, to, owner }
}

function documentMatches(document: Document, from: string) {
  return (
    authoredFile(document) === from ||
    routeKey(document.route) === routeKey("/" + from.replace(/^\//, "")) ||
    logicalId(document) === from.replace(/^document:/, "")
  )
}

const documentCompanion =
  /^\.(?:meta\.(?:ts|json)|metadata\.(?:ts|data\.json)|theme\.(?:(?:solid|react)\.)?tsx|render\.tsx|source\.(?:ts|mts|js|mjs)|template\.(?:ts|json)|value\.(?:ts|json)|navigation\.(?:ts|json)|og\.(?:png|jpe?g|webp|avif|svg))$/

function moveCompanions(
  snapshot: Snapshot,
  editor: Editor,
  pages: readonly { file: string }[],
  file: string,
  destination: string,
) {
  const before = file.replace(sourceExtension, "")
  const after = destination.replace(sourceExtension, "")
  const companions = [...snapshot.files].filter(
    ([path]) =>
      path.startsWith(before) &&
      (documentCompanion.test(path.slice(before.length)) ||
        sectionCompanion(path)?.owner === before),
  )
  if (
    companions.length &&
    pages.some((page) => page.file !== file && page.file.replace(sourceExtension, "") === before)
  )
    invalid("More than one document owns the same companion files.", file)
  for (const [path, input] of companions) {
    if (input.git || digest(input.bytes?.() ?? input.text) !== input.revision)
      invalid("This document companion is read-only.", path)
    editor.move(path, after + path.slice(before.length))
  }
}

function planDocument(
  snapshot: Snapshot,
  editor: Editor,
  documents: readonly Document[],
  model: Model,
  definition: Awaited<ReturnType<typeof prepareProjectAnalysis>>["definition"],
  input: RefactorInput,
  findings: RefactorFinding[],
) {
  const absolute = input.from.startsWith("/")
  const matches = documents.filter((document) =>
    absolute
      ? routeKey(document.route) === routeKey(input.from)
      : documentMatches(document, input.from),
  )
  if (!matches.length) invalid("No document matches that route, semantic ID or source.", input.from)
  const identities = new Set(matches.map(logicalId))
  if (identities.size !== 1)
    invalid("The input matches multiple documents. Choose a route or source file.", input.from)
  const routes = new Map<string, string>()
  for (const document of matches) {
    const file = authoredFile(document)
    const source = file ? snapshot.files.get(file) : undefined
    if (!file || !source || !isEditable(source))
      invalid("Move this generated or read-only document at its owning source.", input.from)
    const destination = destinationFor(file, input.to)
    // Document identity is kept as authored metadata when the filename or placement changes.
    editor.move(file, destination.file)
    moveCompanions(snapshot, editor, model.pages, file, destination.file)
    for (const edit of writeDocumentFields(
      { file, text: source.text },
      {
        scope: document.identity.scope,
        id: document.identity.id,
        route: destination.placement,
      },
    ))
      editor.execute(file, edit)
    editNavigation(snapshot, editor, file, destination.file, findings)
    const target = editionRoute(
      document.identity,
      document.identity.id,
      projectRouteStyle(definition),
      destination.placement,
    )
    if (target !== document.route) routes.set(document.route, target)
  }
  rewriteLinks(snapshot, editor, model, routes, findings)
  return routes
}

function rewriteModuleReferences(snapshot: Snapshot, editor: Editor, findings: RefactorFinding[]) {
  const files = new Set(snapshot.files.keys())
  for (const [file, source] of snapshot.files) {
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue
    const location = { file, text: source.text }
    const edits = moduleImportEdits(
      location,
      readSourceLiterals(location).imports,
      files,
      editor.moves,
    )
    if (!edits.length) continue
    if (!isEditable(source)) {
      findings.push({
        code: "DOCS_REFACTOR_READ_ONLY",
        source: file,
        message: "The module import belongs to a read-only source.",
      })
      continue
    }
    for (const edit of edits) editor.execute(file, edit, true)
  }
}

export async function previewRefactor(root: string, input: RefactorInput) {
  if (input.dimension !== undefined && input.kind !== "dimension")
    invalid("Select a dimension only when renaming its value.")
  if (!input.from || !input.to || input.from === input.to)
    invalid("Provide distinct source and destination names.")
  if (input.redirect && input.kind !== "document" && input.kind !== "dimension")
    invalid("Redirects apply only to document routes.")
  const snapshot = await capture(root)
  const { definition, model } = await prepareProjectAnalysis(root, snapshot)
  const documents = await model.compile({ checkLinks: false })
  const editor = planEditor(snapshot)
  const findings: RefactorFinding[] = []
  const expectedRoutes =
    input.kind === "document"
      ? planDocument(snapshot, editor, documents, model, definition, input, findings)
      : new Map<string, string>()
  const resource =
    input.kind !== "document"
      ? renameDefinitions(snapshot, definition, model, editor, input, findings)
      : undefined
  if (editor.moves.size) rewriteModuleReferences(snapshot, editor, findings)
  if (!editor.finish().length)
    invalid("No supported source changes match the selection.", input.from)
  if (input.kind === "dimension") {
    const dimension = input.dimension!
    const style = projectRouteStyle(definition)
    const previewStyle =
      style.omit?.[dimension] === input.from
        ? { ...style, omit: { ...style.omit, [dimension]: input.to } }
        : style
    for (const old of documents) {
      const dimensions = old.identity.dimensions
      if (dimensions[dimension] !== input.from) continue
      const identity = { ...old.identity, dimensions: { ...dimensions, [dimension]: input.to } }
      const slug = old.route === "/" ? old.identity.id : old.route.split("/").at(-2)!
      const next = editionRoute(identity, slug, previewStyle, old.placementRoute)
      if (next !== old.route) expectedRoutes.set(old.route, next)
    }
    rewriteLinks(snapshot, editor, model, expectedRoutes, findings)
  }
  rewriteRedirects(snapshot, editor, definition.redirects ?? [], expectedRoutes)
  let candidate = await proveCandidate(root, snapshot, editor.finish())
  if (resource) {
    const affected = candidate.resources.filter(({ kind }) => kind === resource.kind)
    if (
      !affected.some(({ id }) => id === resource.to) ||
      affected.some(({ id }) => id === resource.from)
    )
      invalid(
        "The linked registry does not reflect this rename. Review the declaration and its owner.",
        resource.owner,
      )
  }
  const routes: RefactorRouteChange[] = []
  for (const old of documents) {
    const file = authoredFile(old)
    const destination = file ? (editor.moves.get(file) ?? file) : undefined
    const dimensions = old.identity.dimensions ?? {}
    const renamed = input.kind === "dimension" && dimensions[input.dimension!] === input.from
    if (!renamed && !expectedRoutes.has(old.route) && (!file || !editor.moves.has(file))) continue
    const nextDimensions = renamed ? { ...dimensions, [input.dimension!]: input.to } : dimensions
    const next = candidate.documents.find(
      (doc) =>
        logicalId(doc) === logicalId(old) &&
        canonicalJson(doc.identity.dimensions ?? {}) === canonicalJson(nextDimensions) &&
        (!destination || authoredFile(doc) === destination),
    )
    if (!next)
      throw new DocsError(
        "DOCS_REFACTOR_CONFLICT",
        "The candidate cannot preserve this document's authored identity.",
        { source: file },
      )
    if (accessReceipt(next) !== accessReceipt(old))
      throw new DocsError(
        "DOCS_REFACTOR_ACCESS",
        "This change would alter the document's effective access rules.",
        { source: file },
      )
    if (
      canonicalJson(next.contextScope?.locked ?? []) !==
      canonicalJson(old.contextScope?.locked ?? [])
    )
      throw new DocsError(
        "DOCS_REFACTOR_ACCESS",
        "The move would change the document's context locks.",
        { source: file },
      )
    if (input.kind === "document" && old.template?.id !== next.template?.id)
      findings.push({
        code: "DOCS_REFACTOR_TEMPLATE",
        source: destination ?? input.to,
        message:
          "The destination changes the inherited template. Review the target folder defaults.",
      })
    if (next.route === old.route) continue
    if (
      input.redirect &&
      (definition.site?.access || accessReceipt(old) !== canonicalJson([[], [], []]))
    )
      throw new DocsError(
        "DOCS_REFACTOR_ACCESS",
        "Automatic redirects cannot disclose a restricted document route.",
        { source: file },
      )
    routes.push({
      identity: variantId(documentEntityId(old.identity), old.identity.dimensions),
      before: old.route,
      after: next.route,
    })
  }
  if (
    [...expectedRoutes].some(
      ([old, next]) => !routes.some((route) => route.before === old && route.after === next),
    )
  )
    invalid("The compiler inferred a different route for the destination.", input.to)
  const redirects = input.redirect
    ? routes.map(({ before, after }) => ({ from: before, to: after }))
    : []
  addRedirects(editor, snapshot, redirects)
  const files = editor.finish()
  if (redirects.length) candidate = await proveCandidate(root, snapshot, files)
  const knownBroken = new Set(
    model
      .siteLinks(documents)
      .map(({ source, url, reason }) => canonicalJson([source, url, reason])),
  )
  for (const link of candidate.broken) {
    if (knownBroken.has(canonicalJson([link.source, link.url, link.reason]))) continue
    findings.push({
      code: "DOCS_REFACTOR_LINK",
      source: link.source,
      line: link.line,
      message:
        "The candidate has a newly unresolved " + link.reason + " link: " + link.url.split("?")[0],
    })
  }
  const baseline = buildSemanticIndex(documents, {
    ...publicationOptions(definition),
    digest,
  }).index
  const semantic = diffSemanticIndexes(
    baseline,
    candidate.index,
    files.map(({ file }) => file),
  )
  const impact = {
    files: files.length,
    references: editor.referenceCount(),
    movedFiles: editor.moves.size,
    routes: routes.length,
    documents: semantic.documents.length,
    dependants: semantic.dependants.length,
    entities: Object.keys(semantic.entities).length,
    relations: semantic.relations.length,
    navigation: semantic.navigation,
  }
  await captureExpected(root, snapshot.revision)
  const review = refactorReview(snapshot.revision, input, files)
  return {
    kind: input.kind,
    snapshot: snapshot.revision,
    review,
    files,
    findings,
    routes,
    redirects,
    impact,
  }
}

function refactorReview(snapshot: string, input: RefactorInput, files: readonly RefactorFile[]) {
  return digest(
    canonicalJson([
      snapshot,
      input.kind,
      input.from,
      input.to,
      input.dimension ?? null,
      input.redirect ?? false,
      files,
    ]),
  )
}

export async function applyRefactor(
  root: string,
  input: RefactorInput & { review: string; expectedSnapshot?: string },
) {
  const { review, expectedSnapshot, ...request } = input
  return withSourceLock(root, async () => {
    const previous = await readRefactorJournal(root, review)
    if (previous) {
      if (previous.operation !== undefined && previous.operation !== "refactor.apply")
        throw new DocsError("DOCS_WRITE_CONFLICT", "Review belongs to another source operation.")
      if (review !== refactorReview(previous.snapshot, request, previous.files))
        throw new DocsError(
          "DOCS_PLAN_STALE",
          "The refactor request differs from the reviewed operation.",
        )
      if (previous.state === "applied" && (await allBytesMatch(root, previous.files, "after")))
        return {
          status: "already_current" as const,
          review,
          files: previous.files.map(({ file }) => file),
        }
      if (previous.state === "pending") {
        const current = await capture(root)
        const original = editSnapshotInputs(
          current,
          previous.files.map(({ file, before, encoding }) => [
            file,
            before !== null && encoding ? Buffer.from(before, encoding) : before,
          ]),
        )
        if (
          original.revision !== previous.snapshot ||
          (expectedSnapshot !== undefined && expectedSnapshot !== previous.snapshot)
        )
          throw new DocsError(
            "DOCS_PLAN_STALE",
            "Project inputs outside the reviewed edit changed.",
          )
        const alreadyApplied = await allBytesMatch(root, previous.files, "after")
        await writeRefactor(root, { ...previous, operation: "refactor.apply" }, false, {
          resumePending: true,
        })
        return {
          status: alreadyApplied ? ("already_current" as const) : ("applied" as const),
          review,
          files: previous.files.map(({ file }) => file),
        }
      }
      if (previous.state !== "reverted")
        throw new DocsError(
          "DOCS_WRITE_CONFLICT",
          "The previous refactor's target bytes changed. Preview the current project.",
        )
    }
    await captureExpected(root, expectedSnapshot)
    const candidate = await previewRefactor(root, request)
    if (candidate.review !== review)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Project sources or the refactor request changed since review.",
      )
    const broken = candidate.findings.find(({ code }) => code === "DOCS_REFACTOR_LINK")
    if (broken)
      throw new DocsError(
        "DOCS_REFACTOR_UNRESOLVED",
        "Resolve the newly broken reference before applying this refactor.",
        { source: broken.source, line: broken.line },
      )
    await writeRefactor(root, {
      snapshot: candidate.snapshot,
      review,
      operation: "refactor.apply",
      files: candidate.files,
    })
    return { status: "applied" as const, review, files: candidate.files.map(({ file }) => file) }
  })
}

async function allBytesMatch(
  root: string,
  files: readonly RefactorFile[],
  side: "before" | "after",
) {
  return (
    await Promise.all(
      files.map(
        async (change) =>
          (await currentRefactorBytes(root, change.file, undefined, change.encoding)) ===
          change[side],
      ),
    )
  ).every(Boolean)
}

export async function revertRefactor(root: string, review: string) {
  return withSourceLock(root, async () => {
    const previous = await readRefactorJournal(root, review)
    if (!previous || (previous.operation !== undefined && previous.operation !== "refactor.apply"))
      throw new DocsError("DOCS_WRITE_CONFLICT", "No journal matches this refactor review.")
    if (previous.state === "reverted" && (await allBytesMatch(root, previous.files, "before")))
      return { status: "already_current" as const, review }
    await writeRefactor(root, previous, true)
    return { status: "reverted" as const, review }
  })
}
