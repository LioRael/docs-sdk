import {
  link,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rename,
  rm,
  rmdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { hostname } from "node:os"
import { DocsError } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"

const errno = (error: unknown) => (error as NodeJS.ErrnoException).code

function conflict(lockPath: string, owner?: { host: string; pid: number }) {
  const holder = owner ? ` (PID ${owner.pid} on ${owner.host})` : ""
  return new DocsError(
    "DOCS_WRITE_CONFLICT",
    "Another writer holds the project source lock" + holder + ".",
    { source: lockPath },
  )
}

async function releaseSourceLock(lockPath: string, ownerFile: string) {
  try {
    await unlink(resolve(lockPath, ownerFile))
  } catch (error) {
    if (errno(error) === "ENOENT") return
    throw error
  }
  try {
    await rmdir(lockPath)
  } catch (error) {
    if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(errno(error) ?? "")) throw error
  }
}

async function recoverOrReport(lockPath: string, host: string) {
  let entries: string[]
  try {
    if (!(await lstat(lockPath)).isDirectory()) throw conflict(lockPath)
    entries = await readdir(lockPath)
  } catch (error) {
    if (errno(error) === "ENOENT") return
    throw error
  }
  // An empty directory can be replaced atomically by the waiting owner's prepared directory.
  if (!entries.length) return
  const file = entries[0]!
  if (entries.length !== 1 || !/^owner-[0-9a-f-]{36}\.json$/.test(file)) throw conflict(lockPath)
  const path = resolve(lockPath, file)
  let owner: { host?: unknown; pid?: unknown; token?: unknown }
  try {
    if (!(await lstat(path)).isFile()) throw conflict(lockPath)
    owner = JSON.parse(await readFile(path, "utf8")) as typeof owner
    if (!owner || typeof owner !== "object") throw conflict(lockPath)
  } catch (error) {
    if (errno(error) === "ENOENT") return
    if (error instanceof SyntaxError) throw conflict(lockPath)
    throw error
  }
  const { pid, host: ownerHost, token } = owner
  if (
    typeof pid !== "number" ||
    !Number.isSafeInteger(pid) ||
    pid <= 0 ||
    pid > 0x7fffffff ||
    typeof ownerHost !== "string" ||
    typeof token !== "string" ||
    file !== `owner-${token}.json`
  )
    throw conflict(lockPath)
  if (ownerHost !== host) throw conflict(lockPath, { host: ownerHost, pid })
  try {
    process.kill(pid, 0)
  } catch (error) {
    if (errno(error) === "ESRCH") {
      // Remove only the abandoned owner's unique file. A racing writer's directory is nonempty
      // and has a different owner file, so neither operation can remove its lock.
      await releaseSourceLock(lockPath, file)
      return
    }
    if (errno(error) !== "EPERM") throw error
  }
  throw conflict(lockPath, { host, pid })
}

export async function withSourceLock<T>(root: string, run: () => Promise<T>) {
  const state = resolve(root, ".docs-sdk")
  await mkdir(state, { recursive: true })
  const lockPath = resolve(state, "template.lock")
  const staged = await mkdtemp(resolve(state, ".source-lock-"))
  const pid = process.pid
  const host = hostname()
  const token = randomUUID()
  const ownerFile = `owner-${token}.json`
  try {
    await writeFile(resolve(staged, ownerFile), JSON.stringify({ host, pid, token }), {
      flag: "wx",
    })
    for (let retries = 0; ; retries++) {
      try {
        await rename(staged, lockPath)
        break
      } catch (error) {
        if (!["EEXIST", "ENOTEMPTY", "ENOTDIR"].includes(errno(error) ?? "")) throw error
        if (retries === 2) throw conflict(lockPath)
        await recoverOrReport(lockPath, host)
      }
    }
  } finally {
    await rm(staged, { recursive: true, force: true })
  }
  try {
    return await run()
  } finally {
    await releaseSourceLock(lockPath, ownerFile)
  }
}

export async function replaceSource(
  path: string,
  file: string,
  beforeRevision: string,
  candidate: string | Uint8Array,
) {
  const temporary = resolve(dirname(path), ".template-" + randomUUID())
  try {
    const fileHandle = await open(temporary, "wx", (await stat(path)).mode & 0o777)
    try {
      await fileHandle.writeFile(candidate)
      await fileHandle.sync()
    } finally {
      await fileHandle.close()
    }
    if (digest(await readFile(path)) !== beforeRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed immediately before write.", {
        source: file,
      })
    await rename(temporary, path)
  } catch (error) {
    if (error instanceof DocsError) throw error
    throw new DocsError(
      "DOCS_WRITE_FAILED",
      `Unable to confirm the source write: ${String(error)}`,
      { source: file },
    )
  } finally {
    await rm(temporary, { force: true })
  }
}

/** Publish complete bytes without replacing a file that appeared since preview. */
export async function createSource(path: string, source: string | Uint8Array) {
  const temporary = resolve(dirname(path), ".template-" + randomUUID())
  try {
    await writeFile(temporary, source, { flag: "wx" })
    await link(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}
