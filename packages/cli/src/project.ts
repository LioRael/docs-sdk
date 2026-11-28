import { lockfiles, ignoredInput, inputConfig, snapshotSelection } from "./snapshot-inputs.js"
import { mountGitSources } from "./source-operations.js"
import { AsyncLocalStorage } from "node:async_hooks"
import { createHash, randomUUID } from "node:crypto"
import { readFile, readdir, realpath, lstat } from "node:fs/promises"
import { resolve, relative, isAbsolute, sep, posix } from "node:path"
import { canonicalJson, runProviders, brokenLinks, defaultEditionRedirects, resolveRedirects, createCompiler, discoverPages, DocsError, editionPolicy, editionRoute, type EditionPolicy, type LocalizedText, validateConfig, type Document } from "@docs-sdk-dev/core"
import { fileURLToPath, pathToFileURL } from "node:url"
import { register, type NamespacedUnregister } from "tsx/esm/api"
import type { ProviderCacheStore, ContentProvider, ProviderReceipt, RelationContribution, Collection, EntityInput, Contract, ContractConfig, Provenance, ReadSource, Redirect, Template } from "@docs-sdk-dev/core"

export const digest = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex")


export async function capture(root: string) {
  const files = new Map<string, { text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }>()
  const publicAssets = new Map<string, Uint8Array>()
  const selection = await snapshotSelection(root)
  const names = selection?.environment
  const values: Record<string, string | null> = Object.create(null)
  for (const name of names ?? []) values[name] = process.env[name] ?? null
  const environment = names && { values: Object.freeze(values), revision: digest(canonicalJson(values)) }
  async function walk(directory: string) {
    const entries = await readdir(resolve(root, directory), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      if (ignoredInput(entry.name)) continue
      const path = directory ? `${directory}/${entry.name}` : entry.name
      if (selection && !selection.includes(path)) continue
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) {
        const bytes = path === inputConfig && selection ? selection.bytes : await readFile(resolve(root, path))
        const revision = digest(bytes)
        if (path.startsWith("public/")) publicAssets.set(path, bytes)
        let text: string | undefined
        files.set(path, { get text() { return text ??= bytes.toString("utf8") }, revision, bytes: () => new Uint8Array(bytes) })
      } else throw new DocsError("DOCS_PLAN_INCOMPLETE", "Unsupported project file type.", { source: path })
    }
  }
  await walk("")
  await mountGitSources(root, files)
  const inputs = [...files].map(([path, file]) => [path, file.revision])
  const revision = digest(JSON.stringify(environment ? [inputs, environment.revision] : inputs))
  return { files, publicAssets, revision, ...(environment && { environment }) }
}

export function snapshotSourceMap(snapshot: Snapshot) {
  return Object.fromEntries([...snapshot.files].map(([path, file]) => [path, file.revision]))
}

export async function projectPath(root: string, file: string, extension: ".json" | ".md" = ".json") {
  const path = resolve(root, file)
  const local = relative(root, path)
  if (isAbsolute(file) || local !== file || file.startsWith(`..${sep}`) || !file.endsWith(extension)
    || await realpath(path) !== resolve(await realpath(root), local) || !(await lstat(path)).isFile()) {
    throw new DocsError("DOCS_WRITE_CONFLICT", extension === ".json" ? "Expected a registered project JSON file." : "Expected a registered project Markdown file.", { source: file })
  }
  return path
}

export function toolchainState(inputs: ReadonlyMap<string, { revision: string }>) {
  const entries = lockfiles.flatMap(path => {
    const file = inputs.get(path)
    return file ? [[path, file.revision] as const] : []
  })
  return { lockfiles: Object.fromEntries(entries), toolchain: entries.length > 1 ? digest(JSON.stringify(entries)) : entries[0]?.[1] }
}

export type Snapshot = Awaited<ReturnType<typeof capture>>

/** Markdown and MDX files under this directory are pages; folders are scopes, `_meta.json` orders and names them. */
export const pagesDirectory = "content/pages"
export const snapshotFiles = (snapshot: Snapshot) => [...snapshot.files].filter(([path]) => path.startsWith(pagesDirectory + "/")).map(([path, file]) => ({ path, text: file.text }))
/** Folder titles from `_meta.json` files, by scope. */
export const pageTitles = (snapshot: Snapshot) => discoverPages(snapshotFiles(snapshot), pagesDirectory).titles
type Compilation = ReturnType<typeof createCompiler>
type Options = Parameters<Compilation["collection"]>[2]
/** Opt into dev reuse when the collection depends only on project code, the listed source reads and this revision. */
export function registerCollection<Data>(collection: Collection<Data>, cache?: { revision: string; inputs: readonly string[] }) {
  return {
    ...collection, ...(cache && { cache }),
    async compile(compiler: Compilation, options: Options) {
      return compiler.collection(collection, await collection.load(), options)
    },
  }
}
type ProjectDefinition = {
  entities?: readonly EntityInput[]
  relations?: readonly RelationContribution[]
  providers?: readonly ContentProvider[]
  providerReceipts?: readonly ProviderReceipt[]
  providerAssets?: ReadonlyMap<string, Uint8Array>
  collections: (read: ReadSource, entities: readonly EntityInput[]) => Record<string, {
    id: string; cache?: { revision: string; inputs: readonly string[] }; templateConfig?: string; template: Pick<Template<never>, "id" | "source" | "revision"> & {
      sections: readonly Pick<Template<never>["sections"][number], "id" | "title" | "required">[]
    };
    compile: (compiler: Compilation, options: Options) => Promise<Document[]>;
  }>;
  /**
   * Pages declared by hand, for files outside `content/pages`. Markdown and MDX files under `content/pages` are pages
   * without being listed here (see `discoverPages`).
   */
  pages?: readonly Parameters<Compilation["page"]>[0][];
  /** Severity overrides and reasoned exceptions for documentation contracts. */
  contracts?: ContractConfig;
  /** Additional deterministic checks over the compiled graph. */
  contractRules?: readonly Contract[];
  /**
   * The deployed site. `title` names it in page titles, the header and llms.txt (default "Documentation"); with a
   * `url`, builds write sitemap.xml and canonical links with absolute page URLs.
   */
  site?: { url?: string; title?: string; searchCode?: "include" | "exclude"; labels?: Record<string, Record<string, string>>;
    /** Where people edit a page's source, with {path} for its project path, such as https://github.com/o/r/edit/main/{path}. */
    editUrl?: string;
    /** The image link previews show: a site path to a file in public/ (absolute with `url`) or an absolute http(s) URL. */
    image?: string;
    /**
     * `sidebar: "section"` lists only the current section in the sidebar, with other sections and folders off the
     * current path as one link each. `"window"` also limits the siblings shown in a large folder.
     * `"all"` (the default) lists every section. `titles` names
     * sections and folders by scope, such as `{ reference: "API" }`, in the navigation and llms.txt.
     */
    navigation?: { sidebar?: "all" | "section" | "window"; titles?: Record<string, LocalizedText> } };
  /** URLs that moved. Builds publish a static redirect page at each `from`; impact reports old URLs left without one. */
  redirects?: readonly Redirect[];
  /**
   * The order edition URLs name dimensions in, such as `["version", "locale"]` (the default) for
   * `/cli/version/v2/locale/fr/install/`. Dimensions not listed follow alphabetically.
   */
  dimensions?: readonly string[];
  /** Default editions (with shorter URLs), offered locales, fallback to the default locale, and version entry pages. */
  editions?: EditionPolicy;
}

type ConfiguredProject = Omit<ProjectDefinition, "providerReceipts" | "providerAssets">
export type ProjectFactory = (inputs: { environment: Readonly<Record<string, string | null | undefined>> }) =>
  ConfiguredProject | Promise<ConfiguredProject>

/** Site-wide configuration evaluated by the project, including the visible folder labels and effective redirects. */
export function presentationRevision(site: ProjectDefinition["site"], redirects: readonly Redirect[], dimensions: ProjectDefinition["dimensions"],
  editions: ProjectDefinition["editions"], folderTitles: ReturnType<typeof pageTitles>) {
  return digest(canonicalJson({ site, redirects, dimensions, editions, folderTitles }))
}

/** Check the `dimensions` export: distinct lowercase names. */
export function projectDimensions(dimensions: unknown) {
  if (dimensions === undefined) return undefined
  if (!Array.isArray(dimensions) || dimensions.some(name => typeof name !== "string" || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name))
    || new Set(dimensions).size !== dimensions.length)
    throw new DocsError("DOCS_PROJECT_INVALID", "dimensions lists distinct dimension names, such as [\"version\", \"locale\"].",
      { source: "content/project.ts", field: "dimensions" })
  return dimensions as string[]
}
/** All routes the publisher redirects, including generated edition aliases. */
export function projectRedirects(documents: readonly Document[], declared: readonly Redirect[] = [], editions?: EditionPolicy, dimensions?: readonly string[]) {
  const from = declared.map(redirect => typeof redirect?.from === "string" && !redirect.from.endsWith("/") ? redirect.from + "/" : redirect?.from)
  return resolveRedirects([...declared, ...defaultEditionRedirects(documents, editionPolicy(editions), projectDimensions(dimensions), from)],
    documents.map(document => document.route))
}

/**
 * One module namespace per project revision. Within a namespace, files the project definition imports stay cached
 * under their URLs, so a long-running host (docs dev, docs mcp) would keep running an edited helper's old code. A few
 * recent namespaces stay registered so a load still in flight keeps its loader.
 */
const loaders = new Map<string, { loader: NamespacedUnregister; imports: Set<string> }>()
const collectionHostRevision = new WeakMap<ProjectDefinition, string>()

export async function loadProject(root: string, snapshot: Snapshot, candidate?: { file: string; text: string }, providerCache?: ProviderCacheStore): Promise<ProjectDefinition> {
  const entry = "content/project.ts"
  const file = snapshot.files.get(entry)
  if (!file) throw new DocsError("DOCS_SOURCE_MISSING", "Expected a project configuration.", { source: entry })
  const moduleRoot = await realpath(root)
  const key = digest(JSON.stringify([moduleRoot, snapshot.revision]))
  let scope = loaders.get(key)
  if (!scope) {
    const imports = new Set<string>()
    const loader = register({ namespace: `docs-sdk-${randomUUID()}`, onImport(url: string) {
      if (!url.startsWith("file:")) return
      const local = relative(moduleRoot, fileURLToPath(url)).split(sep).join("/")
      if (!local.startsWith("../") && !isAbsolute(local) && !local.split("/").some(ignoredInput)) imports.add(local)
    } })
    loaders.set(key, scope = { loader, imports })
    for (const [revision, old] of [...loaders].slice(0, -4)) {
      loaders.delete(revision)
      old.loader.unregister()
    }
  }
  let definition: ProjectDefinition
  try {
    const module = await scope.loader.import(pathToFileURL(resolve(root, entry)).href, import.meta.url)
    if (snapshot.environment && module.configureProject !== undefined) {
      if (typeof module.configureProject !== "function")
        throw new DocsError("DOCS_PROJECT_INVALID", "Expected a configureProject function.", { source: entry, field: "configureProject" })
      definition = await module.configureProject({ environment: snapshot.environment.values })
      if (typeof definition?.collections !== "function")
        throw new DocsError("DOCS_PROJECT_INVALID", "configureProject must return a project with a collections function.", { source: entry, field: "configureProject" })
    } else definition = module
    for (const source of scope.imports) {
      const captured = snapshot.files.get(source)
      if (!captured && snapshot.files.has(inputConfig))
        throw new DocsError("DOCS_SNAPSHOT_INPUT", "Declare this project module in docs.inputs.json.", { source })
      if (!captured || digest(await readFile(resolve(root, source))) !== captured.revision)
        throw new DocsError("DOCS_PLAN_STALE", "A project module changed after the snapshot was captured.", { source })
    }
  } catch (error) {
    // ESM caches module exports and import failures by URL, even after the source bytes are restored.
    if (loaders.get(key) === scope) {
      loaders.delete(key)
      await scope.loader.unregister()
    }
    throw error
  }
  // Local imports, project code, compiler settings and package locks affect source-backed generators.
  const imported = scope.imports
  const hostRevision = [...imported].every(path => snapshot.files.has(path)) ? digest(JSON.stringify([moduleRoot, ...(snapshot.environment ? [snapshot.environment.revision] : []), ...[...snapshot.files]
    .filter(([path]) => imported.has(path) || /\.[cm]?[jt]sx?$|(?:^|\/)(?:package(?:-lock)?\.json|bun\.lockb?|pnpm-lock\.yaml|yarn\.lock|tsconfig[^/]*\.json)$/.test(path))
    .map(([path, file]) => [path, file.revision])])) : undefined
  if (hostRevision) collectionHostRevision.set(definition, hostRevision)
  if (!definition.providers?.length) return definition
  const reuse = providerCache && hostRevision ? { cache: providerCache, hostRevision } : undefined
  const { entities, relations, receipts, assets } = await runProviders(definition.providers, async path => {
    if (candidate?.file === path) return { text: candidate.text, bytes: () => Buffer.from(candidate.text), revision: digest(candidate.text) }
    const input = snapshot.files.get(path)
    if (!input) throw new DocsError("DOCS_SOURCE_MISSING", "Provider input was absent in the project snapshot.", { source: path })
    return input
  }, digest, reuse)
  for (const receipt of receipts) {
    const error = receipt.diagnostics.find(item => item.severity === "error")
    if (error) throw new DocsError(error.code, error.message, { source: error.source ?? receipt.id, line: error.line })
  }
  const resolved = { ...definition, entities: [...definition.entities ?? [], ...entities], relations: [...definition.relations ?? [], ...relations], providerReceipts: receipts, providerAssets: assets }
  if (hostRevision) collectionHostRevision.set(resolved, hostRevision)
  return resolved
}

/** One previous generation of standalone pages. Each compile still checks global routes and links. */
export function createPageAssemblyCache() {
  type Page = Parameters<ReturnType<typeof createCompiler>["page"]>[0]
  let previous = new Map<string, Document>()
  const collections = new Map<string, { key: string; documents: Document[] }>()
  let collectionsReused = 0, collectionsCompiled = 0
  let reused = 0, compiled = 0
  return {
    stats: () => ({ reused, compiled }),
    collectionStats: () => ({ reused: collectionsReused, compiled: collectionsCompiled }),
    retainCollections(ids: string[]) {
      for (const id of collections.keys()) if (!ids.includes(id)) collections.delete(id)
    },
    async collection(id: string, key: string, compile: () => Promise<Document[]>) {
      const previous = collections.get(id)
      if (previous?.key === key) {
        collectionsReused++
        return structuredClone(previous.documents)
      }
      const documents = await compile()
      collectionsCompiled++
      collections.set(id, { key, documents: structuredClone(documents) })
      return documents
    },
    async assemble(pages: readonly Page[], compile: (page: Page) => Promise<Document>, key: (page: Page) => string) {
      const next = new Map<string, Document>()
      const documents = await Promise.all(pages.map(async page => {
        const identity = key(page)
        const cached = previous.get(identity)
        if (cached) {
          reused++
          next.set(identity, cached)
          return structuredClone(cached)
        }
        const document = await compile(page)
        compiled++
        next.set(identity, structuredClone(document))
        return document
      }))
      previous = next
      return documents
    },
  }
}

export function project(snapshot: Snapshot, definition: ProjectDefinition,
  candidate?: { file: string; text: string }, fragments?: Parameters<typeof createCompiler>[1], assemblies?: ReturnType<typeof createPageAssemblyCache>) {
  const restrictions = new AsyncLocalStorage<ReadonlySet<string>>()
  const read: ReadSource = async source => {
    const allowed = restrictions.getStore()
    if (allowed && !allowed.has(source))
      throw new DocsError("DOCS_SOURCE_MISSING", "Declare this collection input before using it.", { source })
    if (candidate?.file === source) return { text: candidate.text, revision: digest(candidate.text) }
    const file = snapshot.files.get(source)
    if (!file) throw new DocsError("DOCS_SOURCE_MISSING", "Source was absent in the project snapshot.", { source })
    return file
  }
  const registry = definition.collections(read, definition.entities ?? [])
  const policy = editionPolicy(definition.editions)
  // A discovered translation names the revision of its original, the same page in the default locale.
  const pages = [...discoverPages(snapshotFiles(snapshot), pagesDirectory).pages.map(({ translatedFrom, ...page }) => {
    const git = snapshot.files.get(page.file)?.git
    const input = git ? { ...page, git } : page
    if (translatedFrom === undefined) return input
    if (!policy.defaultLocale || page.dimensions?.locale === policy.defaultLocale)
      throw new DocsError("DOCS_PAGE_INVALID", policy.defaultLocale ? "translatedFrom marks a translation; this page is in the default locale."
        : "translatedFrom needs editions.defaultLocale in content/project.ts: the language originals are written in.", { source: page.file, field: "translatedFrom" })
    return { ...input, translation: { from: { locale: policy.defaultLocale }, revision: translatedFrom } }
  }), ...definition.pages ?? []]
  const dimensions = projectDimensions(definition.dimensions)
  const authorRoutes = new Map(pages.map(page => [page.file,
    editionRoute({ scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} }, ("slug" in page && page.slug) || page.id, dimensions)]))
  const linkRevision = digest(JSON.stringify([...authorRoutes]))
  const compiler = createCompiler(read, fragments, (source, url) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|[/?#])/i.test(url)) return url
    const [path, suffix] = /^([^?#]*)(.*)$/.exec(url)!.slice(1) as [string, string]
    const absolute = posix.normalize(posix.join(posix.dirname(source), path))
    const route = authorRoutes.get(absolute)
    if (!route) throw new DocsError("DOCS_REFERENCE_UNKNOWN", /\.mdx?$/.test(path) ? `No published route for ${url}.`
      : `${url} is a relative file link. Put the file in public/ and link it by its site path, such as /${posix.basename(path)}.`, { source })
    return route + suffix
  }, { dimensions, linkRevision })

  async function binding(id: string) {
    if (!Object.hasOwn(registry, id)) throw new DocsError("DOCS_TEMPLATE_UNKNOWN", `Unknown template binding ${id}.`)
    const collection = registry[id as keyof typeof registry]
    const file = collection.templateConfig
    const ids = collection.template.sections.map(section => section.id)
    let config: unknown = {}
    if (file) {
      try {
        config = JSON.parse((await read(file)).text)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", error.message, { source: file })
      }
    }
    return { collection, file, ids, config: validateConfig(ids, config, file ?? collection.template.source) }
  }

  async function templateRevision(template: { source: string; revision?: string }) {
    return template.revision ?? (await read(template.source)).revision
  }

  async function compile() {
    async function compileCollection(collection: (typeof registry)[string]) {
      const current = await binding(collection.id)
      const options = { config: current.config, definitionRevision: await templateRevision(collection.template) }
      const compile = () => collection.compile(compiler, options)
      if (!collection.cache) return compile()
      const { revision, inputs } = collection.cache
      const allowed = new Set(inputs)
      if (!revision || allowed.size !== inputs.length || inputs.some(input => !input))
        throw new DocsError("DOCS_PROJECT_INVALID", "A cached collection needs a revision and distinct input paths.", { source: collection.id })
      const captured = await Promise.all(inputs.map(async source => {
        const file = await read(source)
        return [source, file.revision, file.git]
      }))
      const checked = () => restrictions.run(allowed, compile)
      const host = collectionHostRevision.get(definition)
      if (!assemblies || !host) return checked()
      const key = digest(JSON.stringify([host, revision, captured, dimensions, linkRevision, options, definition.entities]))
      return assemblies.collection(collection.id, key, checked)
    }
    assemblies?.retainCollections(Object.values(registry).filter(collection => collection.cache).map(collection => collection.id))

    const standalone = assemblies
      ? await assemblies.assemble(pages, compiler.page, page => {
        const sourceRevision = candidate?.file === page.file ? digest(candidate.text) : snapshot.files.get(page.file)?.revision
        return JSON.stringify([dimensions, linkRevision, page, sourceRevision])
      })
      : await Promise.all(pages.map(page => compiler.page(page)))
    const documents: Document[] = [
      ...standalone,
      ...(await Promise.all(Object.values(registry).map(compileCollection))).flat(),
    ]
    const identities = new Set<string>()
    const routes = new Map<string, Document>()
    for (const document of documents) {
      if (identities.has(document.key) || routes.has(document.route.toLowerCase()))
        throw new DocsError("DOCS_DOCUMENT_DUPLICATE", `Duplicate identity or route for ${document.route}.`, { document: document.key })
      identities.add(document.key)
      routes.set(document.route.toLowerCase(), document)
    }
    const assetPaths = new Set([...snapshot.publicAssets.keys()].map(path => path.slice("public".length)))
    for (const path of definition.providerAssets?.keys() ?? []) assetPaths.add("/" + path)
    const [broken] = brokenLinks(documents, projectRedirects(documents, definition.redirects, definition.editions, dimensions),
      assetPaths, undefined, { checkImages: false })
    if (broken) throw new DocsError("DOCS_REFERENCE_UNKNOWN", `Unresolved documentation link ${broken.url}.`,
      { source: broken.source, section: broken.section, document: broken.document, line: broken.line })
    return documents
  }

  return { binding, compile, read, templateRevision, bindingsForFile: (file: string) => Object.values(registry)
    .filter(collection => collection.templateConfig === file).map(collection => collection.id) }
}
