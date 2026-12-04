import { extname } from "node:path"
import { canonicalJson, documentMarkdown, DocsError } from "@docs-sdk-dev/core"
import {
  capture,
  captureExpected,
  digest,
  loadProject,
  snapshotFiles,
  project,
  projectPath,
} from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"
import { assetFiles, checkSite, validateSemantics } from "./web.js"

async function sourceContext(root: string, file: string) {
  if (
    typeof file !== "string" ||
    !file.startsWith("content/") ||
    !/\.(?:mdx?|doc\.json)$/.test(file)
  )
    throw new DocsError(
      "DOCS_WORKBENCH_SOURCE",
      "Choose a locally owned Markdown, MDX or native JSON page.",
    )
  const path = await projectPath(root, file, extname(file) as ".md" | ".mdx" | ".json")
  const snapshot = await capture(root)
  const input = snapshot.files.get(file)
  if (!input || input.git || !snapshotFiles(snapshot).some((item) => item.source === file))
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a locally owned page.", { source: file })
  return { path, snapshot, input }
}

export async function workbenchSource(root: string, file: string) {
  const { input, snapshot } = await sourceContext(root, file)
  const definition = file.endsWith(".doc.json") ? await loadProject(root, snapshot) : undefined
  const templates = Array.from(definition?.templates?.values() ?? [], (template) => ({
    id: template.id,
    sections: template.sections.map((section) => section.id),
    schema: template.jsonSchema,
  }))
  return { file, source: input.text, revision: input.revision, templates }
}

export interface WorkbenchEdit {
  file: string
  expected: string
  candidate: string
}
export async function previewWorkbench(root: string, edit: WorkbenchEdit) {
  const { snapshot, input } = await sourceContext(root, edit.file)
  if (edit.expected !== input.revision)
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: edit.file,
    })
  if (typeof edit.candidate !== "string")
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
  const definition = await loadProject(root, snapshot)
  const compile = (candidate?: string) =>
    project(
      snapshot,
      definition,
      candidate === undefined ? undefined : { file: edit.file, text: candidate },
    ).compile()
  const before = await compile()
  const after = await compile(edit.candidate)
  checkSite(
    after,
    definition.redirects,
    assetFiles(snapshot, definition.providerAssets),
    definition,
  )
  validateSemantics(after, { ...definition, snapshot })
  const documents = new Map(before.map((page) => [page.key, canonicalJson(page)]))
  const pages = after
    .filter((page) => documents.get(page.key) !== canonicalJson(page))
    .map((page) => ({ key: page.key, route: page.route, markdown: documentMarkdown(page) }))
  const remaining = new Set(after.map((page) => page.key))
  return {
    file: edit.file,
    before: input.text,
    candidate: edit.candidate,
    pages,
    removed: before.filter((page) => !remaining.has(page.key)).map((page) => page.route),
    snapshot: snapshot.revision,
    review: digest(canonicalJson([snapshot.revision, edit.file, input.revision, edit.candidate])),
  }
}
export function applyWorkbench(root: string, edit: WorkbenchEdit & { review: string }) {
  return withSourceLock(root, async () => {
    const reviewed = await previewWorkbench(root, edit)
    if (edit.review !== reviewed.review)
      throw new DocsError("DOCS_PLAN_STALE", "Review the current candidate before saving.", {
        source: edit.file,
      })
    const path = await projectPath(root, edit.file, extname(edit.file) as ".md" | ".mdx" | ".json")
    await captureExpected(root, reviewed.snapshot)
    await replaceSource(path, edit.file, edit.expected, edit.candidate)
    return { file: edit.file, revision: digest(edit.candidate) }
  })
}
