import { lstatSync, readdirSync, watch, type BigIntStats, type FSWatcher } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { ignoredInput, snapshotSelection } from "./snapshot-inputs.js"

/** Subscribe to source directories individually so generated staging trees never become watched inputs. */
export function watchInputs(
  root: string,
  includes: (path: string) => boolean,
  onChange: () => void,
) {
  const watchers = new Map<string, { watcher: FSWatcher; stat: BigIntStats }>()
  let observedDirectories = new Map<string, BigIntStats>()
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

  function refresh() {
    if (closed) return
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
            if (closed) return
            if (name) {
              const changed = join(directory, name.toString())
              if (!includes(changed)) return
              const parent = dirname(changed)
              if (recursive && parent !== "." && !watchers.has(parent)) return
            }
            schedule(kind !== "change" || !name)
          })
          watcher.on("error", () => {
            // A deleted directory can invalidate the watch asynchronously on Windows.
            // The next rebuild refreshes subscriptions from the current input tree.
            if (closed || watchers.get(directory)?.watcher !== watcher) return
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
          if (entry.isDirectory() && includes(child)) visit(child)
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
        // A concurrent rename can remove this entry. Keep refreshing its siblings.
      }
    }
    visit("")
    observedDirectories = observed
    for (const [directory, { watcher }] of watchers)
      if (!seen.has(directory)) {
        watcher.close()
        watchers.delete(directory)
      }
  }

  // ReadDirectoryChangesW can leave a live handle on a directory moved away from its watched path.
  const reconcile = windows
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
    clearInterval(reconcile)
    for (const { watcher } of watchers.values()) watcher.close()
    watchers.clear()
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
