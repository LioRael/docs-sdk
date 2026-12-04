import { createHash } from "node:crypto"
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { readPublicationArtifacts } from "@docs-sdk-dev/reader"
import { publicationHistory, publicationRecord } from "./publications.js"
import type { DeploymentPage } from "./markdown-delivery.js"

export const deploymentTargets = ["static", "node", "vercel", "cloudflare"] as const
export type DeploymentTarget = (typeof deploymentTargets)[number]
export interface DeploymentInput {
  target: DeploymentTarget
  revision?: string
  hybrid?: boolean
}

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT"
const fail = (message: string) => new DocsError("DOCS_DEPLOYMENT_INVALID", message)
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n"
const exact = (path: string) => path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const mounted = (base: string, path: string) =>
  base + "/" + path.split("/").map(encodeURIComponent).join("/")
const functionPath = "/__docs_sdk_markdown"

function paths(root: string, input: DeploymentInput, revision: string) {
  if (!deploymentTargets.includes(input.target) || !/^[a-f0-9]{64}$/.test(revision))
    throw fail("Select a deployment target and a publication build revision.")
  if (input.hybrid && input.target !== "vercel" && input.target !== "cloudflare")
    throw fail(
      "Use --hybrid for Vercel or Cloudflare. The Node Site server already negotiates Markdown.",
    )
  return {
    directory: resolve(
      root,
      "dist/deploy",
      input.target + (input.hybrid ? "-hybrid" : ""),
      revision,
    ),
    publication: resolve(root, "dist/revisions", revision),
  }
}

async function plan(root: string, input: DeploymentInput) {
  const revision = input.revision ?? (await publicationHistory(root)).active
  if (!revision) throw fail("Run docs build before preparing a deployment.")
  const layout = paths(root, input, revision)
  const record = await publicationRecord(root, revision)
  if (!record) throw fail("No local publication record for this build revision.")
  // The pinned reader yields the manifest first and validates its bytes before it can shape paths.
  const artifacts = readPublicationArtifacts(
    record.inventoryRevision,
    directoryHost(layout.publication),
  )
  const first = await artifacts.next()
  await artifacts.return(undefined)
  if (first.done) throw fail("The selected publication has no manifest.")
  const manifest: Manifest = JSON.parse(Buffer.from(first.value.bytes).toString("utf8"))
  if (manifest.buildRevision !== revision)
    throw fail("The selected publication has a different build revision.")
  const base = manifest.basePath ?? ""
  const publicPath =
    input.target === "node"
      ? "dist/site"
      : (input.target === "vercel" ? ".vercel/output/static" : "public") + base
  return {
    ...layout,
    revision,
    inventoryRevision: record.inventoryRevision,
    manifest,
    publicPath,
    base,
    ...(input.target === "node" && { serverPath: "dist/server/" + revision }),
  }
}

const directoryHost = (directory: string) => ({
  readBytes: (path: string) => readFile(join(directory, path)),
  sha256: hash,
})

const receiptFile = "deployment.json"
type Receipt = {
  schemaVersion: 1
  target: DeploymentTarget
  hybrid: boolean
  buildRevision: string
  inventoryRevision: string
  publicPath: string
  serverPath?: string
  files: Record<string, string>
}

async function checkFiles(directory: string) {
  const files: Record<string, string> = Object.create(null)
  async function visit(path: string) {
    for (const entry of await readdir(join(directory, path), { withFileTypes: true })) {
      const name = path + entry.name
      if (entry.isDirectory()) await visit(name + "/")
      else if (!entry.isFile()) throw fail("Deployment contains a non-regular file: " + name)
      else if (name !== receiptFile) files[name] = hash(await readFile(join(directory, name)))
    }
  }
  await visit("")
  return files
}

async function verify(layout: Awaited<ReturnType<typeof plan>>, input: DeploymentInput) {
  const root = await lstat(layout.directory).catch((error) => {
    if (!missing(error)) throw error
  })
  if (!root?.isDirectory()) throw fail("Prepare this deployment before verifying it.")
  const receipt: Receipt = JSON.parse(await readFile(join(layout.directory, receiptFile), "utf8"))
  if (
    receipt.schemaVersion !== 1 ||
    receipt.buildRevision !== layout.revision ||
    receipt.inventoryRevision !== layout.inventoryRevision ||
    receipt.target !== input.target ||
    receipt.hybrid !== (input.hybrid === true) ||
    receipt.publicPath !== layout.publicPath ||
    receipt.serverPath !== layout.serverPath
  )
    throw fail("The deployment receipt differs from the selected publication and target.")
  const current = await checkFiles(layout.directory)
  const names = Object.keys(current)
  if (
    !receipt.files ||
    names.length !== Object.keys(receipt.files).length ||
    names.some((name) => receipt.files[name] !== current[name])
  )
    throw fail(
      "Deployment files differ from the receipt. Prepare a clean deployment from the selected revision.",
    )
  const publicDirectory = join(layout.directory, layout.publicPath)
  for await (const { path, bytes } of readPublicationArtifacts(
    layout.inventoryRevision,
    directoryHost(publicDirectory),
  )) {
    if (
      path === "manifest.json" &&
      JSON.parse(Buffer.from(bytes).toString("utf8")).buildRevision !== layout.revision
    )
      throw fail("The staged inventory identifies a different publication.")
  }
  return {
    directory: layout.directory,
    publicDirectory,
    target: receipt.target,
    buildRevision: receipt.buildRevision,
    inventoryRevision: receipt.inventoryRevision,
    hybrid: receipt.hybrid,
    ...(layout.serverPath && { serverDirectory: join(layout.directory, layout.serverPath) }),
  }
}

export async function verifyDeployment(root: string, input: DeploymentInput) {
  return verify(await plan(root, input), input)
}

export async function prepareDeployment(root: string, input: DeploymentInput) {
  const layout = await plan(root, input)
  if (
    await lstat(layout.directory).catch((error) => {
      if (!missing(error)) throw error
    })
  )
    return verify(layout, input)
  const parent = dirname(layout.directory)
  await mkdir(parent, { recursive: true })
  const staging = await mkdtemp(join(parent, ".staging-"))
  try {
    const pub = join(staging, layout.publicPath)
    await mkdir(pub, { recursive: true })
    const host = directoryHost(layout.publication)
    const files = new Set<string>()
    for await (const artifact of readPublicationArtifacts(layout.inventoryRevision, host)) {
      const destination = join(pub, artifact.path)
      await mkdir(dirname(destination), { recursive: true })
      await writeFile(destination, artifact.bytes)
      files.add(artifact.path)
    }
    if (layout.serverPath) {
      const source = join(root, layout.serverPath)
      if (
        !(
          await lstat(source).catch((error) => {
            if (!missing(error)) throw error
          })
        )?.isDirectory()
      )
        throw fail(
          "Build the selected revision with docs build --ssr before preparing a Node deployment.",
        )
      // Private renderer, contextual data and authorization stay outside the public root.
      await cp(await realpath(source), join(staging, layout.serverPath), { recursive: true })
    }
    const pages = Object.fromEntries(
      layout.manifest.documents.flatMap((page) => {
        const html = page.route.slice(1) + "index.html"
        return files.has(html) && files.has(page.markdown)
          ? [
              [
                layout.base + page.route,
                { html: mounted(layout.base, html), markdown: mounted(layout.base, page.markdown) },
              ],
            ]
          : []
      }),
    ) as Record<string, DeploymentPage>
    if (input.target === "vercel")
      await prepareVercel(staging, layout, pages, input.hybrid === true, files)
    if (input.target === "cloudflare")
      await prepareCloudflare(staging, layout, pages, input.hybrid === true)
    const receipt: Receipt = {
      schemaVersion: 1,
      target: input.target,
      hybrid: input.hybrid === true,
      buildRevision: layout.revision,
      inventoryRevision: layout.inventoryRevision,
      publicPath: layout.publicPath,
      ...(layout.serverPath && { serverPath: layout.serverPath }),
      files: await checkFiles(staging),
    }
    await writeFile(join(staging, receiptFile), json(receipt))
    // Finish verifying the staging directory before making it visible.
    await verify({ ...layout, directory: staging }, input)
    await rename(staging, layout.directory).catch((error) => {
      if (!["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error
    })
    return await verify(layout, input)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function writeRuntime(directory: string, pages: Record<string, DeploymentPage>) {
  await writeFile(join(directory, "pages.mjs"), "export default " + json(pages))
  await cp(
    new URL("./markdown-delivery.js", import.meta.url),
    join(directory, "markdown-delivery.mjs"),
  )
}

async function prepareVercel(
  staging: string,
  layout: Awaited<ReturnType<typeof plan>>,
  pages: Record<string, DeploymentPage>,
  hybrid: boolean,
  files: ReadonlySet<string>,
) {
  const output = join(staging, ".vercel/output")
  const base = layout.base
  const routes: unknown[] = []
  if (base) routes.push({ src: "^/?$", status: 302, headers: { location: base + "/" } })
  for (const rule of layout.manifest.redirects ?? []) {
    routes.push({
      src: "^" + exact((base + rule.from).replace(/\/$/, "")) + "/?$",
      status: 301,
      headers: { location: rule.to.startsWith("/") ? base + rule.to : rule.to },
    })
  }
  // Group routes so a large publication does not use one platform rule per document.
  let group: string[] = []
  let length = 0
  const flush = () => {
    const canonical = group.filter((path) => path !== "/").map((path) => path.slice(0, -1))
    if (canonical.length)
      routes.push({
        src: "^(" + canonical.join("|") + ")$",
        status: 308,
        headers: { location: "$1/" },
      })
    if (hybrid) {
      const src = "^(" + group.join("|") + ")(?:index\\.html)?$"
      routes.push({ src, continue: true, headers: { vary: "Accept" } })
      routes.push({
        src,
        dest: functionPath + "?__docs_route=$1",
        methods: ["GET", "HEAD"],
        has: [
          {
            type: "header",
            key: "accept",
            value: { re: ".*[Tt][Ee][Xx][Tt]/(?:[Xx]-)?[Mm][Aa][Rr][Kk][Dd][Oo][Ww][Nn].*" },
          },
        ],
      })
    }
    group = []
    length = 0
  }
  for (const path of Object.keys(pages)) {
    const pattern = exact(path)
    if (group.length && length + pattern.length > 2000) flush()
    group.push(pattern)
    length += pattern.length + 1
  }
  if (group.length) flush()
  if (hybrid) {
    const fn = join(output, "functions", functionPath.slice(1) + ".func")
    await mkdir(fn, { recursive: true })
    await writeRuntime(fn, pages)
    for (const asset of new Set(
      Object.values(pages).flatMap((page) => [page.html, page.markdown]),
    )) {
      const path = decodeURIComponent(asset.slice(1))
      const source = join(output, "static", path)
      const destination = join(fn, "public", path)
      await mkdir(dirname(destination), { recursive: true })
      await cp(source, destination)
    }
    await writeFile(
      join(fn, "index.mjs"),
      `import { readFile } from "node:fs/promises"
import pages from "./pages.mjs"
import { deliverPublicPage } from "./markdown-delivery.mjs"
export default async function (incoming, outgoing) {
  try {
    const method = incoming.method
    if (method !== "GET" && method !== "HEAD")
      return outgoing.writeHead(405, { allow: "GET, HEAD" }).end()
    const url = new URL(incoming.url ?? "/", "http://localhost")
    const path = url.searchParams.get("__docs_route") ?? url.pathname.replace(/index\\.html$/, "")
    const page = Object.hasOwn(pages, path) && pages[path]
    if (!page) return outgoing.writeHead(404).end()
    const headers = new Headers()
    if (incoming.headers.accept) headers.set("accept", incoming.headers.accept)
    const request = new Request(url, { method, headers })
    const result = await deliverPublicPage(request, url.origin, page, async (path) => new Response(
      method === "HEAD" ? null : await readFile(new URL("./public" + path, import.meta.url)),
      { headers: { "content-type": "text/html; charset=utf-8" } },
    ))
    outgoing.writeHead(result.status, Object.fromEntries(result.headers))
    outgoing.end(method === "HEAD" ? undefined : Buffer.from(await result.arrayBuffer()))
  } catch {
    outgoing.writeHead(500, { "cache-control": "no-store", vary: "Accept" }).end()
  }
}
`,
    )
    await writeFile(
      join(fn, ".vc-config.json"),
      json({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs" }),
    )
  }
  routes.push({ handle: "filesystem" })
  routes.push({ src: "^" + exact(base) + "/(.*)/$", dest: base + "/$1/index.html", check: true })
  routes.push({ src: "^" + exact(base) + "/?$", dest: base + "/index.html", check: true })
  if (files.has("404.html")) routes.push({ src: "^/.*$", status: 404, dest: base + "/404.html" })
  await writeFile(join(output, "config.json"), json({ version: 3, routes }))
}

async function prepareCloudflare(
  staging: string,
  layout: Awaited<ReturnType<typeof plan>>,
  pages: Record<string, DeploymentPage>,
  hybrid: boolean,
) {
  const base = layout.base
  // Public asset bytes must retain their inventory paths. Generate routing metadata alongside them.
  const assets = {
    directory: "./public",
    html_handling: "force-trailing-slash",
    not_found_handling: "404-page",
  }
  const config = {
    name: "docs-sdk-site",
    compatibility_date: "2026-01-01",
    ...(hybrid && { main: "./worker.mjs" }),
    assets: hybrid ? { ...assets, binding: "ASSETS", run_worker_first: true } : assets,
  }
  if (base) {
    try {
      await cp(join(staging, "public", base, "404.html"), join(staging, "public", "404.html"), {
        errorOnExist: true,
        force: false,
      })
    } catch (error) {
      if (!missing(error)) throw error
    }
  }
  const redirects = [
    ...(base ? ["/ " + base + "/ 302"] : []),
    ...(layout.manifest.redirects ?? []).map(
      ({ from, to }) => base + from + " " + (to.startsWith("/") ? base + to : to) + " 301",
    ),
  ]
  if (redirects.length) {
    // The platform consumes this file before publication, so reject a collision with project data.
    await writeFile(join(staging, "public", "_redirects"), redirects.join("\n") + "\n", {
      flag: "wx",
    }).catch((error) => {
      if (error.code !== "EEXIST") throw error
      throw fail("Cloudflare creates _redirects. Declare redirects in the Docs SDK project config.")
    })
  }
  await writeFile(join(staging, "wrangler.jsonc"), json(config))
  if (!hybrid) return
  await writeRuntime(staging, pages)
  await writeFile(
    join(staging, "worker.mjs"),
    `import pages from "./pages.mjs"
import { deliverPublicPage } from "./markdown-delivery.mjs"
export default { async fetch(request, env) {
  const url = new URL(request.url)
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
  const page = Object.hasOwn(pages, url.pathname) && pages[url.pathname]
  if (!page) return env.ASSETS.fetch(request)
  return deliverPublicPage(request, url.origin, page, (path) =>
    env.ASSETS.fetch(new Request(new URL(path === page.html ? url.pathname : path, url).href, { method: request.method })))
} }
`,
  )
}
