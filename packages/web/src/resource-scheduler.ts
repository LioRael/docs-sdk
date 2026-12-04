import { defaultIslandPreloadBudget, type IslandPreloadBudget } from "./island-plan.js"

export type ResourceReason = "eager" | "near-viewport" | "idle" | "intent" | "navigation"
export type ResourceResult = "reused" | "failed" | "loaded" | "canceled"

interface Demand {
  concurrency: number
  signal: AbortSignal
  reason: ResourceReason
}

export interface ResourceJob {
  key: string
  demands: Map<AbortSignal, Demand>
  run(reason: ResourceReason, signal: AbortSignal): ResourceResult | Promise<ResourceResult>
  complete(status: ResourceResult): void
  result?: Promise<unknown>
}

const priorities: Record<ResourceReason, number> = {
  intent: 0,
  eager: 1,
  "near-viewport": 2,
  navigation: 3,
  idle: 4,
}
const documents = new WeakMap<Document, ReturnType<typeof createResourceQueue>>()

function createResourceQueue(document: Document) {
  const win = document.defaultView!
  const pending = new Map<string, ResourceJob>()
  const active = new Map<string, { job: ResourceJob; controller: AbortController }>()
  let paintGate: "waiting" | "open" | undefined
  let route: string | undefined
  let spent = { bytes: 0, requests: 0 }

  function waitForInitialRendering() {
    if (paintGate) return
    paintGate = "waiting"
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
    let next: { job: ResourceJob; reason: ResourceReason } | undefined
    let priority = Infinity
    for (const job of pending.values()) {
      if (active.has(job.key)) continue
      for (const demand of job.demands.values()) {
        const rank = priorities[demand.reason]
        if (demand.signal.aborted || rank >= priority) continue
        let limit = demand.concurrency
        if (rank >= priorities["near-viewport"]) {
          if (paintGate !== "open") {
            waitForInitialRendering()
            continue
          }
          // Leave a slot for intent whenever the configured concurrency permits it.
          limit = Math.max(1, Math.min(limit, network === "slow" ? 2 : limit) - 1)
        }
        if (active.size >= limit) continue
        next = { job, reason: demand.reason }
        priority = rank
      }
    }
    return next
  }

  function completeJob(job: ResourceJob, status: ResourceResult) {
    try {
      job.complete(status)
    } catch (error) {
      console.warn("Could not report documentation resource completion.", error)
    }
  }

  function drain() {
    if (!pending.size) return
    const network = connectionState(win.navigator)
    if (network === "constrained") {
      const jobs = [...pending.values()]
      pending.clear()
      for (const job of jobs) completeJob(job, "canceled")
      return
    }
    let next: ReturnType<typeof nextJob>
    while ((next = nextJob(network))) {
      const { job, reason } = next
      pending.delete(job.key)
      const controller = new AbortController()
      active.set(job.key, { job, controller })
      function complete(status: ResourceResult) {
        active.delete(job.key)
        completeJob(job, status)
      }
      let outcome: ReturnType<ResourceJob["run"]>
      try {
        outcome = job.run(reason, controller.signal)
      } catch {
        outcome = "failed"
      }
      if (typeof outcome === "string") complete(outcome)
      else
        void outcome
          .then(complete, () => complete(controller.signal.aborted ? "canceled" : "failed"))
          .then(drain)
    }
  }

  function find(key: string) {
    const running = active.get(key)
    return pending.get(key) ?? (running?.controller.signal.aborted ? undefined : running?.job)
  }

  return {
    has: (key: string) => !!find(key),
    join(key: string, demand: Demand) {
      const job = find(key)
      if (!job) return
      const previous = job.demands.get(demand.signal)
      if (!previous || priorities[demand.reason] < priorities[previous.reason])
        job.demands.set(demand.signal, demand)
      return job
    },
    pageBudget(pathname: string) {
      if (route !== pathname) {
        route = pathname
        spent = { bytes: 0, requests: 0 }
      }
      return spent
    },
    enqueue(jobs: Iterable<ResourceJob>) {
      for (const job of jobs) pending.set(job.key, job)
      drain()
    },
    cancel(signal: AbortSignal) {
      for (const job of pending.values()) {
        job.demands.delete(signal)
        if (job.demands.size) continue
        pending.delete(job.key)
        completeJob(job, "canceled")
      }
      for (const { job, controller } of active.values()) {
        job.demands.delete(signal)
        if (!job.demands.size) controller.abort()
      }
      drain()
    },
  }
}

export function resourceQueue(document: Document) {
  let queue = documents.get(document)
  if (!queue) {
    queue = createResourceQueue(document)
    documents.set(document, queue)
  }
  return queue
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

export function isNetworkPreloadAllowed(navigator: Navigator) {
  return connectionState(navigator) !== "constrained"
}

export function admitResources(
  document: Document,
  reason: ResourceReason,
  signal: AbortSignal,
  budget?: Partial<IslandPreloadBudget>,
) {
  const win = document.defaultView
  if (!win || signal.aborted || (budget?.concurrency ?? 1) < 1) return
  const network = connectionState(win.navigator)
  if (network === "constrained") return
  const limits = { ...defaultIslandPreloadBudget, ...budget }
  const slow = network === "slow" && reason !== "intent"
  const byteLimit =
    reason === "intent"
      ? (budget?.bytes ?? 320 * 1024)
      : slow
        ? Math.min(64 * 1024, limits.bytes)
        : limits.bytes
  const demand: Demand = {
    reason,
    signal,
    concurrency: Math.min(limits.concurrency, slow ? 2 : defaultIslandPreloadBudget.concurrency),
  }
  const queue = resourceQueue(document)
  const spent = queue.pageBudget(win.location.pathname)
  return {
    demand,
    reserve(bytes: number, requests: number) {
      if (
        requests &&
        (spent.bytes + bytes > byteLimit || spent.requests + requests > limits.requests)
      )
        return false
      spent.bytes += bytes
      spent.requests += requests
      return true
    },
    release(bytes: number, requests: number) {
      spent.bytes -= bytes
      spent.requests -= requests
    },
  }
}

/**
 * Schedule optional host work in the document's shared queue. A key must describe a reusable operation
 * with the same authorization and result contract. The loader owns the request's access policy.
 */
export function scheduleResourceOperation<T>(
  document: Document,
  options: { key: string; bytes: number; reason: ResourceReason; signal: AbortSignal },
  load: (signal: AbortSignal) => Promise<T>,
): Promise<T | undefined> {
  const { bytes, reason, signal } = options
  const admission = admitResources(document, reason, signal)
  if (!admission || !Number.isSafeInteger(bytes) || bytes < 0) return Promise.resolve(undefined)
  const { demand, reserve, release } = admission
  const queue = resourceQueue(document)
  const key = JSON.stringify(["operation", options.key])
  const shared = queue.join(key, demand)
  let result: Promise<T | undefined>
  if (shared) {
    result = shared.result as Promise<T | undefined>
    queue.enqueue([])
  } else {
    if (!reserve(bytes, 1)) return Promise.resolve(undefined)
    let finish!: (value: T | undefined) => void
    let started = false
    let value: T | undefined
    result = new Promise((resolve) => {
      finish = resolve
    })
    queue.enqueue([
      {
        key,
        result,
        demands: new Map([[signal, demand]]),
        async run(_reason, operation): Promise<ResourceResult> {
          started = true
          value = await load(operation)
          return operation.aborted ? "canceled" : "loaded"
        },
        complete(status) {
          if (status === "canceled" && !started) release(bytes, 1)
          finish(status === "loaded" ? value : undefined)
        },
      },
    ])
  }
  return new Promise((resolve) => {
    function abort() {
      queue.cancel(signal)
      resolve(undefined)
    }
    if (signal.aborted) abort()
    else {
      signal.addEventListener("abort", abort, { once: true })
      void result.then((value) => {
        signal.removeEventListener("abort", abort)
        resolve(value)
      })
    }
  })
}
