import { isJsonValue, record } from "@docs-sdk-dev/reader/content-schema"
import { type Snapshot } from "./project-snapshot.js"
import type { PageDiscoveryInput, Provenance, AuthoredPageData } from "@docs-sdk-dev/core"
import { type ProjectDefinition } from "./load-config.js"
import { filePattern, projectResourceFile } from "@docs-sdk-dev/core/resources"
import { posix, resolve } from "node:path"
import { DocsError, discoverPages, isNavigationDefinition } from "@docs-sdk-dev/core"
import { isConventionExample } from "@docs-sdk-dev/core/sources"
import {
  expandRouteParameters,
  loadRouteParameters,
  type ReadRouteSource,
} from "./route-parameters.js"
import { folderInput } from "./folder-metadata.js"
import { inspectPageModules, authorModule, pageModuleData } from "./page-modules.js"
import { digest } from "./digest.js"
import { realpath } from "node:fs/promises"
import { enableConfigModules, loaderFor, verifyModuleInputs } from "./project-loader.js"
import { pathToFileURL } from "node:url"

/** The scoped content root. The flat content convention uses the same discovery and navigation pipeline. */
export const pagesDirectory = "content/pages"
interface ProjectDiscoveryState {
  inputs: readonly PageDiscoveryInput[]
  nativeViews?: ReadonlyMap<string, readonly Provenance[]>
  routeSources?: Awaited<ReturnType<typeof loadRouteParameters>>
  expanded?: readonly PageDiscoveryInput[]
  titles?: ReturnType<typeof discoverPages>["titles"]
}
const discoveryStates = new WeakMap<Snapshot, ProjectDiscoveryState>()

function discoveryState(snapshot: Snapshot): ProjectDiscoveryState {
  const previous = discoveryStates.get(snapshot)
  if (previous) return previous
  const state: ProjectDiscoveryState = { inputs: localPageInputs(snapshot) }
  discoveryStates.set(snapshot, state)
  return state
}

export async function prepareRouteSources(snapshot: Snapshot, read: ReadRouteSource) {
  const state = discoveryState(snapshot)
  state.routeSources = await loadRouteParameters(state.inputs, read)
  state.expanded = state.routeSources.expanded
  state.titles = undefined
}
const contentDeclarations =
  /^(?:collections|components|connections|contexts|contracts|extensions|sources|templates|views|resources|assets|evals|profiles)\//
/** A native theme belongs to the rendering host even when it lives beside authored pages. */
export function scopedThemeFile(file: string) {
  const match = /^((?:[^/]+\/)+(?:_theme|[^/]+\.theme))(?:\.(solid|react))?\.tsx$/.exec(file)
  if (match) return { key: match[1]!, framework: match[2] }
}
/** A section companion shares an authored document's stem and names one template section. */
export function sectionCompanion(file: string) {
  const match = /^(.+)\.([a-zA-Z0-9_-]+)\.section\.mdx?$/.exec(file)
  return match && { owner: match[1]!, section: match[2]! }
}

function bodyRendererFile(source: string) {
  return source.replace(/(?:\.doc\.json|\.mdx?|\.json)$/, ".render.tsx")
}

export function bodyRenderer(snapshot: Snapshot, source: string) {
  if (!/\.(?:mdx?|json)$/.test(source) || snapshot.files.get(source)?.git) return
  const module = bodyRendererFile(source)
  const captured = snapshot.files.get(module)
  if (captured && !captured.git) return { module, semantic: true, bodyOnly: true } as const
}

function createPageDiscovery(
  config?: ProjectDefinition["pageDiscovery"],
  mode: "page" | "example" = "page",
) {
  const includes = config?.include?.map(filePattern)
  const excludes = config?.exclude?.map(filePattern)
  return (source: string) => {
    const standard = source.startsWith(pagesDirectory + "/")
    const direct =
      source.startsWith("content/") &&
      !standard &&
      !contentDeclarations.test(source.slice("content/".length))
    if (includes?.length ? !includes.some((pattern) => pattern.test(source)) : !standard && !direct)
      return
    if (excludes?.some((pattern) => pattern.test(source))) return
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
      return
    if (
      projectResourceFile(source) ||
      scopedThemeFile(source) ||
      sectionCompanion(source) ||
      source === "content/documentation.module.ts" ||
      (mode === "example"
        ? !isConventionExample(original)
        : isConventionExample(original) || !/\.(?:mdx?|json|tsx?)$/.test(source)) ||
      source.endsWith(".data.json") ||
      source.endsWith(".render.tsx") ||
      /\.meta\.(?:ts|json)$/.test(source)
    )
      return
    const local =
      mode === "page" && config?.map ? config.map({ file: source, path: original }) : original
    if (local === undefined) return
    if (
      !local ||
      local.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\\\x00-\x1f]/.test(local)
    )
      throw new DocsError("DOCS_PAGE_INVALID", "A discovery mapping needs a relative page path.", {
        source,
      })
    return { local, original, standard }
  }
}

/** Find colocated examples without reclassifying framework-suffixed files as page modules. */
export function colocatedExamplePath(config?: ProjectDefinition["pageDiscovery"]) {
  const discover = createPageDiscovery(config, "example")
  return (file: string) =>
    file.startsWith("content/examples/") ? undefined : discover(file)?.original
}

export function projectAuthoringPaths(config?: ProjectDefinition["pageDiscovery"]) {
  const discover = createPageDiscovery(config)
  const isPage = (file: string) => /\.mdx?$/.test(file) && discover(file) !== undefined
  const isAuthoring = (file: string) =>
    isPage(file) ||
    projectResourceFile(file) !== undefined ||
    scopedThemeFile(file) !== undefined ||
    /^content\/.+\.(?:json|[cm]?[jt]sx?)$/.test(file) ||
    /^docs\.config\.[cm]?[jt]s$/.test(file) ||
    discover(file) !== undefined
  return { isPage, isAuthoring }
}

function pageMetadata(snapshot: Snapshot, source: string, modules?: ReadonlyMap<string, string>) {
  if (!/\.(?:mdx?|json|tsx?)$/.test(source) || /(?:^|\/)_?meta\.(?:ts|json)$/.test(source)) return
  const stem = source.replace(/(?:\.doc\.json|\.[^.]+)$/, "")
  const script = stem + ".meta.ts"
  const json = stem + ".meta.json"
  const scriptFile = snapshot.files.get(script)
  const jsonFile = snapshot.files.get(json)
  if (scriptFile && jsonFile)
    throw new DocsError("DOCS_RESOURCE_CONFLICT", "Choose one metadata declaration for the page.", {
      source,
    })
  const file = scriptFile ?? jsonFile
  if (!file) return
  const path = scriptFile ? script : json
  const text = modules?.get(path) ?? folderInput(path, file).text
  let fields: unknown
  try {
    fields = JSON.parse(text)
  } catch {
    fields = undefined
  }
  if (!record(fields))
    throw new DocsError("DOCS_PAGE_INVALID", "Expected a page metadata object.", { source: path })
  return { fields, source: path, revision: file.revision }
}

function localPageInputs(
  snapshot: Snapshot,
  config?: ProjectDefinition["pageDiscovery"],
  folderModules?: ReadonlyMap<string, string>,
): PageDiscoveryInput[] {
  const discover = createPageDiscovery(config)
  return [...snapshot.files].flatMap(([source, file]) => {
    const candidate = discover(source)
    if (!candidate) return []
    const { original, standard } = candidate
    let { local } = candidate
    if (/(?<!\.doc)\.json$/.test(local) && !/(?:^|\/)_?meta\.json$/.test(local)) {
      let value: unknown
      try {
        value = JSON.parse(file.text)
      } catch {
        return []
      }
      if (
        !record(value) ||
        typeof value.kind !== "string" ||
        !["document", "template", "overlay"].includes(value.kind)
      )
        return []
      local = local.replace(/\.json$/, ".doc.json")
    }
    const path = pagesDirectory + "/" + local
    const metadata = folderModules?.get(source)
    return [
      {
        ...(metadata === undefined
          ? folderInput(path, file, source)
          : { path: path.replace(/\.ts$/, ".json"), text: metadata, source }),
        pageMetadata: pageMetadata(snapshot, source, folderModules),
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
export const snapshotFiles = (snapshot: Snapshot) => discoveryState(snapshot).inputs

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

const plainDirectoryProjects = new WeakSet<ProjectDefinition>()
const plainDirectorySnapshots = new WeakSet<Snapshot>()
export function markPlainDirectory(project: ProjectDefinition, snapshot: Snapshot) {
  plainDirectoryProjects.add(project)
  plainDirectorySnapshots.add(snapshot)
}

export const isPlainDirectory = (project: ProjectDefinition) => plainDirectoryProjects.has(project)
export const nativeViewProvenance = (snapshot: Snapshot) => discoveryState(snapshot).nativeViews

export function discoveredProjectPages(
  snapshot: Snapshot,
  candidate?: { file: string; text: string },
  allowDirectory = false,
  config?: ProjectDefinition["pageDiscovery"],
  {
    explicitFiles,
    metadataOnly,
  }: { explicitFiles?: ReadonlySet<string>; metadataOnly?: boolean } = {},
) {
  const state = discoveryState(snapshot)
  const excludesInputs =
    explicitFiles?.size && state.inputs.some(({ source }) => source && explicitFiles.has(source))
  const standard = excludesInputs
    ? state.inputs.filter(({ source }) => !source || !explicitFiles?.has(source))
    : state.inputs
  let files = standard
  if (
    allowDirectory &&
    !standard.length &&
    !snapshot.files.has("docs.config.ts") &&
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
    const companion = pageMetadata(snapshot, candidate.file)
    files = [...files, ...candidateInput.map((input) => ({ ...input, pageMetadata: companion }))]
  }
  const expanded =
    !candidate && files === state.inputs
      ? (state.expanded ??= expandRouteParameters(files, state.routeSources?.lookup))
      : expandRouteParameters(
          candidate
            ? files.map((file) =>
                candidate.file === (file.source ?? file.path)
                  ? { ...file, text: candidate.text }
                  : file,
              )
            : files,
          state.routeSources?.lookup,
        )
  return discoverPages(
    metadataOnly
      ? expanded.filter(({ path }) => /(?:^|\/)(?:_?meta\.json|_meta\.ts)$/.test(path))
      : expanded,
    pagesDirectory,
    { generated: true },
  )
}
export function registerFolderNavigation(snapshot: Snapshot, definition: ProjectDefinition) {
  const mayContainNavigation = ({ path, text }: { path: string; text: string }) => {
    if (!/(?:^|\/)_?meta\.json$/.test(path)) return false
    try {
      const data: unknown = JSON.parse(text)
      return record(data) && Array.isArray(data.pages) && data.pages.some(isNavigationDefinition)
    } catch {
      return false
    }
  }
  if (
    !discoveryState(snapshot).inputs.some(mayContainNavigation) &&
    !(
      isPlainDirectory(definition) &&
      [...snapshot.files].some(
        ([path, file]) =>
          /(?:^|\/)_?meta\.ts$/.test(path) || mayContainNavigation({ path, text: file.text }),
      )
    )
  )
    return
  const { folderNavigation } = discoveredProjectPages(
    snapshot,
    undefined,
    isPlainDirectory(definition),
    definition.pageDiscovery,
    {
      explicitFiles: new Set(
        [...(definition.pages ?? []), ...(definition.federation?.pages ?? [])].map(
          ({ file }) => file,
        ),
      ),
    },
  )
  if (!folderNavigation.length) return
  const navigation = definition.site?.navigation
  const viewSources = { ...navigation?.viewSources }
  for (const { id, source } of folderNavigation) {
    if (Object.hasOwn(navigation?.views ?? {}, id))
      throw new DocsError("DOCS_RESOURCE_CONFLICT", "Duplicate navigation view " + id, { source })
    viewSources[id] = source
  }
  definition.site = {
    ...definition.site,
    navigation: { ...navigation, viewSources, folderViews: folderNavigation },
  }
  const resourceOrigins = definition.resourceOrigins
  definition.resourceOrigins = () => [
    ...(resourceOrigins?.() ?? []),
    ...folderNavigation.map(({ id, source }) => ({
      kind: "navigation" as const,
      id,
      file: source,
    })),
  ]
}

/** Folder titles from `_meta.json` files, by scope. */
export function pageTitles(snapshot: Snapshot) {
  const state = discoveryState(snapshot)
  return (state.titles ??= discoveredProjectPages(
    snapshot,
    undefined,
    plainDirectorySnapshots.has(snapshot),
    undefined,
    { metadataOnly: true },
  ).titles)
}

async function loadFolderModules(snapshot: Snapshot, definition: ProjectDefinition, root: string) {
  const modules = new Map<string, string>()
  if (isPlainDirectory(definition)) return modules
  const discover = createPageDiscovery(definition.pageDiscovery)
  const executable: string[] = []
  const pageScripts = new Set(
    [...snapshot.files.keys()]
      .filter((path) => /\.(?:mdx?|json|tsx?)$/.test(path) && discover(path))
      .map((path) => path.replace(/(?:\.doc\.json|\.[^.]+)$/, ".meta.ts")),
  )
  for (const [path, file] of snapshot.files) {
    if (
      file.git ||
      (!pageScripts.has(path) && (!/(?:^|\/)_?meta\.ts$/.test(path) || !discover(path)))
    )
      continue
    try {
      folderInput(path, file)
    } catch (error) {
      if (!(error instanceof DocsError) || error.code !== "DOCS_PAGE_INVALID") throw error
      executable.push(path)
    }
  }
  if (!executable.length) return modules
  const manifest: unknown = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}")
  if (!record(manifest) || manifest.type !== "module") enableConfigModules()
  const directory = await realpath(root)
  const scope = await loaderFor(directory, snapshot, "docs-config-folders-")
  await scope.use(
    async (loader) => {
      for (const path of executable) {
        const loaded: unknown = await loader.import(
          pathToFileURL(resolve(directory, path)).href,
          import.meta.url + "?docs-config-entry",
        )
        const value = record(loaded) ? loaded.default : undefined
        if (!record(value) || !isJsonValue(value))
          throw new DocsError("DOCS_PAGE_INVALID", "Expected serializable metadata.", {
            source: path,
          })
        modules.set(path, JSON.stringify(value))
      }
    },
    () => verifyModuleInputs(scope, directory, snapshot),
  )
  return modules
}

export async function discoveredCodePages(
  snapshot: Snapshot,
  definition: ProjectDefinition,
  moduleDirectory: string,
) {
  const explicitFiles = new Set(definition.pages?.map(({ file }) => file))
  const folderModules = await loadFolderModules(snapshot, definition, moduleDirectory)
  const inputs = localPageInputs(snapshot, definition.pageDiscovery, folderModules).filter(
    ({ source }) => !source || !explicitFiles.has(source),
  )
  const paths = localAuthorCandidates(snapshot, inputs)
  const views = [...(definition.pages?.map((page) => page.nativeView?.module) ?? [])].filter(
    (path): path is string => typeof path === "string",
  )
  for (const source of [...inputs.map(({ source, path }) => source ?? path), ...explicitFiles]) {
    const view = bodyRenderer(snapshot, source)
    if (view) views.push(view.module)
  }
  const moduleRoot =
    paths.length || views.length ? await realpath(moduleDirectory) : moduleDirectory
  const receipts = new Map<string, readonly Provenance[]>()
  const modules = await inspectPageModules(snapshot.files, paths, true, {
    root: moduleRoot,
    modules: views,
    receipts,
  })
  if (!modules.size) {
    discoveryStates.set(snapshot, {
      inputs: inputs.filter((input) => !/\.tsx?$/.test(input.path)),
      nativeViews: receipts,
    })
    return
  }
  const manifest: unknown = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}")
  if (!record(manifest) || manifest.type !== "module") enableConfigModules()
  const replacements = new Map([...modules].map(([path, module]) => [path, module.code]))
  const scope = await loaderFor(moduleRoot, snapshot, "docs-config-pages-", replacements)
  const authored = new Map<string, AuthoredPageData>()
  await scope.use(
    async (loader) => {
      for (const [path, module] of modules) {
        const file = snapshot.files.get(path)!
        let data: unknown = {}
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
        if (!record(data))
          throw new DocsError("DOCS_PAGE_INVALID", "Expected the authored page module exports.", {
            source: path,
            line: module.range.start,
          })
        authored.set(path, pageModuleData(path, file, module, data))
      }
    },
    () => verifyModuleInputs(scope, moduleRoot, snapshot),
  )
  discoveryStates.set(snapshot, {
    inputs: inputs.flatMap((input) => {
      const data = authored.get(input.source!)
      return data ? [{ ...input, authored: data }] : /\.tsx?$/.test(input.path) ? [] : [input]
    }),
    nativeViews: receipts,
  })
}
