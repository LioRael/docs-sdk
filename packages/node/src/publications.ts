import { createHash, randomUUID } from "node:crypto"
import {
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  readlink,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { hostname } from "node:os"
import { join } from "node:path"
import { canonicalJson, DocsError, type Manifest } from "@docs-sdk-dev/core"
import { verifyArtifacts } from "./artifacts.js"

export interface PublicationRecord {
  schemaVersion: 1
  revision: string
  buildRevision: string
  inventoryRevision: string
  files: Record<string, string>
}
const hash = /^[0-9a-f]{64}$/
const records = (root: string) => join(root, ".docs-sdk/publications")
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT"

export async function publicationRecord(
  root: string,
  revision: string,
): Promise<PublicationRecord | undefined> {
  if (!hash.test(revision)) return undefined
  const raw = await readFile(join(records(root), revision + ".json"), "utf8").catch((error) => {
    if (!missing(error)) throw error
  })
  if (raw === undefined) return undefined
  const record = JSON.parse(raw)
  if (
    record?.schemaVersion !== 1 ||
    record.buildRevision !== revision ||
    !hash.test(record.inventoryRevision) ||
    !hash.test(record.revision) ||
    !record.files ||
    typeof record.files !== "object" ||
    Array.isArray(record.files)
  )
    throw new DocsError("DOCS_PUBLICATION_INVALID", "Invalid local publication record.", {
      source: revision,
    })
  return record
}

async function active(root: string) {
  const link = await readlink(join(root, "dist/site")).catch((error) => {
    if (!missing(error)) throw error
  })
  if (link === undefined) return null
  const revision = /^revisions\/([0-9a-f]{64})$/.exec(link)?.[1]
  if (!revision)
    throw new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "Expected a local revision pointer at dist/site.",
    )
  return revision
}

/** A receipt for the revision selected by the current publication pointer. */
export async function activePublicationRecord(root: string) {
  const revision = await active(root)
  return revision ? publicationRecord(root, revision) : undefined
}

/** Earlier manifests pinned the ordered capture entries. JSON object keys lose the positions of numeric root filenames. */
function legacyInputDigest(files: Record<string, string>) {
  const entries = Object.entries(files)
  const numeric = entries
    .filter(([path]) => /^\d+$/.test(path))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const ordered: [string, string][] = []
  let next = 0
  for (const entry of entries) {
    if (/^\d+$/.test(entry[0])) continue
    // Capture walks sorted directory entries first, then appends mounted pages under content/pages.
    while (next < numeric.length && numeric[next]![0] < entry[0]) ordered.push(numeric[next++]!)
    ordered.push(entry)
  }
  return createHash("sha256")
    .update(JSON.stringify(ordered.concat(numeric.slice(next))))
    .digest("hex")
}

/** Verify private source attribution against the digest recorded by that version of the publisher. */
export function verifyPublicationInputs(
  record: Pick<PublicationRecord, "revision" | "files">,
  snapshot: Manifest["snapshot"],
) {
  const invalid = () =>
    new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "Local source records differ from the published snapshot.",
    )
  if (
    !snapshot ||
    snapshot.revision !== record.revision ||
    !record.files ||
    typeof record.files !== "object" ||
    Array.isArray(record.files)
  )
    throw invalid()
  const valid =
    snapshot.sourceMapRevision === undefined
      ? legacyInputDigest(record.files) === snapshot.revision
      : createHash("sha256").update(canonicalJson(record.files)).digest("hex") ===
        snapshot.sourceMapRevision
  if (!valid) throw invalid()
}

const publicationLock = (root: string) => join(root, ".docs-sdk/publication.lock")

async function publicationWriter(
  root: string,
): Promise<{ host: string; pid: number } | null | undefined> {
  const text = await readFile(publicationLock(root), "utf8").catch((error) => {
    if (!missing(error)) throw error
  })
  if (text === undefined) return undefined
  // Older locks were empty. An interrupted write can also leave incomplete owner information.
  try {
    const owner = JSON.parse(text)
    if (
      typeof owner?.host === "string" &&
      owner.host &&
      Number.isSafeInteger(owner.pid) &&
      owner.pid > 0
    )
      return { host: owner.host, pid: owner.pid }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
  return null
}

export async function publicationHistory(
  root: string,
  {
    offset,
    limit,
    expectedHistoryRevision,
  }: {
    offset?: number
    limit?: number
    expectedHistoryRevision?: string
  } = {},
) {
  const current = await active(root)
  const names = await readdir(records(root)).catch((error) => {
    if (!missing(error)) throw error
    return []
  })
  const revisions = names
    .filter((name) => /^[0-9a-f]{64}\.json$/.test(name))
    .map((name) => name.slice(0, -5))
    .sort()
  const writer = await publicationWriter(root)
  const status = { active: current, ...(writer !== undefined && { writer }) }
  if (offset === undefined && limit === undefined && expectedHistoryRevision === undefined)
    return { ...status, revisions }
  // The writer is a live observation and need not stay unchanged while a reader pages through history.
  const historyRevision = createHash("sha256")
    .update(JSON.stringify([current, revisions]))
    .digest("hex")
  const start = offset ?? 0
  if (
    (start > 0 || expectedHistoryRevision !== undefined) &&
    expectedHistoryRevision !== historyRevision
  )
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Read the current publication history before continuing the listing.",
    )
  const end = start + (limit ?? 50)
  return {
    ...status,
    revisions: revisions.slice(start, end),
    historyRevision,
    total: revisions.length,
    ...(end < revisions.length && { nextOffset: end }),
  }
}

export async function withPublicationLock<T>(root: string, run: () => Promise<T>) {
  await mkdir(records(root), { recursive: true })
  const path = publicationLock(root)
  const handle = await open(path, "wx").catch((error) => {
    if (error.code === "EEXIST")
      throw new DocsError("DOCS_WRITE_CONFLICT", "Another writer holds the publication lock.")
    throw error
  })
  try {
    await handle.writeFile(JSON.stringify({ host: hostname(), pid: process.pid }) + "\n")
    return await run()
  } finally {
    await handle.close()
    await rm(path, { force: true })
  }
}

async function writeRecord(path: string, contents: string) {
  const existing = await lstat(path).catch((error) => {
    if (!missing(error)) throw error
  })
  if (existing?.isFile()) {
    const bytes = await readFile(path)
    if (bytes.equals(Buffer.from(contents))) return
  }
  const temporary = path + "-" + randomUUID()
  try {
    await writeFile(temporary, contents, { flag: "wx" })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

/** Called under the publication lock. The revision-specific baseline exists before the pointer becomes visible. */
export async function activatePublication(root: string, record: PublicationRecord) {
  const text = JSON.stringify(record) + "\n"
  await writeRecord(join(records(root), record.buildRevision + ".json"), text)
  const pointer = join(root, "dist/site")
  const target = "revisions/" + record.buildRevision
  const current = await readlink(pointer).catch((error) => {
    if (!missing(error) && error.code !== "EINVAL") throw error
  })
  if (current !== target) {
    const next = join(root, "dist", ".site-" + randomUUID())
    try {
      await symlink(target, next, "dir")
      await rename(next, pointer)
    } finally {
      await rm(next, { force: true })
    }
  }
  await writeRecord(join(root, ".docs-sdk/snapshot.json"), text)
}

export async function verifyLocalPublication(directory: string, expectedInventory: string) {
  if (!(await lstat(directory)).isDirectory())
    throw new DocsError("DOCS_PUBLICATION_INVALID", "Expected a regular revision directory.")
  return verifyArtifacts(directory, expectedInventory)
}

export async function rollbackPublication(
  root: string,
  input: { revision: string; expectedCurrent: string },
) {
  return withPublicationLock(root, async () => {
    const current = await active(root)
    if (current !== input.expectedCurrent && current !== input.revision)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The active publication changed. Read the publication history before retrying.",
      )
    const record = await publicationRecord(root, input.revision)
    if (!record)
      throw new DocsError(
        "DOCS_PUBLICATION_MISSING",
        "No local publication record for the requested revision.",
      )
    const checked = await verifyLocalPublication(
      join(root, "dist/revisions", record.buildRevision),
      record.inventoryRevision,
    )
    if (checked.inventory.buildRevision !== record.buildRevision)
      throw new DocsError(
        "DOCS_PUBLICATION_INVALID",
        "The verified inventory names another revision.",
      )
    verifyPublicationInputs(record, checked.snapshot)
    const alreadyCurrent = current === input.revision
    if (alreadyCurrent) {
      // A writer may have switched the pointer and exited before updating the compatibility copy.
      await writeRecord(join(root, ".docs-sdk/snapshot.json"), JSON.stringify(record) + "\n")
    } else {
      await activatePublication(root, record)
    }
    return {
      buildRevision: record.buildRevision,
      inventoryRevision: record.inventoryRevision,
      alreadyCurrent,
    }
  })
}
