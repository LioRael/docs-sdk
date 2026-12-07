import { discoverPages, DocsError } from "@docs-sdk-dev/core"
import { writeOrder } from "./move.js"
import {
  capture,
  digest,
  navigationFiles,
  pagesDirectory,
  projectPath,
} from "@docs-sdk-dev/node/internal/project"
import { commitReviewedSource, withSourceLock } from "@docs-sdk-dev/node/internal/authoring"

export interface NavigationEdit {
  file: string
  pages: string[]
}
async function localNavigation(root: string, { file, pages }: NavigationEdit) {
  if (
    !file.startsWith("content/") ||
    !/\/_?meta\.json$/.test(file) ||
    new Set(pages).size !== pages.length
  )
    throw new DocsError(
      "DOCS_PAGE_INVALID",
      "Expected a local meta.json or _meta.json and distinct page or folder names.",
      { source: file },
    )
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!source || source.git)
    throw new DocsError("DOCS_PAGE_INVALID", "Expected locally owned navigation metadata.", {
      source: file,
    })
  const path = await projectPath(root, file)
  const candidate = writeOrder(source.text, pages, "pages")
  if (JSON.stringify(JSON.parse(candidate).pages) !== JSON.stringify(pages))
    throw new DocsError("DOCS_PAGE_INVALID", "Expected one unambiguous pages property.", {
      source: file,
    })
  return { path, source, snapshot, candidate, candidateRevision: digest(candidate) }
}

async function review(
  file: string,
  { source, snapshot, candidate, candidateRevision }: Awaited<ReturnType<typeof localNavigation>>,
) {
  const files = await navigationFiles(snapshot)
  const target = files.find((input) => input.source === file)
  if (!target)
    throw new DocsError("DOCS_PAGE_INVALID", "Expected discoverable folder metadata.", {
      source: file,
    })
  const folder = target.path.slice(0, target.path.lastIndexOf("/") + 1)
  const inFolder = new Set(
    files.filter((input) => input.path.startsWith(folder)).map((input) => input.source),
  )
  const order = (inputs: typeof files) =>
    discoverPages(inputs, pagesDirectory)
      .pages.filter((page) => inFolder.has(page.file))
      .map((page) => page.file)
  const before = order(files)
  const after = order(
    files.map((input) => (input.source === file ? { ...input, text: candidate } : input)),
  )
  return {
    file,
    before,
    after,
    snapshot: snapshot.revision,
    sourceRevision: source.revision,
    candidateRevision,
  }
}

export async function previewNavigation(root: string, request: NavigationEdit) {
  return review(request.file, await localNavigation(root, request))
}

export function applyNavigation(
  root: string,
  request: NavigationEdit & { expectedSnapshot: string; candidateRevision: string },
) {
  return withSourceLock(root, async () => {
    const target = await localNavigation(root, request)
    if (target.candidateRevision !== request.candidateRevision)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The candidate navigation bytes differ from the reviewed revision.",
        { source: request.file },
      )
    const alreadyCurrent = target.source.revision === target.candidateRevision
    if (target.snapshot.revision !== request.expectedSnapshot) {
      if (alreadyCurrent) return { status: "already_current", sourceApplied: false }
      throw new DocsError("DOCS_PLAN_STALE", "Project inputs changed after navigation review.")
    }
    await review(request.file, target)
    if (alreadyCurrent) return { status: "already_current", sourceApplied: false }
    await commitReviewedSource(
      root,
      request.file,
      target.source.revision,
      target.candidate,
      target.snapshot.revision,
    )
    return { status: "applied", sourceApplied: true }
  })
}
