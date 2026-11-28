import { canonicalJson, DocsError, type Context } from "@docs-sdk-dev/core"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"
import { createSemanticReader } from "@docs-sdk-dev/core/reader"
import { capture, digest, loadProject, project, projectPath } from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"
import { validateSemantics } from "./web.js"

export interface FragmentEdit { id: string; file: string; context?: Context; markdown: string }

async function review(root: string, { id, file, context, markdown }: FragmentEdit) {
  if (Buffer.from(markdown).toString("utf8") !== markdown)
    throw new DocsError("DOCS_EDIT_INVALID", "The replacement must round-trip through UTF-8.", { source: file })
  const snapshot = await capture(root)
  const source = snapshot.files.get(file)
  if (!id.startsWith("fragment:") || !source || source.git || !file.startsWith("content/") || !file.endsWith(".md"))
    throw new DocsError("DOCS_EDIT_INVALID", "Expected a locally owned Markdown fragment.", { source: file })
  if (digest(source.text) !== source.revision)
    throw new DocsError("DOCS_EDIT_INVALID", "Source content must be UTF-8.", { source: file })
  const path = await projectPath(root, file, ".md")
  async function inspect(text: string, candidate?: { file: string; text: string }) {
    const definition = await loadProject(root, snapshot, candidate)
    const documents = await project(snapshot, definition, candidate).compile()
    const { index } = validateSemantics(documents, definition)
    const result = createSemanticReader(index).resolve(id, context)
    const evidence = result.status === "exact" ? result.value.provenance : []
    if (result.status !== "exact" || evidence.length !== 1 || evidence[0]!.source !== file || evidence[0]!.revision !== digest(text)
      || evidence[0]!.git || evidence[0]!.range || canonicalJson(result.value.data) !== canonicalJson(parseContentMarkdown(text).content))
      throw new DocsError("DOCS_EDIT_INVALID", "The fragment must derive its entire content from this one Markdown source.", { source: file })
    return { variant: result.value.variantId, pages: new Map(documents.map(doc => [doc.route, digest(canonicalJson(doc))])) }
  }
  const before = await inspect(source.text)
  const after = source.text === markdown ? before : await inspect(markdown, { file, text: markdown })
  if (before.variant !== after.variant) throw new DocsError("DOCS_EDIT_INVALID", "Candidate changed the selected fragment edition.")
  const changedRoutes = [...new Set([...before.pages.keys(), ...after.pages.keys()])].filter(route => before.pages.get(route) !== after.pages.get(route)).sort()
  return { path, report: { file, variant: before.variant, snapshot: snapshot.revision, sourceRevision: source.revision,
    candidateRevision: digest(markdown), changedRoutes } }
}
export async function previewFragment(root: string, input: FragmentEdit) { return (await review(root, input)).report }
export function applyFragment(root: string, input: FragmentEdit & { expectedSnapshot: string; candidateRevision: string }) {
  return withSourceLock(root, async () => {
    const { path, report } = await review(root, input)
    if (report.candidateRevision !== input.candidateRevision) throw new DocsError("DOCS_WRITE_CONFLICT", "The candidate differs from the reviewed Markdown.")
    if (report.sourceRevision === report.candidateRevision) return { status: "already_current", sourceApplied: false }
    if (report.snapshot !== input.expectedSnapshot) throw new DocsError("DOCS_PLAN_STALE", "Project inputs changed after fragment review.")
    await replaceSource(path, input.file, report.sourceRevision, input.markdown)
    return { status: "applied", sourceApplied: true }
  })
}
