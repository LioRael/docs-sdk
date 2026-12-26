import { createSignal, onCleanup } from "solid-js"
import { type Backup, type DraftCopy, draftStore } from "./studio-backups.ts"
import { text } from "./studio-elements.tsx"

const [copies, setCopies] = createSignal<Backup[]>([])
const [storageIssue, setStorageIssue] = createSignal("")
export { copies, storageIssue }
let store: ReturnType<typeof draftStore> | undefined
const active = new Set<string>()

function warn() {
  setStorageIssue(
    text(
      "Browser storage is unavailable or full. Save or download your draft before leaving.",
      "浏览器存储不可用或空间不足。离开前请保存或下载草稿。",
    ),
  )
}

function refresh() {
  try {
    setCopies(store?.list().filter((copy) => !active.has(copy.id)) ?? [])
  } catch {
    // A browser may disable local storage. Only warn once the user starts editing.
  }
}

export function startRecovery() {
  const project = document.getElementById("docs-dev-toolbar")?.dataset.studioProject
  if (!project) return
  store = draftStore(project, () => window.localStorage)
  refresh()
  const sync = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(store!.prefix)) refresh()
  }
  window.addEventListener("storage", sync)
  onCleanup(() => window.removeEventListener("storage", sync))
}

export function forget(copy: Backup) {
  try {
    if (!store) return
    const removed = store.forget(copy)
    refresh()
    if (!removed)
      setStorageIssue(
        text(
          "Another tab updated this draft. The newer copy is still available.",
          "另一标签页更新了这份草稿，已保留新版本。",
        ),
      )
    return removed
  } catch {
    setStorageIssue(
      text(
        "Couldn’t remove the local copy. It may appear again.",
        "未能移除本地副本，稍后可能还会显示。",
      ),
    )
  }
}

export function checkpoint() {
  let pending: (() => DraftCopy | undefined) | undefined
  let timer: number | undefined
  let current: Backup | undefined
  const [backedUp, setBackedUp] = createSignal(false)
  function cancel() {
    clearTimeout(timer)
    pending = undefined
  }
  function detach() {
    const prior = current
    cancel()
    if (current) active.delete(current.id)
    current = undefined
    setBackedUp(false)
    return prior
  }
  function adopt(prior?: Backup) {
    if (!prior) return
    current = prior
    active.add(prior.id)
  }
  function clear() {
    const prior = detach()
    setStorageIssue("")
    if (prior) forget(prior)
  }
  function flush() {
    if (!pending) return !!current
    let value: DraftCopy | undefined
    try {
      value = pending()
    } catch {
      setStorageIssue(
        text(
          "The last edit can’t be backed up yet. Finish editing this block.",
          "这次修改暂时无法备份，请先完成当前内容块。",
        ),
      )
      return false
    }
    if (!value || !store) return false
    try {
      if (value.original === value.candidate) {
        clear()
        return false
      }
      current = store.write(value, current)
      active.add(current.id)
      cancel()
      setStorageIssue("")
      setBackedUp(true)
      return true
    } catch {
      warn()
      return false
    }
  }
  function schedule(read: () => DraftCopy | undefined) {
    pending = read
    setBackedUp(false)
    clearTimeout(timer)
    timer = window.setTimeout(flush, 250)
  }
  function keep() {
    // A browser can evict an apparently saved draft without notifying the
    // tab. Recreate it before promising that the editor can be closed.
    if (!pending && current && store) {
      try {
        if (!store.present(current)) fork()
      } catch {
        warn()
        return false
      }
    }
    if (!flush()) return false
    const saved = detach()
    refresh()
    return saved
  }
  function fork() {
    if (!current) return
    active.delete(current.id)
    const prior = current
    current = undefined
    if (!pending) schedule(() => prior)
  }
  function hidden() {
    if (document.visibilityState === "hidden") flush()
  }
  function listen() {
    const events = new AbortController()
    const { signal } = events
    window.addEventListener("pagehide", flush, { signal })
    window.addEventListener("beforeunload", flush, { signal })
    document.addEventListener("visibilitychange", hidden, { signal })
    window.addEventListener(
      "storage",
      (event) => {
        if (!current || !store || (event.key !== null && event.key !== store.prefix + current.id))
          return
        // A different tab resumed or removed our snapshot. This editor still
        // owns unsaved work, so its next checkpoint needs a fresh identity.
        fork()
      },
      { signal },
    )
    onCleanup(() => {
      events.abort()
      flush()
      detach()
      refresh()
    })
  }
  function progress(original: string, candidate: string) {
    if (pending) flush()
    return current?.original === original && current.candidate === candidate
      ? current.progress
      : undefined
  }
  return { schedule, flush, clear, keep, backedUp, listen, progress, detach, adopt }
}
