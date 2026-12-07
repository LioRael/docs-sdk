import { DocsError, createCompiler, readPage } from "@docs-sdk-dev/core"
import {
  editableMdxElements,
  editMdxAttribute,
  type MdxAttributeEdit,
} from "@docs-sdk-dev/core/edit"
import {
  capture,
  digest,
  pagesDirectory,
  projectPath,
  snapshotFiles,
} from "@docs-sdk-dev/node/internal/project"
import {
  checkSourceReview,
  commitReviewedSource,
  sourceReview,
  withSourceLock,
  type SourceReviewExpectation,
} from "@docs-sdk-dev/node/internal/authoring"

type MdxPreview = { file: string; expectedRevision?: string; edit?: MdxAttributeEdit }

async function mdxSource(root: string, file: string) {
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  const page =
    file.endsWith(".mdx") && snapshotFiles(snapshot).find((input) => input.source === file)
  if (!source || !page)
    throw new DocsError("DOCS_SOURCE_MISSING", "Expected a captured MDX page.", { source: file })
  if (digest(source.text) !== source.revision)
    throw new DocsError("DOCS_EDIT_INVALID", "Source content must be UTF-8.", { source: file })
  return {
    ...source,
    snapshot: snapshot.revision,
    local: page.path.slice(pagesDirectory.length + 1),
    flat: page.flat,
  }
}

export async function inspectMdx(
  root: string,
  {
    file,
    offset = 0,
    limit = 50,
    expectedRevision,
  }: {
    file: string
    offset?: number
    limit?: number
    expectedRevision?: string
  },
) {
  const source = await mdxSource(root, file)
  if ((offset > 0 || expectedRevision !== undefined) && expectedRevision !== source.revision)
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Read the current page revision before continuing the listing.",
      { source: file },
    )
  const elements = editableMdxElements(source.text, { file, page: true })
  return {
    file,
    revision: source.revision,
    ownership: source.git ? "upstream" : "local",
    total: elements.length,
    elements: elements.slice(offset, offset + limit),
    ...(offset + limit < elements.length && { nextOffset: offset + limit }),
  }
}

async function review(input: MdxPreview, source: Awaited<ReturnType<typeof mdxSource>>) {
  if (
    (input.edit || input.expectedRevision !== undefined) &&
    input.expectedRevision !== source.revision
  )
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Inspect the current page revision before planning a property edit.",
      { source: input.file },
    )
  const options = { file: input.file, page: true }
  const candidate = input.edit ? editMdxAttribute(source.text, input.edit, options) : source.text
  if (Buffer.from(candidate).toString("utf8") !== candidate)
    throw new DocsError("DOCS_EDIT_INVALID", "The candidate must round-trip through UTF-8.", {
      source: input.file,
    })
  const receipt = sourceReview(input.file, source.text, candidate, source.snapshot)
  const page = readPage(source.local, candidate, input.file, undefined, source.flat)
  const document = await createCompiler(async () => ({
    text: candidate,
    revision: receipt.candidateRevision,
  })).page(page)
  const body = document.sections[0]!.artifacts[0]!
  return {
    ...receipt,
    revision: receipt.sourceRevision,
    ownership: source.git ? "upstream" : "local",
    elements: editableMdxElements(candidate, options),
    ...(input.edit && { candidate }),
    preview: { title: document.title, html: body.html, markdown: body.markdown },
  }
}

export async function previewMdx(root: string, input: MdxPreview) {
  return review(input, await mdxSource(root, input.file))
}

export function applyMdx(
  root: string,
  input: {
    file: string
    edit: MdxAttributeEdit
    expectedRevision: string
  } & SourceReviewExpectation,
) {
  return withSourceLock(root, async () => {
    const source = await mdxSource(root, input.file)
    if (source.git)
      throw new DocsError("DOCS_EDIT_INVALID", "Expected a locally owned MDX page.", {
        source: input.file,
      })
    await projectPath(root, input.file, ".mdx")
    const alreadyCurrent = source.revision === input.candidateRevision
    if (alreadyCurrent && source.revision !== input.expectedRevision)
      return { status: "already_current", sourceApplied: false }
    const candidate = await review(input, source)
    if (candidate.candidate === undefined)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The candidate MDX differs from the reviewed revision.",
        {
          source: input.file,
        },
      )
    checkSourceReview(candidate, input, {
      conflict: "The candidate MDX differs from the reviewed revision.",
    })
    if (alreadyCurrent) return { status: "already_current", sourceApplied: false }
    await commitReviewedSource(
      root,
      input.file,
      source.revision,
      candidate.candidate,
      source.snapshot,
    )
    return { status: "applied", sourceApplied: true }
  })
}
