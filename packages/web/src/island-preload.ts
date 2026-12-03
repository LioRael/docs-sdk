import type { IslandActivation, IslandPreload, IslandResource, IslandResourceFile } from "@docs-sdk-dev/core"
export type { IslandResource, IslandResourceFile } from "@docs-sdk-dev/core"

export interface IslandPreloadBudget {
  bytes: number
  requests: number
  concurrency: number
}

export type IslandPreloadReason = "eager" | "near-viewport" | "idle" | "intent" | "navigation"
export interface IslandPreloadEvent {
  reason: IslandPreloadReason
  status: "queued" | "reused" | "loaded" | "failed" | "budget" | "network"
  files: number
  bytes: number
}

interface PreloadOptions {
  signal: AbortSignal
  budget?: Partial<IslandPreloadBudget>
  onEvent?(event: IslandPreloadEvent): void
}

const defaults: IslandPreloadBudget = { bytes: 192 * 1024, requests: 12, concurrency: 4 }
const size = (file: IslandResourceFile) => Number.isFinite(file.bytes) && file.bytes! >= 0 ? file.bytes! : 48 * 1024
const fileKey = (file: IslandResourceFile, href = file.href) =>
  JSON.stringify([file.kind, file.credentials ?? (file.kind === "module" ? "anonymous" : ""), href])

/** Choose complete, deduplicated candidates in document order within the host's head budget. */
export function selectIslandPreloads(candidates: Iterable<IslandResource>, budget?: Partial<IslandPreloadBudget>) {
  const limits = { ...defaults, ...budget }
  const selected = new Map<string, IslandResourceFile>()
  let bytes = 0
  for (const resource of candidates) {
    const files = new Map(resource.files.map(file => [fileKey(file), file]))
    for (const key of files.keys()) if (selected.has(key)) files.delete(key)
    const additional = [...files.values()].reduce((total, file) => total + size(file), 0)
    if (bytes + additional > limits.bytes || selected.size + files.size > limits.requests) continue
    for (const [key, file] of files) selected.set(key, file)
    bytes += additional
  }
  return [...selected.values()]
}

interface Job {
  concurrency: number
  signal: AbortSignal
  reason: IslandPreloadReason
  key: string
  file: IslandResourceFile
  complete(status: "reused" | "failed" | "loaded" | "canceled"): void
}

const priorities: Record<IslandPreloadReason, number> = { intent: 0, eager: 1, "near-viewport": 2, navigation: 3, idle: 4 }
const documents = new WeakMap<Document, ReturnType<typeof resourceQueue>>()

function resourceQueue(document: Document) {
  const cache = new Set<string>()
  const completed = new Map<string, HTMLLinkElement>()
  const pending: Job[] = []
  let active = 0
  let route: string | undefined
  let spent = { bytes: 0, requests: 0 }
  function drain() {
    while (pending.length) {
      const next = pending.findIndex(job => active < job.concurrency)
      if (next < 0) return
      const job = pending.splice(next, 1)[0]!
      if (job.signal.aborted) { job.complete("canceled"); continue }
      if (cache.has(job.key)) { job.complete("reused"); continue }
      const { file } = job
      // Hints emitted by the host share the same browser request mode.
      const hinted = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"],link[rel="preload"][as="style"],link[rel="stylesheet"]'))
        .some(link => fileKey({ ...file, kind: link.rel === "modulepreload" ? "module" : "style",
          credentials: link.crossOrigin === "use-credentials" ? "use-credentials" : link.crossOrigin === null ? undefined : "anonymous" }, link.href) === fileKey(file))
      if (hinted) { job.complete("reused"); continue }
      const link = document.createElement("link")
      link.dataset.docsIslandHint = ""
      link.setAttribute("fetchpriority", "low")
      link.rel = file.kind === "module" ? "modulepreload" : "preload"
      if (!link.relList.supports(link.rel)) { job.complete("canceled"); continue }
      if (file.kind === "style") link.as = "style"
      if (file.credentials || file.kind === "module") link.crossOrigin = file.credentials ?? "anonymous"
      link.href = file.href
      const win = document.defaultView!
      const request = new Promise<"failed" | "loaded">(resolve => {
        function finish(result: "failed" | "loaded") {
          win.clearTimeout(timeout)
          link.onload = link.onerror = null
          if (result === "failed") link.remove()
          resolve(result)
        }
        const timeout = win.setTimeout(() => finish("failed"), 20_000)
        link.onload = () => finish("loaded")
        link.onerror = () => finish("failed")
      })
      cache.add(job.key)
      active++
      document.head.append(link)
      void request.then(result => {
        active--
        if (result === "failed") cache.delete(job.key)
        else {
          completed.set(job.key, link)
          if (completed.size > 128) {
            const [key, oldest] = completed.entries().next().value!
            oldest.remove()
            completed.delete(key)
            cache.delete(key)
          }
        }
        if (!job.signal.aborted) job.complete(result)
        drain()
      })
    }
  }
  return {
    has: (key: string) => cache.has(key) || pending.some(job => job.key === key),
    pageBudget(pathname: string) {
      if (route !== pathname) {
        route = pathname
        spent = { bytes: 0, requests: 0 }
      }
      return spent
    },
    enqueue(jobs: Job[]) {
      pending.push(...jobs)
      pending.sort((left, right) => priorities[left.reason] - priorities[right.reason])
      drain()
    },
    cancel(signal: AbortSignal) {
      for (let index = pending.length - 1; index >= 0; index--) {
        const job = pending[index]!
        if (job.signal !== signal) continue
        pending.splice(index, 1)
        job.complete("canceled")
      }
    },
  }
}

function connectionState(navigator: Navigator) {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (navigator.onLine === false || connection?.saveData === true || /2g$/.test(connection?.effectiveType ?? "")) return "constrained"
  return connection?.effectiveType === "3g" ? "slow" : "normal"
}

/** Check the current browser connection before starting optional navigation work. */
export function canPreloadIslandResources(navigator: Navigator) {
  return connectionState(navigator) !== "constrained"
}

export function createIslandPreloader(document: Document, { signal, budget, onEvent }: PreloadOptions) {
  const win = document.defaultView
  const limits = { ...defaults, ...budget }
  const queue = documents.get(document) ?? resourceQueue(document)
  documents.set(document, queue)
  const scheduled = new Set<string>()
  const near = new Map<Element, () => void>()
  let observer: IntersectionObserver | undefined
  signal.addEventListener("abort", () => { observer?.disconnect(); near.clear(); queue.cancel(signal) }, { once: true })

  const lifetimes = new WeakMap<AbortSignal, AbortSignal>()
  function scope(lifetime: AbortSignal) {
    if (lifetime === signal) return signal
    const existing = lifetimes.get(lifetime)
    if (existing) return existing
    const combined = AbortSignal.any([signal, lifetime])
    lifetimes.set(lifetime, combined)
    combined.addEventListener("abort", () => queue.cancel(combined), { once: true })
    return combined
  }
  function preload(resource: IslandResource, reason: IslandPreloadReason = "intent", lifetime = signal) {
    const jobSignal = scope(lifetime)
    if (!win || jobSignal.aborted || !resource.files.length || limits.concurrency < 1) return
    const network = connectionState(win.navigator)
    if (network === "constrained") { onEvent?.({ reason, status: "network", files: 0, bytes: 0 }); return }
    const lowPriority = network === "slow" && reason !== "intent"
    // A direct gesture can justify warming a larger framework already chosen by the reader.
    const byteLimit = reason === "intent" ? budget?.bytes ?? 320 * 1024
      : lowPriority ? Math.min(64 * 1024, limits.bytes) : limits.bytes
    const concurrency = Math.min(limits.concurrency, lowPriority ? 2 : defaults.concurrency)
    const spent = queue.pageBudget(win.location.pathname)
    const jobs = new Map<string, Job>()
    let cost = 0
    for (const entry of resource.files) {
      let url: URL
      try { url = new URL(entry.href, document.baseURI) } catch { return }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return
      const file = { ...entry, href: url.href }
      const key = JSON.stringify([resource.revision, fileKey(file)])
      if (scheduled.has(key) || jobs.has(key) || queue.has(key)) continue
      cost += size(file)
      jobs.set(key, { key, file, reason, concurrency, signal: jobSignal, complete(status) {
        if (status === "canceled") {
          scheduled.delete(key)
          spent.bytes -= size(file)
          spent.requests--
          return
        }
        if (status === "failed") scheduled.delete(key)
        onEvent?.({ reason, status, files: 1, bytes: size(file) })
      } })
    }
    if (!jobs.size) { onEvent?.({ reason, status: "reused", files: resource.files.length, bytes: 0 }); return }
    if (spent.bytes + cost > byteLimit || spent.requests + jobs.size > limits.requests) {
      onEvent?.({ reason, status: "budget", files: jobs.size, bytes: cost })
      return
    }
    for (const key of jobs.keys()) scheduled.add(key)
    spent.bytes += cost
    spent.requests += jobs.size
    onEvent?.({ reason, status: "queued", files: jobs.size, bytes: cost })
    queue.enqueue([...jobs.values()])
  }

  function watch(wrapper: HTMLElement, resource: IslandResource, policy: IslandPreload = "auto", activation: IslandActivation = "visible", lifetime = signal) {
    const watchSignal = scope(lifetime)
    if (!win || watchSignal.aborted || policy === "none" || activation === "static" || activation === "never") return
    const selected = policy === "auto" ? (activation === "manual" || activation === "interaction" ? "intent"
      : activation === "idle" ? "idle" : activation === "eager" || activation === "immediate" ? "eager" : "near-viewport") : policy
    if (selected === "eager") preload(resource, "eager", lifetime)
    if (selected === "near-viewport" && typeof win.IntersectionObserver === "function") {
      const nearObserver = observer ??= new win.IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) near.get(entry.target)?.()
      }, { rootMargin: "800px" })
      near.set(wrapper, () => {
        nearObserver.unobserve(wrapper)
        near.delete(wrapper)
        preload(resource, "near-viewport", lifetime)
      })
      nearObserver.observe(wrapper)
      watchSignal.addEventListener("abort", () => { nearObserver.unobserve(wrapper); near.delete(wrapper) }, { once: true })
    }
    if (selected === "idle") {
      if (typeof win.requestIdleCallback === "function") {
        const id = win.requestIdleCallback(() => preload(resource, "idle", lifetime))
        watchSignal.addEventListener("abort", () => win.cancelIdleCallback(id), { once: true })
      }
    }
    if (selected === "intent" || selected === "near-viewport" || selected === "idle") {
      const intent = () => preload(resource, "intent", lifetime)
      for (const event of ["pointerenter", "focusin", "touchstart"]) wrapper.addEventListener(event, intent, { signal: watchSignal, passive: true })
    }
  }
  return { preload, watch }
}

export function preloadIslandResources(document: Document, resource: IslandResource, options: PreloadOptions) {
  createIslandPreloader(document, options).preload(resource)
}
