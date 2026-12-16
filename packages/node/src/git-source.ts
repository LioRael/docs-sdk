import { execFile } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { DocsError } from "@docs-sdk-dev/core"

const execute = promisify(execFile)
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/
const sha = /^[a-f0-9]{64}$/
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes)
const relativeName = (path: string) =>
  path.split("/").every((part) => part && part !== "." && part !== "..") &&
  !/[\\:\x00-\x1f]/.test(path)
const invalid = (message: string, source: string) =>
  new DocsError("DOCS_GIT_SOURCE", message, { source })

export interface GitSourceLock {
  schemaVersion: 1
  source: string
  commit: string
  remote?: string
  directory: string
  files: Record<string, { blob: string; sha256: string }>
}
function git(repository: string, args: string[]) {
  return execute("git", ["--no-replace-objects", "-C", repository, ...args], {
    encoding: "buffer",
    maxBuffer: 64 * 1024 * 1024,
  })
}
/** Fetch one ref or locked commit into a temporary bare repository. No upstream files are checked out. */
export async function withFetchedGitSource<T>(
  url: URL,
  ref: string,
  commit: string | undefined,
  state: string,
  read: (repo: string) => Promise<T>,
  signal?: AbortSignal,
) {
  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw invalid(
      "Use an HTTPS repository URL without credentials, query or fragment, or loopback HTTP.",
      "repository",
    )
  if (!ref || ref.startsWith("-") || /[\s:*?\[\]\\]/.test(ref))
    throw invalid("Expected a single Git ref or commit.", "ref")
  const repo = await mkdtemp(join(state, "git-fetch-"))
  try {
    await git(repo, ["init", "--bare", "--quiet"])
    // Detached maintenance could still be writing when this single-use repository is removed.
    const fetch = (revision: string, shallow: boolean) =>
      execute(
        "git",
        [
          "-C",
          repo,
          "-c",
          "http.followRedirects=false",
          "fetch",
          "--quiet",
          "--no-auto-gc",
          "--no-tags",
          ...(shallow ? ["--depth=1"] : []),
          "--",
          url.href,
          revision,
        ],
        {
          env: {
            ...process.env,
            GIT_TERMINAL_PROMPT: "0",
            GIT_ALLOW_PROTOCOL: url.protocol.slice(0, -1),
          },
          timeout: 120_000,
          signal,
        },
      )
    try {
      await fetch(commit ?? ref, true)
    } catch (error) {
      if (signal?.aborted)
        throw new DocsError("DOCS_SOURCE_CANCELLED", "Git source synchronization was cancelled.")
      // Some servers advertise only branch tips. Fetch that branch's history, then read the lock's commit.
      if (
        !commit ||
        !/unadvertised object|not our ref|couldn.t find remote ref/i.test(String(error))
      )
        throw error
      await fetch(ref, false)
    }
    return await read(repo)
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 4 })
  }
}
async function tree(repository: string, commit: string, directory: string) {
  const object = directory ? commit + ":" + directory : commit
  const { stdout } = await git(repository, ["ls-tree", "-rz", object])
  return decode(stdout)
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const match = /^(100644|100755) blob ([a-f0-9]+)\t(.+)$/.exec(line)
      if (!match || !oid.test(match[2]!) || !relativeName(match[3]!))
        throw invalid("A Git mount must contain regular files with portable paths.", directory)
      return { path: match[3]!, blob: match[2]! }
    })
}

/** Resolve a trusted local clone's ref once. The lock is portable between clones and contains no local paths. */
export async function pinGitSource(
  repository: string,
  source: string,
  ref: string,
  directory = "",
): Promise<GitSourceLock> {
  if (!source.trim() || !ref || (directory && !relativeName(directory)))
    throw invalid("Expected a source name, ref and relative directory.", source)
  const commit = decode(
    (await git(repository, ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"]))
      .stdout,
  ).trim()
  if (!oid.test(commit)) throw invalid("Git did not resolve the ref to a commit.", source)
  const files = Object.create(null) as GitSourceLock["files"]
  for (const { path, blob } of await tree(repository, commit, directory))
    files[path] = {
      blob,
      sha256: digest((await git(repository, ["cat-file", "blob", blob])).stdout),
    }
  return { schemaVersion: 1, source, commit, directory, files }
}

function checkLock(lock: GitSourceLock) {
  if (
    lock?.schemaVersion !== 1 ||
    typeof lock.source !== "string" ||
    !lock.source.trim() ||
    !oid.test(lock.commit) ||
    typeof lock.directory !== "string" ||
    (lock.directory && !relativeName(lock.directory)) ||
    !lock.files ||
    typeof lock.files !== "object" ||
    Array.isArray(lock.files) ||
    Object.entries(lock.files).some(
      ([path, file]) =>
        !relativeName(path) || !file || !oid.test(file.blob) || !sha.test(file.sha256),
    )
  )
    throw invalid("Invalid Git source lock.", lock?.source)
}

/** Restore the exact commit into a content-addressed cache without changing the upstream checkout or the lock. */
export async function restoreGitSource(repository: string, cache: string, lock: GitSourceLock) {
  checkLock(lock)
  const entries = await tree(repository, lock.commit, lock.directory)
  if (
    entries.length !== Object.keys(lock.files).length ||
    entries.some(
      ({ path, blob }) => !Object.hasOwn(lock.files, path) || lock.files[path]!.blob !== blob,
    )
  )
    throw invalid("Locked files differ from the pinned Git tree.", lock.source)
  await mkdir(cache, { recursive: true })
  for (const { path, blob } of entries) {
    const expected = lock.files[path]!.sha256
    const bytes = (await git(repository, ["cat-file", "blob", blob])).stdout
    if (digest(bytes) !== expected) throw invalid("Git bytes differ from the locked SHA-256.", path)
    const target = join(cache, expected)
    const existing = await lstat(target).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (existing?.isFile()) {
      const cached = await readFile(target).catch((error) => {
        if (error.code !== "ENOENT") throw error
      })
      if (cached?.equals(bytes)) continue
    }
    const temporary = join(cache, randomUUID())
    try {
      await writeFile(temporary, bytes, { flag: "wx" })
      await rename(temporary, target)
    } finally {
      await rm(temporary, { force: true })
    }
  }
}

/** Open a restored mount offline. Every returned source is read-only and verified against the caller's lock. */
export function openGitSource(cache: string, lock: GitSourceLock) {
  checkLock(lock)
  const pinned = structuredClone(lock)
  async function readBytes(path: string) {
    if (!Object.hasOwn(pinned.files, path))
      throw invalid("File is absent in the pinned source.", path)
    const file = pinned.files[path]!
    const bytes = await readFile(join(cache, file.sha256))
    if (digest(bytes) !== file.sha256)
      throw invalid("Cached bytes differ from the locked SHA-256.", path)
    return bytes
  }
  return {
    readBytes,
    async read(path: string) {
      const bytes = await readBytes(path)
      return {
        text: decode(bytes),
        revision: pinned.files[path]!.sha256,
        bytes: () => new Uint8Array(bytes),
      }
    },
    provenance(path: string) {
      if (!Object.hasOwn(pinned.files, path))
        throw invalid("File is absent in the pinned source.", path)
      return {
        source: [pinned.source, pinned.directory, path].filter(Boolean).join("/"),
        revision: pinned.files[path]!.sha256,
        git: {
          source: pinned.source,
          commit: pinned.commit,
          path: [pinned.directory, path].filter(Boolean).join("/"),
          ownership: "upstream" as const,
        },
      }
    },
  }
}

/** Read immutable first-parent history. Shallow clones cannot establish that the requested history is complete. */
export async function readGitHistory(repository: string, commit: string, limit = 20) {
  if (!oid.test(commit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
    throw invalid(
      "Expected a full commit object ID and a history limit from 1 to 1000.",
      "changelog",
    )
  if (
    decode((await git(repository, ["rev-parse", "--is-shallow-repository"])).stdout).trim() ===
    "true"
  )
    throw invalid("A pinned changelog requires a complete local clone.", "changelog")
  const output = decode(
    (
      await git(repository, [
        "log",
        "--no-notes",
        "--no-show-signature",
        "--encoding=UTF-8",
        "--first-parent",
        "--max-count=" + limit,
        "-z",
        "--format=%H%x00%cI%x00%s%x00%b",
        commit,
        "--",
      ])
    ).stdout,
  )
  const fields = output.split("\0")
  fields.pop()
  const records: { commit: string; date: string; title: string; body: string }[] = []
  for (let i = 0; i < fields.length; i += 4) {
    const hash = fields[i]!,
      date = fields[i + 1]!,
      title = fields[i + 2]!,
      body = fields[i + 3]
    if (!oid.test(hash) || !Number.isFinite(Date.parse(date)) || body === undefined)
      throw invalid("Invalid Git history record.", commit)
    records.push({ commit: hash, date, title: title || hash, body: body.trimEnd() })
  }
  if (records[0]?.commit !== commit)
    throw invalid("The changelog pin must identify the commit object itself.", commit)
  return records
}
