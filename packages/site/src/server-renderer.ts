import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput } from "./adapter.js"

type Site = SitePageRenderInput["site"]
type Assets = SitePageRenderInput["assets"]
export type { SiteSsrInput } from "@docs-sdk-dev/node/internal/web-adapter"
import type { SiteSsrInput } from "@docs-sdk-dev/node/internal/web-adapter"
import type { AccessDefinition } from "@docs-sdk-dev/core/access"

interface StoredPage {
  route: string
  document: number
  settings: [string, number][]
}
interface ServerPublication {
  format: 1
  buildRevision: string
  protected?: boolean
  og?: SiteSsrInput["og"]
  assets: Assets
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
  return {
    format: 1,
    buildRevision: input.revision,
    assets,
    documentCount: input.documents.length,
    documents,
    settings,
    pages,
    ...(input.protected && { protected: true }),
    ...(input.og && { og: input.og }),
  }
}

/** Package the same compiled theme and renderer used by the static build for deployment in a Node host. */
export async function prepareSiteSsrBundle(directory: string, entry: string) {
  return (await bundleServerFile(directory, entry, "render", true)).revision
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
      | import("@docs-sdk-dev/node/internal/config").DocsConfig
      | import("@docs-sdk-dev/node/internal/config").DocsConfigFactory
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
export async function prepareSiteSsr(directory: string, input: SiteSsrInput, assets: Assets) {
  await writeFile(join(directory, "manifest.json"), JSON.stringify(publication(input, assets)))
}

/** Load a trusted server build once, then render any published route through its complete Site shell. */
export async function openSiteSsr(directory: string, expectedRevision: string) {
  const stored: ServerPublication = JSON.parse(
    await readFile(join(directory, "manifest.json"), "utf8"),
  )
  if (stored.format !== 1 || stored.buildRevision !== expectedRevision)
    throw new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "The server build does not match the selected documentation revision.",
    )
  const url = pathToFileURL(join(directory, "render.mjs"))
  url.searchParams.set("revision", expectedRevision)
  const { htmlPage } = (await import(url.href)) as {
    htmlPage(
      document: Document,
      documents: Document[],
      revision: string,
      assets: Omit<Assets, "script"> & { script?: string },
      site: Site,
    ): string
  }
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
  const render = (route: string, saveData?: boolean) => {
    const page = pages.get(route)
    return (
      page &&
      htmlPage(
        page.document,
        documents,
        stored.buildRevision,
        stored.assets,
        saveData ? { ...page.site, saveData } : page.site,
      )
    )
  }
  return Object.assign(render, {
    protected: stored.protected === true,
    og: stored.og,
    request(document: Document, visible: Document[], site: Site) {
      return htmlPage(
        document,
        visible,
        stored.buildRevision,
        { ...stored.assets, script: undefined },
        site,
      )
    },
  })
}
