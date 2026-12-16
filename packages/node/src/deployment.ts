import { createHash } from "node:crypto"
import { gzipSync } from "node:zlib"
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
import { fileURLToPath } from "node:url"
import { DocsError } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { readPublicationArtifacts } from "@docs-sdk-dev/reader"
import { publicationHistory, publicationRecord } from "./publications.js"
import { agentDeliveryData } from "./agent-publication.js"
import { mounted, type DeploymentPage } from "./markdown-delivery.js"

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
const functionPath = "/__docs_sdk_markdown"
const markdownAccept = [
  {
    type: "header",
    key: "accept",
    value: { re: ".*[Tt][Ee][Xx][Tt]/(?:[Xx]-)?[Mm][Aa][Rr][Kk][Dd][Oo][Ww][Nn].*" },
  },
]
const readMethods = ["GET", "HEAD"]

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
  const manifest = JSON.parse(Buffer.from(first.value.bytes).toString("utf8")) as Manifest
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
  const files = Object.create(null) as Record<string, string>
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
  const receipt = JSON.parse(await readFile(join(layout.directory, receiptFile), "utf8")) as Receipt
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
    if (layout.manifest.agent && files.has("index.html") && !pages[layout.base + "/"]) {
      const home =
        layout.manifest.documents.find((page) => page.route === "/") ?? layout.manifest.documents[0]
      if (home && files.has(home.markdown))
        pages[layout.base + "/"] = {
          html: mounted(layout.base, "index.html"),
          markdown: mounted(layout.base, home.markdown),
        }
    }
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

/** The edge runtime needs public selectors, never section bodies, source maps or semantic indexes. */
function markdownManifest(manifest: Manifest): Manifest | undefined {
  if (
    !manifest.documents.some(
      (page) => page.contextVariants?.length || page.when || page.availability,
    )
  )
    return
  const path = (file: string) => mounted(manifest.basePath ?? "", file)
  return {
    schemaVersion: manifest.schemaVersion,
    buildRevision: manifest.buildRevision,
    dimensionDeclarations: manifest.dimensionDeclarations,
    dimensionPolicy: manifest.dimensionPolicy,
    dimensionPlacements: manifest.dimensionPlacements,
    dimensionGraph: manifest.dimensionGraph,
    documents: manifest.documents.map((page) => ({
      key: page.key,
      identity: page.identity,
      route: page.route,
      title: page.title,
      mode: page.mode,
      availability: page.availability,
      when: page.when,
      markdown: path(page.markdown),
      contextDefaults: page.contextDefaults,
      contextVariants: page.contextVariants?.map(({ context, markdown }) => ({
        context,
        markdown: path(markdown),
        sections: [],
      })),
      sections: [],
      provenance: [],
    })),
  }
}

async function writeRuntime(
  directory: string,
  pages: Record<string, DeploymentPage>,
  manifest: Manifest,
  publication: string,
) {
  const selection = markdownManifest(manifest)
  if (selection) {
    // Deployments are self-contained. Bundle the same Reader used by Node only for contextual sites.
    const { build } = await import("esbuild")
    await build({
      entryPoints: [fileURLToPath(new URL("./markdown-selection.js", import.meta.url))],
      bundle: true,
      format: "esm",
      platform: "neutral",
      target: "es2023",
      minify: true,
      outfile: join(directory, "markdown-selection.mjs"),
    })
  }
  const selector = selection
    ? `import { createMarkdownSelector } from "./markdown-selection.mjs"
export const selectMarkdown = createMarkdownSelector(${JSON.stringify(selection)})`
    : "export const selectMarkdown = undefined"
  await writeFile(join(directory, "pages.mjs"), selector + "\nexport default " + json(pages))
  await cp(
    new URL("./markdown-delivery.js", import.meta.url),
    join(directory, "markdown-delivery.mjs"),
  )
  if (!manifest.agent) return
  const source = await readFile(new URL("./agent-delivery.js", import.meta.url), "utf8")
  await writeFile(
    join(directory, "agent-delivery.mjs"),
    source.replaceAll("./markdown-delivery.js", "./markdown-delivery.mjs"),
  )
  const metadata = await readFile(join(publication, "metadata.json"), "utf8").catch((error) => {
    if (!missing(error)) throw error
  })
  const profile = await readFile(join(publication, "agent-profile.json"), "utf8").catch((error) => {
    if (!missing(error)) throw error
  })
  await writeFile(
    join(directory, "agent-data.mjs"),
    "export default " +
      json(
        agentDeliveryData(
          manifest,
          metadata ? JSON.parse(metadata) : undefined,
          profile ? JSON.parse(profile) : undefined,
        ),
      ),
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
  const agent = hybrid && layout.manifest.agent
  const scope = exact(base)
  if (agent) {
    routes.push(
      {
        src: "^" + scope + "/?$",
        dest: base + "/agent.json",
        methods: readMethods,
        has: [{ type: "query", key: "mode", value: "agent" }],
      },
      {
        src: "^(" + scope + "/api(?:/v1(?:/.*)?|/?)" + ")$",
        dest: functionPath + "?__docs_agent=$1",
      },
      {
        src:
          "^" +
          scope +
          "/(?:content/.*|agent-instructions|api-versioning|\\.well-known/agent-skills/.*)\\.md$",
        continue: true,
        headers: { "content-type": "text/markdown; charset=utf-8" },
      },
      {
        src: "^" + scope + "/\\.well-known/api-catalog$",
        continue: true,
        headers: { "content-type": "application/linkset+json" },
      },
      {
        src: "^" + scope + "/(?:index\\.html)?$",
        continue: true,
        headers: {
          link:
            "<" +
            base +
            '/openapi.json>; rel="service-desc", <' +
            base +
            '/.well-known/api-catalog>; rel="api-catalog"',
        },
      },
      {
        src: "^" + scope + "/assets/[^/]+-[A-Za-z0-9_-]{8,64}\\.(?:css|js|woff2)$",
        continue: true,
        headers: { "cache-control": "public, max-age=31536000, immutable" },
      },
    )
  }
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
        methods: readMethods,
        has: markdownAccept,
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
    await writeRuntime(fn, pages, layout.manifest, layout.publication)
    for (const asset of new Set([
      ...Object.values(pages).flatMap((page) => [page.html, page.markdown]),
      ...layout.manifest.documents.flatMap(
        (page) => page.contextVariants?.map(({ markdown }) => mounted(base, markdown)) ?? [],
      ),
      ...(agent
        ? [
            ...layout.manifest.documents.map((page) => mounted(base, page.markdown)),
            ...["404.html", "agent.json"]
              .filter((path) => files.has(path))
              .map((path) => mounted(base, path)),
          ]
        : []),
    ])) {
      const path = decodeURIComponent(asset.slice(1))
      const source = join(output, "static", path)
      const destination = join(fn, "public", path)
      await mkdir(dirname(destination), { recursive: true })
      // The static copy is unchanged. Only the function's rare HTML fallback needs this duplicate.
      if (path.endsWith(".html"))
        await writeFile(destination + ".gz", gzipSync(await readFile(source)))
      else await cp(source, destination)
    }
    await writeFile(
      join(fn, "index.mjs"),
      `import { readFile } from "node:fs/promises"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"
import pages, { selectMarkdown } from "./pages.mjs"
import { deliverPublicPage } from "./markdown-delivery.mjs"
${
  agent
    ? `import { isIP } from "node:net"
import { createAgentDelivery, createApiQuota, agentNotFound } from "./agent-delivery.mjs"
import data from "./agent-data.mjs"
const serveAgent = createAgentDelivery(data, data.vercelApiQuota && createApiQuota(data.vercelApiQuota))`
    : ""
}
const inflate = promisify(gunzip)
export default async function (incoming, outgoing) {
  try {
    const method = incoming.method ?? "GET"
    const url = new URL(incoming.url ?? "/", "http://localhost")
    const headers = new Headers()
    if (incoming.headers.accept) headers.set("accept", incoming.headers.accept)
    const request = new Request(url, { method, headers })
    const read = async (path) => {
      try {
        const html = path.endsWith(".html")
        const bytes = await readFile(new URL("./public" + path + (html ? ".gz" : ""), import.meta.url))
        if (!html) return new Response(bytes)
        return new Response(method === "HEAD" ? null : await inflate(bytes))
      } catch (error) {
        if (error.code === "ENOENT") return new Response(null, { status: 404 })
        throw error
      }
    }
    let result
${
  agent
    ? `    const agentPath = url.searchParams.get("__docs_agent")
    const address = incoming.headers["x-vercel-forwarded-for"]
    const clientIp = process.env.VERCEL === "1" && typeof address === "string" && isIP(address)
      ? address
      : undefined
    if (agentPath) result = await serveAgent(request, agentPath, read, clientIp)
    const missingPath = url.searchParams.get("__docs_missing")
    if (!result && missingPath) {
      result = await serveAgent(request, missingPath, read) ?? agentNotFound(request, data.base, missingPath.endsWith(".md"))
      if (!result) {
        const html = await read(data.base + "/404.html")
        result = new Response(html.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", vary: "Accept" } })
      }
    }`
    : ""
}
    if (!result) {
      if (method !== "GET" && method !== "HEAD")
        return outgoing.writeHead(405, { allow: "GET, HEAD" }).end()
      const path = url.searchParams.get("__docs_route") ?? url.pathname.replace(/index\\.html$/, "")
      const page = Object.hasOwn(pages, path) && pages[path]
      if (!page) return outgoing.writeHead(404).end()
      result = await deliverPublicPage(request, page, async (asset) => {
        const source = await read(asset)
        source.headers.set("content-type", "text/html; charset=utf-8")
        return source
      }, selectMarkdown)
    }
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
  if (agent)
    routes.push(
      {
        src: "^(" + scope + "/.*\\.md)$",
        dest: functionPath + "?__docs_missing=$1",
        methods: readMethods,
      },
      {
        src: "^(" + scope + "/.*)$",
        dest: functionPath + "?__docs_missing=$1",
        methods: readMethods,
        has: markdownAccept,
      },
    )
  if (files.has("404.html"))
    routes.push({
      src: "^/.*$",
      status: 404,
      dest: base + "/404.html",
      ...(agent && { headers: { vary: "Accept" } }),
    })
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
  await writeRuntime(staging, pages, layout.manifest, layout.publication)
  await writeFile(
    join(staging, "worker.mjs"),
    `import pages, { selectMarkdown } from "./pages.mjs"
import { deliverPublicPage } from "./markdown-delivery.mjs"
${
  layout.manifest.agent
    ? `import { createAgentDelivery, agentNotFound, isAgentApiPath } from "./agent-delivery.mjs"
import data from "./agent-data.mjs"
const serveAgent = createAgentDelivery(data)`
    : ""
}
export default { async fetch(request, env) {
  const url = new URL(request.url)
  const read = (path) => env.ASSETS.fetch(new Request(new URL(path, url).href))
${
  layout.manifest.agent
    ? `  const api = url.pathname.startsWith(data.base + "/") && isAgentApiPath(url.pathname.slice(data.base.length))
  if (api || url.searchParams.get("mode") === "agent") {
    const result = await serveAgent(request, url.pathname, read)
    if (result) return result
  }`
    : ""
}
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
  const page = Object.hasOwn(pages, url.pathname) && pages[url.pathname]
  if (page) return deliverPublicPage(request, page, (path) =>
    env.ASSETS.fetch(new Request(new URL(path === page.html ? url.pathname : path, url).href, { method: request.method })), selectMarkdown)
  const asset = await env.ASSETS.fetch(request)
${
  layout.manifest.agent
    ? `  if (!url.pathname.startsWith(data.base + "/")) return asset
  if (asset.status === 404) {
    const result = await serveAgent(request, url.pathname, read) ?? agentNotFound(request, data.base, url.pathname.endsWith(".md"))
    if (result) return result
    const headers = new Headers(asset.headers)
    headers.append("vary", "Accept")
    return new Response(asset.body, { status: 404, headers })
  }
  if (asset.ok && url.pathname === data.base + "/.well-known/api-catalog") {
    const headers = new Headers(asset.headers)
    headers.set("content-type", "application/linkset+json")
    return new Response(asset.body, { status: asset.status, headers })
  }`
    : ""
}
  return asset
} }
`,
  )
}
