import { discoverPages, DocsError } from "@docs-sdk-dev/core"
import { writeOrder } from "./move.js"
import { capture, digest, pagesDirectory, projectPath, snapshotFiles } from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"

export interface NavigationEdit { file: string; pages: string[] }
async function review(root: string, { file, pages }: NavigationEdit) {
  if (!file.startsWith(pagesDirectory + "/") || !file.endsWith("/_meta.json") || new Set(pages).size !== pages.length)
    throw new DocsError("DOCS_PAGE_INVALID", "Expected a local _meta.json and distinct page or folder names.", { source: file })
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!source || source.git) throw new DocsError("DOCS_PAGE_INVALID", "Expected locally owned navigation metadata.", { source: file })
  const path = await projectPath(root, file)
  const files = snapshotFiles(snapshot)
  const folder = file.slice(0, -"_meta.json".length)
  const order = (inputs: typeof files) => discoverPages(inputs, pagesDirectory).pages
    .filter(page => page.file.startsWith(folder)).map(page => page.file)
  const before = order(files)
  const candidate = writeOrder(source.text, pages, "pages")
  if (JSON.stringify(JSON.parse(candidate).pages) !== JSON.stringify(pages))
    throw new DocsError("DOCS_PAGE_INVALID", "Expected one unambiguous pages property.", { source: file })
  const after = order(files.map(input => input.path === file ? { path: file, text: candidate } : input))
  return { path, candidate, report: { file, before, after, snapshot: snapshot.revision, sourceRevision: source.revision,
    candidateRevision: digest(candidate) } }
}

export async function previewNavigation(root: string, request: NavigationEdit) { return (await review(root, request)).report }

export function applyNavigation(root: string, request: NavigationEdit & { expectedSnapshot: string; candidateRevision: string }) {
  return withSourceLock(root, async () => {
    const { path, candidate, report } = await review(root, request)
    if (report.candidateRevision !== request.candidateRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "The candidate navigation bytes differ from the reviewed revision.", { source: request.file })
    if (report.sourceRevision === request.candidateRevision) return { status: "already_current", sourceApplied: false }
    if (report.snapshot !== request.expectedSnapshot) throw new DocsError("DOCS_PLAN_STALE", "Project inputs changed after navigation review.")
    await replaceSource(path, request.file, report.sourceRevision, candidate)
    return { status: "applied", sourceApplied: true }
  })
}
