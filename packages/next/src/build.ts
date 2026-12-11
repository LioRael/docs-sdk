import { spawn, spawnSync } from "node:child_process"
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { dirname, join, relative, resolve, sep } from "node:path"
import {
  createWebPublicationCache,
  readNativeWebPublication,
  verifyNativeWebInputs,
  writeWebPublication,
  type NativeWebPublication,
} from "@docs-sdk-dev/node/internal/web-build"
import { type WebPublication } from "@docs-sdk-dev/node/publication"
import { writePackageIslands } from "@docs-sdk-dev/node"
import type { CodeAnnotator } from "@docs-sdk-dev/core"
import { watchProjectInputs } from "@docs-sdk-dev/node/internal/project-inputs"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import { writeNativeRoutes, type NativeRoutes } from "./native-routes.js"
import { devEventsVariable, devRefreshHint, serveDevEvents } from "./dev-events.js"

export type { NativeRoutes } from "./native-routes.js"

const defaultPublication = ".docs-sdk/next-publication.json"

interface NextPublicationOptions {
  privateOutput?: string
  nativeRoutes?: NativeRoutes
  /**
   * Annotates `twoslash` code blocks while the publication is prepared, such as `createTwoslashAnnotator()` from
   * `@docs-sdk-dev/typescript/twoslash`. Pages then show types without running TypeScript on the server.
   */
  annotateCode?: CodeAnnotator
}
type PublicationOptions = NativeRoutes | NextPublicationOptions

function publicationOptions(options: PublicationOptions): NextPublicationOptions {
  return "entry" in options ? { nativeRoutes: options } : options
}

export async function buildPublication(
  root = process.cwd(),
  output = defaultPublication,
  options: PublicationOptions = {},
) {
  return preparePublication(root, output, publicationOptions(options))
}

async function preparePublication(
  root: string,
  output: string,
  { nativeRoutes, privateOutput, annotateCode }: NextPublicationOptions,
  devCache?: ReturnType<typeof createWebPublicationCache>,
) {
  return writeWebPublication(root, output, undefined, {
    privateOutput,
    cache: devCache,
    annotateCode,
    async beforePublish(publication) {
      await verifyNativeWebInputs(root, publication)
      await prepareNativeViews(root, publication, nativeRoutes, Boolean(devCache))
    },
  })
}

async function prepareNativeViews(
  root: string,
  publication: NativeWebPublication,
  routes?: NativeRoutes,
  dev = false,
) {
  await writePackageIslands(root, publication.documents)
  const protectedModules = new Set(publication.protectedNativeModules)
  const documents = publication.documents.map((document) =>
    document.nativeView && protectedModules.has(document.nativeView.module)
      ? { ...document, nativeView: undefined }
      : document,
  )
  if (routes) return writeNativeRoutes(root, { ...publication, documents }, routes, { dev })
  const { manifest } = publication
  const target = resolve(root, ".docs-sdk/next-native-views.mjs")
  const modules = new Set(
    documents.flatMap((page) => (page.nativeView ? [page.nativeView.module] : [])),
  )
  const entries = [...modules].sort().map((source) => {
    const path = "./" + relative(dirname(target), resolve(root, source)).split(sep).join("/")
    return `    [${JSON.stringify(source)}]: () => import(${JSON.stringify(path)}),`
  })
  const code = [
    "import 'server-only'",
    "export const nativeViews = {",
    `  revision: ${JSON.stringify(manifest.buildRevision)},`,
    "  modules: {",
    ...entries,
    "  },",
    "}",
    "",
  ].join("\n")
  await mkdir(dirname(target), { recursive: true })
  const previous = await readFile(target, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error
  })
  if (previous === code) return
  const staged = target + "." + randomUUID()
  try {
    await writeFile(staged, code, { flag: "wx", mode: 0o600 })
    await rename(staged, target)
  } finally {
    await rm(staged, { force: true })
  }
}

/**
 * Run `next dev` over a publication that rebuilds as project inputs change. Each build is announced to open pages,
 * and pages that render `DocsDevRefresh` from `@docs-sdk-dev/next/server` refresh in place.
 */
export async function devNext(
  args: readonly string[] = [],
  publication = defaultPublication,
  options: PublicationOptions = {},
) {
  const root = process.cwd()
  const cache = createWebPublicationCache()
  const events = await serveDevEvents()
  let builds = 0
  let hinted = false
  try {
    const close = await watchProjectInputs(root, async () => {
      try {
        const result = await preparePublication(
          root,
          publication,
          publicationOptions(options),
          cache,
        )
        console.log(`Prepared ${result.documents} documentation pages.`)
        events.built(result.buildRevision, result.documents)
        // A rebuild no open page heard is the moment a missing DocsDevRefresh matters; say so once.
        if (++builds > 1 && !hinted && events.listeners() === 0) {
          hinted = true
          const hint = await devRefreshHint(root)
          if (hint) console.log(hint)
        }
      } catch (error) {
        events.failed(error)
        throw error
      }
    })
    try {
      const next = createRequire(import.meta.url).resolve("next/dist/bin/next")
      const child = spawn(process.execPath, [next, "dev", ...args], {
        stdio: "inherit",
        env: { ...process.env, [devEventsVariable]: events.url },
      })
      const stop = () => child.kill("SIGTERM")
      process.once("SIGINT", stop)
      process.once("SIGTERM", stop)
      try {
        const status = await new Promise<number | null>((resolve, reject) => {
          child.once("error", reject)
          child.once("exit", resolve)
        })
        if (status) throw new Error("Next dev failed.")
      } finally {
        process.off("SIGINT", stop)
        process.off("SIGTERM", stop)
      }
    } finally {
      await close()
    }
  } finally {
    await events.close()
  }
}

async function readPublicationManifest(file: string): Promise<WebPublication["manifest"]> {
  return (JSON.parse(await readFile(file, "utf8")) as Pick<WebPublication, "manifest">).manifest
}

function redirectsFor(manifest: Pick<WebPublication["manifest"], "redirects">) {
  return (manifest.redirects ?? []).map(({ from, to }) => ({
    source: from.replace(/\/$/, "") || "/",
    destination: to,
    permanent: true as const,
  }))
}

export async function publicationRedirects(file: string) {
  const manifest = await readPublicationManifest(file)
  return redirectsFor(manifest)
}

/** Mount the App Router at the public documentation URL declared by the compiled project. */
export async function publicationBasePath(file: string) {
  const manifest = await readPublicationManifest(file)
  return manifest.basePath ?? ""
}

/** Load the base path and redirects for this Next config from one publication snapshot. */
export async function publicationRouting(file: string) {
  const { basePath, redirects } = await readPublicationManifest(file)
  const routing = { redirects }
  return { basePath: basePath ?? "", redirects: async () => redirectsFor(routing) }
}

/** Give App Router discovery assets their public URLs after any host-owned files. */
export function publicationDiscoveryRewrites() {
  return {
    afterFiles: [
      {
        source: "/:asset(robots\\.txt|sitemap(?:-[1-9][0-9]*)?\\.xml)",
        destination: "/api/docs-discovery/:asset",
      },
    ],
  }
}

export async function checkNextRenderedAnchors(directory = ".next") {
  for (const entry of await readdir(join(directory, "server/app"), {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue
    checkRenderedDocumentAnchors(await readFile(join(entry.parentPath, entry.name), "utf8"))
  }
}

export async function buildNext(
  args: readonly string[] = [],
  directory = ".next",
  publication = defaultPublication,
  options: PublicationOptions = {},
) {
  const { nativeRoutes, privateOutput } = publicationOptions(options)
  await prepareNativeViews(
    process.cwd(),
    await readNativeWebPublication(process.cwd(), publication, privateOutput),
    nativeRoutes,
  )
  const next = createRequire(import.meta.url).resolve("next/dist/bin/next")
  const result = spawnSync(process.execPath, [next, "build", ...args], { stdio: "inherit" })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error("Next build failed.")
  await readNativeWebPublication(process.cwd(), publication, privateOutput)
  await checkNextRenderedAnchors(directory)
}
