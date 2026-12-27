import { createHash } from "node:crypto"
import { readFile, realpath, stat } from "node:fs/promises"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path"
import { fork } from "node:child_process"
import { fileURLToPath } from "node:url"
import { prefersMarkdown, publishedTypes, sendAsset } from "./published-file.js"
import { DocsError } from "@docs-sdk-dev/core"
import {
  createDimensionRuntime,
  selectContextProjection,
  sharedPageContext,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { snapshotSelection } from "@docs-sdk-dev/node/internal/project-inputs"
import { siteAccessFile } from "@docs-sdk-dev/node/internal/site-build"
import { watchInputs } from "@docs-sdk-dev/node/internal/project-inputs"
import {
  createDevBuilder,
  devBuildFailure,
  devStateRoot,
  type DevBuildReply,
  type DevOgCache,
} from "./dev-builder.js"
import { islandsSource, refreshIslandsRules } from "./islands-style.js"
import type { openSiteRequestHandler } from "./site-server.js"

/**
 * `docs dev`: build, serve the site, rebuild when a project file changes, and update open pages. Each rebuild is the
 * same build `docs build` runs, so what you see is what you publish; content edits reuse the cached Web build, so
 * they only recompile and rewrite. After a build, an open page whose HTML did not change stays as it is; one that
 * did is replaced in place by the Site's soft navigation, keeping scroll, focus and open disclosures, and reloads
 * when it cannot be. A failed rebuild keeps the last good site up and shows the error on every open page, with its
 * file and line, until a rebuild succeeds.
 */
export interface DevServer {
  url: string
  /** The result of the next build to finish: start waiting before the change that triggers it. */
  next(): Promise<DevMessage>
  /** Resolves after the build that is running, if any, and any build it queued. */
  settled(): Promise<void>
  close(): Promise<void>
}
export interface DevEvent {
  type: "built"
  /** The publication this build made current: open pages compare their own revision with it. */
  revision?: string
  documents: number
  ms: number
  webCache: string
  webCacheReason?: string
  accessAware?: boolean
  compiledExamples?: number
  entities?: { reused: number; compiled: number }
  sources?: { reused: number; stored: number }
  collections?: { reused: number; compiled: number }
  pages?: { reused: number; compiled: number }
  projections?: { reused: number; compiled: number }
}
export type DevMessage =
  DevEvent | { type: "failed"; code: string; message: string; source?: string; line?: number }

/** Folders whose changes never affect the site. */
const ignored = (path: string) =>
  /(^|[/\\])(dist|node_modules|\.git|\.docs-sdk|test-results|playwright-report)([/\\]|$)/.test(
    path,
  ) || /(^|[/\\])\.DS_Store$/.test(path)

async function loadPublishedReading(base: string) {
  const raw = await readFile(join(base, "dimensions.json"), "utf8").catch(() => undefined)
  if (!raw) return
  const manifest = JSON.parse(raw) as Parameters<typeof createDimensionRuntime>[0] & {
    contextPageDefaults?: Record<string, Record<string, string>>
    contextPages?: Record<string, { context: Record<string, string>; file: string }[]>
  }
  const contextPages = manifest.contextPages
  if (!contextPages) return
  const runtime = createDimensionRuntime(manifest)
  const documents = new Map(manifest.documents.map(({ route, identity }) => [route, identity]))
  return (path: string, parameters: URLSearchParams) => {
    const variants = Object.hasOwn(contextPages, path) && contextPages[path]
    const identity = documents.get(path)
    if (!variants || !identity) return
    const requested = sharedPageContext({}, parameters.get("pm"), parameters)
    if (!Object.keys(requested).length) return
    const state = runtime.inspect(identity, { requested, edition: identity.dimensions })
    const values = { ...state.effective, ...state.resolved }
    return selectContextProjection(variants, values, manifest.contextPageDefaults?.[path])?.file
  }
}

async function servePublishedFile(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  base: string,
  basePath: string,
  transform?: (html: string, status: number) => string,
  readingPage?: Awaited<ReturnType<typeof loadPublishedReading>>,
) {
  if (basePath && (url.pathname === "/" || url.pathname === basePath)) {
    response.writeHead(302, { location: basePath + "/" + url.search })
    return response.end()
  }
  if (basePath && !url.pathname.startsWith(basePath + "/")) return send404()
  const path = decodeURIComponent(url.pathname.slice(basePath.length))
  let file = resolve(base, `.${path}`)
  if (file !== base && !file.startsWith(base + sep)) return send404()
  const info = await stat(file).catch(() => null)
  if (info?.isDirectory()) {
    if (!path.endsWith("/")) {
      response.writeHead(308, { location: `${url.pathname}/${url.search}` })
      return response.end()
    }
    file = join(file, "index.html")
    // A request preferring text/markdown receives the page's published Markdown, as `docs start` serves it.
    const markdown = resolve(base, `./content${path}index.md`)
    if (
      prefersMarkdown(request.headers.accept) &&
      markdown.startsWith(base + sep) &&
      (await stat(markdown).catch(() => null))?.isFile()
    )
      file = markdown
    else {
      const variant = readingPage?.(path, url.searchParams)
      if (variant) file = resolve(base, variant)
    }
  }
  const actual = await realpath(file).catch(() => undefined)
  if (!actual || !actual.startsWith(base + sep)) return send404()
  file = actual
  const type = publishedTypes[extname(file).toLowerCase()]
  if (info?.isFile() && type && /^(?:audio|video)\//.test(type))
    return sendAsset(request, response, file, type, info.size, "no-store")
  const body = await readFile(file).catch(() => null)
  if (!body) return send404()
  return reply(file, body, 200)

  async function send404() {
    const fallback = await realpath(join(base, "404.html")).catch(() => undefined)
    const page = fallback?.startsWith(base + sep)
      ? await readFile(fallback)
      : Buffer.from("Not found")
    return reply(join(base, "404.html"), page, 404)
  }
  function reply(path: string, bytes: Buffer, status: number) {
    const type = publishedTypes[extname(path)] ?? "application/octet-stream"
    const html = type.startsWith("text/html")
    response.writeHead(status, { "content-type": type, "cache-control": "no-store" })
    response.end(html && transform ? transform(bytes.toString("utf8"), status) : bytes)
  }
}

/** Serve the current exported files without loading project code or triggering a build. */
export async function servePreview(root: string, options: { port?: number; host?: string } = {}) {
  const base = await realpath(resolve(root, "dist/site"))
  const manifest = JSON.parse(await readFile(join(base, "manifest.json"), "utf8")) as Pick<
    Manifest,
    "basePath"
  >
  const readingPage = await loadPublishedReading(base)
  const host = options.host ?? "127.0.0.1"
  // Node 22 can wait for a browser preconnect until its first HTTP request.
  const preconnected = new Set<IncomingMessage["socket"]>()
  const server = createServer((request, response) => {
    preconnected.delete(request.socket)
    Promise.resolve()
      .then(() =>
        servePublishedFile(
          request,
          response,
          new URL(request.url ?? "/", "http://localhost"),
          base,
          manifest.basePath ?? "",
          undefined,
          readingPage,
        ),
      )
      .catch(() => {
        response.writeHead(400)
        response.end("Invalid preview request.")
      })
  })
  server.on("connection", (socket) => {
    preconnected.add(socket)
    socket.once("close", () => preconnected.delete(socket))
  })
  await new Promise<void>((done, fail) => {
    server.once("error", fail)
    server.listen(options.port ?? 4173, host, done)
  })
  const address = server.address()
  return {
    url: `http://${host}:${typeof address === "object" && address ? address.port : options.port}/`,
    close: () =>
      new Promise<void>((done, fail) => {
        server.close((error) => (error ? fail(error) : done()))
        for (const socket of preconnected) if (!socket.bytesRead) socket.destroy()
      }),
  }
}

function workerBuilder(root: string, ssr: boolean, workbench: boolean) {
  // The packaged CLI and the TypeScript source entry both use the compiled worker.
  const worker = fork(
    fileURLToPath(new URL("../dist/dev-build-worker.js", import.meta.url)),
    [root, ...(ssr ? ["--ssr"] : []), ...(workbench ? ["--workbench"] : [])],
    { execArgv: [] },
  )
  let pending:
    { resolve: (reply: DevBuildReply) => void; reject: (error: Error) => void } | undefined
  let stopped: Error | undefined
  function stop(error: Error) {
    stopped ??= error
    pending?.reject(stopped)
    pending = undefined
  }
  const exited = new Promise<void>((done) => {
    worker.on("error", (error) => {
      stop(error)
      if (worker.pid === undefined) done()
    })
    worker.once("exit", (code) => {
      stop(new Error(`The dev build worker exited with code ${code}.`))
      done()
    })
  })
  worker.on("message", (reply: DevBuildReply) => {
    pending?.resolve(reply)
    pending = undefined
  })
  return {
    build: () =>
      stopped
        ? Promise.reject(stopped)
        : new Promise<DevBuildReply>((resolve, reject) => {
            pending = { resolve, reject }
            worker.send("build", (error) => {
              if (error) stop(error)
            })
          }),
    close: () => {
      if (worker.connected) worker.disconnect()
      return exited
    },
  }
}

/**
 * The script dev adds to every page. After a build it asks whether this page's HTML changed; if it did, the Site
 * replaces the page in place through `docs:dev-update`, and the page reloads when nothing handles that event or the
 * update fails. A failed build shows its error until the next one succeeds.
 */
const client = (revision: string) => `<script type="module">
let served = ${JSON.stringify(revision)}
let latest
let updating = false
function reload() {
  if (dispatchEvent(new Event("docs:before-dev-update-commit", { cancelable: true })))
    location.reload()
}
async function update() {
  updating = true
  try {
    // Builds that arrive during an update wait for it, and only the latest is applied.
    while (latest && latest !== served) {
      const revision = latest
      const response = await fetch("/__docs/changed?" + new URLSearchParams({ path: location.pathname, since: served }), { cache: "no-store" })
      const result = response.ok ? await response.json() : { changed: true }
      if (!result.changed) {
        served = revision
        continue
      }
      let applied
      const detail = { revision, done(promise) { applied = promise } }
      if (dispatchEvent(new CustomEvent("docs:dev-update", { cancelable: true, detail })) || !applied)
        return reload()
      served = (await applied) || revision
    }
  } catch (error) {
    console.error("Could not update the page in place.", error)
    reload()
  } finally {
    updating = false
  }
}
const events = new EventSource("/__docs/events")
let pendingIslandsStyle
events.addEventListener("islands-style", event => {
  pendingIslandsStyle?.remove()
  const current = document.querySelector('link[data-docs-page-style="islands"]')
  if (!current) return
  const href = new URL(current.href)
  if (!href.pathname.endsWith("/__docs-live-islands.css")) return
  href.searchParams.set("revision", event.data)
  const pending = current.cloneNode()
  pending.href = href
  pendingIslandsStyle = pending
  pending.addEventListener("load", () => {
    if (pendingIslandsStyle !== pending) return pending.remove()
    pendingIslandsStyle = undefined
    if (!current.isConnected) return pending.remove()
    current.remove()
  }, { once: true })
  pending.addEventListener("error", () => {
    if (pendingIslandsStyle === pending) pendingIslandsStyle = undefined
    pending.remove()
  }, { once: true })
  current.after(pending)
})
events.addEventListener("message", event => {
  const message = JSON.parse(event.data)
  if (message.type === "built") {
    document.getElementById("docs-dev-error")?.remove()
    if (!message.revision) return reload()
    latest = message.revision
    if (!updating) void update()
    return
  }
  let panel = document.getElementById("docs-dev-error")
  if (!panel) {
    panel = Object.assign(document.createElement("section"), { id: "docs-dev-error" })
    panel.setAttribute("role", "alert")
    panel.style.cssText = "position:fixed;inset:auto 1rem 1rem 1rem;z-index:2147483647;max-height:50vh;overflow:auto;padding:1rem 1.25rem;"
      + "border-radius:12px;background:#2b0f12;color:#ffe9ea;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 12px 40px #0006"
    document.body.append(panel)
  }
  const where = message.source ? message.source + (message.line ? ":" + message.line : "") : ""
  panel.replaceChildren(...[["strong", "Build failed: " + message.code], ["p", message.message], ["p", where],
    ["p", "The page shows the last good build. Save a fix to rebuild."]].filter(([, text]) => text)
    .map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })))
})
</script>`

/**
 * Whether the page at `pathname` differs between the earlier publication `since` and the current one at `base`.
 * Every page names its build revision, so that is replaced before the bytes are compared. Anything that cannot be
 * read counts as changed.
 */
async function pageChanged(base: string, basePath: string, pathname: string, since: string) {
  const current = basename(base)
  if (!/^[a-f0-9]{64}$/.test(since)) return true
  if (since === current) return false
  if (basePath && !pathname.startsWith(basePath + "/")) return true
  let path: string
  try {
    path = decodeURIComponent(pathname.slice(basePath.length))
  } catch {
    return true
  }
  const read = async (directory: string | undefined) => {
    if (!directory) return
    const file = resolve(directory, `.${path}`, "index.html")
    if (!file.startsWith(directory + sep)) return
    const actual = await realpath(file).catch(() => undefined)
    if (!actual?.startsWith(directory + sep)) return
    return readFile(actual).catch(() => undefined)
  }
  const previous = await realpath(join(dirname(base), since)).catch(() => undefined)
  const [before, after] = await Promise.all([read(previous), read(base)])
  if (!before || !after) return true
  return !after.equals(Buffer.from(before.toString("utf8").replaceAll(since, current)))
}

export async function serveDev(
  root: string,
  options: {
    workbench?: boolean
    /** Enable the loopback Studio and supply its local maintenance operations. */
    studio?: (action: string, input: unknown, signal: AbortSignal) => Promise<unknown>
    ssr?: boolean
    port?: number
    host?: string
    log?: (line: string) => void
  } = {},
): Promise<DevServer> {
  const log = options.log ?? ((line) => process.stderr.write(line + "\n"))
  const ssr = options.ssr === true
  const stateRoot = devStateRoot(root, ssr)
  const site = resolve(stateRoot, "dist/site")
  const clients = new Set<ServerResponse>()
  let styleRevision = 0
  let styleWatcher: ReturnType<typeof watchInputs> | undefined
  let last: DevMessage | undefined
  let ogCache: DevOgCache | undefined
  let sourceRevisions: Record<string, string> | undefined
  let proxy:
    | {
        routes: readonly string[]
        identity: string
        server: import("vite").ViteDevServer
      }
    | undefined

  async function setProxy(settings?: Readonly<Record<string, string>>) {
    const identity = settings && JSON.stringify(settings)
    if (identity === proxy?.identity) return
    const previous = proxy
    proxy =
      settings && identity && Object.keys(settings).length
        ? {
            routes: Object.keys(settings),
            identity,
            server: await (
              await import("vite")
            ).createServer({
              root,
              configFile: false,
              envFile: false,
              publicDir: false,
              appType: "custom",
              logLevel: "silent",
              optimizeDeps: { noDiscovery: true, include: [] },
              server: { middlewareMode: true, watch: null, ws: false, proxy: settings },
            }),
          }
        : undefined
    await previous?.server.close()
  }
  let waiting: ((message: DevMessage) => void)[] = []
  const send = (message: DevMessage) => {
    last = message
    for (const resolve of waiting) resolve(message)
    waiting = []
    if (message.type === "built" ? message.accessAware : message.code.startsWith("DOCS_ACCESS_")) {
      for (const response of clients) response.end()
      clients.clear()
    } else for (const response of clients) response.write(`data: ${JSON.stringify(message)}\n\n`)
  }

  // Builds never overlap: a change during a build queues exactly one more.
  let running: Promise<void> | undefined
  let queued = false
  const liveWorkbench = options.workbench === true || !!options.studio
  const studioProject = options.studio
    ? createHash("sha256").update(resolve(root)).digest("hex")
    : undefined
  const buildLocal = createDevBuilder(root, ssr, liveWorkbench)
  let worker: ReturnType<typeof workerBuilder> | undefined
  let selection: Awaited<ReturnType<typeof snapshotSelection>>
  let closed = false
  const watches = (path: string) =>
    !ignored(path) && (!selection || selection.includes(path.split(sep).join("/")))
  const watcher = watchInputs(root, watches, schedule)
  async function nextBuild() {
    try {
      const reply = await (worker ? worker.build() : buildLocal())
      if (!("refreshCommonJs" in reply) || !reply.refreshCommonJs) return reply
      await worker?.close()
      worker = workerBuilder(root, ssr, liveWorkbench)
      return await worker.build()
    } catch (error) {
      await worker?.close()
      worker = undefined
      throw error
    }
  }
  let cold = ssr && !liveWorkbench && !(await stat(site).catch(() => undefined))
  let previews: Awaited<ReturnType<typeof import("./dev-routes.js").openDevRoutes>>
  let lazy = false
  async function build() {
    const start = performance.now()
    try {
      try {
        selection = await snapshotSelection(root)
      } finally {
        // Keep watching the prior selection if an invalid edit prevents a new one from loading.
        watcher.refresh()
      }
      if (cold) {
        cold = false
        previews = await (
          await import("./dev-routes.js")
        ).openDevRoutes(root, stateRoot, withDevTools)
        if (previews) {
          lazy = true
          return
        }
      }
      await previews?.settled()
      const reply = await nextBuild()
      if ("refreshCommonJs" in reply) return reportFailure(reply.event)
      lazy = false
      ogCache = reply.ogCache
      sourceRevisions = reply.sourceRevisions
      await setProxy(reply.proxy)
      if (reply.event.webCacheReason) log(reply.event.webCacheReason)
      const ms = Math.round(performance.now() - start)
      log(
        `${ssr ? "Prepared SSR for" : "Built"} ${reply.event.documents} pages in ${ms} ms${reply.event.webCache === "hit" ? " (cached Web build)" : ""}.`,
      )
      const revision = await realpath(site).then(basename, () => undefined)
      send({ ...reply.event, ms, ...(revision && { revision }) })
    } catch (error) {
      reportFailure(devBuildFailure(error))
    }
  }
  function reportFailure(event: Extract<DevMessage, { type: "failed" }>) {
    log(
      `Build failed: ${event.code} ${event.message}${event.source ? ` (${event.source}${event.line ? `:${event.line}` : ""})` : ""}`,
    )
    send(event)
  }
  function schedule() {
    if (running) {
      queued = true
      return
    }
    running = (async () => {
      do {
        queued = false
        await build()
      } while (queued && !closed)
    })().finally(() => {
      running = undefined
    })
  }

  schedule()
  await running
  const initial = last
  if (initial?.type === "failed" && !(await stat(site).catch(() => null))) {
    stopWatching()
    await running
    await previews?.close()
    await worker?.close()
    await proxy?.server.close()
    throw new DocsError(
      initial.code,
      `The first build failed, so there is nothing to serve: ${initial.message}`,
      { source: initial.source, line: initial.line },
    )
  }

  const editor = liveWorkbench
    ? (await import("./workbench-compile.js")).resolveWorkbenchEditor(root)
    : undefined
  const canEditPage = Boolean(editor)
  const workbench = liveWorkbench
    ? (await import("./workbench-http.js")).workbenchHandler(
        root,
        editor,
        async () => {
          await watcher.requestChange()
          await running
        },
        options.studio,
      )
    : undefined
  type Mount = {
    directory: string
    basePath: string
    protected: boolean
    handler?: Awaited<ReturnType<typeof openSiteRequestHandler>>
  }
  let mount: { directory: string; pending: Promise<Mount> } | undefined
  async function activeMount() {
    const directory = await realpath(site)
    if (mount?.directory === directory) return mount.pending
    const pending = (async (): Promise<Mount> => {
      const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8")) as Pick<
        Manifest,
        "basePath" | "buildRevision"
      >
      const server =
        /^[a-f0-9]{64}$/.test(manifest.buildRevision) &&
        resolve(stateRoot, "dist/server", manifest.buildRevision)
      const hasAccess =
        server &&
        (await stat(join(server, siteAccessFile)).then(
          () => true,
          () => false,
        ))
      return {
        directory,
        basePath: manifest.basePath ?? "",
        protected: !!hasAccess,
        ...((hasAccess || ssr) && {
          handler: await (
            await import("./site-server.js")
          ).openSiteRequestHandler(
            root,
            directory,
            ssr ? { stateRoot, transformHtml: withDevTools(basename(directory)) } : undefined,
          ),
        }),
      }
    })()
    mount = { directory, pending }
    return pending
  }

  async function respond(request: IncomingMessage, response: ServerResponse) {
    if (last?.type === "failed" && last.code.startsWith("DOCS_ACCESS_")) {
      response
        .writeHead(503, { "cache-control": "private, no-store" })
        .end("The documentation access configuration is unavailable.")
      return
    }
    const url = new URL(request.url ?? "/", "http://localhost")
    // Resolve the pointer once so routing and file reads use the same publication.
    let preview: Mount | undefined
    if (lazy && previews) {
      if (url.pathname === "/__docs/events") return connect(request, response)
      if (!prefersMarkdown(request.headers.accept)) {
        try {
          preview = await previews.resolve(url)
        } catch (error) {
          log("Route preview unavailable. " + String(error))
        }
      }
      if (!preview) {
        if (!running && lazy) schedule()
        await running
        if (lazy) return response.writeHead(503).end("Documentation build failed.")
      }
    }
    const {
      directory: base,
      basePath,
      handler,
      protected: access,
    } = preview ?? (await activeMount())
    if (access && handler) return handler(request, response)
    if (ssr && url.pathname === basePath + "/assets/__docs-live-islands.css") {
      if (request.method !== "GET" && request.method !== "HEAD")
        return response.writeHead(405, { allow: "GET, HEAD" }).end()
      const name = url.searchParams.get("asset") ?? ""
      if (!/^docs-[a-f0-9]{12}\.css$/.test(name)) return response.writeHead(404).end()
      const published = await readFile(join(base, "assets", name), "utf8").catch(() => undefined)
      if (!published) return response.writeHead(404).end()
      const css = await refreshIslandsRules(published).catch(() => published)
      if (!css) return response.writeHead(404).end()
      return response
        .writeHead(200, {
          "content-type": "text/css; charset=utf-8",
          "cache-control": "no-store",
        })
        .end(request.method === "HEAD" ? undefined : css)
    }
    if (
      proxy?.routes.some(
        (path) =>
          url.pathname === path || url.pathname.startsWith(path.endsWith("/") ? path : path + "/"),
      )
    )
      return proxy.server.middlewares(request, response, () => response.writeHead(404).end())
    if (url.pathname === "/__docs/events") return connect(request, response)
    if (url.pathname === "/__docs/changed") {
      const changed = await pageChanged(
        base,
        basePath,
        url.searchParams.get("path") ?? "",
        url.searchParams.get("since") ?? "",
      )
      response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      })
      return response.end(JSON.stringify({ changed }))
    }
    if (
      workbench &&
      (url.pathname === "/__docs/workbench" ||
        url.pathname.startsWith("/__docs/workbench/") ||
        (options.studio && url.pathname === "/__docs/studio"))
    )
      return workbench(
        request,
        response,
        url,
        base,
        ogCache?.revision === basename(base) ? sourceRevisions : undefined,
      )
    if (url.pathname === "/__docs/inspect") {
      const { inspectPage } = await import("./dev-inspector.js")
      const page = await inspectPage(
        stateRoot,
        base,
        url.searchParams.get("route") ?? "/",
        ogCache?.revision === basename(base) ? ogCache.documents : undefined,
        await loadPublishedReading(base),
      )
      response.writeHead(page ? 200 : 404, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      })
      if (page && url.searchParams.get("format") === "panel")
        return response.end(page.slice(page.indexOf("<main>") + 6, page.lastIndexOf("</main>")))
      return response.end(
        page?.replace("</body>", client(basename(base)) + "</body>") ??
          "No published document for this route.",
      )
    }
    if (options.studio) response.setHeader("content-security-policy", "frame-ancestors 'self'")
    if (handler) return handler(request, response)
    return servePublishedFile(request, response, url, base, basePath, withDevTools(basename(base)))
  }

  function connect(request: IncomingMessage, response: ServerResponse) {
    // A page reconnecting over a kept-alive socket while the server closes would hold the close open.
    if (closed) return response.writeHead(503).end()
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    })
    response.write(": connected\n\n")
    // A page opened while the last build had failed sees the error at once.
    if (last?.type === "failed") response.write(`data: ${JSON.stringify(last)}\n\n`)
    clients.add(response)
    request.on("close", () => clients.delete(response))
    return
  }
  function withDevTools(revision: string) {
    return (html: string, status: number) => {
      if (ssr) {
        html = html.replace(/<link\b[^>]*data-docs-page-style="islands"[^>]*>/g, (link) =>
          link.replace(
            /href="([^"]*\/assets\/)(docs-[a-f0-9]{12}\.css)"/,
            (_href, base, file) => `href="${base}__docs-live-islands.css?asset=${file}"`,
          ),
        )
      }
      const toolbar = workbench
        ? `<link rel="stylesheet" data-docs-dev-runtime href="/__docs/workbench/toolbar.css"><div id="docs-dev-toolbar" style="display:contents"${studioProject ? ` data-studio-project="${studioProject}"` : ""}${status === 200 ? " data-page-inspection" + (canEditPage ? " data-page-editing" : "") : ""}></div><script type="module" data-docs-dev-runtime src="/__docs/workbench/${options.studio ? "studio" : "toolbar"}.js"></script>`
        : ""
      return html.replace("</body>", toolbar + client(revision) + "</body>")
    }
  }
  const server = createServer((request, response) => {
    respond(request, response).catch((error) => {
      response.writeHead(500, { "content-type": "text/plain; charset=utf-8" })
      response.end(String(error))
    })
  })
  function stopWatching() {
    closed = true
    watcher.close()
    styleWatcher?.close()
  }
  try {
    if (ssr && !lazy) await activeMount()
    await new Promise<void>((done, fail) => {
      server.once("error", fail)
      server.listen(options.port ?? 4173, options.host ?? "localhost", () => done())
    })
  } catch (error) {
    stopWatching()
    await running
    await previews?.close()
    await worker?.close()
    await proxy?.server.close()
    throw error
  }
  if (ssr) {
    // Watch the directory so atomic saves that replace the stylesheet keep working.
    const source = fileURLToPath(islandsSource)
    styleWatcher = watchInputs(
      dirname(source),
      (file) => file === basename(source),
      () => {
        const revision = ++styleRevision
        for (const response of clients)
          response.write(`event: islands-style\ndata: ${revision}\n\n`)
      },
    )
    styleWatcher.refresh()
  }
  const address = server.address()
  const url = `http://${options.host ?? "localhost"}:${typeof address === "object" && address ? address.port : options.port}/`
  if (options.studio) log("Docs Studio at " + url + "__docs/studio")
  else log(`Serving ${relative(process.cwd(), site) || site} at ${url}. Watching for changes.`)
  return {
    url,
    next: () =>
      new Promise<DevMessage>((done) => {
        waiting.push(done)
      }),
    async settled() {
      // A pending save may not have scheduled its build yet.
      watcher.poll()
      await new Promise((done) => setTimeout(done, 150))
      while (running) await running
    },
    async close() {
      stopWatching()
      const stopped = new Promise<void>((done) => server.close(() => done()))
      for (const response of clients) response.end()
      clients.clear()
      server.closeAllConnections()
      await proxy?.server.close()
      await stopped
      await running
      await previews?.close()
      await worker?.close()
    },
  }
}
