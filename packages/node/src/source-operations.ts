import { sourceAccess, type SourceAccess } from "./source-access.js"
import { randomUUID } from "node:crypto"
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { DocsError, isSourceAssetPath, type Provenance } from "@docs-sdk-dev/core"
import { syncHttpSource, mountHttpSource } from "./http-source.js"
import {
  openGitSource,
  pinGitSource,
  restoreGitSource,
  withFetchedGitSource,
  type GitSourceLock,
} from "./git-source.js"

/** docs.sources.json before validation; each reader checks the fields it uses and `sourceAccess` checks the grant. */
type SourcesFile = {
  schemaVersion?: unknown
  sources?: Record<
    string,
    { kind?: unknown; repository?: unknown; ref?: unknown; directory?: unknown } | null
  >
  access?: SourceAccess
} | null

async function readLock(path: string) {
  return readFile(path, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null
    throw error
  })
}

const remoteRepository = (repository: string) =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(repository) ? new URL(repository) : undefined
const sourceName = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
export async function updateGitSource(
  root: string,
  name: string,
  action: "sync" | "restore",
  signal?: AbortSignal,
): Promise<{
  source: string
  lock: string
  commit?: string
  revision?: string
  files: number
  ownership: string
}> {
  const config = join(root, "docs.sources.json")
  const original = await readFile(config, "utf8")
  const settings = JSON.parse(original) as SourcesFile
  if (
    !sourceName.test(name) ||
    settings?.schemaVersion !== 1 ||
    !settings.sources ||
    !Object.hasOwn(settings.sources, name)
  )
    throw new DocsError("DOCS_GIT_SOURCE", "Expected a source registered in docs.sources.json.", {
      source: name,
    })
  const access = sourceAccess(settings)
  if (access.timeoutMs)
    signal = AbortSignal.any([AbortSignal.timeout(access.timeoutMs), ...(signal ? [signal] : [])])
  if (!access.allowed(name))
    throw new DocsError(
      "DOCS_SOURCE_PERMISSION",
      "Source is outside the granted synchronization scope.",
      { source: name },
    )
  const checkActive = () => {
    if (signal?.aborted)
      throw new DocsError("DOCS_SOURCE_CANCELLED", "Source synchronization was cancelled.", {
        source: name,
      })
  }
  checkActive()
  const spec = settings.sources[name]
  const state = join(root, ".docs-sdk")
  await mkdir(state, { recursive: true })
  const writer = join(state, name + ".git-source.lock")
  const lock = await open(writer, "wx").catch((error) => {
    if (error.code === "EEXIST")
      throw new DocsError("DOCS_WRITE_CONFLICT", "Another writer is updating this Git source.", {
        source: name,
      })
    throw error
  })
  try {
    if (spec?.kind === "http-json")
      return await syncHttpSource(
        root,
        name,
        spec as Parameters<typeof syncHttpSource>[2],
        action,
        async () => {
          checkActive()
          if ((await readFile(config, "utf8")) !== original)
            throw new DocsError(
              "DOCS_WRITE_CONFLICT",
              "HTTP source declaration changed during synchronization.",
              { source: name },
            )
        },
        signal,
      )
    if (
      !spec ||
      typeof spec.repository !== "string" ||
      !spec.repository ||
      typeof spec.ref !== "string" ||
      !spec.ref ||
      (spec.directory !== undefined && typeof spec.directory !== "string")
    )
      throw new DocsError(
        "DOCS_GIT_SOURCE",
        "Expected a repository path, ref and optional directory.",
        { source: name },
      )
    const git = { repository: spec.repository, ref: spec.ref, directory: spec.directory }
    const remote = remoteRepository(git.repository)
    const file = name + ".git-lock.json"
    const path = join(root, file)
    const previous = await readLock(path)
    if (action === "restore" && !previous)
      throw new DocsError(
        "DOCS_GIT_SOURCE",
        "Missing tracked source lock. Sync this source first.",
        { source: file },
      )
    const tracked =
      action === "restore" ? (JSON.parse(previous!) as GitSourceLock | null) : undefined
    if (
      action === "restore" &&
      (!tracked ||
        tracked.source !== name ||
        tracked.directory !== (git.directory ?? "") ||
        tracked.remote !== remote?.href)
    )
      throw new DocsError(
        "DOCS_GIT_SOURCE",
        "Lock source, remote or directory differs from its declaration.",
        { source: file },
      )
    if (tracked) openGitSource(join(state, "git"), tracked)
    async function restore(repo: string) {
      const pin =
        tracked ?? (await pinGitSource(repo, name, remote ? "FETCH_HEAD" : git.ref, git.directory))
      if (remote) pin.remote = remote.href
      await restoreGitSource(repo, join(state, "git"), pin)
      return pin
    }
    const pin = remote
      ? await withFetchedGitSource(remote, git.ref, tracked?.commit, state, restore, signal)
      : await restore(resolve(root, git.repository))
    const bytes = JSON.stringify(pin, null, 2) + "\n"
    checkActive()
    if ((await readFile(config, "utf8")) !== original)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "Git source configuration changed during restoration.",
        { source: name },
      )
    if ((await readLock(path)) !== previous)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "Tracked Git source lock changed during restoration.",
        { source: file },
      )
    if (action === "sync" && bytes !== previous) {
      const candidate = join(state, randomUUID())
      try {
        await writeFile(candidate, bytes, { flag: "wx" })
        await rename(candidate, path)
      } finally {
        await rm(candidate, { force: true })
      }
    }
    return {
      source: name,
      lock: file,
      commit: pin.commit,
      files: Object.keys(pin.files).length,
      ownership: "upstream",
    }
  } finally {
    try {
      await lock.close()
    } finally {
      await rm(writer)
    }
  }
}

/** Mount verified upstream pages and provider inputs into the project snapshot. The cache and upstream working tree stay read-only. */
export async function mountGitSources(
  root: string,
  files: Map<
    string,
    { text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }
  >,
  publicAssets: Map<string, Uint8Array>,
  authorized?: SourceAccess,
) {
  const configuration = files.get("docs.sources.json")
  if (!configuration) return
  const settings = JSON.parse(configuration.text) as SourcesFile
  if (
    settings?.schemaVersion !== 1 ||
    !settings.sources ||
    typeof settings.sources !== "object" ||
    Array.isArray(settings.sources)
  )
    throw new DocsError("DOCS_GIT_SOURCE", "Expected a version 1 sources object.", {
      source: "docs.sources.json",
    })
  const access = sourceAccess(settings, authorized)
  for (const [name, spec] of Object.entries(settings.sources) as [
    string,
    {
      repository: string
      providerInputs?: boolean | string[]
      mount?: {
        scope: string
        dimensions?: Record<string, string>
        assets?: string[]
      }
      directory?: string
    },
  ][]) {
    if (!access.allowed(name)) continue
    if (spec && "kind" in spec && spec.kind === "http-json") {
      if (!sourceName.test(name))
        throw new DocsError("DOCS_HTTP_SOURCE", "Invalid HTTP source name.", { source: name })
      const target = "sources/" + name + "/snapshot.json"
      if (files.has(target))
        throw new DocsError(
          "DOCS_HTTP_SOURCE",
          "HTTP mount would replace an existing project input.",
          { source: target },
        )
      const http = spec as unknown as Parameters<typeof mountHttpSource>[2]
      files.set(
        target,
        await mountHttpSource(root, name, http, files.get(name + ".http-lock.json")?.text),
      )
      continue
    }
    const inputs = spec?.providerInputs
    const selected = Array.isArray(inputs) ? inputs : []
    if (
      (inputs !== undefined && typeof inputs !== "boolean" && !Array.isArray(inputs)) ||
      selected.some((path) => typeof path !== "string" || !path) ||
      new Set(selected).size !== selected.length
    )
      throw new DocsError(
        "DOCS_GIT_SOURCE",
        "Expected providerInputs to be a boolean or a list of unique locked file paths.",
        { source: name },
      )
    if (!spec?.mount && inputs !== true && !selected.length) continue
    const { scope, dimensions = {}, assets = [] } = spec.mount ?? {}
    if (
      !sourceName.test(name) ||
      (spec.mount &&
        (typeof scope !== "string" || !scope.split("/").every((part) => sourceName.test(part)))) ||
      !dimensions ||
      typeof dimensions !== "object" ||
      Array.isArray(dimensions) ||
      Object.entries(dimensions).some(
        ([key, value]) =>
          !sourceName.test(key) ||
          typeof value !== "string" ||
          !/^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/.test(value),
      )
    )
      throw new DocsError("DOCS_GIT_SOURCE", "Invalid source name, mount scope or dimension.", {
        source: name,
      })
    if (
      !Array.isArray(assets) ||
      assets.some((path) => !isSourceAssetPath(path)) ||
      new Set(assets).size !== assets.length
    )
      throw new DocsError("DOCS_GIT_SOURCE", "Expected unique locked paths in mount.assets.", {
        source: name,
      })
    const file = name + ".git-lock.json"
    const tracked = files.get(file)
    if (!tracked)
      throw new DocsError("DOCS_GIT_SOURCE", "Sync the mounted source before building.", {
        source: file,
      })
    const lock = JSON.parse(tracked.text) as GitSourceLock
    const mount = openGitSource(join(root, ".docs-sdk/git"), lock)
    if (
      lock.source !== name ||
      lock.directory !== (spec.directory ?? "") ||
      lock.remote !== remoteRepository(spec.repository)?.href
    )
      throw new DocsError("DOCS_GIT_SOURCE", "The source mount differs from its lock.", {
        source: file,
      })
    const providerPaths = new Set(selected)
    for (const path of providerPaths)
      if (!Object.hasOwn(lock.files, path))
        throw new DocsError(
          "DOCS_GIT_SOURCE",
          "Selected Provider input is absent in the pinned source.",
          { source: path },
        )
    for (const path of [...assets].sort()) {
      const target = `public/source-assets/${name}/${path}`
      if (files.has(target))
        throw new DocsError(
          "DOCS_GIT_SOURCE",
          "Mounted asset would replace another project input.",
          { source: target },
        )
      const bytes = await mount.readBytes(path)
      publicAssets.set(target, bytes)
      files.set(target, {
        get text() {
          return bytes.toString("utf8")
        },
        bytes: () => new Uint8Array(bytes),
        revision: lock.files[path]!.sha256,
        git: mount.provenance(path).git,
      })
    }
    const prefix = [
      "content/pages",
      scope,
      ...Object.keys(dimensions)
        .sort()
        .map((key) => "@" + key + "=" + dimensions[key]),
    ].join("/")
    for (const path of Object.keys(lock.files).sort()) {
      const providerInput = inputs === true || providerPaths.has(path)
      const metadata = /(?:^|\/)(?:_?meta\.json|meta\.ts)$/.test(path)
      const page = spec.mount && (/\.mdx?$/.test(path) || metadata)
      if (!providerInput && !page) continue
      const git = mount.provenance(path).git
      if (providerInput) {
        const target = `content/sources/${name}/${path}`
        if (files.has(target))
          throw new DocsError(
            "DOCS_GIT_SOURCE",
            "Mounted input would replace another project input.",
            { source: target },
          )
        const bytes = await mount.readBytes(path)
        files.set(target, {
          get text() {
            return bytes.toString("utf8")
          },
          bytes: () => new Uint8Array(bytes),
          revision: lock.files[path]!.sha256,
          git,
        })
      }
      if (page) {
        const target = prefix + "/" + path
        if (metadata) {
          const folder = target.slice(0, target.lastIndexOf("/") + 1)
          if (
            ["_meta.json", "meta.json", "meta.ts"].some((name) => {
              const local = files.get(folder + name)
              return local && !local.git
            })
          )
            continue
        }
        if (files.has(target))
          throw new DocsError(
            "DOCS_GIT_SOURCE",
            "Mounted page would replace another project input.",
            { source: target },
          )
        files.set(target, { ...(await mount.read(path)), git })
      }
    }
  }
}
