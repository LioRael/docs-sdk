import { createHash } from "node:crypto"
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { openStart, startFile } from "./start.js"
import { pathToFileURL } from "node:url"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput } from "./adapter.js"
import {
  createDimensionInspector,
  type PersistenceAdapter,
  type PersistenceMigration,
} from "@docs-sdk-dev/reader"
import {
  contextDimensionBindings,
  createContextSnapshot,
  createRequestContextSnapshot,
  type ContextSnapshot,
} from "@docs-sdk-dev/web/context-bridge"

type Site = SitePageRenderInput["site"]
type Assets = SitePageRenderInput["assets"]
type RequestPreferences = {
  url: URL
  cookie?: string
  account?: string
  signal?: AbortSignal
  headers?: Headers
}
type RequestRender = { html: string; personalized: boolean }
export type { SiteSsrInput } from "@docs-sdk-dev/node/internal/site-build"
import type { SiteSsrInput } from "@docs-sdk-dev/node/internal/site-build"
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import {
  projectedCodeBlocks,
  type ProjectedCodeBlock,
} from "@docs-sdk-dev/node/internal/web-serving"

interface StoredPage {
  route: string
  document: number
  settings: [string, number][]
}
type StoredCodeBlocks = [
  document: number,
  section: number,
  artifact: number,
  blocks: ProjectedCodeBlock[],
]

interface ServerPublication {
  format: 1
  buildRevision: string
  protected?: boolean
  solidStart?: true
  og?: SiteSsrInput["og"]
  assets: Omit<Assets, "codeBlocks">
  codeBlocks?: StoredCodeBlocks[]
  documents: Document[]
  documentCount: number
  settings: unknown[]
  pages: StoredPage[]
}

function publication(input: SiteSsrInput, assets: Assets): ServerPublication {
  const documents = [...input.documents]
  const indices = new Map(documents.map((document, index) => [document.key, index]))
  const settings: unknown[] = []
  const byIdentity = new Map<unknown, number>()
  const byContents = new Map<string, number>()
  // A scoped manifest can contain every document. Serialize the shared object once. Equivalent
  // per-page context objects share an entry too, even if the compiler allocated them separately.
  function setting(value: unknown) {
    const known = byIdentity.get(value)
    if (known !== undefined) return known
    const json = JSON.stringify(value)
    let index = byContents.get(json)
    if (index === undefined) {
      index = settings.length
      byContents.set(json, index)
      settings.push(value)
    }
    byIdentity.set(value, index)
    return index
  }
  const pages = input.pages.map(({ route, document, site }) => {
    let index = indices.get(document.key)
    if (index === undefined) {
      index = documents.length
      indices.set(document.key, index)
      documents.push(document)
    }
    return {
      route,
      document: index,
      settings: Object.entries(site)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]): [string, number] => [key, setting(value)]),
    }
  })
  // Dev requests use highlightHtml's per-artifact scanner. Keep production SSR precomputed.
  const codeBlocks = input.requestOnly ? [] : collectCodeBlocks(documents)

  return {
    format: 1,
    buildRevision: input.revision,
    assets: { ...assets, compileCode: false },
    ...(codeBlocks.length && { codeBlocks }),
    documentCount: input.documents.length,
    documents,
    settings,
    pages,
    ...(input.protected && { protected: true }),
    ...(input.og && { og: input.og }),
  }
}

function collectCodeBlocks(documents: Document[]) {
  const codeBlocks: StoredCodeBlocks[] = []
  const seen = new Set<string>()
  for (const [page, document] of documents.entries())
    for (const [section, row] of document.sections.entries())
      for (const [artifact, { html }] of row.artifacts.entries()) {
        if (!html.includes("<pre") || seen.has(html)) continue
        seen.add(html)
        codeBlocks.push([page, section, artifact, projectedCodeBlocks(html)])
      }

  return codeBlocks
}

/** Package the same compiled theme and renderer used by the static build for deployment in a Node host. */
export async function prepareSiteSsrBundle(directory: string, entry: string, solidStart: boolean) {
  const renderer = await bundleServerFile(directory, entry, "render", true)
  if (!solidStart) return renderer.revision
  const start = join(directory, startFile)
  await copyFile(join(dirname(entry), startFile), start)
  return createHash("sha256")
    .update(renderer.revision)
    .update(await readFile(start))
    .digest("hex")
}

export function prepareSiteAccessBundle(directory: string, entry: string) {
  return bundleServerFile(directory, entry, "access", false)
}

async function bundleServerFile(
  directory: string,
  entry: string,
  name: string,
  bundleDependencies: boolean,
) {
  const { build } = await import("vite")
  const outDir = resolve(directory)
  const renderer = resolve(entry)
  await mkdir(outDir, { recursive: true })
  const result = await build({
    root: dirname(renderer),
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    ssr: {
      ...(bundleDependencies && { noExternal: true as const }),
      resolve: { conditions: ["node", "module", "production"] },
    },
    build: {
      ssr: renderer,
      outDir,
      emptyOutDir: false,
      minify: false,
      target: "node22",
      rolldownOptions: {
        experimental: { attachDebugInfo: "none" },
        output: { entryFileNames: name + ".mjs", chunkFileNames: "chunks/[name]-[hash].mjs" },
      },
    },
  })
  const paths = new Set<string>()
  const localInputs = new Set<string>()
  for (const bundle of Array.isArray(result) ? result : [result]) {
    if (!("output" in bundle)) throw new Error("The SSR build must emit a server bundle.")
    for (const file of bundle.output) {
      paths.add(file.fileName)
      if (file.type === "chunk")
        for (const id of Object.keys(file.modules))
          if (id.startsWith(dirname(renderer) + sep))
            localInputs.add(relative(dirname(renderer), id.split("?")[0]!).split(sep).join("/"))
    }
  }
  const entries = await Promise.all(
    [...paths].sort().map(async (name) => [
      name,
      createHash("sha256")
        .update(await readFile(join(outDir, name)))
        .digest("hex"),
    ]),
  )
  return {
    revision: createHash("sha256").update(JSON.stringify(entries)).digest("hex"),
    localInputs,
  }
}

export async function openSiteAccess(
  directory: string,
  environmentNames: readonly string[],
  revision: string,
): Promise<AccessDefinition> {
  const url = pathToFileURL(join(directory, "auth/access.mjs"))
  url.searchParams.set("revision", revision)
  const { default: config } = (await import(url.href)) as {
    default:
      | import("@docs-sdk-dev/node/config").DocsConfig
      | import("@docs-sdk-dev/node/config").DocsConfigFactory
  }
  const environment = Object.fromEntries(
    environmentNames.map((name) => [name, process.env[name] ?? null]),
  )
  const { access } = typeof config === "function" ? await config({ environment }) : config
  if (!access)
    throw new DocsError(
      "DOCS_ACCESS_INVALID",
      "The published Site is missing its server access definition.",
    )
  return access
}

/** Attach the revision-bound render inputs after the host has computed the complete build identity. */
export async function prepareSiteSsr(
  directory: string,
  input: SiteSsrInput,
  assets: Assets,
  solidStart: boolean,
) {
  const published = publication(input, assets)
  if (solidStart) published.solidStart = true
  await writeFile(join(directory, "manifest.json"), JSON.stringify(published))
}

/** Load a trusted server build once, then render any published route through its complete Site shell. */
export async function openSiteSsr(directory: string, expectedRevision: string) {
  const stored = JSON.parse(
    await readFile(join(directory, "manifest.json"), "utf8"),
  ) as ServerPublication
  if (stored.format !== 1 || stored.buildRevision !== expectedRevision)
    throw new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "The server build does not match the selected documentation revision.",
    )
  const url = pathToFileURL(join(directory, "render.mjs"))
  url.searchParams.set("revision", expectedRevision)
  const { htmlPage, loadPersistenceModules } = (await import(url.href)) as {
    htmlPage(
      document: Document,
      documents: Document[],
      revision: string,
      assets: Omit<Assets, "script"> & { script?: string },
      site: Site,
      snapshot?: ContextSnapshot,
    ): string
    loadPersistenceModules?: () => Promise<{
      adapters: readonly PersistenceAdapter[]
      migrations: Readonly<Record<string, PersistenceMigration>>
    }>
  }
  const start = stored.solidStart ? await openStart(directory, expectedRevision) : undefined
  const codeBlocks = new Map(
    stored.codeBlocks?.map(([page, section, artifact, blocks]) => [
      stored.documents[page]!.sections[section]!.artifacts[artifact]!.html,
      blocks,
    ]),
  )
  const publishedAssets = { ...stored.assets, codeBlocks }
  const documents = stored.documents.slice(0, stored.documentCount)
  const pages = new Map(
    stored.pages.map((page) => [
      page.route,
      {
        document: stored.documents[page.document]!,
        site: Object.fromEntries(
          page.settings.map(([key, index]) => [key, stored.settings[index]]),
        ) as Site,
      },
    ]),
  )
  const registries = new WeakMap<
    NonNullable<Site["dimensionManifest"]>,
    ReturnType<typeof createDimensionInspector>["registry"]
  >()
  async function resolveSnapshot(document: Document, site: Site, request?: RequestPreferences) {
    if (!site.context || !request) return
    const contract = {
      ...site.context,
      keys: site.context.keys.map((key) => (key.url === undefined ? { ...key, url: false } : key)),
    }
    const identity = document.identity
    const manifest = site.dimensionManifest
    let registry = manifest && registries.get(manifest)
    if (!registry && manifest) {
      registry = createDimensionInspector(manifest).registry
      registries.set(manifest, registry)
    }
    const axes = registry?.definitions(identity) ?? []
    const bindings = contextDimensionBindings(contract, axes)
    const options = {
      edition: identity.dimensions,
      identity: { scope: identity.scope, document: identity },
      bindings,
      urlKeys: axes
        .filter((axis) => axis.url !== false && Object.hasOwn(bindings, axis.name))
        .map(({ name }) => name),
      url: request.url,
    }
    const policy = contract.keys.flatMap((key) => {
      const persistence = bindings[key.id]?.policy ?? key.persistence
      return persistence && !contract.locked?.includes(key.id) ? [persistence] : []
    })
    if (!site.persistenceId || !policy.length)
      return request.url.search
        ? { snapshot: await createContextSnapshot(contract, options) }
        : undefined
    const modules = await loadPersistenceModules?.()
    const supported = new Set(["cookie", ...(modules?.adapters.map(({ id }) => id) ?? [])])
    const personalized = policy.some((persistence) =>
      supported.has(typeof persistence === "string" ? persistence : persistence.adapter),
    )
    if (!personalized)
      return request.url.search
        ? { snapshot: await createContextSnapshot(contract, options) }
        : undefined
    return {
      personalized,
      snapshot: await createRequestContextSnapshot(contract, {
        ...options,
        projectId: site.persistenceId,
        account: request.account,
        signal: request.signal,
        cookie: request.cookie,
        ...modules,
      }),
    }
  }
  async function renderPage(
    document: Document,
    visible: Document[],
    assets: Omit<Assets, "script"> & { script?: string },
    site: Site,
    request: RequestPreferences,
  ): Promise<RequestRender> {
    const { personalized, snapshot } = (await resolveSnapshot(document, site, request)) ?? {}
    const html = () => htmlPage(document, visible, stored.buildRevision, assets, site, snapshot)
    return {
      personalized: personalized === true,
      html: start
        ? await start(
            new Request(request.url, { headers: request.headers, signal: request.signal }),
            html,
          )
        : html(),
    }
  }

  function render(route: string, saveData?: boolean): string | undefined
  function render(
    route: string,
    saveData: boolean,
    request: RequestPreferences,
  ): Promise<RequestRender | undefined>
  function render(
    route: string,
    saveData?: boolean,
    request?: RequestPreferences,
  ): string | undefined | Promise<RequestRender | undefined> {
    const page = pages.get(route)
    if (!page) return request ? Promise.resolve(undefined) : undefined
    const site = saveData ? { ...page.site, saveData } : page.site
    return request
      ? renderPage(page.document, documents, publishedAssets, site, request)
      : htmlPage(page.document, documents, stored.buildRevision, publishedAssets, site)
  }

  function request(document: Document, visible: Document[], site: Site): string
  function request(
    document: Document,
    visible: Document[],
    site: Site,
    input: RequestPreferences,
  ): Promise<RequestRender>
  function request(
    document: Document,
    visible: Document[],
    site: Site,
    input?: RequestPreferences,
  ) {
    const assets = { ...publishedAssets, script: undefined }
    return input
      ? renderPage(document, visible, assets, site, input)
      : htmlPage(document, visible, stored.buildRevision, assets, site)
  }

  return Object.assign(render, {
    hasPage: (route: string) => pages.has(route),
    protected: stored.protected === true,
    og: stored.og,
    request,
  })
}
