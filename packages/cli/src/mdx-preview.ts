import { DocsError, createCompiler, readPage } from "@docs-sdk-dev/core"
import { editableMdxElements, patchContent, type MdxAttributeEdit } from "@docs-sdk-dev/core/edit"
import { capture, digest } from "./project.js"

export async function previewMdx(root: string, input: { file: string; expectedRevision?: string; edit?: MdxAttributeEdit }) {
  const prefix = "content/pages/"
  const snapshot = await capture(root)
  const source = snapshot.files.get(input.file)
  if (!source || !input.file.startsWith(prefix) || !input.file.endsWith(".mdx"))
    throw new DocsError("DOCS_SOURCE_MISSING", "Expected a captured MDX page.", { source: input.file })
  if ((input.edit || input.expectedRevision !== undefined) && input.expectedRevision !== source.revision)
    throw new DocsError("DOCS_PLAN_STALE", "Inspect the current page revision before planning a property edit.", { source: input.file })
  const authored = { format: "markdown" as const, source: source.text }
  const value = input.edit ? patchContent(authored, input.edit) : authored
  if (value.format !== "markdown") throw new DocsError("DOCS_EDIT_INVALID", "Expected authored MDX.")
  const candidate = value.source
  const revision = digest(candidate)
  const page = readPage(input.file.slice(prefix.length), candidate, input.file)
  const document = await createCompiler(async () => ({ text: candidate, revision })).page(page)
  const body = document.sections[0]!.artifacts[0]!
  return { file: input.file, revision: source.revision, candidateRevision: revision, ownership: source.git ? "upstream" : "local",
    elements: editableMdxElements(candidate), ...(input.edit && { candidate }), preview: { title: document.title, html: body.html, markdown: body.markdown } }
}
