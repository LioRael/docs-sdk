import { prepareProjectAnalysis } from "./project-analysis.js"
import { sourceReview, sourceReviewId } from "./source-review.js"
import { readFile } from "node:fs/promises"
import { extname } from "node:path"
import { canonicalJson, documentMarkdown, DocsError, pageBodyOffset } from "@docs-sdk-dev/core"
import {
  documentBlocks,
  inspectPageFrontmatter,
  markdownPageTitleSpan,
  pageEditorialSpans,
} from "@docs-sdk-dev/core/internal/page-source"
import { capture, captureExpected, digest, replaceSnapshotInput, projectPath } from "./project.js"
import { withSourceLock } from "./source-write.js"
import { commitReviewedSource, readRefactorJournal, writeRefactor } from "./refactor-write.js"
import { assetFiles, checkSite, validateSemantics } from "./web.js"
import { applyReviewedScaffold, type ScaffoldInput } from "./scaffold.js"

async function sourceContext(root: string, file: string, editorSource = false) {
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
  const analysis = await prepareProjectAnalysis(root, snapshot, { editorSource })
  if (!analysis.model.discoversPage(file))
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a locally owned page.", { source: file })
  return { snapshot, input, analysis }
}

export async function workbenchSource(root: string, file: string) {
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
async function inlineInput(root: string, file: string, publishedRevision?: string) {
  if (publishedRevision && file.startsWith("content/")) {
    const path = await projectPath(root, file, file.endsWith(".mdx") ? ".mdx" : ".md")
    const bytes = await readFile(path)
    if (digest(bytes) === publishedRevision)
      return { text: bytes.toString("utf8"), revision: publishedRevision }
  }
  return (await sourceContext(root, file)).input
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
  const input = await inlineInput(root, file, publishedRevision)
  return inlineFields(file, displayedTitle, input)
}

function inlineFields(
  file: string,
  displayedTitle: string,
  input: { text: string; revision: string },
) {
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

export async function workbenchDocument(root: string, edit: WorkbenchEdit, preview: boolean) {
  const { input, analysis } = await sourceContext(root, edit.file, preview)
  if (input.revision !== edit.expected)
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: edit.file,
    })
  const blocks = documentBlocks(edit.candidate, edit.file, analysis.model.components)
  if (!preview) return { blocks }
  const { document } = await analysis.model.draft(edit.file, edit.candidate)
  if (
    document.access?.length ||
    document.accessOrigins?.length ||
    document.sections.some(
      (section) =>
        section.access?.length || section.artifacts.some((artifact) => artifact.access?.length),
    )
  )
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Restricted sections cannot be previewed here.")
  const sections = document.sections.map(({ id, artifacts }) => ({
    id,
    html: artifacts.map(({ html }) => html).join("\n"),
  }))
  const { revision, prose, listItems, fences, tables } = inlineFields(edit.file, document.title, {
    text: edit.candidate,
    revision: digest(edit.candidate),
  })
  return { blocks, sections, fields: { revision, prose, listItems, fences, tables } }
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

export async function previewWorkbench(root: string, edit: WorkbenchEdit) {
  return previewCandidate(root, edit, await sourceContext(root, edit.file))
}

async function previewCandidate(
  root: string,
  edit: WorkbenchEdit,
  { snapshot, input, analysis }: Awaited<ReturnType<typeof sourceContext>>,
) {
  if (edit.expected !== input.revision)
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: edit.file,
    })
  if (typeof edit.candidate !== "string")
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
  const candidate = replaceSnapshotInput(snapshot, edit.file, edit.candidate)
  const updated = await prepareProjectAnalysis(root, candidate)
  const before = await analysis.model.compile()
  const after = await updated.model.compile()
  checkSite(
    after,
    updated.definition.redirects,
    assetFiles(candidate, updated.definition.sourceAssets),
    updated.definition,
  )
  validateSemantics(after, { ...updated.definition, snapshot: candidate })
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
    const current = await sourceContext(root, edit.file)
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
