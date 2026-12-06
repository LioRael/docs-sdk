import { randomUUID } from "node:crypto"
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { DocsError } from "@docs-sdk-dev/core"
import { isPublicationPath } from "@docs-sdk-dev/reader"
import { publicationAssetBytes } from "@docs-sdk-dev/node/internal/publication"
import type { Snapshot } from "@docs-sdk-dev/node/internal/project"
import { projectDeclarations } from "@docs-sdk-dev/node/internal/project"
import { ignoredInput } from "@docs-sdk-dev/node/internal/project-inputs"
import {
  compileWebPublication,
  createWebPublicationCache,
  verifyNativeWebInputs,
} from "@docs-sdk-dev/node/internal/web-build"
import { resourceAssetHeaders } from "@docs-sdk-dev/node/internal/web-serving"
import {
  islandRuntimeFile,
  islandRuntimeSource,
  isIslandFramework,
} from "@docs-sdk-dev/node/internal/web-build"
import { webModules } from "@docs-sdk-dev/node/internal/web-build"
import type { HotUpdateOptions, Plugin, ResolvedConfig, ViteDevServer } from "vite"

export interface DocsPluginOptions {
  /** Documentation project path relative to the Vite root, or an absolute path. */
  root?: string
  /** Generate authoring types under the project's .docs-sdk directory when enabled. */
  typegen?: boolean
  /** Public mount path when the host uses a different Vite base for internal builds. */
  base?: string
  /** Request-only publication under the Docs project's .docs-sdk directory. */
  privateOutput?: string
}

const adapterId = "virtual:docs/internal/island-adapter"
const runtimeId = "virtual:docs/internal/island/"
const ids = ["virtual:docs/publication", "virtual:docs/manifest", "virtual:docs/modules"] as const
type ModuleId = (typeof ids)[number]

function code(value: unknown) {
  return `export default JSON.parse(${JSON.stringify(JSON.stringify(value))})`
}

function decodeAssetPath(path: string) {
  try {
    const decoded = path.split("/").map(decodeURIComponent)
    if (decoded.some((part) => part.includes("/"))) return
    const file = decoded.join("/")
    if (isPublicationPath(file)) return file
  } catch {
    return undefined
  }
}

function localModule(root: string, path: string) {
  if (!isPublicationPath(path))
    throw new DocsError("DOCS_COMPONENT_INVALID", "Expected a project-relative module.", {
      source: path,
    })
  return resolve(root, path).split(sep).join("/")
}

function moduleRegistry(root: string, documents: Parameters<typeof webModules>[0]) {
  const { components, examples, exampleSources, nativeViews } = webModules(documents)
  const key = JSON.stringify
  const list = (paths: readonly string[], suffix = "") =>
    [...new Set(paths)]
      .sort()
      .map((path) => `[${key(path)}]: () => import(${key(localModule(root, path) + suffix)})`)
      .join(",\n")
  const entries = Object.entries(components)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([name, { module, packageModule, export: symbol, framework }]) =>
        `[${key(name)}]: { load: () => import(${key(packageModule ? module : localModule(root, module))}).then(module => module[${key(symbol ?? "default")}]), framework: ${key(framework ?? "solid")} }`,
    )
  return [
    ...(entries.length ? [`import { createComponentIslandLoader } from ${key(adapterId)}`] : []),
    `export const components = {${entries.join(",\n")}}`,
    `export const islands = {${Object.entries(components)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([name, { framework }]) =>
          `[${key(name)}]: createComponentIslandLoader(${key(name)}, components[${key(name)}].load, () => import(${key(runtimeId + (framework ?? "solid"))}))`,
      )
      .join(",\n")}}`,
    `export const examples = {${list(examples)}}`,
    `export const exampleSources = {${list(exampleSources, "?raw")}}`,
    `export const nativeViews = {${list(nativeViews)}}`,
  ].join("\n")
}

async function writeDeclarations(root: string, declarations: string) {
  const path = resolve(root, ".docs-sdk/vite-project.d.ts")
  if (
    (await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
    })) === declarations
  )
    return
  const pending = path + "." + randomUUID()
  await mkdir(dirname(path), { recursive: true })
  try {
    await writeFile(pending, declarations, { flag: "wx" })
    await rename(pending, path)
  } finally {
    await rm(pending, { force: true })
  }
}

/** Compile documentation inside Vite's existing build and dev lifecycle. */
export function docsPlugin(options: DocsPluginOptions = {}): Plugin {
  const cache = createWebPublicationCache()
  let config: ResolvedConfig
  let root: string
  let base: string
  let pending: ReturnType<typeof compile> | undefined
  let previous: Awaited<ReturnType<typeof compile>> | undefined
  let refresh = Promise.resolve<readonly ModuleId[]>([])
  // Vite shares one read callback across all environments for a file event.
  const updates = new WeakMap<HotUpdateOptions["read"], Promise<readonly ModuleId[]>>()

  async function compile() {
    let snapshot: Snapshot | undefined
    const emitted = new Map<string, Uint8Array>()
    let declarations: string | undefined
    const { nativeInputs, protectedNativeModules, ...publication } = await compileWebPublication(
      root,
      undefined,
      cache,
      (inputs) => {
        snapshot = inputs.snapshot
        for (const [path, bytes] of publicationAssetBytes(inputs.definition, snapshot)) {
          const file = path.slice(1)
          if (!file.startsWith("protected-assets/") && !inputs.privateAssets?.includes(path))
            emitted.set(file, bytes)
        }
        if (options.typegen) declarations = projectDeclarations(inputs)
      },
      options.privateOutput,
    )
    if (!snapshot) throw new Error("The Docs publication did not provide its captured inputs.")
    await verifyNativeWebInputs(root, { ...publication, nativeInputs, protectedNativeModules })
    for (const [path, asset] of Object.entries(publication.resources ?? {}))
      emitted.set(path, Buffer.from(asset.base64, "base64"))
    const publicDirectory =
      config.publicDir &&
      (await realpath(config.publicDir).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error
      }))
    if (publication.manifest.basePath && publication.manifest.basePath !== base.replace(/\/$/, ""))
      throw new DocsError(
        "DOCS_SITE_INVALID",
        "The Docs publication URL and Vite base must use the same path.",
      )
    if (base !== "/") publication.manifest.basePath = base.replace(/\/$/, "")
    for (const path of emitted.keys()) {
      if (!isPublicationPath(path) || path === "index.html" || /\.html$/i.test(path))
        throw new DocsError("DOCS_SITE_INVALID", "A Docs asset cannot own a host HTML route.", {
          source: path,
        })
      if (!publicDirectory) continue
      const hostFile = resolve(publicDirectory, path)
      const sourceFile = resolve(root, "public", path)
      if (hostFile === sourceFile && snapshot.publicAssets.has("public/" + path)) {
        // Vite already copies and serves the host's public/ directory.
        emitted.delete(path)
        continue
      }
      if (
        await stat(hostFile).then(
          () => true,
          (error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error
            return false
          },
        )
      )
        throw new DocsError(
          "DOCS_SITE_INVALID",
          "A Docs asset conflicts with the host public directory.",
          { source: path },
        )
    }
    if (declarations !== undefined) await writeDeclarations(root, declarations)
    return {
      publication,
      modules: moduleRegistry(root, publication.documents),
      emitted,
      dependencies: [...snapshot.files].flatMap(([path, file]) =>
        file.git ? [] : [resolve(root, path)],
      ),
    }
  }

  function prepared() {
    return (pending ??= compile()
      .then((next) => {
        previous = next
        return next
      })
      .catch((error) => {
        pending = undefined
        throw error
      }))
  }

  function configureServer(server: ViteDevServer) {
    server.watcher.add(root)
    if (!options.base && config.base === "./") return
    server.middlewares.use((request, response, next) => {
      if (!previous || !["GET", "HEAD"].includes(request.method ?? "")) return next()
      // A host such as Astro may strip its public base before running Vite middleware.
      const path = (options.base && request.originalUrl) || request.url || "/"
      const url = new URL(path, "http://docs.local")
      if (!url.pathname.startsWith(base)) return next()
      const encoded = url.pathname.slice(base.length)
      const file = decodeAssetPath(encoded)
      if (!file) return next()
      const bytes = previous.emitted.get(file)
      if (!bytes) return next()
      response.writeHead(200, { ...resourceAssetHeaders(file), "cache-control": "no-store" })
      response.end(request.method === "HEAD" ? undefined : bytes)
    })
  }

  function invalidate(server: ViteDevServer, names: readonly ModuleId[], timestamp: number) {
    for (const environment of Object.values(server.environments)) {
      const { moduleGraph } = environment
      const modules = names.flatMap((name) => {
        const module = moduleGraph.getModuleById("\0" + name)
        return module ? [module] : []
      })
      for (const module of modules) moduleGraph.invalidateModule(module, undefined, timestamp, true)
      // The edited content may have no module URL in the server runner's evaluated graph.
      if (modules.length && environment.config.consumer === "server")
        environment.hot.send({ type: "full-reload", path: "*" })
    }
  }

  function publicationUpdate({ server, read, timestamp }: HotUpdateOptions) {
    let update = updates.get(read)
    if (update) return update
    update = refresh
      .catch(() => [])
      .then(async () => {
        await pending?.catch(() => undefined)
        const old = previous
        pending = undefined
        try {
          const next = await prepared()
          const changed = old?.modules === next.modules ? ids.slice(0, 2) : ids
          invalidate(server, changed, timestamp)
          return changed
        } catch (error) {
          if (error instanceof DocsError && error.code.startsWith("DOCS_ACCESS_")) {
            previous = undefined
            invalidate(server, ids, timestamp)
          }
          throw error
        }
      })
    refresh = update
    updates.set(read, update)
    return update
  }

  return {
    name: "docs-sdk",
    async configResolved(value) {
      config = value
      base = new URL(options.base ?? value.base, "http://docs.local").pathname.replace(/\/?$/, "/")
      root = await realpath(resolve(config.root, options.root ?? "."))
      if (options.privateOutput) {
        const destination = resolve(root, options.privateOutput)
        for (const directory of [config.publicDir, resolve(config.root, config.build.outDir)]) {
          if (!directory) continue
          const actual = await realpath(directory).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error
            return directory
          })
          const child = relative(actual, destination)
          if (child !== ".." && !child.startsWith(".." + sep) && !isAbsolute(child))
            throw new DocsError(
              "DOCS_ACCESS_DELIVERY",
              "Keep the private publication outside the host output and public directories.",
            )
        }
      }
    },
    config(value) {
      if (!options.privateOutput) return
      const path = resolve(value.root ?? process.cwd(), options.root ?? ".", options.privateOutput)
        .split(sep)
        .join("/")
        .replace(/[\[\]{}()*?!+]/g, "\\$&")
      return {
        server: {
          fs: {
            deny: [
              ...(value.server?.fs?.deny ?? [".env", ".env.*", "*.{crt,pem}", "**/.git/**"]),
              path,
              path + ".*",
            ],
          },
        },
      }
    },
    configureServer,
    async hotUpdate(update) {
      const absolute = resolve(update.file)
      const local = relative(root, absolute)
      const out = resolve(config.root, config.build.outDir)
      if (
        isAbsolute(local) ||
        local === ".." ||
        local.startsWith(".." + sep) ||
        local.split(sep).some(ignoredInput) ||
        absolute === out ||
        absolute.startsWith(out + sep)
      )
        return
      const changed = new Set(update.modules)
      for (const id of await publicationUpdate(update)) {
        const module = this.environment.moduleGraph.getModuleById("\0" + id)
        if (module) changed.add(module)
      }
      return [...changed]
    },
    async buildStart() {
      const build = await prepared()
      for (const path of build.dependencies) this.addWatchFile(path)
    },
    watchChange() {
      if (config.command === "build") pending = undefined
    },
    resolveId(source, importer) {
      if (source === adapterId)
        return this.resolve("@docs-sdk-dev/web/island-adapter", fileURLToPath(import.meta.url))
      if (source.startsWith(runtimeId) && isIslandFramework(source.slice(runtimeId.length)))
        return "\0" + source
      if ((ids as readonly string[]).includes(source)) return "\0" + source
      if (!importer || config.command !== "serve" || !source.startsWith("@ui-sdk/solid/")) return
      const fromCache = relative(config.cacheDir, importer)
      if (isAbsolute(fromCache) || fromCache === ".." || fromCache.startsWith(".." + sep)) return
      // The Solid optimizer keeps UI SDK imports external. Its output has lost the original
      // importer, so resolve these peer imports from the installed Solid SDK.
      const require = createRequire(resolve(config.root, "package.json"))
      let owner: string
      try {
        owner = require.resolve("@docs-sdk-dev/solid")
      } catch (error) {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "MODULE_NOT_FOUND"
        )
          return
        throw error
      }
      return this.resolve(source, owner, { skipSelf: true })
    },
    async load(id) {
      if (id.startsWith("\0" + runtimeId)) {
        const framework = id.slice(runtimeId.length + 1)
        if (!isIslandFramework(framework)) return
        this.addWatchFile(fileURLToPath(islandRuntimeFile(framework)))
        return islandRuntimeSource(framework)
      }
      if (!id.startsWith("\0") || !(ids as readonly string[]).includes(id.slice(1))) return
      const { publication, modules } = await prepared()
      switch (id.slice(1) as ModuleId) {
        case "virtual:docs/publication":
          return code(publication)
        case "virtual:docs/manifest":
          return code(publication.manifest)
        case "virtual:docs/modules":
          return modules
      }
    },
    async generateBundle(_options, bundle) {
      if (this.environment.config.consumer === "server") return
      for (const [fileName, source] of (await prepared()).emitted) {
        if (Object.hasOwn(bundle, fileName))
          this.error("A Docs asset conflicts with host output " + fileName)
        this.emitFile({ type: "asset", fileName, source })
      }
    },
  }
}
