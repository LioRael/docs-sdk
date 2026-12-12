import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { createProjectionCache } from "@docs-sdk-dev/core"
import {
  capture,
  createPageAssemblyCache,
  prepareProjectAnalysis,
} from "@docs-sdk-dev/node/internal/project"
import { prepareDevRoute, siteBasePath } from "@docs-sdk-dev/node/internal/site-build"
import { siteViteConfig } from "./vite-options.js"
import { withLiveThemeStyles } from "./web.js"
import { openSiteRequestHandler } from "./site-server.js"

export async function openDevRoutes(
  root: string,
  stateRoot: string,
  transform: (revision: string) => (html: string, status: number) => string,
) {
  const snapshot = await capture(root)
  const analysis = await prepareProjectAnalysis(root, snapshot, {
    includeDrafts: true,
    projections: createProjectionCache(),
    sourceAssemblies: createPageAssemblyCache({ declarationRoot: stateRoot }),
  })
  const { definition } = analysis
  if (
    definition.access ||
    definition.assetAccess ||
    definition.site?.access ||
    siteViteConfig(definition.site) ||
    definition.publication ||
    definition.registry?.ordered.some((extension) => extension.events) ||
    analysis.model.pages.length < 2
  )
    return
  const basePath = siteBasePath(definition.site?.url)
  await mkdir(stateRoot, { recursive: true })
  const staging = await mkdtemp(join(stateRoot, "preview-"))
  async function compile(route: string) {
    const documents = await analysis.model.compile({ previewRoute: route })
    const prepared = await prepareDevRoute(
      root,
      stateRoot,
      staging,
      snapshot,
      definition,
      documents,
      route,
      withLiveThemeStyles,
    )
    if (!prepared) return
    const { revision, files } = prepared
    const directory = join(staging, revision)
    const handler = await openSiteRequestHandler(root, directory, {
      stateRoot: staging,
      transformHtml: transform(revision),
    })
    await analysis.commitSources()
    const mount = { directory, basePath, protected: false, handler }
    for (const file of files) assets.set("/" + file, mount)
    return mount
  }
  const assets = new Map<string, NonNullable<Awaited<ReturnType<typeof compile>>>>()
  const pages = new Map<string, ReturnType<typeof compile>>()
  let pending = Promise.resolve()
  return {
    async resolve(url: URL) {
      if (!url.pathname.startsWith(basePath + "/")) return
      const path = decodeURIComponent(url.pathname.slice(basePath.length))
      const asset =
        path === "/assets/__docs-live-islands.css"
          ? "/assets/" + url.searchParams.get("asset")
          : path
      if (assets.has(asset)) return assets.get(asset)
      if (path.startsWith("/search/") || path.startsWith("/__docs/")) return
      const route = path.endsWith("/index.html")
        ? path.slice(0, -10)
        : path.endsWith("/")
          ? path
          : path + "/"
      if (route !== path && !path.endsWith("/index.html") && path.split("/").at(-1)?.includes("."))
        return
      const cached = pages.get(route)
      if (cached) return cached
      // Bound temporary SSR bundles. Beyond the first few visits, amortize a full build.
      if (pages.size >= 4) return
      const page = pending.then(() => compile(route))
      pages.set(route, page)
      pending = page.then(
        () => {},
        () => {},
      )
      return page
    },
    settled: () => pending,
    async close() {
      await pending
      await rm(staging, { recursive: true, force: true })
    },
  }
}
