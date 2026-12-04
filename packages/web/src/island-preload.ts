import type {
  IslandActivation,
  IslandPreload,
  IslandResource,
  IslandResourceFile,
} from "@docs-sdk-dev/core"
import {
  defaultIslandPreloadBudget,
  estimatedIslandFileBytes,
  islandFileKey,
  type IslandPreloadBudget,
} from "./island-plan.js"

export type { IslandResource, IslandResourceFile } from "@docs-sdk-dev/core"
export { selectIslandPreloads, type IslandPreloadBudget } from "./island-plan.js"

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

interface Demand {
  concurrency: number
  signal: AbortSignal
  reason: IslandPreloadReason
}

interface Job {
  demands: Map<AbortSignal, Demand>
  key: string
  file: IslandResourceFile
  complete(status: "reused" | "failed" | "loaded" | "canceled"): void
}

const priorities: Record<IslandPreloadReason, number> = {
  intent: 0,
  eager: 1,
  "near-viewport": 2,
  navigation: 3,
  idle: 4,
}
const documents = new WeakMap<Document, ReturnType<typeof resourceQueue>>()
const isSpeculative = (reason: IslandPreloadReason) =>
  priorities[reason] >= priorities["near-viewport"]

function headResourceKeys(document: Document) {
  const links = document.head.querySelectorAll<HTMLLinkElement>(
    'link[rel="modulepreload"],link[rel="preload"][as="style"],link[rel="stylesheet"]',
  )
  return new Set(
    Array.from(links, (link) =>
      islandFileKey({
        kind: link.rel === "modulepreload" ? "module" : "style",
        href: link.href,
        credentials:
          link.crossOrigin === "use-credentials"
            ? "use-credentials"
            : link.crossOrigin === null
              ? undefined
              : "anonymous",
      }),
    ),
  )
}

function resourceQueue(document: Document) {
  const win = document.defaultView!
  const cache = new Set<string>()
  const completed = new Map<string, HTMLLinkElement>()
  const pending = new Map<string, Job>()
  let active = 0
  let paintGate: "waiting" | "open" | undefined
  let route: string | undefined
  let spent = { bytes: 0, requests: 0 }

  function waitForInitialRendering() {
    if (paintGate) return
    paintGate = "waiting"
    // Critical subresources discoverable from this document get a head start.
    // Allow an initial paint with the loaded fonts before optional work competes.
    const afterLoad = () => {
      void document.fonts.ready.then(() =>
        win.requestAnimationFrame(() =>
          win.requestAnimationFrame(() => {
            paintGate = "open"
            drain()
          }),
        ),
      )
    }
    if (document.readyState === "complete") afterLoad()
    else win.addEventListener("load", afterLoad, { once: true })
  }

  function nextJob(network: ReturnType<typeof connectionState>) {
    let next: { job: Job; reason: IslandPreloadReason } | undefined
    let priority = Infinity
    for (const job of pending.values()) {
      for (const demand of job.demands.values()) {
        if (demand.signal.aborted || priorities[demand.reason] >= priority) continue
        let limit = demand.concurrency
        if (isSpeculative(demand.reason)) {
          if (paintGate !== "open") {
            waitForInitialRendering()
            continue
          }
          // Leave a slot for intent whenever the configured concurrency permits it.
          limit = Math.max(1, Math.min(limit, network === "slow" ? 2 : limit) - 1)
        }
        if (active >= limit) continue
        next = { job, reason: demand.reason }
        priority = priorities[demand.reason]
      }
    }
    return next
  }

  function drain() {
    if (!pending.size) return
    const network = connectionState(win.navigator)
    if (network === "constrained") {
      for (const job of pending.values()) job.complete("canceled")
      pending.clear()
      return
    }
    let hinted: Set<string> | undefined
    let next: ReturnType<typeof nextJob>
    while ((next = nextJob(network))) {
      const { job, reason } = next
      pending.delete(job.key)
      const { file } = job
      // A host may add a hint or stylesheet after this work was queued.
      const fileKey = islandFileKey(file)
      if ((hinted ??= headResourceKeys(document)).has(fileKey)) {
        job.complete("reused")
        continue
      }
      const link = document.createElement("link")
      link.dataset.docsIslandHint = ""
      if (reason !== "intent") link.setAttribute("fetchpriority", "low")
      link.rel = file.kind === "module" ? "modulepreload" : "preload"
      if (!link.relList.supports(link.rel)) {
        job.complete("canceled")
        continue
      }
      if (file.kind === "style") link.as = "style"
      if (file.credentials || file.kind === "module")
        link.crossOrigin = file.credentials ?? "anonymous"
      link.href = file.href
      const request = new Promise<"failed" | "loaded">((resolve) => {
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
      hinted.add(fileKey)
      void request.then((result) => {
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
        job.complete(result)
        drain()
      })
    }
  }
  return {
    has: (key: string) => cache.has(key) || pending.has(key),
    promote(key: string, demand: Demand) {
      const job = pending.get(key)
      if (!job) return
      const previous = job.demands.get(demand.signal)
      if (!previous || priorities[demand.reason] < priorities[previous.reason])
        job.demands.set(demand.signal, demand)
    },
    pageBudget(pathname: string) {
      if (route !== pathname) {
        route = pathname
        spent = { bytes: 0, requests: 0 }
      }
      return spent
    },
    enqueue(jobs: Iterable<Job>) {
      for (const job of jobs) pending.set(job.key, job)
      drain()
    },
    cancel(signal: AbortSignal) {
      for (const job of pending.values()) {
        job.demands.delete(signal)
        if (job.demands.size) continue
        pending.delete(job.key)
        job.complete("canceled")
      }
      drain()
    },
  }
}

function connectionState(navigator: Navigator) {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection
  if (
    navigator.onLine === false ||
    connection?.saveData === true ||
    /2g$/.test(connection?.effectiveType ?? "")
  )
    return "constrained"
  return connection?.effectiveType === "3g" ? "slow" : "normal"
}

/** Check the current browser connection before starting optional navigation work. */
export function canPreloadIslandResources(navigator: Navigator) {
  return connectionState(navigator) !== "constrained"
}

export function createIslandPreloader(
  document: Document,
  { signal, budget, onEvent }: PreloadOptions,
) {
  const win = document.defaultView
  const limits = { ...defaultIslandPreloadBudget, ...budget }
  const queue = documents.get(document) ?? resourceQueue(document)
  documents.set(document, queue)
  const near = new Map<Element, () => void>()
  let observer: IntersectionObserver | undefined
  signal.addEventListener(
    "abort",
    () => {
      observer?.disconnect()
      near.clear()
      queue.cancel(signal)
    },
    { once: true },
  )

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
  function preload(
    resource: IslandResource,
    reason: IslandPreloadReason = "intent",
    lifetime = signal,
  ) {
    const jobSignal = scope(lifetime)
    if (!win || jobSignal.aborted || !resource.files.length || limits.concurrency < 1) return
    const network = connectionState(win.navigator)
    if (network === "constrained") {
      onEvent?.({ reason, status: "network", files: 0, bytes: 0 })
      return
    }
    const lowPriority = network === "slow" && reason !== "intent"
    // A direct gesture can justify warming a larger framework already chosen by the reader.
    const byteLimit =
      reason === "intent"
        ? (budget?.bytes ?? 320 * 1024)
        : lowPriority
          ? Math.min(64 * 1024, limits.bytes)
          : limits.bytes
    const concurrency = Math.min(
      limits.concurrency,
      lowPriority ? 2 : defaultIslandPreloadBudget.concurrency,
    )
    const spent = queue.pageBudget(win.location.pathname)
    const jobs = new Map<string, Job>()
    let hinted: Set<string> | undefined
    const shared = new Set<string>()
    const demand = { reason, signal: jobSignal, concurrency }
    let cost = 0
    for (const entry of resource.files) {
      let url: URL
      try {
        url = new URL(entry.href, document.baseURI)
      } catch {
        return
      }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return
      const file = { ...entry, href: url.href }
      const fileKey = islandFileKey(file)
      const key = JSON.stringify([resource.revision, fileKey])
      if (jobs.has(key) || shared.has(key)) continue
      if (queue.has(key)) {
        shared.add(key)
        continue
      }
      if ((hinted ??= headResourceKeys(document)).has(fileKey)) continue
      const bytes = estimatedIslandFileBytes(file)
      cost += bytes
      jobs.set(key, {
        key,
        file,
        demands: new Map([[jobSignal, demand]]),
        complete(status) {
          if (status === "canceled" || status === "reused") {
            spent.bytes -= bytes
            spent.requests--
          }
          if (status !== "canceled" && !jobSignal.aborted)
            onEvent?.({ reason, status, files: 1, bytes })
        },
      })
    }
    if (
      jobs.size &&
      (spent.bytes + cost > byteLimit || spent.requests + jobs.size > limits.requests)
    ) {
      onEvent?.({ reason, status: "budget", files: jobs.size, bytes: cost })
      return
    }
    spent.bytes += cost
    spent.requests += jobs.size
    if (jobs.size) onEvent?.({ reason, status: "queued", files: jobs.size, bytes: cost })
    else onEvent?.({ reason, status: "reused", files: resource.files.length, bytes: 0 })
    for (const key of shared) queue.promote(key, demand)
    queue.enqueue(jobs.values())
  }

  function watch(
    wrapper: HTMLElement,
    resource: IslandResource,
    policy: IslandPreload = "auto",
    activation: IslandActivation = "visible",
    lifetime = signal,
  ) {
    const watchSignal = scope(lifetime)
    if (
      !win ||
      watchSignal.aborted ||
      policy === "none" ||
      activation === "static" ||
      activation === "never"
    )
      return
    const selected =
      policy === "auto"
        ? activation === "manual" || activation === "interaction"
          ? "intent"
          : activation === "idle"
            ? "idle"
            : activation === "eager" || activation === "immediate"
              ? "eager"
              : "near-viewport"
        : policy
    if (selected === "eager") preload(resource, "eager", lifetime)
    if (selected === "near-viewport" && typeof win.IntersectionObserver === "function") {
      const nearObserver = (observer ??= new win.IntersectionObserver(
        (entries) => {
          for (const entry of entries) if (entry.isIntersecting) near.get(entry.target)?.()
        },
        { rootMargin: "800px" },
      ))
      near.set(wrapper, () => {
        nearObserver.unobserve(wrapper)
        near.delete(wrapper)
        preload(resource, "near-viewport", lifetime)
      })
      nearObserver.observe(wrapper)
      watchSignal.addEventListener(
        "abort",
        () => {
          nearObserver.unobserve(wrapper)
          near.delete(wrapper)
        },
        { once: true },
      )
    }
    if (selected === "idle") {
      if (typeof win.requestIdleCallback === "function") {
        const id = win.requestIdleCallback(() => preload(resource, "idle", lifetime))
        watchSignal.addEventListener("abort", () => win.cancelIdleCallback(id), { once: true })
      }
    }
    if (selected === "intent" || selected === "near-viewport" || selected === "idle") {
      const intent = () => preload(resource, "intent", lifetime)
      for (const event of ["pointerenter", "focusin", "touchstart"])
        wrapper.addEventListener(event, intent, { signal: watchSignal, passive: true })
    }
  }
  return { preload, watch }
}

export function preloadIslandResources(
  document: Document,
  resource: IslandResource,
  options: PreloadOptions,
) {
  createIslandPreloader(document, options).preload(resource)
}
