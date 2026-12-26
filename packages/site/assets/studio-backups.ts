import type { Resolution } from "./studio-merge.ts"

export type MergeProgress = {
  revision: string
  index: number
  choices: (Resolution | null)[]
}

function validChoice(choice: unknown): choice is Resolution | null {
  if (choice === null || choice === "disk" || choice === "mine") return true
  return (
    typeof choice === "object" &&
    "lines" in choice &&
    Array.isArray(choice.lines) &&
    choice.lines.every((line) => typeof line === "string")
  )
}

export type DraftCopy = {
  file: string
  route: string
  original: string
  candidate: string
  mode: "inline" | "source" | "settings"
  values?: Record<string, string>
  progress?: MergeProgress
}
export type Backup = DraftCopy & { id: string; time: number }

function decode(id: string, value: string | null): Backup | undefined {
  if (!value) return
  try {
    const decoded: unknown = JSON.parse(value)
    if (!decoded || typeof decoded !== "object") return
    const copy = decoded as Partial<Backup>
    if (!copy || copy.id !== id || !/^[0-9a-f-]{36}$/.test(id)) return
    const { file, route, mode, original, candidate, time, values, progress } = copy
    if (
      typeof file === "string" &&
      file &&
      typeof route === "string" &&
      (mode === "inline" || mode === "source" || mode === "settings") &&
      typeof original === "string" &&
      typeof candidate === "string" &&
      original !== candidate &&
      typeof time === "number" &&
      Number.isFinite(new Date(time).getTime())
    )
      return {
        id,
        file,
        route,
        mode,
        original,
        candidate,
        time,
        ...(progress &&
          typeof progress.revision === "string" &&
          Number.isSafeInteger(progress.index) &&
          progress.index >= 0 &&
          Array.isArray(progress.choices) &&
          progress.choices.every(validChoice) && { progress }),
        ...(mode === "settings" &&
          values &&
          typeof values === "object" &&
          !Array.isArray(values) &&
          Object.values(values).every((value) => typeof value === "string") && { values }),
      }
  } catch {
    // A broken record must not hide other recoverable pages.
  }
}

// A separate key for every live edit, including two tabs on the same file.
// Restoring a snapshot forks it. Never remove a newer copy from another tab.
export function draftStore(project: string, storage: () => Storage) {
  const prefix = "docs-sdk:studio:draft:1:" + project + ":"
  function list() {
    const data = storage()
    const copies: Backup[] = []
    for (let i = 0; i < data.length; i++) {
      const key = data.key(i)
      if (!key?.startsWith(prefix)) continue
      const copy = decode(key.slice(prefix.length), data.getItem(key))
      if (copy) copies.push(copy)
    }
    return copies.sort((a, b) => b.time - a.time)
  }
  function write(copy: DraftCopy, previous?: Backup) {
    const id = previous?.id ?? crypto.randomUUID()
    const saved = { ...copy, id, time: Date.now() }
    storage().setItem(prefix + id, JSON.stringify(saved))
    return saved
  }
  function matches(copy: Backup, current: Backup | undefined) {
    return (
      !!current &&
      current.file === copy.file &&
      current.route === copy.route &&
      current.mode === copy.mode &&
      JSON.stringify(current.progress) === JSON.stringify(copy.progress) &&
      JSON.stringify(current.values) === JSON.stringify(copy.values) &&
      current.original === copy.original &&
      current.candidate === copy.candidate &&
      current.time === copy.time
    )
  }
  function present(copy: Backup) {
    return matches(copy, decode(copy.id, storage().getItem(prefix + copy.id)))
  }
  function forget(copy: Backup) {
    const data = storage()
    const key = prefix + copy.id
    const current = decode(copy.id, data.getItem(key))
    if (!current) return true
    if (!matches(copy, current)) return false
    data.removeItem(key)
    return true
  }
  return { prefix, list, write, forget, present }
}
