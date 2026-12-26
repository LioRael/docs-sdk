import { lstatSync, readdirSync, watch, type BigIntStats, type FSWatcher } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { ignoredInput, snapshotSelection } from "./snapshot-inputs.js"

/** Subscribe to source directories individually so generated staging trees never become watched inputs. */
export function watchInputs(
  root: string,
  includes: (path: string) => boolean,
  onChange: () => void,
  subscribe = watch,
) {
  const watchers = new Map<string, { watcher: FSWatcher; stat: BigIntStats }>()
  let observedDirectories = new Map<string, BigIntStats>()
  let timer: NodeJS.Timeout | undefined
  const forcePolling =
    subscribe === watch && /^(true|1)$/i.test(process.env.CHOKIDAR_USEPOLLING ?? "")
  let polling = forcePolling ? setInterval(poll, 500) : undefined
  // Bun on macOS can silently lose native events when the system watch limit is reached.
  // Keep native save latency and reconcile the selected tree as a backstop.
  const reconcileFiles = !forcePolling && process.platform === "darwin" && !!process.versions.bun
  const backstop = reconcileFiles ? setInterval(poll, 1000) : undefined
  let previousInputs: Map<string, BigIntStats> | undefined
  let structuralChange = false
  let closed = false
  const requests: (() => void)[] = []
  const inputStat = (directory: string) =>
    lstatSync(resolve(root, directory), { bigint: true, throwIfNoEntry: false })
  const windows = process.platform === "win32"
  function sameDirectory(previous: BigIntStats, current: BigIntStats) {
    return (
      previous.ino === current.ino &&
      previous.dev === current.dev &&
      (!windows || previous.birthtimeNs === current.birthtimeNs)
    )
  }

  function schedule(structural: boolean) {
    // Keep the longer quiet period through the whole burst when an editor replaces a file.
    structuralChange ||= structural
    clearTimeout(timer)
    timer = setTimeout(notify, structuralChange ? 80 : 40)
  }

  // A local editor knows it wrote a file. Join the same event burst as the
  // filesystem, including on hosts that only see the change at the next poll.
  function requestChange() {
    if (closed) return Promise.resolve()
    schedule(true)
    return new Promise<void>((resolve) => requests.push(resolve))
  }

  function notify() {
    clearTimeout(timer)
    structuralChange = false
    const pending = requests.splice(0)
    onChange()
    for (const resolve of pending) resolve()
  }

  // Exhausted native watches cannot be repaired by rebuilding. Switch once and compare
  // only selected inputs so writes to the staging directory never trigger another build.
  function fallback(error: unknown) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== "EMFILE" && code !== "ENFILE" && code !== "ENOSPC") return false
    if (polling || closed) return true
    for (const { watcher } of watchers.values()) watcher.close()
    watchers.clear()
    observedDirectories.clear()
    clearInterval(backstop)
    polling = setInterval(poll, 500)
    poll()
    return true
  }

  function poll() {
    if (polling || reconcileFiles) refresh(true)
  }

  function refresh(detectChanges = false) {
    if (closed) return
    // Preserve a baseline across asynchronous failures during subscription.
    const inputs =
      polling || reconcileFiles || !previousInputs ? new Map<string, BigIntStats>() : undefined
    const seen = new Set<string>()
    const observed = new Map<string, BigIntStats>()
    function visit(directory: string) {
      const path = resolve(root, directory)
      try {
        const stat = inputStat(directory)
        if (!stat?.isDirectory()) return
        if (windows && !polling) observed.set(directory, stat)
        const previous = watchers.get(directory)
        if (!polling && (!previous || !sameDirectory(previous.stat, stat))) {
          // Close the stale path subscription before subscribing to its replacement.
          // Runtimes can share native subscriptions for concurrent watches of the same path.
          if (previous) {
            watchers.delete(directory)
            previous.watcher.close()
          }
          const recursive = windows && directory === ""
          const watcher = subscribe(path, { recursive }, (kind, name) => {
            if (closed) return
            if (name) {
              const changed = join(directory, name.toString())
              if (!includes(changed)) return
              const parent = dirname(changed)
              if (recursive && parent !== "." && !watchers.has(parent)) return
            }
            schedule(kind !== "change" || !name)
          })
          watcher.on("error", (error) => {
            // A deleted directory can invalidate the watch asynchronously on Windows.
            // The next rebuild refreshes subscriptions from the current input tree.
            if (closed || watchers.get(directory)?.watcher !== watcher) return
            if (fallback(error)) return
            watchers.delete(directory)
            watcher.close()
            schedule(true)
          })
          watchers.set(directory, { watcher, stat })
        }
        const entries = readdirSync(path, { withFileTypes: true })
        seen.add(directory)
        for (const entry of entries) {
          const child = join(directory, entry.name)
          if (entry.isDirectory()) {
            if (includes(child)) visit(child)
          } else if (inputs && includes(child)) {
            const info = inputStat(child)
            if (info) inputs.set(child, info)
          }
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
        // A concurrent rename can remove this entry. Keep refreshing its siblings.
      }
    }
    try {
      visit("")
    } catch (error) {
      if (fallback(error)) return
      throw error
    }
    if (!polling) {
      observedDirectories = observed
      for (const [directory, { watcher }] of watchers)
        if (!seen.has(directory)) {
          watcher.close()
          watchers.delete(directory)
        }
    }
    if (inputs) {
      const before = previousInputs
      previousInputs = inputs
      // A build refreshes the selection itself, including new inputs in its capture.
      if (!detectChanges || !before) return
      if (before.size !== inputs.size) return schedule(true)
      for (const [path, current] of inputs) {
        const prior = before.get(path)
        if (
          !prior ||
          prior.ino !== current.ino ||
          prior.mtimeNs !== current.mtimeNs ||
          prior.ctimeNs !== current.ctimeNs ||
          prior.size !== current.size
        )
          return schedule(true)
      }
    }
  }

  // ReadDirectoryChangesW can leave a live handle on a directory moved away from its watched path.
  const reconcile =
    windows && !forcePolling
      ? setInterval(() => {
          for (const [directory, previous] of observedDirectories) {
            try {
              const current = inputStat(directory)
              if (current?.isDirectory() && sameDirectory(previous, current)) continue
            } catch {
              // Let refresh report the filesystem error through the normal build path.
            }
            notify()
            break
          }
        }, 250).unref()
      : undefined

  function close() {
    closed = true
    clearTimeout(timer)
    for (const resolve of requests.splice(0)) resolve()
    clearInterval(reconcile)
    clearInterval(polling)
    clearInterval(backstop)
    for (const { watcher } of watchers.values()) watcher.close()
    watchers.clear()
  }
  return { refresh, close, poll, requestChange }
}

/** Run serial rebuilds from project inputs, keeping the previous output when an edit fails. */
export async function watchProjectInputs(root: string, prepare: () => Promise<unknown>) {
  let selection = await snapshotSelection(root)
  let pending = false
  let ready = false
  let running: Promise<void> | undefined
  const watch = watchInputs(
    root,
    (path) => {
      const parts = path.split(sep)
      const name = parts.at(-1)!
      return (
        !parts.some(ignoredInput) &&
        name !== "next-env.d.ts" &&
        name !== ".DS_Store" &&
        !name.endsWith(".tsbuildinfo") &&
        (!selection || selection.includes(parts.join("/")))
      )
    },
    rebuild,
  )

  function rebuild() {
    pending = true
    if (!ready) return
    running ??= (async () => {
      while (pending) {
        pending = false
        try {
          selection = await snapshotSelection(root)
          watch.refresh()
          await prepare()
        } catch (error) {
          console.error(error instanceof Error ? error.message : error)
        }
      }
    })().finally(() => {
      running = undefined
    })
  }

  try {
    watch.refresh()
    await prepare()
  } catch (error) {
    watch.close()
    throw error
  }
  ready = true
  if (pending) rebuild()
  return async () => {
    watch.close()
    await running
  }
}
