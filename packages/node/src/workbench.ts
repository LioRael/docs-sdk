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
import { withSourceLock } from "./source-write.js"
import { readRefactorJournal, writeRefactor } from "./refactor-write.js"
import { assetFiles, checkSite, validateSemantics } from "./web.js"
import { applyReviewedScaffold, type ScaffoldInput } from "./scaffold.js"

async function sourceContext(root: string, file: string) {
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
  const definition = await loadProject(root, snapshot)
  if (!snapshotFiles(snapshot).some((item) => item.source === file))
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Choose a locally owned page.", { source: file })
  return { snapshot, input, definition }
}

export async function workbenchSource(root: string, file: string) {
  const { input, definition } = await sourceContext(root, file)
  return {
    file,
    source: input.text,
    revision: input.revision,
    templates: workbenchTemplates(definition),
  }
}

function workbenchTemplates(definition?: Awaited<ReturnType<typeof loadProject>>) {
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
function reviewDigest(snapshot: string, edit: WorkbenchEdit) {
  return digest(canonicalJson(["workbench", snapshot, edit.file, edit.expected, edit.candidate]))
}

export async function previewWorkbench(root: string, edit: WorkbenchEdit) {
  return previewCandidate(edit, await sourceContext(root, edit.file))
}

async function previewCandidate(
  edit: WorkbenchEdit,
  { snapshot, input, definition }: Awaited<ReturnType<typeof sourceContext>>,
) {
  if (edit.expected !== input.revision)
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: edit.file,
    })
  if (typeof edit.candidate !== "string")
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
  const compile = (candidate?: string) =>
    project(
      snapshot,
      definition,
      candidate === undefined ? undefined : { file: edit.file, text: candidate },
    ).compile()
  const before = await compile()
  const after = await compile(edit.candidate)
  checkSite(after, definition.redirects, assetFiles(snapshot, definition.sourceAssets), definition)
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
    review: reviewDigest(snapshot.revision, edit),
  }
}
export function applyWorkbench(root: string, edit: WorkbenchEdit & { review: string }) {
  return withSourceLock(root, async () => {
    const current = await sourceContext(root, edit.file)
    if (typeof edit.candidate !== "string")
      throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
    const previous = await readRefactorJournal(root, edit.review)
    const revision = digest(edit.candidate)
    if (
      previous &&
      previous.state !== "reverted" &&
      current.input.revision === revision &&
      reviewDigest(previous.snapshot, edit) === edit.review &&
      previous.files.length === 1 &&
      previous.files[0]?.file === edit.file &&
      previous.files[0]?.after === edit.candidate
    ) {
      return { status: "already-current" as const, file: edit.file, revision }
    }
    const reviewed = await previewCandidate(edit, current)
    if (edit.review !== reviewed.review)
      throw new DocsError("DOCS_PLAN_STALE", "Review the current candidate before saving.", {
        source: edit.file,
      })
    await captureExpected(root, reviewed.snapshot)
    await writeRefactor(
      root,
      {
        review: edit.review,
        snapshot: reviewed.snapshot,
        files: [{ file: edit.file, before: reviewed.before, after: reviewed.candidate }],
      },
      false,
      { resumePending: true },
    )
    return { status: "applied" as const, file: edit.file, revision }
  })
}
