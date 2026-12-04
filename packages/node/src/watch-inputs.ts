import { lstatSync, readdirSync, watch, type FSWatcher } from "node:fs"
import { join, resolve, sep } from "node:path"
import { ignoredInput, snapshotSelection } from "./snapshot-inputs.js"

/** Subscribe to source directories individually so generated staging trees never become watched inputs. */
export function watchInputs(
  root: string,
  includes: (path: string) => boolean,
  onChange: () => void,
) {
  const watchers = new Map<string, { watcher: FSWatcher; inode: number }>()
  let timer: NodeJS.Timeout | undefined
  let structuralChange = false
  let closed = false

  function refresh() {
    if (closed) return
    const seen = new Set<string>()
    function visit(directory: string) {
      const path = resolve(root, directory)
      const stat = lstatSync(path, { throwIfNoEntry: false })
      if (!stat?.isDirectory()) return
      seen.add(directory)
      if (watchers.get(directory)?.inode !== stat.ino) {
        watchers.get(directory)?.watcher.close()
        const watcher = watch(path, (kind, name) => {
          if (closed || (name && !includes(join(directory, name.toString())))) return
          // Known content writes can settle sooner. Keep the longer quiet period through
          // the whole burst when an editor replaces a file or the directory tree changes.
          structuralChange ||= kind !== "change" || !name
          clearTimeout(timer)
          timer = setTimeout(
            () => {
              structuralChange = false
              onChange()
            },
            structuralChange ? 80 : 40,
          )
        })
        watchers.set(directory, { watcher, inode: stat.ino })
      }
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        const child = join(directory, entry.name)
        if (entry.isDirectory() && includes(child)) visit(child)
      }
    }
    try {
      visit("")
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      // A concurrent rename removed an entry after enumeration. Its parent is already watched.
      return
    }
    for (const [directory, { watcher }] of watchers)
      if (!seen.has(directory)) {
        watcher.close()
        watchers.delete(directory)
      }
  }

  function close() {
    closed = true
    clearTimeout(timer)
    for (const { watcher } of watchers.values()) watcher.close()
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
