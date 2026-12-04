import { localeDimension } from "@docs-sdk-dev/reader"
import { bindPageViews } from "./source-views.js"
import {
  createDimensionRegistry,
  dimensionDeclarationsFor,
  type DimensionDeclaration,
  validPersistenceId,
} from "@docs-sdk-dev/reader"
import { sourceAccess, type SourceAccess } from "./source-access.js"
import { createSourceCache, type SourceCacheTransaction } from "./source-cache.js"
import { folderInput } from "./folder-metadata.js"
import {
  markdownDependencies,
  contextualMarkdown,
  groupExamples,
  hasValueToken,
  variantId,
  type DefinedExample,
} from "@docs-sdk-dev/core"
import { declarationHost } from "./declaration-host.js"
import { loadThemeLabels } from "./theme-labels.js"
import { loadRegistryTemplate } from "./template-registry.js"
import * as nodeModule from "node:module"
import {
  discoverConfig,
  loadConfig,
  resolveOutlineSetting,
  type ProjectDefinition,
  type DiscoveredEntry,
} from "./load-config.js"
export { registerCollection, type ProjectFactory } from "./load-config.js"
import {
  lockfiles,
  ignoredInput,
  inputConfig,
  registryActivationHeader,
  reservedInputs,
  snapshotSelection,
} from "./snapshot-inputs.js"
import { entryOverlays, generatedCompiler } from "./entry-overlays.js"
import { packageIncludes } from "./package-includes.js"
import { mountGitSources } from "./source-operations.js"
import { AsyncLocalStorage } from "node:async_hooks"
import { randomUUID } from "node:crypto"
import { mkdir, symlink, writeFile, readFile, readdir, realpath, lstat } from "node:fs/promises"
import { MessageChannel, type MessagePort } from "node:worker_threads"
import {
  setModuleInputs,
  forgetModuleInputs,
  readModuleInput,
  checkModuleResolution,
} from "../config-inputs.mjs"
import { createCommonJsScope } from "./project-commonjs.js"
import { dirname, resolve, relative, isAbsolute, sep, posix } from "node:path"
import { selectFactValue } from "@docs-sdk-dev/reader/composition"
import {
  type ResolveMdxFact,
  documentMarkdown,
  sectionMarkdown,
  sectionEntityId,
  documentEntityId,
  type ResolveDocumentInclude,
  canonicalJson,
  documentDimensions,
  buildSemanticIndex,
  validateFrontmatter,
  componentRegistry,
  semanticComponents,
  cloneCompiledDocument,
  createGenerationCache,
  prepareProviders,
  createExtractionSession,
  runProviders,
  brokenLinks,
  defaultEditionRedirects,
  scopeRootRedirects,
  resolveRedirects,
  createCompiler,
  discoverPages,
  applyFolderDefaults,
  type BrokenLink,
  type DiscoveredPage,
  DocsError,
  editionPolicy,
  editionRoute,
  checkEditionRoutes,
  routeStyle,
  urlPolicy,
  validateConfig,
  type PageInput,
  type EditionPolicy,
  type Document,
} from "@docs-sdk-dev/core"
import { resolveContext, documentKey, createSemanticReader } from "@docs-sdk-dev/reader"
import { fileURLToPath, pathToFileURL } from "node:url"
import { register, type NamespacedUnregister } from "tsx/esm/api"
import { validateAccessRules } from "@docs-sdk-dev/core/access"
import {
  discoverProjectResources,
  filePattern,
  projectResourceFile,
} from "@docs-sdk-dev/core/resources"
import { authorModule, inspectPageModules, pageModuleData } from "./page-modules.js"
import type {
  AuthoredPageData,
  PageDiscoveryInput,
  ProviderCacheStore,
  Provenance,
  ReadSource,
  Redirect,
} from "@docs-sdk-dev/core"

import { digest } from "./digest.js"
export { digest } from "./digest.js"

function snapshotDigest(inputs: readonly (readonly string[])[], environmentRevision?: string) {
  return digest(JSON.stringify(environmentRevision ? [inputs, environmentRevision] : inputs))
}

const snapshotBatchSize = 16

export async function capture(root: string, authorized?: SourceAccess) {
  const files = new Map<
    string,
    { text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }
  >()
  const publicAssets = new Map<string, Uint8Array>()
  const registryBindings = new Map<string, string>()
  const selection = await snapshotSelection(root)
  const names = selection?.environment
  const values: Record<string, string | null> = Object.create(null)
  for (const name of names ?? []) values[name] = process.env[name] ?? null
  const environment = names && {
    values: Object.freeze(values),
    revision: digest(canonicalJson(values)),
  }
  const pending: string[] = []
  async function readBatch() {
    const paths = pending.splice(0)
    const batch = await Promise.all(
      paths.map((path) =>
        path === inputConfig && selection ? selection.bytes : readFile(resolve(root, path)),
      ),
    )
    // Populate in traversal order regardless of when each read finishes. The order enters the revision hash.
    for (const [index, path] of paths.entries()) {
      const bytes = batch[index]!
      const revision = digest(bytes)
      if (path.startsWith("public/")) publicAssets.set(path, bytes)
      if (
        (path.startsWith("content/.docs-sdk-registry/") && path.endsWith(".package.json")) ||
        (path.startsWith("content/") &&
          projectResourceFile(path)?.kind === "extension" &&
          bytes.toString("utf8", 0, registryActivationHeader.length) === registryActivationHeader)
      )
        registryBindings.set(path, bytes.toString("utf8"))
      let text: string | undefined
      files.set(path, {
        get text() {
          return (text ??= bytes.toString("utf8"))
        },
        revision,
        bytes: () => new Uint8Array(bytes),
      })
    }
  }
  async function walk(directory: string) {
    const entries = await readdir(resolve(root, directory), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (ignoredInput(entry.name)) continue
      const path = directory ? `${directory}/${entry.name}` : entry.name
      if (selection && !selection.includes(path)) continue
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) {
        pending.push(path)
        if (pending.length === snapshotBatchSize) await readBatch()
      } else
        throw new DocsError("DOCS_PLAN_INCOMPLETE", "Unsupported project file type.", {
          source: path,
        })
    }
  }
  await walk("")
  if (pending.length) await readBatch()
  if (registryBindings.size)
    await (await import("./registry-source.js")).checkPackageBindings(root, registryBindings)
  await mountGitSources(root, files, publicAssets, authorized)
  const inputs = [...files].map(([path, file]) => [path, file.revision])
  const revision = snapshotDigest(inputs, environment?.revision)
  return { files, publicAssets, revision, ...(environment && { environment }) }
}

export function replaceSnapshotInput(snapshot: Snapshot, path: string, text: string): Snapshot {
  const bytes = Buffer.from(text)
  const files = new Map(snapshot.files)
  files.set(path, { text, revision: digest(bytes), bytes: () => new Uint8Array(bytes) })
  const publicAssets = new Map(snapshot.publicAssets)
  if (publicAssets.has(path)) publicAssets.set(path, bytes)
  return {
    ...snapshot,
    files,
    publicAssets,
    revision: snapshotDigest(
      [...files].map(([path, file]) => [path, file.revision]),
      snapshot.environment?.revision,
    ),
  }
}

/** Give filesystem-based module loaders the exact bytes from this snapshot. */
export async function materializeSnapshot(
  directory: string,
  snapshot: Snapshot,
  installedAt?: string,
) {
  const directories = new Map<string, Promise<unknown>>([[directory, Promise.resolve()]])
  const pending: Promise<void>[] = []
  async function writeBatch() {
    // Before propagating a failure, wait for all staged writes so the caller can safely remove the stage.
    const failed = (await Promise.allSettled(pending.splice(0))).find(
      (result) => result.status === "rejected",
    )
    if (failed) throw failed.reason
  }
  async function writeInput(path: string, file: SnapshotFile) {
    const target = resolve(directory, path)
    if (!target.startsWith(directory + sep))
      throw new DocsError("DOCS_SNAPSHOT_INPUT", "Expected a project-relative snapshot path.", {
        source: path,
      })
    const folder = dirname(target)
    let ready = directories.get(folder)
    if (!ready) directories.set(folder, (ready = mkdir(folder, { recursive: true })))
    await ready
    await writeFile(target, file.bytes?.() ?? file.text)
  }
  for (const [path, file] of snapshot.files) {
    pending.push(writeInput(path, file))
    if (pending.length === snapshotBatchSize) await writeBatch()
  }
  if (pending.length) await writeBatch()
  if (installedAt) {
    // A nested project module can resolve a different installed dependency than the root config.
    for (const folder of directories.keys()) {
      if (folder === directory) continue
      const parent = dirname(folder)
      if (!directories.has(parent)) directories.set(parent, Promise.resolve())
      const modules = resolve(installedAt, relative(directory, folder), "node_modules")
      const installed = await realpath(modules).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error
      })
      if (installed) await symlink(installed, resolve(folder, "node_modules"), "junction")
    }
  }
}

export async function captureExpected(root: string, expectedSnapshot?: string) {
  const snapshot = await capture(root)
  if (expectedSnapshot !== undefined && snapshot.revision !== expectedSnapshot)
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Project inputs differ from the reviewed snapshot. Validate the current inputs before continuing.",
      { field: "input.expectedSnapshot" },
    )
  return snapshot
}

export function snapshotSourceMap(snapshot: Snapshot) {
  return Object.fromEntries([...snapshot.files].map(([path, file]) => [path, file.revision]))
}

export async function projectPath(
  root: string,
  file: string,
  extension: ".json" | ".md" | ".mdx" = ".json",
) {
  const path = resolve(root, file)
  const local = relative(root, path)
  if (
    isAbsolute(file) ||
    local !== file ||
    file.startsWith(`..${sep}`) ||
    !file.endsWith(extension) ||
    (await realpath(path)) !== resolve(await realpath(root), local) ||
    !(await lstat(path)).isFile()
  ) {
    throw new DocsError(
      "DOCS_WRITE_CONFLICT",
      `Expected a registered project ${extension === ".json" ? "JSON" : extension === ".mdx" ? "MDX" : "Markdown"} file.`,
      { source: file },
    )
  }
  return path
}

export function toolchainState(inputs: ReadonlyMap<string, { revision: string }>) {
  const entries = lockfiles.flatMap((path) => {
    const file = inputs.get(path)
    return file ? [[path, file.revision] as const] : []
  })
  return {
    lockfiles: Object.fromEntries(entries),
    toolchain: entries.length > 1 ? digest(JSON.stringify(entries)) : entries[0]?.[1],
  }
}

export type Snapshot = Awaited<ReturnType<typeof capture>>
type SnapshotFile = NonNullable<ReturnType<Snapshot["files"]["get"]>>

/** The scoped content root. The flat content convention uses the same discovery and navigation pipeline. */
export const pagesDirectory = "content/pages"
const sourceInputs = new WeakMap<Snapshot, PageDiscoveryInput[]>()
const nativeViewInputs = new WeakMap<Snapshot, ReadonlyMap<string, readonly Provenance[]>>()
const contentDeclarations =
  /^(?:collections|components|connections|contexts|contracts|extensions|providers|sources|templates|views|resources|assets|evals|profiles)\//
function localPageInputs(
  snapshot: Snapshot,
  config?: ProjectDefinition["pageDiscovery"],
): PageDiscoveryInput[] {
  const includes = config?.include?.map(filePattern)
  const excludes = config?.exclude?.map(filePattern)
  return [...snapshot.files].flatMap(([source, file]) => {
    const standard = source.startsWith(pagesDirectory + "/")
    const direct =
      source.startsWith("content/") &&
      !standard &&
      !contentDeclarations.test(source.slice("content/".length))
    if (includes?.length ? !includes.some((pattern) => pattern.test(source)) : !standard && !direct)
      return []
    if (excludes?.some((pattern) => pattern.test(source))) return []
    const original = source.slice(
      standard ? pagesDirectory.length + 1 : direct ? "content/".length : 0,
    )
    if (
      original
        .split("/")
        .slice(0, -1)
        .some(
          (part) =>
            /^[._]/.test(part) || ["fixtures", "test-results", "playwright-report"].includes(part),
        ) ||
      (/^[._]/.test(posix.basename(original)) && !/(?:^|\/)_meta\.(?:json|ts)$/.test(original))
    )
      return []
    if (
      projectResourceFile(source) ||
      source === "content/project.ts" ||
      source === "content/documentation.module.ts" ||
      !/\.(?:mdx?|json|tsx?)$/.test(source)
    )
      return []
    let local = config?.map ? config.map({ file: source, path: original }) : original
    if (local === undefined) return []
    if (
      !local ||
      local.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\\\x00-\x1f]/.test(local)
    )
      throw new DocsError("DOCS_PAGE_INVALID", "A discovery mapping needs a relative page path.", {
        source,
      })
    if (/(?<!\.doc)\.json$/.test(local) && !/(?:^|\/)_?meta\.json$/.test(local)) {
      let value
      try {
        value = JSON.parse(file.text)
      } catch {
        return []
      }
      if (!["document", "template", "overlay"].includes(value?.kind)) return []
      local = local.replace(/\.json$/, ".doc.json")
    }
    const path = pagesDirectory + "/" + local
    return [
      {
        ...folderInput(path, file, source),
        flat:
          !standard ||
          original
            .split("/")
            .slice(0, -1)
            .every((part) => part.startsWith("@")),
      },
    ]
  })
}
export const snapshotFiles = (snapshot: Snapshot) =>
  sourceInputs.get(snapshot) ?? localPageInputs(snapshot)

/** Navigation edits inspect file declarations without running either project configuration or author modules. */
export async function navigationFiles(snapshot: Snapshot) {
  const inputs = localPageInputs(snapshot)
  const modules = await inspectPageModules(
    snapshot.files,
    localAuthorCandidates(snapshot, inputs),
    false,
  )
  return inputs.flatMap((input) => {
    const module = modules.get(input.source!)
    return module
      ? [{ ...input, authored: { fields: module.staticFields, line: module.line } }]
      : /\.tsx?$/.test(input.path)
        ? []
        : [input]
  })
}

function localAuthorCandidates(snapshot: Snapshot, inputs: readonly PageDiscoveryInput[]) {
  return inputs.flatMap(({ source, path }) =>
    source && !snapshot.files.get(source)?.git && authorModule(source) && authorModule(path)
      ? [source]
      : [],
  )
}

/** Folder titles from `_meta.json` files, by scope. */
const plainDirectoryProjects = new WeakSet<ProjectDefinition>()
const plainDirectorySnapshots = new WeakSet<Snapshot>()
function discoveredProjectPages(
  snapshot: Snapshot,
  candidate?: { file: string; text: string },
  allowDirectory = false,
  config?: ProjectDefinition["pageDiscovery"],
  {
    explicitFiles,
    metadataOnly,
  }: { explicitFiles?: ReadonlySet<string>; metadataOnly?: boolean } = {},
) {
  const standard = snapshotFiles(snapshot).filter(
    ({ source }) => !source || !explicitFiles?.has(source),
  )
  let files: PageDiscoveryInput[] = standard
  if (
    allowDirectory &&
    !standard.length &&
    !snapshot.files.has("docs.config.ts") &&
    !snapshot.files.has("content/project.ts") &&
    !snapshot.files.has("package.json")
  ) {
    // A plain documentation directory has no project manifest. Its original paths remain the link/provenance identities.
    files = [...snapshot.files].flatMap(([source, file]) => {
      if (
        source.split("/").some((part) => part.startsWith(".")) ||
        /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/i.test(source)
      )
        return []
      if (!/\.mdx?$/i.test(source) && !/(?:^|\/)_?meta\.(?:json|ts)$/.test(source)) return []
      const parts = source.split("/")
      const filename = parts.pop()!
      const normalized = (name: string) =>
        name
          .toLowerCase()
          .replace(/[^a-z0-9.-]+/g, "-")
          .replace(/^-+|-+$/g, "")
      const name = /^readme\.mdx?$/i.test(filename)
        ? "index.md"
        : /^_?meta\.(?:json|ts)$/.test(filename)
          ? filename
          : normalized(filename)
      const path = [pagesDirectory, "guide", ...parts.map(normalized), name].join("/")
      return [{ ...folderInput(path, file, source), navName: filename.replace(/\.mdx?$/i, "") }]
    })
  }
  if (candidate && !files.some((input) => input.source === candidate.file)) {
    const candidateInput = localPageInputs(
      {
        ...snapshot,
        files: new Map([
          [candidate.file, { text: candidate.text, revision: digest(candidate.text) }],
        ]),
      },
      config,
    )
    files = [...files, ...candidateInput]
  }
  return discoverPages(
    files
      .filter(({ path }) => !metadataOnly || /(?:^|\/)(?:_?meta\.json|_meta\.ts)$/.test(path))
      .map((file) =>
        candidate && candidate.file === (file.source ?? file.path)
          ? { ...file, text: candidate.text }
          : file,
      ),
    pagesDirectory,
    { generated: true },
  )
}
export const pageTitles = (snapshot: Snapshot) =>
  discoveredProjectPages(snapshot, undefined, plainDirectorySnapshots.has(snapshot), undefined, {
    metadataOnly: true,
  }).titles
/** Site-wide configuration evaluated by the project, including the visible folder labels and effective redirects. */
export function presentationRevision(
  site: ProjectDefinition["site"],
  redirects: readonly Redirect[],
  dimensions: ProjectDefinition["dimensions"],
  editions: ProjectDefinition["editions"],
  folderTitles: ReturnType<typeof pageTitles>,
  urls?: ProjectDefinition["urls"],
  dimensionDeclarations?: readonly DimensionDeclaration[],
) {
  return digest(
    canonicalJson({
      site,
      redirects,
      dimensions,
      editions,
      folderTitles,
      ...(dimensionDeclarations?.length && { dimensionDeclarations }),
      ...(urls !== undefined && { urls }),
    }),
  )
}

/** Site directories the build writes; a values-style edition URL may not start with one. */
export const generatedDirectories = ["assets/", "content/", "semantic/", "search/"]

/** The route style of a project, from its `dimensions`, `urls` and `editions` settings. */
export function projectRouteStyle(
  definition: Pick<ProjectDefinition, "dimensions" | "urls" | "editions">,
  source?: string,
) {
  const policy = editionPolicy(definition.editions)
  return routeStyle(
    projectDimensions(definition.dimensions, source),
    urlPolicy(definition.urls, policy, source),
    policy,
  )
}

/** Check the `dimensions` export: distinct lowercase names. */
export function projectDimensions(dimensions: unknown, source?: string) {
  if (dimensions === undefined) return undefined
  if (
    !Array.isArray(dimensions) ||
    dimensions.some(
      (name) => typeof name !== "string" || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name),
    ) ||
    new Set(dimensions).size !== dimensions.length
  )
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      'dimensions lists distinct dimension names, such as ["version", "locale"].',
      { source, field: "dimensions" },
    )
  return dimensions as string[]
}
/** All routes the publisher redirects, including generated edition aliases and scope roots. */
export function projectRedirects(
  documents: readonly Document[],
  declared: readonly Redirect[] = [],
  editions?: EditionPolicy,
  dimensions?: readonly string[],
  urls?: unknown,
) {
  const from = declared.map((redirect) =>
    typeof redirect?.from === "string" && !redirect.from.endsWith("/")
      ? redirect.from + "/"
      : redirect?.from,
  )
  const policy = editionPolicy(editions)
  const urlSettings = urlPolicy(urls, policy)
  const style = routeStyle(projectDimensions(dimensions), urlSettings, policy)
  const aliases = defaultEditionRedirects(documents, policy, style, from, {
    pairs: urlSettings.redirectPairs,
  })
  const roots = scopeRootRedirects(
    documents,
    policy,
    [...from, ...aliases.map((redirect) => redirect.from)],
    style,
  )
  return resolveRedirects(
    [...declared, ...aliases, ...roots],
    documents.map((document) => document.route),
  )
}

/**
 * One module namespace per project revision. Within a namespace, files the project definition imports stay cached
 * under their URLs, so a long-running host (docs dev, docs mcp) would keep running an edited helper's old code.
 */
let configHookInstalled = false
function enableConfigModules() {
  if (configHookInstalled) return
  nodeModule.register(new URL("../config-format.mjs", import.meta.url))
  configHookInstalled = true
}

interface LoaderScope {
  imports: Set<string>
  use<T>(
    run: (loader: NamespacedUnregister) => T | Promise<T>,
    verify: () => Promise<void>,
  ): Promise<T>
  closeIfUnused(): Promise<void>
}

const loaders = new Map<string, LoaderScope>()
let inputHook: MessagePort | undefined
let syncInputHookInstalled = false

function hasTypeScriptPreload() {
  const imports = process.execArgv.flatMap((flag, index) =>
    flag === "--import"
      ? [process.execArgv[index + 1] ?? ""]
      : flag.startsWith("--import=")
        ? [flag.slice("--import=".length)]
        : [],
  )
  for (const match of (process.env.NODE_OPTIONS ?? "").matchAll(/(?:^|\s)--import(?:=|\s+)(\S+)/g))
    imports.push(match[1]!)
  return imports.some((file) => /\.(?:[cm]?ts|tsx)(?:[?#].*)?$/.test(file))
}

function synchronousTsxHooks() {
  const [major = 0, minor = 0, patch = 0] = process.versions.node.split(".").map(Number)
  // Match the CJS reload support required by the pinned tsx module hooks.
  if (major === 22) return minor > 22 || (minor === 22 && patch >= 3)
  if (major === 24) return minor > 11 || (minor === 11 && patch >= 1)
  return major >= 26 || (major === 25 && minor >= 1)
}

async function trackModuleInputs(
  namespace: string,
  root: string,
  files: ReadonlyMap<string, string>,
  pageModules?: ReadonlyMap<string, string>,
) {
  const inputs = {
    root,
    files,
    scoped: files.has(inputConfig),
    ignored: reservedInputs,
    pageModules,
  }
  const synchronousCommonJs = Number(process.versions.node.split(".")[0]) >= 26
  // A host's synchronous TS loader can short-circuit all asynchronous hooks.
  if (
    nodeModule.registerHooks &&
    (synchronousCommonJs || (pageModules && synchronousTsxHooks())) &&
    !hasTypeScriptPreload()
  ) {
    if (!syncInputHookInstalled) {
      nodeModule.registerHooks({
        resolve: (specifier, context, next) => {
          checkModuleResolution(specifier, context.parentURL)
          const result = next(specifier, context)
          if (result.url.startsWith("file:"))
            checkModuleResolution(specifier, context.parentURL, result.url)
          return result
        },
        load: (url, context, next) =>
          readModuleInput(url, context, synchronousCommonJs) ?? next(url, context),
      })
      syncInputHookInstalled = true
    }
    setModuleInputs(namespace, inputs)
    return
  }
  if (!inputHook) {
    const { port1, port2 } = new MessageChannel()
    // Register under tsx so the hook sees the source before TypeScript transformation.
    nodeModule.register(new URL("../config-inputs.mjs", import.meta.url), {
      data: port2,
      transferList: [port2],
    })
    port1.unref()
    inputHook = port1
  }
  const hook = inputHook
  const { port1, port2 } = new MessageChannel()
  await new Promise<void>((done) => {
    port1.once("message", () => {
      port1.close()
      done()
    })
    hook.postMessage({ namespace, inputs, ready: port2 }, [port2])
  })
}

function createLoaderScope(
  key: string,
  namespace: string,
  moduleRoot: string,
  files: ReadonlyMap<string, string>,
  pageModules?: ReadonlyMap<string, string>,
): LoaderScope {
  const imports = new Set<string>()
  const commonJs = [...files.keys()].some((path) => /\.c[jt]s$/.test(path))
    ? createCommonJsScope(moduleRoot, files, imports)
    : undefined
  let loader: Promise<NamespacedUnregister> | undefined
  let active = 0
  let rejected: { error: unknown } | undefined
  const check = () => {
    if (rejected) throw rejected.error
  }
  const scope: LoaderScope = {
    imports,
    async use(run, verify) {
      check()
      // A project definition can outlive the recent-loader cache. Its lazy imports still use the original namespace.
      const current = (loader ??= trackModuleInputs(namespace, moduleRoot, files, pageModules).then(
        () =>
          register({
            namespace,
            onImport(url: string) {
              if (!url.startsWith("file:")) return
              const local = relative(moduleRoot, fileURLToPath(url)).split(sep).join("/")
              if (
                !local.startsWith("../") &&
                !isAbsolute(local) &&
                !local.split("/").some(ignoredInput)
              )
                imports.add(local)
            },
          }),
      ))
      active++
      try {
        const loader = await current
        const load = async () => run(loader)
        const result = commonJs ? await commonJs(load, verify) : await load()
        if (!commonJs) await verify()
        check()
        return result
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          (error.code === "DOCS_PLAN_STALE" || error.code === "DOCS_SNAPSHOT_INPUT") &&
          "docsModuleSource" in error &&
          typeof error.docsModuleSource === "string"
        )
          error = new DocsError(error.code, error.message, { source: error.docsModuleSource })
        // Node can cache exports and import failures even after the original source bytes are restored.
        rejected ??= { error }
        if (loaders.get(key) === scope) loaders.delete(key)
        throw error
      } finally {
        active--
        await scope.closeIfUnused()
      }
    },
    async closeIfUnused() {
      if (active || loaders.get(key) === scope) return
      const idle = loader
      loader = undefined
      if (idle) {
        forgetModuleInputs(namespace)
        inputHook?.postMessage({ namespace })
        await idle.then(
          (current) => current.unregister(),
          () => undefined,
        )
      }
    },
  }
  return scope
}

const collectionHost = new WeakMap<
  ProjectDefinition,
  {
    root: string
    revision: string | undefined
    collectionRevision(orderFiles: ReadonlySet<string>): string | undefined
    verifyResult<T>(run: () => T | Promise<T>): Promise<T>
  }
>()

async function loaderFor(
  root: string,
  snapshot: Snapshot,
  namespace: string,
  pageModules?: ReadonlyMap<string, string>,
) {
  const key = digest(
    JSON.stringify([namespace, root, snapshot.revision, pageModules && [...pageModules.keys()]]),
  )
  const cached = loaders.get(key)
  if (cached) return cached
  const inputs = new Map([...snapshot.files].map(([path, file]) => [path, file.revision]))
  const scope = createLoaderScope(key, namespace + randomUUID(), root, inputs, pageModules)
  loaders.set(key, scope)
  for (const [revision, old] of [...loaders].slice(0, -4)) {
    loaders.delete(revision)
    await old.closeIfUnused()
  }
  return scope
}

async function verifyModuleInputs(scope: LoaderScope, root: string, snapshot: Snapshot) {
  for (const source of scope.imports) {
    const expected = snapshot.files.get(source)
    if (!expected && snapshot.files.has(inputConfig))
      throw new DocsError(
        "DOCS_SNAPSHOT_INPUT",
        "Declare this project module in docs.inputs.json.",
        { source },
      )
    const bytes =
      expected &&
      (await readFile(resolve(root, source)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT" && error.code !== "ENOTDIR" && error.code !== "EISDIR")
          throw error
      }))
    if (!bytes || !expected || digest(bytes) !== expected.revision)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "A project module changed after the snapshot was captured.",
        { source },
      )
  }
}

async function discoveredCodePages(
  snapshot: Snapshot,
  definition: ProjectDefinition,
  moduleDirectory: string,
) {
  const explicitFiles = new Set(definition.pages?.map(({ file }) => file))
  const inputs = localPageInputs(snapshot, definition.pageDiscovery).filter(
    ({ source }) => !source || !explicitFiles.has(source),
  )
  const paths = localAuthorCandidates(snapshot, inputs)
  const views = [
    ...(definition.pageViews?.map((page) => page.view?.module) ?? []),
    ...(definition.pages?.map((page) => page.nativeView?.module) ?? []),
  ].filter((path): path is string => typeof path === "string")
  const moduleRoot =
    paths.length || views.length ? await realpath(moduleDirectory) : moduleDirectory
  const receipts = new Map<string, readonly Provenance[]>()
  const modules = await inspectPageModules(snapshot.files, paths, true, {
    root: moduleRoot,
    modules: views,
    receipts,
  })
  if (receipts.size) nativeViewInputs.set(snapshot, receipts)
  if (!modules.size) {
    sourceInputs.set(
      snapshot,
      inputs.filter((input) => !/\.tsx?$/.test(input.path)),
    )
    return
  }
  if (JSON.parse(snapshot.files.get("package.json")?.text ?? "{}").type !== "module")
    enableConfigModules()
  const replacements = new Map([...modules].map(([path, module]) => [path, module.code]))
  const scope = await loaderFor(moduleRoot, snapshot, "docs-config-pages-", replacements)
  const authored = new Map<string, AuthoredPageData>()
  await scope.use(
    async (loader) => {
      for (const [path, module] of modules) {
        const file = snapshot.files.get(path)!
        let data = {}
        if (module.code) {
          try {
            data = await loader.import(
              pathToFileURL(resolve(moduleRoot, path)).href + "?docs-page-data=1",
              import.meta.url + "?docs-config-entry",
            )
          } catch (error) {
            if (error && typeof error === "object" && "docsModuleSource" in error) throw error
            throw new DocsError(
              "DOCS_PAGE_INVALID",
              error instanceof Error ? error.message : String(error),
              { source: path, line: module.range.start },
            )
          }
        }
        authored.set(path, pageModuleData(path, file, module, data))
      }
    },
    () => verifyModuleInputs(scope, moduleRoot, snapshot),
  )
  sourceInputs.set(
    snapshot,
    inputs.flatMap((input) => {
      const data = authored.get(input.source!)
      return data ? [{ ...input, authored: data }] : /\.tsx?$/.test(input.path) ? [] : [input]
    }),
  )
}

export interface SourceHostOptions {
  sourceAccess?: SourceAccess
  signal?: AbortSignal
}

export async function loadProject(
  root: string,
  snapshot: Snapshot,
  candidate?: { file: string; text: string },
  providerCache?: ProviderCacheStore,
  includeModule = false,
  {
    declarationsOnly = false,
    inspectSources = false,
    sourceCache,
    sourceAccess: authorized,
    signal,
    moduleDirectory = root,
  }: SourceHostOptions & {
    declarationsOnly?: boolean
    inspectSources?: boolean
    moduleDirectory?: string
    sourceCache?: SourceCacheTransaction
  } = {},
): Promise<ProjectDefinition> {
  const { entry, extensions, legacy } = discoverConfig(snapshot.files)
  const moduleFile =
    includeModule && snapshot.files.has("content/documentation.module.ts")
      ? "content/documentation.module.ts"
      : undefined
  if (!entry && !extensions.length && !moduleFile) {
    const definition = loadThemeLabels(snapshot.files, { collections: () => ({}) })
    plainDirectoryProjects.add(definition)
    plainDirectorySnapshots.add(snapshot)
    await discoveredCodePages(snapshot, definition, moduleDirectory)
    return definition
  }
  if (!legacy && JSON.parse(snapshot.files.get("package.json")?.text ?? "{}").type !== "module")
    enableConfigModules()
  const moduleRoot = await realpath(moduleDirectory)
  const currentScope = await loaderFor(moduleRoot, snapshot, legacy ? "docs-sdk-" : "docs-config-")
  function verifyResult<T>(run: (loader: NamespacedUnregister) => T | Promise<T>): Promise<T> {
    return currentScope.use(run, () => verifyModuleInputs(currentScope, moduleRoot, snapshot))
  }
  let definition = await verifyResult<ProjectDefinition>(async (loader) => {
    const importFile = async (path: string) =>
      path.endsWith(".template.json")
        ? { default: await loadRegistryTemplate(root, snapshot.files.get(path)!.text, path) }
        : loader.import(
            pathToFileURL(resolve(moduleRoot, path)).href,
            legacy ? import.meta.url : import.meta.url + "?docs-config-entry",
          )
    const module = entry ? await importFile(entry) : {}
    if (!legacy) {
      const definition = await loadConfig(
        entry ? module.default : {},
        entry,
        extensions,
        importFile,
        snapshot.environment?.values ?? {},
        declarationHost(root),
        (options) =>
          discoverProjectResources(
            [...snapshot.files].flatMap(([file, value]) => (value.git ? [] : [file])),
            options,
          ),
        async () =>
          JSON.parse(
            await readFile(
              new URL("../package.json", import.meta.resolve("@docs-sdk-dev/core")),
              "utf8",
            ),
          ).version,
      )
      if (!definition.site?.persistenceId) {
        const { name } = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}")
        if (validPersistenceId(name)) definition.site = { ...definition.site, persistenceId: name }
      }
      if (moduleFile && !definition.module)
        definition.module = (await importFile(moduleFile)).default
      if (definition.ogTemplates?.length || definition.ogRenderers?.length) {
        const resources = [...(definition.ogTemplates ?? []), ...(definition.ogRenderers ?? [])]
        const receipts = new Map<string, readonly Provenance[]>()
        await inspectPageModules(snapshot.files, [], true, {
          root: moduleRoot,
          modules: resources.flatMap(({ source }) => (source ? [source] : [])),
          receipts,
        })
        const { toolchain } = toolchainState(snapshot.files)
        for (const resource of resources) {
          const inputs = resource.source ? receipts.get(resource.source) : undefined
          resource.revision = digest(
            canonicalJson([
              resource.id,
              resource.revision ?? null,
              inputs ?? [],
              toolchain ?? null,
              snapshot.environment?.revision ?? null,
            ]),
          )
        }
      }
      return definition
    }
    if (snapshot.environment && module.configureProject !== undefined) {
      if (typeof module.configureProject !== "function")
        throw new DocsError("DOCS_PROJECT_INVALID", "Expected a configureProject function.", {
          source: entry,
          field: "configureProject",
        })
      const definition: ProjectDefinition = await module.configureProject({
        environment: snapshot.environment.values,
      })
      if (typeof definition?.collections !== "function")
        throw new DocsError(
          "DOCS_PROJECT_INVALID",
          "configureProject must return a project with a collections function.",
          { source: entry, field: "configureProject" },
        )
      return definition
    }
    return module
  })
  definition = loadThemeLabels(snapshot.files, definition, entry)
  if (declarationsOnly) return definition
  // Include importable local files even before a provider's first lazy import in this namespace.
  // Project code can declare other inputs through the provider read contract.
  const imported = currentScope.imports
  const importable = [...snapshot.files].filter(
    ([path]) =>
      imported.has(path) ||
      /\.(?:[cm]?[jt]sx?|json|wasm)$|(?:^|\/)(?:bun\.lockb?|pnpm-lock\.yaml|yarn\.lock)$/.test(
        path,
      ),
  )
  function hostKey(excluded?: ReadonlySet<string>) {
    if (![...imported].every((path) => snapshot.files.has(path))) return
    return digest(
      JSON.stringify([
        moduleRoot,
        ...(snapshot.environment ? [snapshot.environment.revision] : []),
        ...importable
          .filter(([path]) => !excluded?.has(path) || imported.has(path))
          .map(([path, file]) => [path, file.revision]),
      ]),
    )
  }
  const hostRevision = hostKey()
  const revisions = new WeakMap<ReadonlySet<string>, { imports: string; revision?: string }>()
  function collectionRevision(orderFiles: ReadonlySet<string>) {
    if (!orderFiles.size) return hostRevision
    const imports = JSON.stringify([...currentScope.imports].sort())
    const previous = revisions.get(orderFiles)
    if (previous?.imports === imports) return previous.revision
    const revision = hostKey(orderFiles)
    revisions.set(orderFiles, { imports, revision })
    return revision
  }
  const host = { root, revision: hostRevision, collectionRevision, verifyResult }
  const readProviderInput: ReadSource = async (path) => {
    if (candidate?.file === path)
      return {
        text: candidate.text,
        bytes: () => Buffer.from(candidate.text),
        revision: digest(candidate.text),
      }
    const input = snapshot.files.get(path)
    if (!input)
      throw new DocsError(
        "DOCS_SOURCE_MISSING",
        "Provider input was absent in the project snapshot.",
        { source: path },
      )
    return input
  }
  const spec = snapshot.files.get("docs.sources.json")?.text
  const access = sourceAccess(spec ? JSON.parse(spec) : undefined, authorized)
  const signals = [signal, access.timeoutMs && AbortSignal.timeout(access.timeoutMs)].filter(
    (s): s is AbortSignal => !!s,
  )
  const extraction = createExtractionSession(readProviderInput, {
    ...access,
    signal: signals.length ? AbortSignal.any(signals) : undefined,
  })
  const allowedFiles = Object.freeze([...snapshot.files.keys()].filter(access.allowsPath).sort())
  extraction.check()
  if (definition.providers?.some((provider) => provider.prepare)) {
    const providers = definition.providers
    definition = {
      ...definition,
      providers: await verifyResult(() =>
        prepareProviders(
          providers,
          {
            files: allowedFiles,
            read: extraction.read,
            snapshotRevisionWith(path, previousRevision) {
              const inputs = [...snapshot.files].flatMap(([file, input]) =>
                file !== path
                  ? [[file, input.revision]]
                  : previousRevision
                    ? [[file, previousRevision]]
                    : [],
              )
              return snapshotDigest(inputs, snapshot.environment?.revision)
            },
          },
          extraction,
        ),
      ),
    }
  }
  collectionHost.set(definition, host)
  await discoveredCodePages(snapshot, definition, moduleDirectory)
  if (definition.modules?.length)
    definition.federation = await (
      await import("./federation.js")
    ).discoverFederation(root, snapshot, definition.modules)
  const reuse = providerCache && hostRevision ? { cache: providerCache, hostRevision } : undefined
  if (!definition.providers?.length && !definition.prepareSources) return definition
  const providers = (definition.providers ?? []).map((provider) => ({
    id: provider.id,
    revision: provider.revision,
    inputs: provider.inputs,
    declaration: provider.declaration,
    collect: (read: ReadSource) => verifyResult(() => provider.collect(read)),
  }))
  const { entities, relations, receipts, assets, assetAccess } = await runProviders(
    providers,
    extraction.read,
    digest,
    reuse,
    extraction,
  )
  for (const receipt of receipts) {
    const error = receipt.diagnostics.find((item) => item.severity === "error")
    if (error)
      throw new DocsError(error.code, error.message, {
        source: error.source ?? receipt.id,
        line: error.line,
      })
  }
  const resourceExamples: DefinedExample[] = []
  for (const entity of entities) {
    const bundle = (
      entity.data as { bundle?: import("@docs-sdk-dev/core/resources").ResourceBundle } | null
    )?.bundle
    if (entity.type !== "example" || !bundle?.preview) continue
    // Both the executable and its claimed source must be owned by the provider that supplied this exact variant.
    const owner = receipts.find((receipt) =>
      receipt.facts?.some((fact) => fact.variant === variantId(entity.id, entity.context)),
    )
    const files = new Set(owner?.assets?.map((asset) => asset.path))
    if (
      ![
        bundle.entry,
        bundle.preview.source,
        ...(bundle.css ?? []),
        ...(bundle.imports ?? []),
      ].every((path) => files.has(path))
    )
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "A preview must use its provider's published bundle.",
        { source: bundle.entry },
      )
    const id = entity.id.slice("example:".length)
    const markdown = bundle.preview.markdown
    const css = bundle.css ?? []
    const imports = bundle.imports && [...new Set([bundle.entry, ...bundle.imports])]
    const preloadFiles = imports && [
      ...imports.map((path) => ({
        path,
        kind: "module" as const,
        bytes: assets.get(path)!.byteLength,
      })),
      ...[...new Set(css)].map((path) => ({
        path,
        kind: "style" as const,
        bytes: assets.get(path)!.byteLength,
      })),
    ]
    const revision =
      preloadFiles &&
      digest(JSON.stringify(preloadFiles.map(({ path }) => [path, digest(assets.get(path)!)])))
    const resource = {
      id: entity.id,
      entry: bundle.entry,
      source: bundle.preview.source,
      css,
      export: bundle.preview.export ?? "mount",
      ...(preloadFiles && { files: preloadFiles, revision }),
    }
    const asset = {
      markdown,
      example: {
        id,
        source: bundle.sourceFile ?? entity.provenance[0]?.source ?? resource.source,
        context: entity.context ?? {},
        resource,
        ...(bundle.preview.preload && { preload: bundle.preview.preload }),
      },
    }
    resourceExamples.push(groupExamples(id, markdown, [asset]))
  }
  const baseEntities = [...(definition.entities ?? []), ...entities]
  const prepared = await verifyResult((loader) =>
    definition.prepareSources?.(
      extraction.read,
      baseEntities,
      allowedFiles,
      inspectSources,
      sourceCache && hostRevision ? { cache: sourceCache, hostRevision } : undefined,
      extraction,
      async (path) => {
        const input = snapshot.files.get(path)
        if (!input || input.git || !/\.[cm]?[jt]s$/.test(path))
          throw new DocsError(
            "DOCS_DISCOVERY_METADATA",
            "Expected a locally owned project metadata module.",
            { source: path },
          )
        return (
          await loader.import(
            pathToFileURL(resolve(root, path)).href,
            import.meta.url + "?docs-config-entry",
          )
        ).default
      },
    ),
  )
  for (const [path, bytes] of prepared?.assets ?? []) {
    if (assets.has(path))
      throw new DocsError("DOCS_SOURCE_ASSET", "A provider already publishes " + path + ".")
    assets.set(path, bytes)
  }
  for (const [path, rules] of prepared?.assetAccess ?? []) assetAccess.set(path, rules)
  const publicFacts = new Set(
    Object.values(definition.module?.exports ?? {}).flatMap((ref) =>
      "entity" in ref ? [ref.entity] : [],
    ),
  )
  const discovered = (prepared?.examples ?? []).map((asset) =>
    groupExamples(asset.example.id, asset, [asset]),
  )
  const resolved = {
    ...definition,
    ...((resourceExamples.length || discovered.length) && {
      examples: [...(definition.examples ?? []), ...resourceExamples, ...discovered],
    }),
    entities: [
      ...baseEntities,
      ...(prepared?.entities ?? []),
      ...(prepared?.privateFacts.filter((fact) => publicFacts.has(fact.id)) ?? []),
    ],
    relations: [...(definition.relations ?? []), ...relations],
    ...((providers.length || assets.size) && {
      providerReceipts: receipts,
      providerAssets: assets,
      sourceReceipts: () => [
        ...(definition.sourceReceipts?.() ?? []),
        ...receipts.map((receipt) => ({
          adapter: receipt.id,
          scope: receipt.id,
          consumers: [receipt.id],
          ...(access.revision && { accessRevision: access.revision }),
          reads: receipt.inputs.map((input) => ({ path: input.source, revision: input.revision })),
          missing: [],
          globs: [],
          records: (extraction.providers.get(receipt.id)?.facts ?? []).map((fact) => ({
            id: fact.id,
            context: fact.context ?? {},
            revision: digest(canonicalJson(fact)),
          })),
          provider: receipt,
        })),
      ],
    }),
    ...(prepared?.navigationViews && {
      site: {
        ...definition.site,
        navigation: {
          ...definition.site?.navigation,
          views: { ...definition.site?.navigation?.views, ...prepared.navigationViews },
        },
      },
    }),
    ...(prepared && {
      pages: [...(definition.pages ?? []), ...prepared.pages],
      privateFacts: prepared.privateFacts,
    }),
    ...(assetAccess.size && { inheritedAssetAccess: assetAccess }),
  }
  collectionHost.set(resolved, host)
  return resolved
}

/** Run producer callbacks under the same tracked module scope that loaded the declaration. */
export function withProjectCode<T>(
  definition: ProjectDefinition,
  run: () => Promise<T>,
): Promise<T> {
  const host = collectionHost.get(definition)
  return host ? host.verifyResult(run) : run()
}

/** One previous generation of standalone pages. Each compile still checks global routes and links. */
export function createPageAssemblyCache({ cacheSources = true } = {}) {
  type Page = Parameters<ReturnType<typeof createCompiler>["page"]>[0]
  let previous = new Map<string, Document>()
  const collections = new Map<
    string,
    { inputs: string; projection: string; documents: Document[] }
  >()
  let collectionsReused = 0,
    collectionsCompiled = 0
  let reused = 0,
    compiled = 0
  return {
    stats: () => ({ reused, compiled }),
    sources: cacheSources ? createSourceCache() : undefined,
    sections: createGenerationCache<import("@docs-sdk-dev/core").Contents | null>(),
    collectionStats: () => ({ reused: collectionsReused, compiled: collectionsCompiled }),
    retainCollections(ids: string[]) {
      for (const id of collections.keys()) if (!ids.includes(id)) collections.delete(id)
    },
    collectionMetadata(id: string, inputs: string | undefined) {
      const previous = collections.get(id)
      if (previous && previous.inputs === inputs)
        return previous.documents.map(({ identity, route, dimensionDeclarations }) => ({
          identity,
          route,
          dimensionDeclarations,
        }))
    },
    async collection(
      id: string,
      inputs: () => string | undefined,
      projection: string,
      compile: () => Promise<Document[]>,
    ) {
      const previous = collections.get(id)
      if (previous && previous.inputs === inputs() && previous.projection === projection) {
        collectionsReused++
        return previous.documents.map(cloneCompiledDocument)
      }
      const documents = await compile()
      collectionsCompiled++
      const compiledInputs = inputs()
      if (compiledInputs)
        collections.set(id, {
          inputs: compiledInputs,
          projection,
          documents: documents.map(cloneCompiledDocument),
        })
      else collections.delete(id)
      return documents
    },
    async assemble(
      pages: readonly Page[],
      compile: (page: Page) => Promise<Document>,
      key: (page: Page) => string,
    ) {
      const next = new Map<string, Document>()
      const documents = await Promise.all(
        pages.map(async (page) => {
          const identity = key(page)
          const cached = previous.get(identity)
          if (cached) {
            reused++
            next.set(identity, cached)
            return cloneCompiledDocument(cached)
          }
          const document = await compile(page)
          compiled++
          next.set(identity, cloneCompiledDocument(document))
          return document
        }),
      )
      previous = next
      return documents
    },
  }
}

export function project(
  snapshot: Snapshot,
  definition: ProjectDefinition,
  candidate?: { file: string; text: string },
  fragments?: Parameters<typeof createCompiler>[1],
  assemblies?: ReturnType<typeof createPageAssemblyCache>,
  options?: { renderPlan?: boolean },
) {
  const restrictions = new AsyncLocalStorage<ReadonlySet<string>>()
  // An unsaved page an editor compiles with `draft` replaces the file for that compilation only.
  const drafts = new AsyncLocalStorage<{ file: string; text: string }>()
  const read: ReadSource = async (source) => {
    const allowed = restrictions.getStore()
    if (allowed && !allowed.has(source))
      throw new DocsError("DOCS_SOURCE_MISSING", "Declare this collection input before using it.", {
        source,
      })
    const draft = drafts.getStore()
    if (draft?.file === source) return { text: draft.text, revision: digest(draft.text) }
    if (candidate?.file === source)
      return { text: candidate.text, revision: digest(candidate.text) }
    const file = snapshot.files.get(source) ?? definition.federation?.inputs.get(source)
    if (!file)
      throw new DocsError("DOCS_SOURCE_MISSING", "Source was absent in the project snapshot.", {
        source,
      })
    return file
  }
  const registry = definition.collections(
    read,
    definition.entities ?? [],
    Object.freeze([...snapshot.files.keys()]),
  )
  const policy = editionPolicy(definition.editions)
  const pageInput = (page: DiscoveredPage) => {
    const git = snapshot.files.get(page.file)?.git
    return git ? { ...page, git } : page
  }
  const declaredPages = [...(definition.pages ?? []), ...(definition.federation?.pages ?? [])]
  const discovery = discoveredProjectPages(
    snapshot,
    candidate,
    plainDirectoryProjects.has(definition),
    definition.pageDiscovery,
    { explicitFiles: new Set(declaredPages.map(({ file }) => file)) },
  )
  const authoredPages = [
    ...discovery.pages.map(pageInput),
    ...declaredPages.map((page) =>
      applyFolderDefaults(page, discovery.defaultsFor(page.scope, page.file), page.file, true),
    ),
  ]
  const requiredScopeRevision = digest(
    canonicalJson(
      snapshotFiles(snapshot)
        .filter(({ path }) => /(?:^|\/)(?:_?meta\.json|_meta\.ts)$/.test(path))
        .map(({ source, text }) => [source, text]),
    ),
  )
  const pages =
    definition.pageViews?.length || authoredPages.some((page) => page.nativeView)
      ? bindPageViews(
          authoredPages,
          definition.pageViews ?? [],
          snapshot.files,
          nativeViewInputs.get(snapshot),
        )
      : authoredPages
  const dimensions = projectDimensions(definition.dimensions, discoverConfig(snapshot.files).entry)
  const style = projectRouteStyle(definition, discoverConfig(snapshot.files).entry)
  const routeOfPage = (page: PageInput) =>
    editionRoute(
      { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} },
      page.slug ?? page.id,
      style,
      page.placementRoute,
    )
  const authorRoutes = new Map(pages.map((page) => [page.file, routeOfPage(page)]))
  const mountedAssets = new Map<string, string>()
  for (const path of snapshot.publicAssets.keys()) {
    const git = snapshot.files.get(path)?.git
    if (git)
      mountedAssets.set(
        `${git.source}:${git.path}`,
        path.slice("public".length).split("/").map(encodeURIComponent).join("/"),
      )
  }
  const origins = [...snapshot.files].flatMap(([path, file]) =>
    file.git ? [[path, file.git.source, file.git.path]] : [],
  )
  const renderPlan =
    !!options?.renderPlan ||
    !!definition.site?.theme?.module ||
    snapshot.files.has("site/theme.tsx") ||
    siteThemePlugins(snapshot.files.keys()).length > 0 ||
    snapshot.files.has("site/renderers.tsx")
  const linkRevision = digest(
    JSON.stringify([[...authorRoutes], [...mountedAssets], origins, renderPlan]),
  )
  // Components run project code, so their projections are reused only while that code is unchanged.
  const components = componentRegistry(
    definition.components,
    semanticComponents,
    discoverConfig(snapshot.files).entry,
    definition.examples,
  )
  const componentsRevision = components.size ? collectionHost.get(definition)?.revision : ""
  const hostRoot = collectionHost.get(definition)?.root
  const packages =
    hostRoot && (definition.packageIncludes || definition.federation)
      ? packageIncludes(
          hostRoot,
          definition.packageIncludes ?? {},
          definition.federation,
          authorRoutes,
        )
      : undefined
  const resolvePackageInclude = packages?.include
  const resolveLink = (source: string, url: string) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|[/?#])/i.test(url)) return url
    const [path, suffix] = /^([^?#]*)(.*)$/.exec(url)!.slice(1) as [string, string]
    const sourceDirectory = posix.dirname(source)
    let route = authorRoutes.get(posix.join(sourceDirectory, path))
    const git = snapshot.files.get(source)?.git
    if (!route && !/%(?:2f|5c)/i.test(path)) {
      let decoded: string | undefined
      try {
        decoded = decodeURIComponent(path)
      } catch {
        /* Report an unresolved file link below. */
      }
      if (decoded !== undefined) {
        route = authorRoutes.get(posix.join(sourceDirectory, decoded))
        if (!route && git)
          route = mountedAssets.get(`${git.source}:${posix.join(posix.dirname(git.path), decoded)}`)
      }
    }
    if (!route)
      throw new DocsError(
        "DOCS_REFERENCE_UNKNOWN",
        /\.(?:mdx?|json|tsx?)$/.test(path)
          ? `No published route for ${url}.`
          : `${url} is a relative file link. Put the file in public/ and link it by its site path, such as /${posix.basename(path)}.`,
        { source },
      )
    return route + suffix
  }
  const hostRevision = collectionHost.get(definition)?.revision
  const sectionGeneration =
    assemblies && hostRevision ? { cache: assemblies.sections, revision: hostRevision } : undefined
  function namedMetadataSchema(name: string, source: string) {
    const schema = Object.hasOwn(definition.metadataSchemas ?? {}, name)
      ? definition.metadataSchemas![name]
      : undefined
    if (!schema)
      throw new DocsError("DOCS_PAGE_INVALID", "Unknown metadata schema " + name + ".", {
        source,
        field: "metadataSchema",
      })
    return schema
  }
  const makeCompiler = (
    resolveDocumentInclude?: ResolveDocumentInclude,
    resolveFact?: ResolveMdxFact,
    facts?: Pick<ReturnType<typeof createSemanticReader>, "resolve">,
    dimensionDefinitions?: NonNullable<
      Parameters<typeof createCompiler>[3]
    >["dimensionDefinitions"],
  ) =>
    createCompiler(read, fragments, resolveLink, {
      sectionGeneration,
      dimensionDefinitions,
      entryDefaults(scope, entry) {
        if ("file" in entry) return entry
        return applyFolderDefaults(
          entry,
          discovery.defaultsFor(scope, entry.source),
          entry.source ?? scope,
        )
      },
      async validateEntryMetadata(scope, entry) {
        if (!entry.metadataSchema || "file" in entry) return entry
        const file = entry.source ?? scope + "/" + entry.id
        const effective = entry.meta ?? {}
        const meta = await validateFrontmatter(
          namedMetadataSchema(entry.metadataSchema, file),
          { scope, id: entry.id, dimensions: entry.dimensions ?? {}, file },
          "",
          { fields: effective },
        )
        return meta === undefined
          ? entry
          : {
              ...entry,
              meta: {
                ...(effective.layout !== undefined && { layout: effective.layout }),
                ...meta,
              },
            }
      },
      contextBridge: definition.site?.context,
      values: {
        ...definition.values,
        context: {
          ...Object.fromEntries(
            (definition.site?.context?.keys ?? []).map((key) => [key.id, key.default]),
          ),
          ...definition.values?.context,
        },
      },
      renderPlan,
      dimensions,
      routes: { editions: style.editions, omit: style.omit },
      linkRevision,
      facts,
      projections: definition.registry?.projections,
      components,
      componentsRevision,
      resolvePackageInclude,
      resolveDocumentInclude,
      resolveFact,
      validateAccess: (rules, source) => validateAccessRules(rules, definition.access, source),
      recordAccessContexts: !!definition.access,
    })
  const compiler = makeCompiler()

  async function binding(id: string) {
    if (!Object.hasOwn(registry, id))
      throw new DocsError("DOCS_TEMPLATE_UNKNOWN", `Unknown template binding ${id}.`)
    const collection = registry[id as keyof typeof registry]
    const file = collection.templateConfig
    const ids = collection.template.sections.map((section) => section.id)
    let config: unknown = {}
    if (file) {
      try {
        config = JSON.parse((await read(file)).text)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", error.message, { source: file })
      }
    }
    return {
      collection,
      file,
      ids,
      config: validateConfig(ids, config, file ?? collection.template.source),
    }
  }

  async function templateRevision(template: {
    source: string
    revision?: string
    ancestors?: readonly { id: string; source: string; revision?: string }[]
  }) {
    const own = template.revision ?? (await read(template.source)).revision
    if (!template.ancestors?.length) return own
    const parents = await Promise.all(
      template.ancestors.map(async (item) => [
        item.id,
        item.source,
        item.revision ?? (await read(item.source)).revision,
      ]),
    )
    return digest(canonicalJson([parents, template.source, own]))
  }

  /** Site links among `documents` that resolve to nothing, as builds check them. `check` limits whose links are read. */
  function siteLinks(
    documents: readonly Document[],
    check?: (document: Document) => boolean,
  ): BrokenLink[] {
    const assetPaths = new Set(
      [...snapshot.publicAssets.keys()].map((path) => path.slice("public".length)),
    )
    for (const path of definition.providerAssets?.keys() ?? []) assetPaths.add("/" + path)
    return brokenLinks(
      documents,
      projectRedirects(
        documents,
        definition.redirects,
        definition.editions,
        dimensions,
        definition.urls,
      ),
      assetPaths,
      undefined,
      { checkImages: false, check },
    )
  }

  const discoveredByFile = new Map(
    snapshotFiles(snapshot).map((input) => [input.source ?? input.path, input]),
  )
  /** The project's frontmatter schema checks a discovered page and supplies its meta, defaults applied. */
  async function validatePage<P extends (typeof pages)[number]>(
    page: P,
    text = candidate?.file === page.file ? candidate.text : snapshot.files.get(page.file)?.text,
  ): Promise<P> {
    const schema = page.metadataSchema
      ? namedMetadataSchema(page.metadataSchema, page.file)
      : definition.frontmatter
    const source = discoveredByFile.get(page.file)
    const authored = source?.authored
    if (!schema || (!source && !page.file.startsWith("content/")) || text === undefined) return page
    const meta = await validateFrontmatter(
      schema,
      { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {}, file: page.file },
      text,
      authored,
      (source?.path ?? page.file).endsWith(".doc.json"),
      page.defaultOrigins
        ? {
            template: page.meta?.template,
            layout: page.meta?.layout,
            dimensions: page.dimensions,
            references: page.references,
          }
        : undefined,
    )
    if (meta === undefined) return page
    const { meta: _previous, ...rest } = page as P & { meta?: unknown }
    for (const field of ["template", "layout"] as const) {
      if (!page.defaultOrigins?.some((origin) => origin.field === field)) continue
      if (page.meta?.[field] === undefined) delete meta[field]
      else meta[field] = page.meta[field]
    }
    return (Object.keys(meta).length ? { ...rest, meta } : rest) as P
  }

  async function compile(
    options: { checkLinks?: boolean; draftPage?: PageInput } = {},
  ): Promise<Document[]> {
    const draftPage = options.draftPage
    const inputs = await Promise.all(
      pages
        .filter((page) => !draftPage || page.file !== draftPage.file)
        .map((page) => validatePage(page)),
    )
    if (draftPage) inputs.push(draftPage)
    const { pages: validated, overlays } = entryOverlays(inputs)
    const nativePages = validated.filter((page) => "content" in page && page.content)
    const nativeEntities = new Map(
      nativePages.map((page) => {
        const content = page.content!
        const data =
          page.access === undefined &&
          page.editionAccess === undefined &&
          !page.inheritedAccess?.length &&
          page.sectionAccess === undefined &&
          !content.blocks.some((block) => block.access !== undefined)
            ? content
            : {
                schemaVersion: content.schemaVersion,
                blocks: content.blocks.map(({ access: _access, ...block }) => block),
                ...(content.parameters && { parameters: content.parameters }),
              }
        return [
          documentKey(page),
          {
            id: "fragment:" + page.scope + "/" + page.id,
            type: "fragment" as const,
            context: page.dimensions ?? {},
            data,
            ...(page.derivedFrom?.length && {
              relations: page.derivedFrom.map((target) => ({
                type: "derivedFrom" as const,
                target,
              })),
            }),
            provenance: [
              {
                source: page.file,
                revision:
                  candidate?.file === page.file
                    ? digest(candidate.text)
                    : (("sourceRevision" in page ? page.sourceRevision : undefined) ??
                      snapshot.files.get(page.file)?.revision),
              },
            ],
          },
        ] as const
      }),
    )
    // Collections can resolve captured provider and native facts before generated pages are assembled.
    let available: ReturnType<typeof createSemanticReader> | undefined
    let scoped: ReturnType<typeof createDimensionRegistry> | undefined
    const compiler = makeCompiler(
      undefined,
      undefined,
      {
        resolve(id, context) {
          if (!available) {
            const inputs = [
              ...(definition.entities ?? []),
              ...(definition.privateFacts ?? []),
              ...nativeEntities.values(),
            ].map((entity) => ({ ...entity, relations: undefined }))
            const result = buildSemanticIndex([], {
              digest,
              registry: definition.registry,
              entities: inputs,
            })
            if (result.diagnostics.length) {
              const first = result.diagnostics[0]!
              throw new DocsError(first.code, first.message, { source: first.source })
            }
            available = createSemanticReader(result.index)
          }
          return available.resolve(id, context)
        },
      },
      (identity) => scoped?.definitions(identity) ?? [],
    )
    const generated = generatedCompiler(compiler, overlays, digest)
    const orderFiles = new Set(
      Object.values(registry).flatMap((collection) =>
        collection.templateConfig ? [collection.templateConfig] : [],
      ),
    )
    const collections = Object.values(registry)
    const host = collectionHost.get(definition)
    assemblies?.retainCollections(
      collections.filter((collection) => collection.cache).map((collection) => collection.id),
    )

    // Discover every edition before projection. A warm collection can supply metadata from the exact input snapshot
    // that produced it. Its projection also depends on declarations contributed by its siblings.
    const prepared = await Promise.all(
      collections.map(async (collection) => {
        const current = await binding(collection.id)
        const options = {
          config: current.config,
          definitionRevision: await templateRevision(collection.template),
        }
        const cache = collection.cache
        const allowed = cache && new Set(cache.inputs)
        if (
          cache &&
          (!cache.revision ||
            allowed!.size !== cache.inputs.length ||
            cache.inputs.some((input) => !input))
        )
          throw new DocsError(
            "DOCS_PROJECT_INVALID",
            "A cached collection needs a revision and distinct input paths.",
            { source: collection.id },
          )
        const captured =
          cache &&
          (await Promise.all(
            cache.inputs.map(async (source) => {
              const file = await read(source)
              return [source, file.revision, file.git]
            }),
          ))
        function run<T>(callback: () => Promise<T>) {
          const verified = () => (host ? host.verifyResult(callback) : callback())
          return allowed ? restrictions.run(allowed, verified) : verified()
        }
        const reuse =
          cache && assemblies && host?.revision && !resolvePackageInclude && !overlays.size
        const inputs = () => {
          const producer = reuse && host.collectionRevision(orderFiles)
          return producer
            ? digest(
                JSON.stringify([
                  producer,
                  cache!.revision,
                  requiredScopeRevision,
                  captured,
                  style,
                  linkRevision,
                  options,
                  definition.entities,
                  [...nativeEntities.values()].map((entity) => entity.provenance),
                ]),
              )
            : undefined
        }
        const cached = reuse ? assemblies.collectionMetadata(collection.id, inputs()) : undefined
        const records =
          !cached && collection.discover
            ? await run(() => collection.discover!(compiler, options))
            : undefined
        const entries = records?.map((entry) => ({
          ...entry,
          key: documentKey(entry.identity),
          route: editionRoute(entry.identity, entry.slug ?? entry.identity.id, style),
          generated: collection.generated,
          options,
        }))
        return {
          pending: cache ? undefined : entries,
          metadata: cached ?? entries ?? [],
          assemble(projection: string) {
            const active = collection.generated ? generated : compiler
            const compile = () =>
              run(() =>
                records
                  ? Promise.all(records.map((entry) => entry.compile(active, options)))
                  : collection.compile(active, options),
              )
            return reuse
              ? assemblies.collection(collection.id, inputs, projection, compile)
              : compile()
          },
        }
      }),
    )
    const discovered = prepared.map((group) => group.pending)
    // All authored and generated identities are known before projections run, including declarations from another edition.
    const pageEditions = validated.map((page) => ({
      identity: { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} },
      route: routeOfPage(page),
      availability: page.availability,
    }))
    const localDeclarations = validated.flatMap((page) =>
      documentDimensions(page.scope, page, page.file),
    )
    const entries = prepared.flatMap<
      Pick<Document, "identity" | "route" | "dimensionDeclarations">
    >((group) => group.metadata)
    const declarations = [
      ...(definition.dimensionDeclarations ?? []),
      ...localDeclarations,
      ...Array.from(overlays.values()).flatMap((overlay) => overlay.dimensionDeclarations),
      ...entries.flatMap((entry) => entry.dimensionDeclarations ?? []),
    ]
    scoped =
      declarations.length || pageEditions.some((page) => page.availability !== undefined)
        ? createDimensionRegistry(
            [...pageEditions, ...entries],
            dimensionDeclarationsFor({
              dimensionDeclarations: declarations,
              preferences: definition.preferences,
            }),
            { ...policy, order: dimensions ?? [], axes: policy.axes ?? {} },
          )
        : undefined
    const outputs: Document[][] = await Promise.all(
      prepared.map((group) => {
        if (group.pending) return []
        const visible = scoped && group.metadata.map(({ identity }) => scoped.definitions(identity))
        return group.assemble(visible ? digest(canonicalJson(visible)) : "")
      }),
    )
    const owners = [...outputs.flat(), ...discovered.flatMap((entries) => entries ?? [])]
    const pageReads = validated.map((page) =>
      markdownDependencies(page.text ?? snapshot.files.get(page.file)?.text ?? "", page.file),
    )
    const bindings = pageReads.some((reads) => reads.facts)
    const factIndex =
      nativeEntities.size ||
      bindings ||
      discovered.some((entries) => entries?.length) ||
      validated.some((page) => page.meta?.template || page.parts?.length)
        ? buildSemanticIndex([], {
            digest,
            registry: definition.registry,
            entities: [
              ...(definition.entities ?? []),
              ...(definition.privateFacts ?? []),
              ...owners.flatMap((page) => page.entities ?? []),
              ...nativeEntities.values(),
            ],
          })
        : undefined
    if (factIndex?.diagnostics.length) {
      const first = factIndex.diagnostics[0]!
      throw new DocsError(first.code, first.message, { source: first.source })
    }
    const imported = await packages?.loadFacts()
    if (factIndex && imported?.size) {
      const local = new Set([
        ...factIndex.index.entities.map((entity) => entity.id),
        ...validated.map(documentEntityId),
        ...owners.map((page) => documentEntityId(page.identity)),
      ])
      for (const entity of imported.values()) {
        if (local.has(entity.id))
          throw new DocsError(
            "DOCS_CONTENT_REFERENCE",
            "Imported fact conflicts with a local entity: " + entity.id,
            { source: "docs.config.ts" },
          )
        factIndex.index.entities.push(entity)
      }
    }
    const facts = factIndex && createSemanticReader(factIndex.index)
    const resolveFact: ResolveMdxFact = (ref, selector, pin, context, source) => {
      let entity = ref
      if (selector === "") {
        const match = /^([^.]+)\.props\.([^.]+)\.(.+)$/.exec(ref)
        if (!match)
          throw new DocsError(
            "DOCS_CONTENT_SELECTOR",
            "Value needs a typed ref and select, or Component.props.name.field.",
            { source },
          )
        const candidates = (factIndex?.index.entities ?? []).filter(
          (item) =>
            item.type === "component" &&
            item.variants.some((v) => (v.data as { name?: string }).name === match[1]) &&
            facts?.resolve(item.id, context).status === "exact",
        )
        if (candidates.length !== 1)
          throw new DocsError(
            "DOCS_CONTENT_REFERENCE",
            ref +
              ": " +
              (candidates.length
                ? "ambiguous: " + candidates.map((c) => c.id).join(", ")
                : "not-found"),
            { source },
          )
        entity = "prop:" + candidates[0]!.id.slice("component:".length) + "#" + match[2]
        selector = match[3]
      }
      const result = facts?.resolve(entity, context)
      if (!result || result.status !== "exact")
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          entity + ": " + (result?.status ?? "not-found"),
          { source },
        )
      const value = result.value
      if (pin !== undefined && value.factRevision !== pin)
        throw new DocsError("DOCS_CONTENT_PIN", "Stale fact pin for " + entity + ".", { source })
      const data = value.data as { name?: unknown; method?: unknown; path?: unknown } | null
      const text =
        selector !== undefined
          ? selectFactValue(value.data, entity, selector, source)
          : typeof data?.name === "string"
            ? data.name
            : entity.startsWith("api:") &&
                typeof data?.method === "string" &&
                typeof data.path === "string"
              ? data.method + " " + data.path
              : entity
      const candidates = owners.filter((doc) => doc.entities?.some((item) => item.id === entity))
      const owner = resolveContext(
        candidates.map((doc) => ({ doc, context: doc.identity.dimensions })),
        context,
      )
      const authored =
        owner.status === "exact" &&
        validated.find((page) => documentKey(page) === owner.value.doc.key)
      const url =
        owner.status === "exact"
          ? (authored && routeOfPage(authored)) || owner.value.doc.route
          : undefined
      return {
        entity,
        text,
        context: value.context,
        provenance: value.provenance,
        ...(imported?.has(entity) && { reference: value.externalReferences?.[0] }),
        ...(selector === undefined && url && { url }),
      }
    }
    type Pending = DiscoveredEntry & {
      key: string
      generated?: boolean
      options: Parameters<ReturnType<typeof createCompiler>["collection"]>[2]
    }
    type Member = { page?: PageInput; generated?: Document; pending?: Pending }
    const local = new Map<string, ({ context: Record<string, string> } & Member)[]>()
    function register(
      identity: { scope: string; id: string; dimensions?: Record<string, string> },
      target: Member,
    ) {
      const ref = identity.scope + "/" + identity.id
      const group = local.get(ref) ?? []
      group.push({ context: identity.dimensions ?? {}, ...target })
      local.set(ref, group)
    }
    const authoredKeys = new Set(
      validated.map((page) =>
        documentKey({ scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} }),
      ),
    )
    for (const page of validated) register(page, { page })
    for (const group of outputs)
      for (const generated of group)
        if (!authoredKeys.has(generated.key)) register(generated.identity, { generated })
    for (const group of discovered)
      for (const pending of group ?? [])
        if (!authoredKeys.has(pending.key)) register(pending.identity, { pending })
    const completed = new Map<PageInput | Pending, Document>()
    type Node = PageInput | Pending
    const name = (node: Node) => ("file" in node ? node.file : node.key)
    function scopeCompiler(node: Node, chain: readonly Node[]) {
      if (chain.includes(node))
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Document include cycle: " + [...chain, node].map(name).join(" → "),
          { source: name(node) },
        )
      return makeCompiler(
        async (target, context, source) => {
          const found = resolveContext(local.get(target.ref) ?? [], context)
          if (found.status !== "exact")
            throw new DocsError("DOCS_CONTENT_REFERENCE", target.ref + ": " + found.status, {
              source,
            })
          const { generated, pending, page } = found.value
          const doc =
            generated ??
            (pending
              ? await compileEntry(pending, [...chain, node])
              : await compilePage(page!, [...chain, node]))
          const section = target.section && doc.sections.find((item) => item.id === target.section)
          if (target.section && !section)
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "Missing section " + target.section + " in " + target.ref,
              { source },
            )
          const artifacts = (section ? [section] : doc.sections).flatMap((item) => item.artifacts)
          return {
            markdown: section ? sectionMarkdown(section) : documentMarkdown(doc),
            url: doc.route,
            references: artifacts.flatMap((item) => item.externalReferences ?? []),
            provenance: [...doc.provenance, ...artifacts.flatMap((item) => item.provenance)],
            losses: artifacts.flatMap((item) => item.losses ?? []),
            derivedFrom: section
              ? sectionEntityId(doc.identity, section.id)
              : documentEntityId(doc.identity),
            dependencyContext: doc.identity.dimensions,
          }
        },
        resolveFact,
        facts,
        scoped?.definitions,
      )
    }
    async function compileEntry(entry: Pending, chain: readonly Node[] = []): Promise<Document> {
      const cached = completed.get(entry)
      if (cached) return cached
      const compiler = scopeCompiler(entry, chain)
      const build = () =>
        entry.compile(
          entry.generated ? generatedCompiler(compiler, overlays, digest) : compiler,
          entry.options,
        )
      const document = await (host ? host.verifyResult(build) : build())
      attachImports(document, entry.key)
      completed.set(entry, document)
      return document
    }
    async function compilePage(page: PageInput, chain: readonly Node[] = []): Promise<Document> {
      const cached = completed.get(page)
      if (cached) return cached
      const compiler = scopeCompiler(page, chain)
      const raw = page.text ?? snapshot.files.get(page.file)?.text
      const conditions =
        raw &&
        contextualMarkdown(raw, page.file, scoped?.definitions(page) ?? [], {
          ...page.dimensions,
          ...page.contextScope?.values,
        })
      const document = await compileAuthored(
        conditions ? { ...page, text: conditions.text } : page,
        compiler,
      )
      attachImports(document, page.file)
      if (conditions && conditions.variants.length) {
        if (definition.access)
          throw new DocsError(
            "DOCS_CONTEXT_CONTENT_INVALID",
            "ContextContent requires a public publication.",
            { source: page.file },
          )
        document.contextDefaults = conditions.context
        document.contextVariants = await Promise.all(
          conditions.variants.map(async ({ context, text }) => {
            const variant = await compileAuthored(
              {
                ...page,
                text,
                contextScope: {
                  ...page.contextScope,
                  values: { ...page.contextScope?.values, ...context },
                },
              },
              compiler,
            )
            attachImports(variant, page.file)
            return { context, document: { ...variant, contextScope: document.contextScope } }
          }),
        )
      }
      completed.set(page, document)
      return document
    }
    const privateIds = new Set(definition.privateFacts?.map((fact) => fact.id))
    const publicVariants = new Set(
      [
        ...(definition.entities ?? []),
        ...owners.flatMap((owner) => owner.entities ?? []),
        ...nativeEntities.values(),
      ]
        .filter((fact) => privateIds.has(fact.id))
        .map((fact) => canonicalJson([fact.id, fact.context ?? {}])),
    )
    function attachImports(document: Document, source: string) {
      if (!privateIds.size && !imported?.size) return
      for (const section of document.sections)
        for (const artifact of section.artifacts) {
          const localEvidence =
            artifact.derivedFrom?.filter((id) => {
              if (imported?.has(id)) return true
              if (!privateIds.has(id)) return false
              const selected = facts?.resolve(id, document.identity.dimensions)
              return (
                selected?.status === "exact" &&
                !publicVariants.has(canonicalJson([id, selected.value.context]))
              )
            }) ?? []
          if (!localEvidence.length) continue
          const ids = new Set(localEvidence)
          artifact.derivedFrom = artifact.derivedFrom!.filter((id) => !ids.has(id))
          for (const id of ids) {
            const resolved = facts!.resolve(id, document.identity.dimensions)
            if (resolved.status !== "exact")
              throw new DocsError("DOCS_CONTENT_REFERENCE", "Unresolved imported fact: " + id, {
                source,
              })
            if (resolved.value.externalReferences?.length)
              artifact.externalReferences = [
                ...(artifact.externalReferences ?? []),
                ...resolved.value.externalReferences,
              ]
            for (const item of resolved.value.provenance)
              if (
                !artifact.provenance.some(
                  (p) => p.source === item.source && p.revision === item.revision,
                )
              )
                artifact.provenance.push(item)
          }
        }
    }
    async function compileAuthored(
      page: (typeof validated)[number],
      compiler: ReturnType<typeof makeCompiler>,
    ) {
      if (page.translatedFrom !== undefined) {
        const localeKey = localeDimension(policy)
        const locale =
          scoped
            ?.definitions(page)
            .find((axis) => axis.kind === "edition" && axis.name === localeKey)?.default ??
          policy.defaultLocale
        if (!locale || !page.dimensions?.[localeKey] || page.dimensions[localeKey] === locale)
          throw new DocsError(
            "DOCS_PAGE_INVALID",
            !locale
              ? "translatedFrom needs editions.defaultLocale or an inherited locale dimension default."
              : !page.dimensions?.[localeKey]
                ? "translatedFrom belongs on a page with a locale."
                : "translatedFrom marks a translation; this page is in the default locale.",
            { source: page.file, field: "translatedFrom" },
          )
        page = {
          ...page,
          translation: { from: { [localeKey]: locale }, revision: page.translatedFrom },
        }
      }
      const native = nativeEntities.get(documentKey(page))
      if (page.meta && Object.hasOwn(page.meta, "template")) {
        const { template: id, data, sections, sectionOrder, ...meta } = page.meta
        const registered = typeof id === "string" && definition.templates?.get(id)
        if (!registered)
          throw new DocsError("DOCS_TEMPLATE_UNKNOWN", `Unknown page template ${String(id)}.`, {
            source: page.file,
          })
        const hasBody = Boolean(page.text?.trim() || page.content || page.parts?.length)
        const template =
          hasBody && !registered.sections.some((section) => section.id === "body")
            ? {
                ...registered,
                sections: [{ id: "body", build: () => null }, ...registered.sections],
              }
            : registered
        const config = validateConfig(
          template.sections.map((section) => section.id),
          { sections, order: sectionOrder },
          page.file,
        )
        if (hasBody) {
          if (config.sections?.body)
            throw new DocsError(
              "DOCS_TEMPLATE_INVALID_CONFIG",
              "Page prose conflicts with the body section override.",
              { source: page.file },
            )
          config.sections = {
            ...config.sections,
            body: page.parts?.length
              ? { replace: false, after: page.parts }
              : { replace: page.content ?? { markdown: page.text!, source: page.file } },
          }
        }
        const definitionRevision = await templateRevision(registered)
        const build = () =>
          compiler.collection(
            { id: template.id, scope: page.scope, template, load: () => [] },
            [{ ...page, source: page.file, data }],
            { config, definitionRevision },
          )
        const host = collectionHost.get(definition)
        const [document] = await (host ? host.verifyResult(build) : build())
        return compiler.withNativeView({ ...document!, meta, references: page.references }, page)
      }
      const compiled = await compiler.page(page, native ? facts : undefined)
      return native ? { ...compiled, entities: [native] } : compiled
    }
    for (const [index, entries] of discovered.entries()) {
      if (entries) for (const entry of entries) outputs[index]!.push(await compileEntry(entry))
    }
    function withOutline(document: Document): Document {
      if (document.contextVariants)
        document = {
          ...document,
          contextVariants: document.contextVariants.map(({ context, document }) => ({
            context,
            document: withOutline(document),
          })),
        }
      if (document.outline === undefined) return document
      const { outline, ...compiled } = document
      const source =
        document.defaultOrigins?.findLast(({ field }) => field === "outline")?.source ??
        document.provenance[0]?.source ??
        document.key
      return {
        ...compiled,
        outlineView: resolveOutlineSetting(outline, definition.outlineViews, source),
        ...(typeof outline === "string" && { outlineName: outline }),
      }
    }
    if (draftPage) return [withOutline(await compilePage(draftPage))]
    const applied = new Set(
      outputs
        .flat()
        .filter((page) => page.origin?.kind === "overlay")
        .map((page) => page.key),
    )
    for (const [identity, overlay] of overlays)
      if (!applied.has(identity))
        throw new DocsError("DOCS_OVERLAY_ORPHAN", "No generated entry matches " + identity + ".", {
          source: overlay.file,
        })
    let factsRevision: string | undefined
    const standalone =
      assemblies &&
      !validated.some((page) => "parts" in page) &&
      !definition.values &&
      !definition.site?.context &&
      !resolvePackageInclude &&
      componentsRevision !== undefined &&
      !bindings &&
      !pageReads.some((reads) => reads.includes) &&
      !validated.some((page) => page.meta && Object.hasOwn(page.meta, "template"))
        ? await assemblies.assemble(validated, compilePage, (page) => {
            const sourceRevision =
              candidate?.file === page.file
                ? digest(candidate.text)
                : snapshot.files.get(page.file)?.revision
            const content = page.content
            const readsFacts =
              page.derivedFrom?.length ||
              (content &&
                (content.blocks.some(
                  (block) =>
                    block.type === "reference" ||
                    block.type === "include" ||
                    block.type === "custom" ||
                    block.type === "slot" ||
                    block.type === "value",
                ) ||
                  hasValueToken(JSON.stringify(content))))
            const projectionFacts =
              readsFacts && factIndex
                ? (factsRevision ??= digest(canonicalJson(factIndex.index)))
                : undefined
            return JSON.stringify([
              style,
              linkRevision,
              page,
              sourceRevision,
              componentsRevision,
              scoped?.definitions(page),
              projectionFacts,
            ])
          })
        : await Promise.all(validated.map((page) => compilePage(page)))
    const documents = [...standalone]
    const authored = new Map(standalone.map((page, index) => [page.key, index]))
    const claimed = new Set<string>()
    for (const [index, output] of outputs.entries())
      for (const page of output) {
        const owner = collections[index]!.generated ? authored.get(page.key) : undefined
        if (owner === undefined || claimed.has(page.key)) documents.push(page)
        else {
          const authoredPage = standalone[owner]!
          const references = [...(authoredPage.references ?? [])]
          const subjectType = collections[index]!.template.contract?.entityType
          for (const entity of page.entities ?? [])
            if (entity.type === subjectType && !references.some((ref) => ref.object === entity.id))
              references.push({ object: entity.id })
          const access = [...(authoredPage.access ?? []), ...(page.access ?? [])]
          const accessOrigins = [
            ...(authoredPage.accessOrigins ?? []),
            ...(page.accessOrigins ?? []),
          ]
          for (const section of page.sections) {
            if (section.access?.length)
              accessOrigins.push({
                rules: section.access,
                resource: {
                  kind: "section",
                  identity: page.identity,
                  route: page.route,
                  section: section.id,
                },
              })
            for (const artifact of section.artifacts)
              if (artifact.access?.length)
                accessOrigins.push({
                  rules: artifact.access,
                  resource: {
                    kind: "block",
                    identity: page.identity,
                    route: page.route,
                    section: section.id,
                    block: artifact.blockId,
                  },
                })
          }
          documents[owner] = {
            ...authoredPage,
            ...(access.length && { access }),
            ...(accessOrigins.length && { accessOrigins }),
            ...(page.dimensionDeclarations && {
              dimensionDeclarations: [
                ...page.dimensionDeclarations,
                ...(authoredPage.dimensionDeclarations ?? []),
              ],
            }),
            ...(page.origin && {
              origin: {
                ...page.origin,
                kind: "authored",
                authored: authoredPage.provenance[0]?.source,
              },
            }),
            ...(page.entities?.length && {
              entities: [...(authoredPage.entities ?? []), ...page.entities],
            }),
            ...(references.length && { references }),
          }
        }
        claimed.add(page.key)
      }
    const identities = new Set<string>()
    const routes = new Map<string, Document>()
    for (const document of documents) {
      if (policy.axes)
        for (const [key, value] of Object.entries(document.identity.dimensions)) {
          const values = Object.hasOwn(policy.axes, key) && policy.axes[key]?.values
          if (values && !values.includes(value))
            throw new DocsError("DOCS_PROJECT_INVALID", "Undeclared " + key + " value " + value, {
              document: document.key,
              source: document.provenance[0]?.source,
              field: "dimensions." + key,
            })
        }
      const other = routes.get(document.route.toLowerCase())
      if (identities.has(document.key) || other)
        throw new DocsError(
          "DOCS_DOCUMENT_DUPLICATE",
          `Duplicate identity or route for ${document.route}` +
            (other && other.key !== document.key
              ? `, also used by ${other.provenance[0]?.source ?? other.key}.`
              : "."),
          { source: document.provenance[0]?.source, document: document.key },
        )
      identities.add(document.key)
      routes.set(document.route.toLowerCase(), document)
    }
    checkEditionRoutes(
      documents,
      style,
      generatedDirectories.map((directory) => directory.slice(0, -1)),
    )
    const broken = options.checkLinks === false ? undefined : siteLinks(documents)[0]
    if (broken)
      throw new DocsError(
        "DOCS_REFERENCE_UNKNOWN",
        `Unresolved documentation link ${broken.url}.`,
        {
          source: broken.source,
          section: broken.section,
          document: broken.document,
          line: broken.line,
        },
      )
    return discovery.documentOrder(documents.map(withOutline))
  }

  /**
   * Compile every page and collection on its own, for editors: a failure stays with its file instead of stopping the
   * site, and site-wide link checks are left to `siteLinks`. A document whose identity or route repeats is a failure.
   */
  async function compileEach() {
    const failures: unknown[] = []
    try {
      return { documents: await compile({ checkLinks: false }), failures }
    } catch (error) {
      failures.push(error)
    }
    const compiled = await Promise.all(
      pages.map(async (page) => {
        try {
          return [await compiler.page(await validatePage(page))]
        } catch (error) {
          failures.push(error)
          return []
        }
      }),
    )
    const documents: Document[] = []
    const seen = new Set<string>()
    for (const document of compiled.flat()) {
      if (seen.has(document.key) || seen.has(document.route.toLowerCase())) {
        failures.push(
          new DocsError(
            "DOCS_DOCUMENT_DUPLICATE",
            `Duplicate identity or route for ${document.route}.`,
            { source: document.provenance[0]?.source, document: document.key },
          ),
        )
        continue
      }
      seen.add(document.key).add(document.route.toLowerCase())
      documents.push(document)
    }
    return { documents, failures }
  }

  /**
   * Compile one discovered page from text that may be unsaved, with the project's compiler, components and
   * link resolution, and nothing else. Frontmatter, projection and component errors throw with their line.
   */
  async function draft(file: string, text: string) {
    const discovered =
      /\.mdx?$/.test(file) &&
      discoveredProjectPages(
        snapshot,
        { file, text },
        plainDirectoryProjects.has(definition),
        definition.pageDiscovery,
      ).pages.find((page) => page.file === file)
    if (!discovered)
      throw new DocsError("DOCS_PAGE_INVALID", "Expected a discoverable Markdown or MDX page.", {
        source: file,
      })
    const page = await validatePage(pageInput(discovered), text)
    const reads = markdownDependencies(page.text ?? text, file)
    const composed =
      page.translatedFrom ||
      page.dimensionDefinitions ||
      page.contextScope ||
      definition.dimensionDeclarations?.length ||
      /\{\{context[.:]|bind:/.test(text) ||
      page.meta?.template ||
      reads.facts ||
      reads.includes
    const document = await drafts.run({ file, text }, async () =>
      composed ? (await compile({ draftPage: page }))[0]! : compiler.page(page),
    )
    return { page, document }
  }

  return {
    binding,
    compile,
    compileEach,
    draft,
    defaultsFor: discovery.defaultsFor,
    discoversPage: (file: string) => discovery.pages.some((page) => page.file === file),
    siteLinks,
    resolveLink,
    components,
    pages,
    read,
    templateRevision,
    bindingsForFile: (file: string) =>
      Object.values(registry)
        .filter((collection) => collection.templateConfig === file)
        .map((collection) => collection.id),
  }
}

/** Discover opt-in Site entries in the captured project, without importing them. */
export function siteThemePlugins(files: Iterable<string>) {
  const inventory = new Set([...files].filter((file) => file.startsWith("site/plugins/")))
  const active = new Set<string>()
  return [...inventory].sort().flatMap((server) => {
    const match = /^site\/plugins\/([a-z0-9][a-z0-9-]*)\.(?:[jt]sx?|[cm][jt]s)$/.exec(server)
    if (!match) return []
    const id = match[1]!
    if (active.has(id))
      throw new DocsError("DOCS_SITE_INVALID", `Duplicate theme plugin ${id}.`, { source: server })
    active.add(id)
    const client = ["ts", "tsx", "js", "jsx", "mts", "mjs", "cts", "cjs"]
      .map((extension) => `site/plugins/${id}.client.${extension}`)
      .filter((path) => inventory.has(path))
    if (client.length > 1)
      throw new DocsError("DOCS_SITE_INVALID", "Keep one client entry per theme plugin.", {
        source: server,
      })
    return [{ id, server, client: client[0] }]
  })
}
