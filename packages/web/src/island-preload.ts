import type {
  IslandActivation,
  IslandPreload,
  IslandResource,
  IslandResourceFile,
} from "@docs-sdk-dev/core"
import { estimatedIslandFileBytes, islandFileKey, type IslandPreloadBudget } from "./island-plan.js"
import {
  admitResources,
  isNetworkPreloadAllowed,
  resourceQueue,
  type ResourceJob,
} from "./resource-scheduler.js"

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

const retained = new WeakMap<Document, Set<HTMLLinkElement>>()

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

function hint(document: Document, file: IslandResourceFile, reason: IslandPreloadReason) {
  // A host may add a hint or stylesheet after this work was queued.
  if (headResourceKeys(document).has(islandFileKey(file))) return "reused"

  const link = document.createElement("link")
  link.dataset.docsIslandHint = ""
  if (reason !== "intent") link.setAttribute("fetchpriority", "low")
  link.rel = file.kind === "module" ? "modulepreload" : "preload"
  if (!link.relList.supports(link.rel)) return "canceled"
  if (file.kind === "style") link.as = "style"
  if (file.credentials || file.kind === "module") link.crossOrigin = file.credentials ?? "anonymous"
  link.href = file.href
  const win = document.defaultView!
  return new Promise<"failed" | "loaded">((done) => {
    function finish(status: "failed" | "loaded") {
      win.clearTimeout(timeout)
      link.onload = link.onerror = null
      if (status === "failed") link.remove()
      else {
        let links = retained.get(document)
        if (!links) retained.set(document, (links = new Set()))
        links.add(link)
        if (links.size > 128) {
          const oldest = links.values().next().value!
          oldest.remove()
          links.delete(oldest)
        }
      }
      done(status)
    }
    const timeout = win.setTimeout(() => finish("failed"), 20_000)
    link.onload = () => finish("loaded")
    link.onerror = () => finish("failed")
    document.head.append(link)
  })
}

/** Check the current browser connection before starting optional navigation work. */
export function canPreloadIslandResources(navigator: Navigator) {
  return isNetworkPreloadAllowed(navigator)
}

function reportDiagnosticFailure(error: unknown) {
  console.warn("Could not report a documentation resource event.", error)
}

export function createIslandPreloader(
  document: Document,
  { signal, budget, onEvent }: PreloadOptions,
) {
  const win = document.defaultView
  const queue = resourceQueue(document)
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

  const notify = onEvent
    ? (event: IslandPreloadEvent) => {
        try {
          const result: unknown = onEvent(event)
          if (result !== undefined) void Promise.resolve(result).catch(reportDiagnosticFailure)
        } catch (error) {
          reportDiagnosticFailure(error)
        }
      }
    : undefined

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
    if (!win || jobSignal.aborted || !resource.files.length || (budget?.concurrency ?? 1) < 1)
      return
    const admission = admitResources(document, reason, jobSignal, budget)
    if (!admission) {
      notify?.({ reason, status: "network", files: 0, bytes: 0 })
      return
    }
    const { demand, reserve, release } = admission
    const jobs = new Map<string, ResourceJob>()
    let hinted: Set<string> | undefined
    const shared = new Set<string>()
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
        demands: new Map([[jobSignal, demand]]),
        run(priority) {
          return hint(document, file, priority)
        },
        complete(status) {
          if (status === "canceled" || status === "reused") release(bytes, 1)
          if (status !== "canceled" && !jobSignal.aborted)
            notify?.({ reason, status, files: 1, bytes })
        },
      })
    }
    if (!reserve(cost, jobs.size)) {
      notify?.({ reason, status: "budget", files: jobs.size, bytes: cost })
      return
    }
    if (jobs.size) notify?.({ reason, status: "queued", files: jobs.size, bytes: cost })
    else notify?.({ reason, status: "reused", files: resource.files.length, bytes: 0 })
    for (const key of shared) queue.join(key, demand)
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
