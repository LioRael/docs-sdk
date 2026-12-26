import { prepareProjectAnalysis } from "./project-analysis.js"
import { sourceReview, sourceReviewId } from "./source-review.js"
import { readdir, readFile } from "node:fs/promises"
import { extname, join } from "node:path"
import type { OutlineView } from "@docs-sdk-dev/reader"
import { editableMdxElements } from "@docs-sdk-dev/core/edit"
import {
  createProjectionCache,
  canonicalJson,
  documentMarkdown,
  DocsError,
  pageBodyOffset,
  pageOutline,
  readPage,
} from "@docs-sdk-dev/core"
import {
  compileMarkdown,
  inspectPageFrontmatter,
  markdownPageTitleSpan,
  pageEditorialSpans,
} from "@docs-sdk-dev/core/internal/page-source"
import { compileProjectNavigation } from "./access-publication.js"
import {
  capture,
  captureExpected,
  createPageAssemblyCache,
  digest,
  replaceSnapshotInput,
  editSnapshotInputs,
  projectPath,
  type Snapshot,
} from "./project.js"
import { withSourceLock } from "./source-write.js"
import { commitReviewedSource, readRefactorJournal, writeRefactor } from "./refactor-write.js"
import { assetFiles, checkSite, validateSemantics } from "./web.js"
import { applyReviewedScaffold, type ScaffoldInput } from "./scaffold.js"

// Only reuse dependency-checked Sources and Markdown within this one comparison.
// Apply starts over from a fresh capture under the write lock.
function comparisonCache() {
  return { sourceAssemblies: createPageAssemblyCache(), projections: createProjectionCache() }
}
type ComparisonCache = ReturnType<typeof comparisonCache>

async function sourceContext(root: string, file: string, cache?: ComparisonCache) {
  if (typeof file !== "string" || !/\.(?:mdx?|doc\.json)$/.test(file))
    throw new DocsError(
      "DOCS_WORKBENCH_SOURCE",
      "Choose a locally owned Markdown, MDX or native JSON page.",
    )
  await projectPath(root, file, extname(file) as ".md" | ".mdx" | ".json")
  const snapshot = await capture(root)
  const input = snapshot.files.get(file)
  if (!input || input.git)
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a locally owned page.", { source: file })
  const analysis = await prepareProjectAnalysis(root, snapshot, cache)
  if (!analysis.model.discoversPage(file))
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a locally owned page.", { source: file })
  return { snapshot, input, analysis, cache }
}

export async function workbenchSource(root: string, file: string, publishedRevision?: string) {
  // Only native JSON pages use the template form. A verified Markdown source can
  // open immediately without reloading the project's templates or providers.
  const published = await publishedMarkdownInput(root, file, publishedRevision)
  if (published)
    return { file, source: published.text, revision: published.revision, templates: [] }
  const { input, analysis } = await sourceContext(root, file)
  return {
    file,
    source: input.text,
    revision: input.revision,
    templates: workbenchTemplates(analysis.definition),
  }
}

// The published Workbench route already identifies a locally owned page.
// Reuse that discovery only while the disk bytes still match. Preview and
// apply always run full project analysis, including the source lock at apply.
async function publishedMarkdownInput(root: string, file: string, publishedRevision?: string) {
  if (publishedRevision && file.startsWith("content/") && /\.mdx?$/.test(file)) {
    const path = await projectPath(root, file, file.endsWith(".mdx") ? ".mdx" : ".md")
    const bytes = await readFile(path)
    if (digest(bytes) === publishedRevision)
      return { text: bytes.toString("utf8"), revision: publishedRevision }
  }
}

/** Find editable spans, without serializing or rewriting unrelated source. */
export async function inlineWorkbenchSource(
  root: string,
  file: string,
  displayedTitle: string,
  publishedRevision?: string,
) {
  if (!/\.mdx?$/.test(file))
    throw new DocsError(
      "DOCS_WORKBENCH_SOURCE",
      "Inline editing supports local Markdown and MDX pages.",
    )
  const input =
    (await publishedMarkdownInput(root, file, publishedRevision)) ??
    (await sourceContext(root, file)).input
  const source = input.text
  if (digest(source) !== input.revision)
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Inline editing requires UTF-8 source.")
  let bodyStart = pageBodyOffset(source, file)
  const { scalarRange, values } = inspectPageFrontmatter(source.split("\n"), file)
  const field = (key: "title" | "description") => {
    const range = scalarRange(key)
    const value = values[key]
    return range && typeof value === "string"
      ? { range, value, syntax: "yaml" as const }
      : undefined
  }
  let title:
    { range: readonly [number, number]; value: string; syntax: "yaml" | "heading" } | undefined =
    field("title")
  if (!title) {
    const heading = markdownPageTitleSpan(source, file)
    if (heading?.value === displayedTitle) {
      title = { range: [heading.start, heading.end], value: heading.value, syntax: "heading" }
      bodyStart = heading.bodyStart
    }
  }
  const description = field("description")
  let editorial: ReturnType<typeof pageEditorialSpans> = { prose: [], listItems: [], fences: [] }
  try {
    editorial = pageEditorialSpans(source, bodyStart, file)
  } catch {
    // Hosts may accept source extensions outside the literal prose editor.
  }
  return {
    file,
    source,
    revision: input.revision,
    title,
    description,
    ...(title && !source.slice(bodyStart).trim() && { emptyBody: true }),
    ...editorial,
  }
}

/** Only describe literal positions. The visual controls share the source editor's preview and write lock. */
export function workbenchSettings(file: string, source: string) {
  const metadata = inspectPageFrontmatter(source.split("\n"), file)
  const fields = metadata.fieldSlots()
  const heading = markdownPageTitleSpan(source, file)
  const components: ReturnType<typeof editableMdxElements> = []
  let unsupported = false
  if (file.endsWith(".mdx")) {
    try {
      const elements = editableMdxElements(source, { file, page: true })
      for (const element of elements) {
        if (
          ["Callout", "Card", "Accordion", "Tab", "File", "Folder", "Release"].includes(
            element.component,
          )
        ) {
          components.push(element)
        }
      }
    } catch {
      // Custom MDX still has editable frontmatter. Never guess at expression spans.
      unsupported = true
    }
  }
  return { fields, heading, frontmatter: metadata.end !== 0, components, unsupported }
}

function workbenchTemplates(
  definition?: Awaited<ReturnType<typeof prepareProjectAnalysis>>["definition"],
) {
  return Array.from(definition?.templates?.values() ?? [], (template) => ({
    id: template.id,
    sections: template.sections.map((section) => section.id),
    schema: template.schema?.jsonSchema,
  }))
}

export async function scaffoldWorkbenchSource(
  root: string,
  input: ScaffoldInput & { review: string },
) {
  const { definition, result } = await applyReviewedScaffold(root, input)
  const { file, source } = result
  return {
    file,
    source,
    revision: digest(source),
    templates: file.endsWith(".doc.json") ? workbenchTemplates(definition) : [],
  }
}

export interface WorkbenchEdit {
  file: string
  expected: string
  candidate: string
}

/** A transient rendering for the local viewport. It never issues an apply
 * token, commits source caches or publishes any part of the candidate. */
export async function renderWorkbenchDraft(
  root: string,
  edit: WorkbenchEdit,
  target: { key: string; route: string; section?: string; outlineView?: OutlineView },
  signal: AbortSignal,
) {
  const { file, expected, candidate } = edit
  const outline = (document: Parameters<typeof pageOutline>[0]) =>
    pageOutline(document, target.outlineView).map(({ anchor, text, level, hidden }) => ({
      anchor,
      text,
      level,
      hidden,
    }))
  const conflict = () =>
    new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: file,
    })
  signal.throwIfAborted()
  if (/\.mdx?$/.test(file) && target.section) {
    // This is a published, single-source Markdown page. Use the same grammar
    // and sanitized projection as the site without compiling unrelated pages.
    if (!(await publishedMarkdownInput(root, file, expected))) throw conflict()
    signal.throwIfAborted()
    const page = readPage(file.replace(/^content\/pages\//, ""), candidate, file)
    const body = compileMarkdown(page.text, file, target.section)
    return {
      title: page.title,
      description: page.description,
      outline: outline({ sections: [{ id: target.section, artifacts: [body] }] }),
      sections: [{ id: target.section, html: body.html }],
      reduced: body.losses.some((loss) => loss.severity === "warning"),
    }
  }
  // Native template pages and composed sources need their owning project.
  // Only compile the requested route, retaining its published identity.
  const cache = comparisonCache()
  const { input, snapshot } = await sourceContext(root, file, cache)
  if (input.revision !== expected) throw conflict()
  signal.throwIfAborted()
  const draft = replaceSnapshotInput(snapshot, file, candidate)
  const { model } = await prepareProjectAnalysis(root, draft, { ...cache, includeDrafts: true })
  signal.throwIfAborted()
  const documents = await model.compile({ previewRoute: target.route })
  const page = documents.find((document) => document.key === target.key)
  if (!page || page.route !== target.route) throw conflict()
  return {
    title: page.title,
    description: page.description,
    outline: outline(page),
    sections: page.sections.map(({ id, title, artifacts }) => ({
      id,
      title,
      html: artifacts.map((artifact) => artifact.html).join("\n"),
    })),
    reduced: page.sections.some(({ artifacts }) =>
      artifacts.some(
        (item) => item.losses?.some((loss) => loss.severity === "warning") || item.islands?.length,
      ),
    ),
  }
}

export async function sidebarWorkbenchDraft(
  root: string,
  file: string,
  displayedTitle: string,
  change: { kind: "rename"; title: string } | { kind: "hide" },
): Promise<WorkbenchEdit> {
  const { source, revision, title } = await inlineWorkbenchSource(root, file, displayedTitle)
  let candidate: string
  if (change.kind === "rename" && title) {
    const [start, end] = title.range
    candidate =
      source.slice(0, start) +
      (title.syntax === "yaml" ? JSON.stringify(change.title) : change.title) +
      source.slice(end)
  } else {
    const lines = source.split("\n")
    const metadata = inspectPageFrontmatter(lines, file)
    const eol = source.includes("\r\n") ? "\r\n" : "\n"
    const field = change.kind === "hide" ? "navigation" : "title"
    if (metadata.end && !Object.hasOwn(metadata.values, field)) {
      const close = lines.slice(0, metadata.end - 1).join("\n").length + 1
      const entry =
        change.kind === "hide"
          ? "navigation: { hidden: true }"
          : "title: " + JSON.stringify(change.title)
      candidate = source.slice(0, close) + entry + eol + source.slice(close)
    } else {
      const body = source.slice(pageBodyOffset(source, file))
      const frontmatter =
        change.kind === "hide" ? metadata.withNavigationHidden() : metadata.withTitle(change.title)
      candidate = frontmatter.replaceAll("\n", eol) + eol + (metadata.end ? "" : eol) + body
    }
  }
  return { file, expected: revision, candidate }
}

function legacyReviewDigest(snapshot: string, edit: WorkbenchEdit) {
  return digest(canonicalJson(["workbench", snapshot, edit.file, edit.expected, edit.candidate]))
}

export async function previewWorkbench(root: string, edit: WorkbenchEdit, signal?: AbortSignal) {
  signal?.throwIfAborted()
  return previewCandidate(
    root,
    edit,
    await sourceContext(root, edit.file, comparisonCache()),
    signal,
  )
}

async function previewCandidate(
  root: string,
  edit: WorkbenchEdit,
  { snapshot, input, analysis, cache }: Awaited<ReturnType<typeof sourceContext>>,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted()
  if (edit.expected !== input.revision)
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: edit.file,
    })
  if (typeof edit.candidate !== "string")
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
  const candidate = replaceSnapshotInput(snapshot, edit.file, edit.candidate)
  const before = await analysis.model.compile()
  signal?.throwIfAborted()
  await analysis.commitSources()
  const after = await checkedPages(root, candidate, { cache, signal })
  signal?.throwIfAborted()
  const documents = new Map(before.map((page) => [page.key, canonicalJson(page)]))
  const pages = after
    .filter((page) => documents.get(page.key) !== canonicalJson(page))
    .map((page) => ({ key: page.key, route: page.route, markdown: documentMarkdown(page) }))
  const remaining = new Set(after.map((page) => page.key))
  return {
    ...sourceReview(edit.file, input.text, edit.candidate, snapshot.revision),
    before: input.text,
    candidate: edit.candidate,
    pages,
    removed: before.filter((page) => !remaining.has(page.key)).map((page) => page.route),
  }
}
export function applyWorkbench(root: string, edit: WorkbenchEdit & { review: string }) {
  return withSourceLock(root, async () => {
    const current = await sourceContext(root, edit.file, comparisonCache())
    if (typeof edit.candidate !== "string")
      throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
    const previous = await readRefactorJournal(root, edit.review)
    const revision = digest(edit.candidate)
    const saved = previous?.files[0]
    if (
      previous &&
      previous.state !== "reverted" &&
      current.input.revision === revision &&
      (sourceReviewId(edit.file, edit.expected, revision, previous.snapshot) === edit.review ||
        legacyReviewDigest(previous.snapshot, edit) === edit.review) &&
      previous.files.length === 1 &&
      saved?.file === edit.file &&
      saved.after ===
        (saved.encoding === "base64"
          ? Buffer.from(edit.candidate).toString("base64")
          : edit.candidate)
    ) {
      return { status: "already-current" as const, file: edit.file, revision }
    }
    const reviewed = await previewCandidate(root, edit, current)
    if (
      edit.review !== reviewed.review &&
      edit.review !== legacyReviewDigest(reviewed.snapshot, edit)
    )
      throw new DocsError("DOCS_PLAN_STALE", "Review the current candidate before saving.", {
        source: edit.file,
      })
    if (edit.review === reviewed.review) {
      await commitReviewedSource(
        root,
        edit.file,
        reviewed.sourceRevision,
        reviewed.candidate,
        reviewed.snapshot,
      )
    } else {
      await captureExpected(root, reviewed.snapshot)
      await writeRefactor(
        root,
        {
          review: edit.review,
          snapshot: reviewed.snapshot,
          operation: "source.edit",
          files: [{ file: edit.file, before: reviewed.before, after: reviewed.candidate }],
        },
        false,
        { resumePending: true },
      )
    }
    return { status: "applied" as const, file: edit.file, revision }
  })
}

async function checkedPages(
  root: string,
  snapshot: Snapshot,
  {
    checkNavigation,
    cache,
    signal,
  }: { checkNavigation?: boolean; cache?: ComparisonCache; signal?: AbortSignal } = {},
) {
  const { model, definition } = await prepareProjectAnalysis(root, snapshot, cache)
  signal?.throwIfAborted()
  const pages = await model.compile()
  signal?.throwIfAborted()
  checkSite(pages, definition.redirects, assetFiles(snapshot, definition.sourceAssets), definition)
  const { index } = validateSemantics(pages, { ...definition, snapshot })
  if (checkNavigation) compileProjectNavigation(definition, pages, index, snapshot)
  return pages
}

function archiveId(snapshot: string, file: string, source: string) {
  return digest(canonicalJson(["workbench.archive/v1", snapshot, file, digest(source)]))
}

async function readArchive(root: string, review: string) {
  const journal = await readRefactorJournal(root, review)
  if (journal?.operation !== "workbench.archive") return
  const entry = journal.files[0]
  if (
    !entry ||
    entry.encoding ||
    journal.files.length !== 1 ||
    entry.before === null ||
    entry.after !== null ||
    !/^content\/.+\.(?:mdx?|doc\.json)$/.test(entry.file) ||
    archiveId(journal.snapshot, entry.file, entry.before) !== review
  )
    throw new DocsError("DOCS_WRITE_CONFLICT", "The archived page does not match its review.")
  return { journal, file: entry.file, source: entry.before }
}

export async function archivedPages(root: string) {
  const directory = join(root, ".docs-sdk", "refactors")
  const entries = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error
    return []
  })
  const archived = []
  for (const name of entries) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue
    const review = name.slice(0, -5)
    const item = await readArchive(root, review)
    if (item && item.journal.state !== "reverted") archived.push({ file: item.file, review })
  }
  return archived
}

export async function previewArchive(root: string, file: string) {
  const { snapshot, input, analysis } = await sourceContext(root, file)
  if (!file.startsWith("content/") || input.revision !== digest(input.text))
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a UTF-8 page in content/.")
  const before = await analysis.model.compile()
  const candidate = editSnapshotInputs(snapshot, [[file, null]])
  const after = await checkedPages(root, candidate, { checkNavigation: true })
  const remaining = new Set(after.map((item) => item.key))
  const removed = before.filter((item) => !remaining.has(item.key)).map((item) => item.route)
  if (!removed.length || !after.length)
    throw new DocsError(
      "DOCS_WORKBENCH_SOURCE",
      "Choose a published page and keep at least one other page.",
    )
  return {
    file,
    source: input.text,
    removed,
    review: archiveId(snapshot.revision, file, input.text),
    snapshot: snapshot.revision,
  }
}

export function applyArchive(root: string, file: string, review: string, restore = false) {
  return withSourceLock(root, async () => {
    const item = await readArchive(root, review)
    if (item && item.file !== file)
      throw new DocsError("DOCS_PLAN_STALE", "This review is for a different page.")
    const current = await capture(root)
    const existing = current.files.get(file)
    if (restore) {
      if (!item) throw new DocsError("DOCS_PLAN_STALE", "No saved page matches this review.")
      if (existing && existing.revision !== digest(item.source))
        throw new DocsError("DOCS_WRITE_CONFLICT", "A different page now owns this path.")
      if (existing && item.journal.state === "reverted") return { status: "already-current", file }
      if (item.journal.state === "reverted")
        throw new DocsError("DOCS_PLAN_STALE", "This page was already restored.")
      const restored = editSnapshotInputs(current, [[file, item.source]])
      await checkedPages(root, restored, { checkNavigation: true })
      await captureExpected(root, current.revision)
      await writeRefactor(root, item.journal, true)
      return { status: "restored", file }
    }
    if (item && !existing && item.journal.state !== "reverted") {
      if (item.journal.state === "pending")
        await writeRefactor(root, item.journal, false, { resumePending: true })
      return { status: "already-current", file }
    }
    const plan = await previewArchive(root, file)
    if (plan.review !== review)
      throw new DocsError("DOCS_PLAN_STALE", "Review the page again before archiving.")
    await captureExpected(root, plan.snapshot)
    await writeRefactor(
      root,
      {
        review,
        operation: "workbench.archive",
        snapshot: plan.snapshot,
        files: [{ file, before: plan.source, after: null }],
      },
      false,
      { resumePending: true },
    )
    return { status: "archived", file }
  })
}
