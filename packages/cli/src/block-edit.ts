import {
  inspectMarkdownBlocks,
  locateMarkdownBlock,
  reviewMarkdownBlock,
} from "@docs-sdk-dev/core/edit"
import { DocsError, pageBodyOffset } from "@docs-sdk-dev/core"
import {
  inspectContentJsonBlocks,
  locateContentJsonValue,
  parseContentJson,
  reviewContentJsonEdit,
  upgradeContentJsonDocument,
  type ContentJsonEdit,
  type PositionalContentJsonEdit,
} from "@docs-sdk-dev/core/content-json"
import { capture, digest, projectPath, snapshotFiles } from "@docs-sdk-dev/node/internal/project"
import { commitReviewedSource, withSourceLock } from "@docs-sdk-dev/node/internal/authoring"

export type BlockEdit = { file: string } & (
  | (ContentJsonEdit & { expectedSourceRevision?: string })
  | (PositionalContentJsonEdit & { expectedSourceRevision: string })
)

async function localSource(
  root: string,
  file: string,
  extension: ".json" | ".md" = file.endsWith(".md") ? ".md" : ".json",
) {
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!file.startsWith("content/") || !source || source.git)
    throw new DocsError("DOCS_EDIT_INVALID", "Expected a locally owned content file.", {
      source: file,
    })
  if (digest(source.text) !== source.revision)
    throw new DocsError("DOCS_EDIT_INVALID", "Source content must be UTF-8.", { source: file })
  const path = await projectPath(root, file, extension)
  const page =
    file.endsWith(".md") && snapshotFiles(snapshot).some((input) => input.source === file)
  return { path, source, snapshot, page }
}

function bodyOffset(source: string, file: string, page: boolean) {
  return page ? pageBodyOffset(source, file) : 0
}

function markdownBlocks(source: string, file: string, page: boolean) {
  const offset = bodyOffset(source, file, page)
  return inspectMarkdownBlocks(source.slice(offset)).map((block) => ({
    blockIndex: block.path[0]!,
    path: block.path.slice(1),
    type: block.type,
    start: offset + block.start,
    end: offset + block.end,
  }))
}

type BlockAddress =
  Omit<ContentJsonEdit, "replacement"> | Omit<PositionalContentJsonEdit, "replacement">

function markdownPath(request: BlockAddress & { file: string }) {
  const path = request.path ?? []
  if (!("blockIndex" in request) || !path.every((index) => typeof index === "number"))
    throw new DocsError(
      "DOCS_EDIT_INVALID",
      "Select a Markdown block by index and numeric child path.",
      { source: request.file },
    )
  return [request.blockIndex, ...path]
}

export async function readBlock(
  root: string,
  request: BlockAddress & {
    file: string
    expectedSourceRevision?: string
    cursor?: string
    maxBytes?: number
  },
) {
  const { file, maxBytes = 8192, cursor } = request
  const { source, page } = await localSource(root, file)
  if (
    ("blockIndex" in request || request.expectedSourceRevision !== undefined) &&
    request.expectedSourceRevision !== source.revision
  )
    throw new DocsError("DOCS_PLAN_STALE", "The inspected source revision changed.", {
      source: file,
    })
  const offset = bodyOffset(source.text, file, page)
  const range = file.endsWith(".md")
    ? locateMarkdownBlock(source.text.slice(offset), markdownPath(request))
    : locateContentJsonValue(source.text, request, file)
  const start = offset + range.start,
    end = offset + range.end
  const scope = digest(
    JSON.stringify([
      file,
      source.revision,
      "blockId" in request ? request.blockId : request.blockIndex,
      request.path ?? [],
    ]),
  )
  let position = start
  if (cursor !== undefined) {
    const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
    position = match ? Number(match[2]) : 0
    if (
      match?.[1] !== scope ||
      position <= start ||
      position >= end ||
      /[\uDC00-\uDFFF]/.test(source.text.charAt(position))
    )
      throw new DocsError("DOCS_READ_CURSOR", "Invalid or stale block cursor. Restart the read.", {
        field: "input.cursor",
      })
  }
  const window = source.text.slice(position, Math.min(end, position + maxBytes + 1))
  const { read } = new TextEncoder().encodeInto(window, new Uint8Array(maxBytes))
  const next = position + read
  return {
    file,
    sourceRevision: source.revision,
    start,
    end,
    text: window.slice(0, read),
    ...(next < end && { nextCursor: scope + ":" + next }),
  }
}

function reviewSource(source: string, request: BlockEdit, page: boolean) {
  const { file, replacement } = request
  if (file.endsWith(".md")) {
    const path = markdownPath(request)
    if (Buffer.from(replacement).toString("utf8") !== replacement)
      throw new DocsError("DOCS_EDIT_INVALID", "The replacement must round-trip through UTF-8.", {
        source: file,
      })
    const offset = bodyOffset(source, file, page)
    const reviewed = reviewMarkdownBlock(source.slice(offset), { path, replacement })
    const candidate = source.slice(0, offset) + reviewed.candidate
    if (bodyOffset(candidate, file, page) !== offset)
      throw new DocsError("DOCS_EDIT_INVALID", "A block edit must preserve page frontmatter.", {
        source: file,
      })
    return { before: reviewed.before, candidate }
  }
  if (replacement.trim() !== replacement)
    throw new DocsError(
      "DOCS_EDIT_INVALID",
      "Supply the JSON block without surrounding whitespace.",
      { source: file },
    )
  const reviewed = reviewContentJsonEdit(source, request, file)
  return { before: reviewed.before, candidate: reviewed.candidate.source }
}

export async function inspectBlocks(
  root: string,
  {
    file,
    offset = 0,
    limit = 50,
    expectedSourceRevision,
  }: {
    file: string
    offset?: number
    limit?: number
    expectedSourceRevision?: string
  },
) {
  const { source, page } = await localSource(root, file)
  if (
    (offset > 0 || expectedSourceRevision !== undefined) &&
    expectedSourceRevision !== source.revision
  )
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Read the current source revision before continuing the listing.",
      { source: file },
    )
  const blocks = file.endsWith(".md")
    ? markdownBlocks(source.text, file, page)
    : inspectContentJsonBlocks(source.text, file)
  return {
    file,
    sourceRevision: source.revision,
    total: blocks.length,
    blocks: blocks.slice(offset, offset + limit),
    ...(offset + limit < blocks.length && { nextOffset: offset + limit }),
  }
}

async function review(root: string, request: BlockEdit, retryRevision?: string) {
  const { file, replacement } = request
  const { path, source, snapshot, page } = await localSource(root, file)
  if (
    ("blockIndex" in request || request.expectedSourceRevision !== undefined) &&
    request.expectedSourceRevision !== source.revision &&
    source.revision !== retryRevision
  )
    throw new DocsError("DOCS_PLAN_STALE", "The inspected source revision changed.", {
      source: file,
    })
  const { before, candidate } = reviewSource(source.text, request, page)
  const report = {
    file,
    ...("blockIndex" in request
      ? { blockIndex: request.blockIndex }
      : { blockId: request.blockId }),
    ...(request.path && { path: request.path }),
    before,
    replacement,
    snapshot: snapshot.revision,
    sourceRevision: source.revision,
    candidateRevision: digest(candidate),
  }
  return { path, report, candidate }
}

export async function previewBlock(root: string, request: BlockEdit) {
  return (await review(root, request)).report
}

export function applyBlock(
  root: string,
  request: BlockEdit & { expectedSnapshot: string; candidateRevision: string },
) {
  return withSourceLock(root, async () => {
    const { report, candidate } = await review(root, request, request.candidateRevision)
    if (report.candidateRevision !== request.candidateRevision)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The resulting file differs from the reviewed candidate. Inspect the current block and review a new preview before applying.",
        { source: request.file },
      )
    if (report.sourceRevision === report.candidateRevision)
      return { status: "already_current", sourceApplied: false }
    if (report.snapshot !== request.expectedSnapshot)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Project inputs changed after block review. Review a new preview before applying.",
        { source: request.file },
      )
    await commitReviewedSource(
      root,
      request.file,
      report.sourceRevision,
      candidate,
      report.snapshot,
    )
    return { status: "applied", sourceApplied: true }
  })
}

/** Commit a whole native document reviewed by an external editor or schema migration. */
export function replaceContentJson(
  root: string,
  request: {
    file: string
    candidate: string
    expectedSourceRevision: string
    candidateRevision: string
  },
) {
  return withSourceLock(root, async () => {
    const { file, candidate, expectedSourceRevision, candidateRevision } = request
    const { source } = await localSource(root, file, ".json")
    if (
      digest(candidate) !== candidateRevision ||
      Buffer.from(candidate).toString("utf8") !== candidate
    )
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The candidate must match the reviewed UTF-8 bytes.",
        { source: file },
      )
    parseContentJson(source.text, file)
    parseContentJson(candidate, file)
    if (source.revision === candidateRevision)
      return { status: "already_current", sourceApplied: false }
    if (source.revision !== expectedSourceRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The native document changed after review.", {
        source: file,
      })
    await commitReviewedSource(root, file, source.revision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}

/** Review the built-in native file upgrade without evaluating project code. */
export async function previewContentUpgrade(
  root: string,
  { file, includeCandidate = true }: { file: string; includeCandidate?: boolean },
) {
  const { source } = await localSource(root, file, ".json")
  const candidate = upgradeContentJsonDocument(source.text, file)
  return {
    file,
    sourceVersion: candidate.source === source.text ? 2 : 1,
    candidateVersion: candidate.sourceVersion,
    sourceRevision: source.revision,
    candidateRevision: digest(candidate.source),
    blocks: candidate.content.blocks.length,
    ...(includeCandidate && { candidate: candidate.source }),
  }
}

export function applyContentUpgrade(
  root: string,
  request: { file: string; expectedSourceRevision: string; candidateRevision: string },
) {
  return withSourceLock(root, async () => {
    const { file, expectedSourceRevision, candidateRevision } = request
    const { source } = await localSource(root, file, ".json")
    if (source.revision !== expectedSourceRevision && source.revision !== candidateRevision)
      throw new DocsError("DOCS_PLAN_STALE", "The native document changed after review.", {
        source: file,
      })
    const candidate = upgradeContentJsonDocument(source.text, file).source
    if (digest(candidate) !== candidateRevision)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The native upgrade differs from the reviewed candidate.",
        { source: file },
      )
    if (source.revision === candidateRevision)
      return { status: "already_current", sourceApplied: false }
    await commitReviewedSource(root, file, source.revision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}
