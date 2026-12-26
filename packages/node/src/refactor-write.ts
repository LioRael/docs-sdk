import { sourceReviewId } from "./source-review.js"
import { lstat, mkdir, readFile, realpath, unlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { canonicalJson, DocsError, isSourceAssetPath } from "@docs-sdk-dev/core"
import { createSource, replaceSource } from "./source-write.js"
import { digest } from "./digest.js"
import { captureExpected } from "./project-snapshot.js"

export interface RefactorFile {
  file: string
  before: string | null
  after: string | null
  encoding?: "base64"
}

const excluded = new Set([".git", ".docs-sdk", "node_modules", "dist"])

const missing = (error: NodeJS.ErrnoException) => {
  if (error.code !== "ENOENT") throw error
  return undefined
}

type WriteScope = "refactor" | "registry" | "authoring"

/** Validate ancestors separately so a missing destination can never be created through a symlink. */
async function pathIn(
  root: string,
  file: string,
  makeParents = false,
  scope: WriteScope = "refactor",
) {
  if (
    !isSourceAssetPath(file) ||
    file.split("/").some((part) => excluded.has(part)) ||
    (scope === "registry"
      ? !/^(?:content|site|skills|examples)\//.test(file)
      : scope === "refactor" &&
        !/^(?:content\/|docs\.config\.)/.test(file) &&
        !/\.[cm]?[jt]sx?$/.test(file))
  )
    throw new DocsError("DOCS_WRITE_CONFLICT", "Expected an owned project source.", {
      source: file,
    })
  let directory = root
  for (const segment of dirname(file)
    .split("/")
    .filter((part) => part !== ".")) {
    directory = join(directory, segment)
    if (makeParents)
      await mkdir(directory).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "EEXIST") throw error
      })
    const stat = await lstat(directory).catch(missing)
    if (stat && !stat.isDirectory())
      throw new DocsError("DOCS_WRITE_CONFLICT", "An ancestor is not a project directory.", {
        source: file,
      })
  }
  const path = resolve(root, file)
  const info = await lstat(path).catch(missing)
  if (info && !info.isFile())
    throw new DocsError("DOCS_WRITE_CONFLICT", "Expected an owned regular file.", { source: file })
  return path
}

export async function currentRefactorBytes(
  root: string,
  file: string,
  scope?: WriteScope,
  encoding: "utf8" | "base64" = "utf8",
): Promise<string | null> {
  const path = await pathIn(await realpath(root), file, false, scope)
  return (await readFile(path).catch(missing))?.toString(encoding) ?? null
}

async function write(
  root: string,
  { file, before, after, encoding }: RefactorFile,
  scope?: WriteScope,
) {
  const path = await pathIn(root, file, before === null, scope)
  const current = await readFile(path).catch(missing)
  if (before === null ? current !== undefined : !current?.equals(Buffer.from(before, encoding)))
    throw new DocsError("DOCS_WRITE_CONFLICT", "Source bytes changed since review.", {
      source: file,
    })
  if (after === null) await unlink(path)
  else if (before === null) await createSource(path, Buffer.from(after, encoding))
  else
    await replaceSource(
      path,
      file,
      digest(Buffer.from(before, encoding)),
      Buffer.from(after, encoding),
    )
}

type ReplayedSourceOperation = "content.new.apply" | "content.fix.apply"
const journalOperations = [
  "content.new.apply",
  "content.fix.apply",
  "source.edit",
  "refactor.apply",
  "autopilot.apply",
  "workbench.archive",
  "registry.install",
  "registry.migrate",
] as const
type ReviewedOperation = (typeof journalOperations)[number]

export interface RefactorJournal {
  state: "pending" | "applied" | "reverted"
  review: string
  snapshot: string
  files: readonly RefactorFile[]
  operation?: ReviewedOperation
}

export async function readRefactorJournal(
  root: string,
  review: string,
): Promise<RefactorJournal | undefined> {
  if (!/^[a-f0-9]{64}$/.test(review))
    throw new DocsError("DOCS_OPERATION_INPUT", "Expected a reviewed refactor digest.")
  const file = join(root, ".docs-sdk", "refactors", review + ".json")
  const text = await readFile(file, "utf8").catch(missing)
  if (!text) return
  const decoded: unknown = JSON.parse(text)
  if (
    !decoded ||
    typeof decoded !== "object" ||
    !("state" in decoded) ||
    !("review" in decoded) ||
    decoded.review !== review ||
    !("snapshot" in decoded) ||
    typeof decoded.snapshot !== "string" ||
    ("operation" in decoded &&
      !journalOperations.some((operation) => operation === decoded.operation)) ||
    !("files" in decoded) ||
    !Array.isArray(decoded.files) ||
    decoded.files.some(
      (entry: unknown) =>
        !entry ||
        typeof entry !== "object" ||
        !("file" in entry) ||
        typeof entry.file !== "string" ||
        !("before" in entry) ||
        (entry.before !== null && typeof entry.before !== "string") ||
        !("after" in entry) ||
        (entry.after !== null && typeof entry.after !== "string") ||
        ("encoding" in entry &&
          (entry.encoding !== "base64" ||
            [entry.before, entry.after].some(
              (value) =>
                typeof value === "string" &&
                Buffer.from(value, "base64").toString("base64") !== value,
            ))),
    )
  )
    throw new DocsError("DOCS_WRITE_CONFLICT", "The refactor journal does not match its review.")
  if (decoded.state !== "applied" && decoded.state !== "pending" && decoded.state !== "reverted")
    throw new DocsError("DOCS_WRITE_CONFLICT", "The refactor journal has an unknown state.")
  return decoded as RefactorJournal
}

export async function writeRefactor(
  rootDirectory: string,
  journal: Omit<RefactorJournal, "state">,
  revert = false,
  { resumePending = false, scope }: { resumePending?: boolean; scope?: WriteScope } = {},
) {
  const root = await realpath(rootDirectory)
  const directory = join(root, ".docs-sdk", "refactors")
  const log = join(directory, journal.review + ".json")
  await mkdir(directory, { recursive: true })
  const previous = await readFile(log, "utf8").catch(missing)
  let recovering = revert
  if (previous && !revert) {
    const saved = await readRefactorJournal(root, journal.review)
    recovering =
      resumePending &&
      saved?.state === "pending" &&
      saved.snapshot === journal.snapshot &&
      (saved.operation === undefined || saved.operation === journal.operation) &&
      canonicalJson(saved.files) === canonicalJson(journal.files)
    if (saved?.state !== "reverted" && !recovering)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "Inspect or revert the previous attempt before retrying.",
      )
  }
  if (revert && !previous)
    throw new DocsError("DOCS_WRITE_CONFLICT", "This refactor has no review journal.")
  const edits = revert
    ? journal.files
        .slice()
        .reverse()
        .map((edit) => ({ ...edit, before: edit.after, after: edit.before }))
    : [...journal.files].sort((a, b) => Number(a.after === null) - Number(b.after === null))
  for (const edit of edits) {
    const current = await currentRefactorBytes(root, edit.file, scope, edit.encoding)
    if (current !== edit.before && (!recovering || current !== edit.after))
      throw new DocsError("DOCS_WRITE_CONFLICT", "Source bytes changed since review.", {
        source: edit.file,
      })
  }
  const pending = JSON.stringify({ ...journal, state: "pending" })
  if (previous)
    await replaceSource(
      log,
      ".docs-sdk/refactors/" + journal.review + ".json",
      digest(previous),
      pending,
    )
  else await writeFile(log, pending, { flag: "wx", mode: 0o600 })
  const applied: RefactorFile[] = []
  try {
    for (const edit of edits) {
      if (edit.before === edit.after) continue
      // The journal may already have committed this file before an interruption.
      if (
        recovering &&
        (await currentRefactorBytes(root, edit.file, scope, edit.encoding)) === edit.after
      )
        continue
      await write(root, edit, scope)
      applied.push(edit)
    }
    await replaceSource(
      log,
      ".docs-sdk/refactors/" + journal.review + ".json",
      digest(pending),
      JSON.stringify({ ...journal, state: revert ? "reverted" : "applied" }),
    )
  } catch (error) {
    try {
      for (const edit of applied.reverse())
        await write(root, { ...edit, before: edit.after, after: edit.before }, scope)
      if (previous)
        await replaceSource(
          log,
          ".docs-sdk/refactors/" + journal.review + ".json",
          digest(pending),
          previous,
        )
      else await unlink(log)
    } catch {
      throw new DocsError(
        "DOCS_REFACTOR_RECOVERY",
        "An outside edit prevented automatic rollback. The reviewed bytes remain in the refactor journal.",
        { source: ".docs-sdk/refactors/" + journal.review + ".json" },
      )
    }
    throw error
  }
}

/** Record the exact file transition after the caller validates its review under the source lock. */
export async function commitReviewedSource(
  root: string,
  file: string,
  beforeRevision: string | null,
  candidate: string,
  expectedSnapshot?: string,
  operation: ReplayedSourceOperation | "source.edit" = "source.edit",
) {
  if (expectedSnapshot !== undefined) await captureExpected(root, expectedSnapshot)
  const snapshot = expectedSnapshot ?? beforeRevision ?? digest("")
  const before = await currentRefactorBytes(root, file, "authoring", "base64")
  const currentRevision = before === null ? null : digest(Buffer.from(before, "base64"))
  if (currentRevision !== beforeRevision)
    throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed immediately before write.", {
      source: file,
    })
  const after = Buffer.from(candidate).toString("base64")
  const review = sourceReviewId(file, beforeRevision, digest(candidate), snapshot)
  await writeRefactor(
    root,
    { review, snapshot, files: [{ file, before, after, encoding: "base64" }], operation },
    false,
    { scope: "authoring", resumePending: true },
  )
}

/** Recover a completed single-file write by its original review without reopening project code. */
export async function readAppliedSourceReview(
  root: string,
  review: string,
  operation: ReplayedSourceOperation,
) {
  const journal = await readRefactorJournal(root, review)
  if (
    !journal ||
    journal.state === "reverted" ||
    journal.operation !== operation ||
    journal.files.length !== 1
  )
    return
  const { file, before, after, encoding } = journal.files[0]!
  if (!file.startsWith("content/") || after === null) return
  const candidate = Buffer.from(after, encoding)
  const sourceRevision = before === null ? null : digest(Buffer.from(before, encoding))
  const candidateRevision = digest(candidate)
  if (
    sourceReviewId(file, sourceRevision, candidateRevision, journal.snapshot) !== review ||
    (await currentRefactorBytes(root, file, "authoring", encoding)) !== after
  )
    return
  return {
    file,
    source: candidate.toString("utf8"),
    review,
    snapshot: journal.snapshot,
    sourceRevision,
    candidateRevision,
  }
}
