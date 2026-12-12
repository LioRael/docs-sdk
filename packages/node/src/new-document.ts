import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { captureExpected, digest, pagesDirectory, replaceSnapshotInput } from "./project.js"
import { prepareProjectAnalysis } from "./project-analysis.js"
import { commitReviewedSource, readAppliedSourceReview } from "./refactor-write.js"
import { sourceReview } from "./source-review.js"
import { withSourceLock } from "./source-write.js"

const validAddress = /^(?:[a-z0-9]+(?:[.-][a-z0-9]+)*\/)*[a-z0-9]+(?:[.-][a-z0-9]+)*$/
export interface NewDocument {
  path: string
  title?: string
  format?: "markdown" | "mdx" | "json"
  review?: string
}

function newDocumentExtension(format: NewDocument["format"] = "markdown") {
  return format === "json" ? ".doc.json" : format === "mdx" ? ".mdx" : ".md"
}

function newDocumentSource(input: NewDocument, file: string) {
  const { path, format } = input
  const title =
    input.title ??
    path
      .split("/")
      .at(-1)!
      .split(/[-.]/)
      .map((word) => word[0]!.toUpperCase() + word.slice(1))
      .join(" ")
  if (!title.trim() || /[\r\n<>]/.test(title))
    throw new DocsError("DOCS_NEW_TITLE", "Provide a single line of heading text.", {
      source: file,
    })
  return format === "json"
    ? JSON.stringify({ kind: "document", schemaVersion: 2, title, blocks: [] }, null, 2) + "\n"
    : "# " + title + "\n"
}

async function prepareNew(root: string, input: NewDocument, expectedFile?: string) {
  const { path, format } = input
  if (!validAddress.test(path))
    throw new DocsError("DOCS_NEW_PATH", "Use a content-relative name such as guide/install.")
  const snapshot = await captureExpected(root)
  const { model } = await prepareProjectAnalysis(root, snapshot)
  const extension = newDocumentExtension(format)
  const authored = model.pages.map(({ file }) => file)
  const legacy = authored.filter((file) => file.startsWith(pagesDirectory + "/"))
  const flat = authored.filter(
    (file) => file.startsWith("content/") && !file.startsWith(pagesDirectory + "/"),
  )
  const scope = path.split("/").slice(0, -1).join("/")
  const inScope = (file: string, base: string) =>
    !!scope && file.startsWith(base + "/" + scope + "/")
  const directory =
    !flat.some((file) => inScope(file, "content")) &&
    (legacy.some((file) => inScope(file, pagesDirectory)) || (!flat.length && legacy.length))
      ? pagesDirectory
      : "content"
  const file = directory + "/" + path + extension
  if (expectedFile !== undefined && file !== expectedFile)
    throw new DocsError(
      "DOCS_NEW_PATH",
      "The active document does not resolve to this content group.",
    )
  if (snapshot.files.has(file))
    throw new DocsError("DOCS_WRITE_CONFLICT", "A source already exists here.", { source: file })
  const source = newDocumentSource(input, file)
  const updated = await prepareProjectAnalysis(root, replaceSnapshotInput(snapshot, file, source))
  const candidate = await updated.model.compile()
  const page = candidate.find(
    (entry) =>
      entry.origin?.authored === file || entry.provenance.some((item) => item.source === file),
  )
  if (!page)
    throw new DocsError("DOCS_NEW_PATH", "This destination is excluded from document discovery.", {
      source: file,
    })
  return {
    status: "preview",
    ...sourceReview(file, null, source, snapshot.revision),
    snapshot: snapshot.revision,
    source,
    route: page.route,
    identity: page.identity,
  }
}

export async function newDocument(root: string, input: NewDocument, expectedFile?: string) {
  if (!input.review) return prepareNew(root, input, expectedFile)
  return withSourceLock(root, async () => {
    const review = input.review!
    const replay = await readAppliedSourceReview(root, review, "content.new.apply")
    const suffix = input.path + newDocumentExtension(input.format)
    if (
      replay?.sourceRevision === null &&
      (expectedFile === undefined || replay.file === expectedFile) &&
      (replay.file === "content/" + suffix || replay.file === pagesDirectory + "/" + suffix) &&
      replay.source === newDocumentSource(input, replay.file)
    )
      return { ...replay, status: "already_current", sourceApplied: false }
    const plan = await prepareNew(root, input, expectedFile)
    const legacy = digest(canonicalJson([plan.snapshot, plan.file, plan.source, plan.route]))
    if (plan.review !== input.review && legacy !== input.review)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Review the current project before creating the document.",
      )
    await commitReviewedSource(
      root,
      plan.file,
      null,
      plan.source,
      plan.snapshot,
      "content.new.apply",
    )
    return { ...plan, status: "applied", sourceApplied: true }
  })
}
