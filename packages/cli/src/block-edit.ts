import { DocsError } from "@docs-sdk-dev/core"
import { inspectContentJsonBlocks, parseContentJson, reviewContentJsonEdit, type ContentJsonEdit, type PositionalContentJsonEdit } from "@docs-sdk-dev/core/content-json"
import { capture, digest, projectPath } from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"

export type BlockEdit = { file: string } & ((ContentJsonEdit & { expectedSourceRevision?: string }) |
  (PositionalContentJsonEdit & { expectedSourceRevision: string }))

async function nativeSource(root: string, file: string) {
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!file.startsWith("content/") || !source || source.git)
    throw new DocsError("DOCS_EDIT_INVALID", "Expected a locally owned native content file.", { source: file })
  if (digest(source.text) !== source.revision)
    throw new DocsError("DOCS_EDIT_INVALID", "Native content must be UTF-8.", { source: file })
  const path = await projectPath(root, file)
  return { path, source, snapshot }
}

export async function inspectBlocks(root: string, { file, offset = 0, limit = 50, expectedSourceRevision }: {
  file: string; offset?: number; limit?: number; expectedSourceRevision?: string
}) {
  const { source } = await nativeSource(root, file)
  if ((offset > 0 || expectedSourceRevision !== undefined) && expectedSourceRevision !== source.revision)
    throw new DocsError("DOCS_PLAN_STALE", "Read the current source revision before continuing the listing.", { source: file })
  const blocks = inspectContentJsonBlocks(source.text, file)
  return { file, sourceRevision: source.revision, total: blocks.length, blocks: blocks.slice(offset, offset + limit),
    ...(offset + limit < blocks.length && { nextOffset: offset + limit }) }
}

async function review(root: string, request: BlockEdit, retryRevision?: string) {
  const { file, replacement } = request
  const { path, source, snapshot } = await nativeSource(root, file)
  if (("blockIndex" in request || request.expectedSourceRevision !== undefined) &&
    request.expectedSourceRevision !== source.revision && source.revision !== retryRevision)
    throw new DocsError("DOCS_PLAN_STALE", "The inspected native content revision changed.", { source: file })
  if (replacement.trim() !== replacement)
    throw new DocsError("DOCS_EDIT_INVALID", "Supply the JSON block without surrounding whitespace.", { source: file })
  const reviewed = reviewContentJsonEdit(source.text, request, file)
  const before = reviewed.before, candidate = reviewed.candidate.source
  const report = { file, ...("blockIndex" in request ? { blockIndex: request.blockIndex } : { blockId: request.blockId }), ...(request.path && { path: request.path }), before, replacement, snapshot: snapshot.revision, sourceRevision: source.revision, candidateRevision: digest(candidate) }
  return { path, report, candidate }
}

export async function previewBlock(root: string, request: BlockEdit) {
  return (await review(root, request)).report
}

export function applyBlock(root: string, request: BlockEdit & { expectedSnapshot: string; candidateRevision: string }) {
  return withSourceLock(root, async () => {
    const { path, report, candidate } = await review(root, request, request.candidateRevision)
    if (report.candidateRevision !== request.candidateRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The resulting file differs from the reviewed candidate.")
    if (report.sourceRevision === report.candidateRevision) return { status: "already_current", sourceApplied: false }
    if (report.snapshot !== request.expectedSnapshot)
      throw new DocsError("DOCS_PLAN_STALE", "Project inputs changed after block review.")
    await replaceSource(path, request.file, report.sourceRevision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}

/** Commit a whole native document reviewed by an external editor or schema migration. */
export function replaceContentJson(root: string, request: { file: string; candidate: string; expectedSourceRevision: string; candidateRevision: string }) {
  return withSourceLock(root, async () => {
    const { file, candidate, expectedSourceRevision, candidateRevision } = request
    const { path, source } = await nativeSource(root, file)
    if (digest(candidate) !== candidateRevision || Buffer.from(candidate).toString("utf8") !== candidate)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The candidate must match the reviewed UTF-8 bytes.", { source: file })
    parseContentJson(source.text, file)
    parseContentJson(candidate, file)
    if (source.revision === candidateRevision) return { status: "already_current", sourceApplied: false }
    if (source.revision !== expectedSourceRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The native document changed after review.", { source: file })
    await replaceSource(path, file, source.revision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}
