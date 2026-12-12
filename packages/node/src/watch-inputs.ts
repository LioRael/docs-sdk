import { lstatSync, readdirSync, watch, type BigIntStats, type FSWatcher } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { ignoredInput, snapshotSelection } from "./snapshot-inputs.js"

function exhausted(error: unknown) {
  const code = (error as NodeJS.ErrnoException).code
  return code === "EMFILE" || code === "ENFILE" || code === "ENOSPC"
}

// Compare only selected inputs. Directory timestamps include writes to ignored output trees.
function inputStats(root: string, includes: (path: string) => boolean) {
  const inputs = new Map<string, string>()
  let latest = 0
  function visit(path: string) {
    const absolute = resolve(root, path)
    let entries: string[]
    try {
      const stat = lstatSync(absolute, { bigint: true, throwIfNoEntry: false })
      if (!stat) return
      if (!stat.isDirectory()) {
        latest = Math.max(latest, Number(stat.ctimeNs) / 1e6)
        inputs.set(path, `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`)
        return
      }
      entries = readdirSync(absolute)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      // Report an inaccessible input through the normal build path once, then watch for recovery.
      if (code !== "ENOENT" && code !== "ENOTDIR") inputs.set(path, "error:" + code)
      return
    }
    for (const name of entries) {
      const child = join(path, name)
      if (includes(child)) visit(child)
    }
  }
  visit("")
  return { inputs, latest }
}

function inputsChanged(before: Map<string, string>, after: Map<string, string>) {
  if (before.size !== after.size) return true
  for (const [path, stat] of after) if (before.get(path) !== stat) return true
  return false
}

/** Subscribe to source directories individually so generated staging trees never become watched inputs. */
export function watchInputs(
  root: string,
  includes: (path: string) => boolean,
  onChange: () => void,
) {
  const watchers = new Map<string, { watcher: FSWatcher; stat: BigIntStats }>()
  let observedDirectories = new Map<string, BigIntStats>()
  let polling = /^(true|1)$/i.test(process.env.CHOKIDAR_USEPOLLING ?? "")
  let subscribedAt = 0
  let selectedFiles = 0
  let polled: Map<string, string> | undefined
  let pollTimer: NodeJS.Timeout | undefined
  let timer: NodeJS.Timeout | undefined
  let structuralChange = false
  let closed = false
  const directoryStat = (directory: string) =>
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
    timer = setTimeout(
      () => {
        structuralChange = false
        onChange()
      },
      structuralChange ? 80 : 40,
    )
  }

  function notifyReplacement() {
    clearTimeout(timer)
    structuralChange = false
    onChange()
  }

  function poll(reset = false) {
    if (closed) return
    if (!polling) {
      polling = true
      stopNative()
    }
    clearTimeout(pollTimer)
    const start = performance.now()
    const { inputs, latest } = inputStats(root, includes)
    // An async watch failure can arrive after an edit. Catch up without statting every
    // file on a healthy native watch or rebuilding merely because the watch failed.
    if (
      !reset &&
      (polled
        ? inputsChanged(polled, inputs)
        : selectedFiles !== inputs.size || latest > subscribedAt)
    )
      schedule(true)
    polled = inputs
    // A single timer per project. Back off on expensive trees instead of overlapping scans.
    pollTimer = setTimeout(poll, Math.max(250, (performance.now() - start) * 10))
  }

  function stopNative() {
    clearInterval(reconcile)
    for (const { watcher } of watchers.values()) watcher.close()
    watchers.clear()
  }

  function refresh() {
    if (closed) return
    if (polling) return poll(true)
    subscribedAt = performance.timeOrigin + performance.now()
    selectedFiles = 0
    const seen = new Set<string>()
    const observed = new Map<string, BigIntStats>()
    function visit(directory: string) {
      const path = resolve(root, directory)
      try {
        const stat = directoryStat(directory)
        if (!stat?.isDirectory()) return
        if (windows) observed.set(directory, stat)
        const previous = watchers.get(directory)
        if (!previous || !sameDirectory(previous.stat, stat)) {
          // Close the stale path subscription before subscribing to its replacement.
          // Runtimes can share native subscriptions for concurrent watches of the same path.
          if (previous) {
            watchers.delete(directory)
            previous.watcher.close()
          }
          const recursive = windows && directory === ""
          const watcher = watch(path, { recursive }, (kind, name) => {
            if (closed || polling) return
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
            if (exhausted(error)) return poll()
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
          if (!includes(child)) continue
          if (entry.isDirectory()) visit(child)
          else selectedFiles++
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
        // A concurrent rename can remove this entry. Keep refreshing its siblings.
      }
    }
    try {
      visit("")
    } catch (error) {
      if (!exhausted(error)) throw error
      return poll(true)
    }
    observedDirectories = observed
    for (const [directory, { watcher }] of watchers)
      if (!seen.has(directory)) {
        watcher.close()
        watchers.delete(directory)
      }
  }

  // ReadDirectoryChangesW can leave a live handle on a directory moved away from its watched path.
  const reconcile =
    windows && !polling
      ? setInterval(() => {
          for (const [directory, previous] of observedDirectories) {
            try {
              const current = directoryStat(directory)
              if (current?.isDirectory() && sameDirectory(previous, current)) continue
            } catch {
              // Let refresh report the filesystem error through the normal build path.
            }
            notifyReplacement()
            break
          }
        }, 250).unref()
      : undefined

  function close() {
    closed = true
    clearTimeout(timer)
    clearTimeout(pollTimer)
    stopNative()
  }
  return { refresh, close }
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
