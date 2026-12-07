import { lstat, mkdir, realpath } from "node:fs/promises"
import { dirname, join } from "node:path"
import {
  canonicalJson,
  DocsError,
  documentMarkdown,
  markdownAsMdx,
  sectionMarkdown,
  type Identity,
} from "@docs-sdk-dev/core"
import { documentKey } from "@docs-sdk-dev/reader"
import {
  capture,
  captureExpected,
  digest,
  loadProject,
  pagesDirectory,
  project,
} from "./project.js"
import { createSource, withSourceLock } from "./source-write.js"

export type ScaffoldInput = { identity: Identity; format: "markdown" | "mdx" | "json" | "overlay" }

async function prepareScaffold(root: string, { identity, format }: ScaffoldInput) {
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  const key = documentKey(identity)
  const upstream = documents.find((page) => page.key === key)
  if (upstream?.origin?.kind !== "generated")
    throw new DocsError(
      "DOCS_SCAFFOLD_SOURCE",
      "Select an exact generated edition without an authored replacement or overlay.",
      { source: key },
    )
  const editions = Object.entries(upstream.identity.dimensions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => "@" + name + "=" + value)
  const prose = format === "markdown" || format === "mdx"
  const extension = format === "mdx" ? ".mdx" : format === "markdown" ? ".md" : ".doc.json"
  const file = [
    pagesDirectory,
    upstream.identity.scope,
    ...editions,
    upstream.identity.id + extension,
  ].join("/")
  if (snapshot.files.has(file))
    throw new DocsError("DOCS_WRITE_CONFLICT", "The destination already exists.", { source: file })
  const fields = {
    ...upstream.meta,
    ...upstream.presentation,
    showMetadata: upstream.showMetadata,
    title: upstream.title,
    description: upstream.description,
    references: upstream.references,
    slug: upstream.route.split("/").filter(Boolean).at(-1),
    derivedFrom: upstream.derivedFrom,
  }
  const source = prose
    ? "---\n" +
      Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => JSON.stringify(name) + ": " + JSON.stringify(value))
        .join("\n") +
      "\n---\n" +
      (format === "mdx"
        ? markdownAsMdx(documentMarkdown(upstream), file)
        : documentMarkdown(upstream))
    : JSON.stringify(
        format === "overlay"
          ? { kind: "overlay", upstreamRevision: upstream.origin.upstreamRevision, sections: {} }
          : {
              schemaVersion: 2,
              kind: "document",
              ...fields,
              blocks: upstream.sections.map((section) => ({
                type: "markdown",
                blockId: section.id,
                value: sectionMarkdown(section).trimEnd(),
              })),
            },
        null,
        2,
      ) + "\n"
  const files = new Map(snapshot.files).set(file, { text: source, revision: digest(source) })
  const candidate = (await project({ ...snapshot, files }, definition).compile()).find(
    (page) => page.key === key,
  )
  if (!candidate || candidate.route !== upstream.route || candidate.origin?.authored !== file)
    throw new DocsError(
      "DOCS_SCAFFOLD_SOURCE",
      "The proposed source does not preserve the generated edition and route.",
      { source: file },
    )
  const removedSections = upstream.sections
    .filter((section) => !candidate.sections.some((item) => item.id === section.id))
    .map((section) => section.id)
  const review = digest(canonicalJson([snapshot.revision, key, file, source]))
  const losses =
    format === "overlay"
      ? []
      : upstream.sections.flatMap((section) =>
          section.artifacts.flatMap((artifact, i) =>
            (artifact.losses ?? [])
              .filter((loss) => loss.target === "markdown")
              .map((loss) => ({ ...loss, artifact: section.id + "/" + i })),
          ),
        )
  return {
    definition,
    result: {
      key,
      file,
      source,
      snapshot: snapshot.revision,
      review,
      removedSections,
      losses,
      flattenedArtifacts:
        format === "overlay"
          ? []
          : upstream.sections.flatMap((section) =>
              section.artifacts.flatMap((artifact, i) =>
                artifact.example ||
                artifact.embeddedExamples?.length ||
                artifact.losses?.length ||
                artifact.islands?.length ||
                artifact.externalReferences?.length ||
                artifact.derivedFrom?.length ||
                artifact.valueReads?.length ||
                artifact.outline?.length
                  ? [section.id + "/" + i]
                  : [],
              ),
            ),
    },
  }
}

/** Compile the prospective source through reconciliation before offering its exact bytes for review. */
export async function previewScaffold(root: string, input: ScaffoldInput) {
  return (await prepareScaffold(root, input)).result
}

export function applyReviewedScaffold(root: string, input: ScaffoldInput & { review: string }) {
  return withSourceLock(root, async () => {
    const prepared = await prepareScaffold(root, input)
    const { result } = prepared
    if (result.review !== input.review)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Preview the current generated edition before applying.",
        { source: result.file },
      )
    await writeScaffoldSource(root, result)
    return prepared
  })
}

export async function applyScaffold(root: string, input: ScaffoldInput & { review: string }) {
  return (await applyReviewedScaffold(root, input)).result
}

/** Write the reviewed bytes while the caller holds the project source lock. */
export async function writeScaffoldSource(
  root: string,
  { file, source, snapshot }: { file: string; source: string; snapshot: string },
) {
  const directory = await realpath(root)
  let parent = directory
  for (const part of dirname(file).split("/")) {
    if (!part || part === "." || part === "..")
      throw new DocsError("DOCS_WRITE_CONFLICT", "Invalid destination.", { source: file })
    parent = join(parent, part)
    const info = await lstat(parent).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (info && !info.isDirectory())
      throw new DocsError("DOCS_WRITE_CONFLICT", "Expected a project directory.", {
        source: file,
      })
  }
  await captureExpected(root, snapshot)
  await mkdir(parent, { recursive: true })
  await createSource(join(directory, file), source)
}
