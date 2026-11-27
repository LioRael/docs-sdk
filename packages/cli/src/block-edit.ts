import { DocsError } from "@docs-sdk-dev/core"
import { parseContentJson, replaceContentJsonBlock } from "@docs-sdk-dev/core/content-json"
import { capture, digest, projectPath } from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"

export interface BlockEdit { file: string; blockId: string; replacement: string }

async function review(root: string, request: BlockEdit) {
  const { file, blockId, replacement } = request
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!file.startsWith("content/") || !source || source.git)
    throw new DocsError("DOCS_EDIT_INVALID", "Expected a locally owned native content file.", { source: file })
  if (replacement.trim() !== replacement)
    throw new DocsError("DOCS_EDIT_INVALID", "Supply the JSON block without surrounding whitespace.", { source: file })
  if (digest(source.text) !== source.revision)
    throw new DocsError("DOCS_EDIT_INVALID", "Native content must be UTF-8.", { source: file })
  const path = await projectPath(root, file)
  const parsed = parseContentJson(source.text, file)
  const range = parsed.ranges[parsed.content.blocks.findIndex(block => block.blockId === blockId)]
  if (!range) throw new DocsError("DOCS_EDIT_INVALID", "Unknown content block ID.", { source: file })
  const before = source.text.slice(range.start, range.end)
  const candidate = replaceContentJsonBlock(source.text, { blockId, expected: before, replacement }, file).source
  const report = { file, blockId, before, replacement, snapshot: snapshot.revision, sourceRevision: source.revision, candidateRevision: digest(candidate) }
  return { path, report, candidate }
}

export async function previewBlock(root: string, request: BlockEdit) {
  return (await review(root, request)).report
}

export function applyBlock(root: string, request: BlockEdit & { expectedSnapshot: string; candidateRevision: string }) {
  return withSourceLock(root, async () => {
    const { path, report, candidate } = await review(root, request)
    if (report.candidateRevision !== request.candidateRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The resulting file differs from the reviewed candidate.")
    if (report.sourceRevision === report.candidateRevision) return { status: "already_current", sourceApplied: false }
    if (report.snapshot !== request.expectedSnapshot)
      throw new DocsError("DOCS_PLAN_STALE", "Project inputs changed after block review.")
    await replaceSource(path, request.file, report.sourceRevision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}
