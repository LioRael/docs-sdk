import { createReadStream, lstatSync, readdirSync, watch, type FSWatcher } from "node:fs"
import { readFile, realpath, stat } from "node:fs/promises"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { extname, join, relative, resolve, sep } from "node:path"
import { fork } from "node:child_process"
import { fileURLToPath } from "node:url"
import { pipeline } from "node:stream/promises"
import { DocsError } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/core/reader"
import { snapshotSelection } from "./snapshot-inputs.js"
import { createDevBuilder, devBuildFailure, type DevBuildReply } from "./dev-builder.js"

/**
 * `docs dev`: build, serve the site, rebuild when a project file changes, and reload open pages. Each rebuild is the
 * same build `docs build` runs, so what you see is what you publish; content edits reuse the cached Web build, so
 * they only recompile and rewrite. A failed rebuild keeps the last good site up and shows the error on every open
 * page, with its file and line, until a rebuild succeeds.
 */
export interface DevServer {
  url: string
  /** The result of the next build to finish: start waiting before the change that triggers it. */
  next(): Promise<DevMessage>
  /** Resolves after the build that is running, if any, and any build it queued. */
  settled(): Promise<void>
  close(): Promise<void>
}
export interface DevEvent { type: "built"; documents: number; ms: number; webCache: string; compiledExamples?: number; entities?: { reused: number; compiled: number }; sources?: { reused: number; stored: number }; collections?: { reused: number; compiled: number }; pages?: { reused: number; compiled: number }; projections?: { reused: number; compiled: number } }
export type DevMessage = DevEvent | { type: "failed"; code: string; message: string; source?: string; line?: number }

/** Folders whose changes never affect the site. */
const ignored = (path: string) => /(^|[/\\])(dist|node_modules|\.git|\.docs-sdk|test-results|playwright-report)([/\\]|$)/.test(path) || /(^|[/\\])\.DS_Store$/.test(path)

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm", ".ogv": "video/ogg",
  ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".map": "application/json",
}

/** Stream media and satisfy the single byte ranges browser players send while loading and seeking. */
async function serveMedia(request: IncomingMessage, response: ServerResponse, file: string, type: string, size: number) {
  const range = request.method === "GET" && !request.headers["if-range"]
    ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "") : null
  const headers = { "content-type": type, "cache-control": "no-store", "accept-ranges": "bytes" }
  const start = range ? range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])) : 0
  const end = range?.[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
  if (range && (!Number.isSafeInteger(start) || start > end)) {
    response.writeHead(416, { ...headers, "content-range": `bytes */${size}` })
    response.end()
    return
  }
  response.writeHead(range ? 206 : 200, { ...headers, "content-length": end - start + 1,
    ...(range && { "content-range": `bytes ${start}-${end}/${size}` }) })
  if (request.method === "HEAD" || size === 0) {
    response.end()
    return
  }
  try { await pipeline(createReadStream(file, { start, end }), response) } catch (error) {
    if (!response.destroyed) response.destroy(error instanceof Error ? error : undefined)
  }
}

async function servePublishedFile(request: IncomingMessage, response: ServerResponse, url: URL, base: string, basePath: string,
  transform?: (html: string, status: number) => string) {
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
  }
  const actual = await realpath(file).catch(() => undefined)
  if (!actual || !actual.startsWith(base + sep)) return send404()
  file = actual
  const type = types[extname(file).toLowerCase()]
  if (info?.isFile() && type && /^(?:audio|video)\//.test(type))
    return serveMedia(request, response, file, type, info.size)
  const body = await readFile(file).catch(() => null)
  if (!body) return send404()
  return reply(file, body, 200)

  async function send404() {
    const fallback = await realpath(join(base, "404.html")).catch(() => undefined)
    const page = fallback?.startsWith(base + sep) ? await readFile(fallback) : Buffer.from("Not found")
    return reply(join(base, "404.html"), page, 404)
  }
  function reply(path: string, bytes: Buffer, status: number) {
    const type = types[extname(path)] ?? "application/octet-stream"
    const html = type.startsWith("text/html")
    response.writeHead(status, { "content-type": type, "cache-control": "no-store" })
    response.end(html && transform ? transform(bytes.toString("utf8"), status) : bytes)
  }
}

/** Serve the current exported files without loading project code or triggering a build. */
export async function servePreview(root: string, options: { port?: number; host?: string } = {}) {
  const base = await realpath(resolve(root, "dist/site"))
  const manifest = JSON.parse(await readFile(join(base, "manifest.json"), "utf8")) as Pick<Manifest, "basePath">
  const host = options.host ?? "127.0.0.1"
  const server = createServer((request, response) => {
    Promise.resolve().then(() => servePublishedFile(request, response, new URL(request.url ?? "/", "http://localhost"), base, manifest.basePath ?? "")).catch(() => {
      response.writeHead(400)
      response.end("Invalid preview request.")
    })
  })
  await new Promise<void>((done, fail) => { server.once("error", fail); server.listen(options.port ?? 4173, host, done) })
  const address = server.address()
  return { url: `http://${host}:${typeof address === "object" && address ? address.port : options.port}/`,
    close: () => new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done())) }
}

function workerBuilder(root: string) {
  // The packaged CLI and the TypeScript source entry both use the compiled worker.
  const worker = fork(fileURLToPath(new URL("../dist/dev-build-worker.js", import.meta.url)), [root], { execArgv: [] })
  let pending: { resolve: (reply: DevBuildReply) => void; reject: (error: Error) => void } | undefined
  let stopped: Error | undefined
  function stop(error: Error) {
    stopped ??= error
    pending?.reject(stopped)
    pending = undefined
  }
  const exited = new Promise<void>(done => {
    worker.on("error", error => {
      stop(error)
      if (worker.pid === undefined) done()
    })
    worker.once("exit", code => {
      stop(new Error(`The dev build worker exited with code ${code}.`))
      done()
    })
  })
  worker.on("message", (reply: DevBuildReply) => {
    pending?.resolve(reply)
    pending = undefined
  })
  return {
    build: () => stopped ? Promise.reject(stopped) : new Promise<DevBuildReply>((resolve, reject) => {
      pending = { resolve, reject }
      worker.send("build", error => { if (error) stop(error) })
    }),
    close: () => {
      if (worker.connected) worker.disconnect()
      return exited
    },
  }
}

/** The script dev adds to every page: reload after a build, show a build error until the next one succeeds. */
const client = `<script type="module">
document.addEventListener("click", event => {
  const inspector = event.target instanceof Element && event.target.closest("a[data-docs-dev-inspect]")
  if (inspector) inspector.search = new URLSearchParams({ route: location.pathname + location.search })
}, true)
const events = new EventSource("/__docs/events")
events.addEventListener("message", event => {
  const message = JSON.parse(event.data)
  if (message.type === "built") return location.reload()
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

export async function serveDev(root: string, options: { workbench?: boolean; port?: number; host?: string; log?: (line: string) => void } = {}): Promise<DevServer> {
  const log = options.log ?? (line => process.stderr.write(line + "\n"))
  const clients = new Set<ServerResponse>()
  let last: DevMessage | undefined
  let waiting: ((message: DevMessage) => void)[] = []
  const send = (message: DevMessage) => {
    last = message
    for (const resolve of waiting) resolve(message)
    waiting = []
    for (const response of clients) response.write(`data: ${JSON.stringify(message)}\n\n`)
  }

  // Builds never overlap: a change during a build queues exactly one more.
  let running: Promise<void> | undefined
  let queued = false
  const buildLocal = createDevBuilder(root)
  let worker: ReturnType<typeof workerBuilder> | undefined
  let selection: Awaited<ReturnType<typeof snapshotSelection>>
  const watchers = new Map<string, { watcher: FSWatcher; inode: number }>()
  let closed = false
  const watches = (path: string) => !ignored(path) && (!selection || selection.includes(path.split(sep).join("/")))
  async function nextBuild() {
    try {
      const reply = await (worker ? worker.build() : buildLocal())
      if (!("refreshCommonJs" in reply) || !reply.refreshCommonJs) return reply
      await worker?.close()
      worker = workerBuilder(root)
      return await worker.build()
    } catch (error) {
      await worker?.close()
      worker = undefined
      throw error
    }
  }
  async function build() {
    const start = performance.now()
    try {
      try { selection = await snapshotSelection(root) }
      finally {
        // Keep watching the prior selection if an invalid edit prevents a new one from loading.
        if (!closed) refreshWatchers()
      }
      const reply = await nextBuild()
      if ("refreshCommonJs" in reply) return reportFailure(reply.event)
      const ms = Math.round(performance.now() - start)
      log(`Built ${reply.event.documents} pages in ${ms} ms${reply.event.webCache === "hit" ? " (cached Web build)" : ""}.`)
      send({ ...reply.event, ms })
    } catch (error) {
      reportFailure(devBuildFailure(error))
    }
  }
  function reportFailure(event: Extract<DevMessage, { type: "failed" }>) {
    log(`Build failed: ${event.code} ${event.message}${event.source ? ` (${event.source}${event.line ? `:${event.line}` : ""})` : ""}`)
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
    })().finally(() => { running = undefined })
  }

  let timer: NodeJS.Timeout | undefined
  // Native recursive watching on Linux can race the publisher deleting private staging folders.
  // Subscribe to each source directory individually, pruning generated output before entering it.
  function refreshWatchers() {
    const seen = new Set<string>()
    function visit(directory: string) {
      const path = resolve(root, directory)
      const stat = lstatSync(path, { throwIfNoEntry: false })
      if (!stat?.isDirectory()) return
      seen.add(directory)
      if (watchers.get(directory)?.inode !== stat.ino) {
        watchers.get(directory)?.watcher.close()
        const watcher = watch(path, (_kind, name) => {
          if (closed || (name && !watches(join(directory, name.toString())))) return
          clearTimeout(timer)
          timer = setTimeout(schedule, 80)
        })
        watchers.set(directory, { watcher, inode: stat.ino })
      }
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        const child = join(directory, entry.name)
        if (entry.isDirectory() && watches(child)) visit(child)
      }
    }
    try { visit("") } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      // A concurrent rename removed an entry after enumeration. Its parent is already watched.
      return
    }
    for (const [directory, { watcher }] of watchers) if (!seen.has(directory)) { watcher.close(); watchers.delete(directory) }
  }
  const site = resolve(root, "dist/site")
  schedule()
  await running
  const initial = last
  if (initial?.type === "failed" && !(await stat(site).catch(() => null))) {
    stopWatching()
    await running
    await worker?.close()
    throw new DocsError(initial.code, `The first build failed, so there is nothing to serve: ${initial.message}`, { source: initial.source, line: initial.line })
  }

  const workbench = options.workbench ? (await import("./workbench-http.js")).workbenchHandler(root) : undefined
  let mount: { directory: string; basePath: string } | undefined
  async function activeMount() {
    const directory = await realpath(site)
    if (mount?.directory === directory) return mount
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8")) as Pick<Manifest, "basePath">
    mount = { directory, basePath: manifest.basePath ?? "" }
    return mount
  }

  async function respond(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", "http://localhost")
    if (url.pathname === "/__docs/events") {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" })
      response.write(": connected\n\n")
      // A page opened while the last build had failed sees the error at once.
      if (last?.type === "failed") response.write(`data: ${JSON.stringify(last)}\n\n`)
      clients.add(response)
      request.on("close", () => clients.delete(response))
      return
    }
    // Resolve the pointer once so routing and file reads use the same publication.
    const { directory: base, basePath } = await activeMount()
    if (workbench && (url.pathname === "/__docs/workbench" || url.pathname.startsWith("/__docs/workbench/")))
      return workbench(request, response, url, base)
    if (url.pathname === "/__docs/inspect") {
      const { inspectPage } = await import("./dev-inspector.js")
      const page = await inspectPage(root, base, url.searchParams.get("route") ?? "/")
      response.writeHead(page ? 200 : 404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" })
      return response.end(page ?? "No published document for this route.")
    }
    return servePublishedFile(request, response, url, base, basePath, (html, status) => {
      const inspect = status === 200 ? `<a data-docs-dev-inspect href="/__docs/inspect?route=${encodeURIComponent(url.pathname + url.search)}" style="display:block;margin:1rem;text-align:end">Inspect this page</a>${workbench ? '<a href="/__docs/workbench">Open Workbench</a>' : ""}` : ""
      return html.replace("</main>", inspect + "</main>").replace("</body>", client + "</body>")
    })
  }
  const server = createServer((request, response) => {
    respond(request, response).catch(error => {
      response.writeHead(500, { "content-type": "text/plain; charset=utf-8" })
      response.end(String(error))
    })
  })
  function stopWatching() {
    clearTimeout(timer)
    closed = true
    for (const { watcher } of watchers.values()) watcher.close()
  }
  try {
    await new Promise<void>((done, fail) => {
      server.once("error", fail)
      server.listen(options.port ?? 4173, options.host ?? "localhost", () => done())
    })
  } catch (error) {
    stopWatching()
    await running
    await worker?.close()
    throw error
  }
  const address = server.address()
  const url = `http://${options.host ?? "localhost"}:${typeof address === "object" && address ? address.port : options.port}/`
  log(`Serving ${relative(process.cwd(), site) || site} at ${url}. Watching for changes.`)
  return {
    url,
    next: () => new Promise<DevMessage>(done => { waiting.push(done) }),
    async settled() {
      // A pending save may not have scheduled its build yet.
      await new Promise(done => setTimeout(done, 150))
      while (running) await running
    },
    async close() {
      stopWatching()
      for (const response of clients) response.end()
      await new Promise<void>(done => server.close(() => done()))
      await running
      await worker?.close()
    },
  }
}
