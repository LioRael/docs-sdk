import { DocsError, type ReadSource } from "./model.js"

/** One captured project and authority. Source adapters, composite reads and generated facts use this extraction queue. */
export function createExtractionSession(
  input: ReadSource,
  access: {
    signal?: AbortSignal
    revision?: string
    allowsPath?(path: string): boolean
    resolveExternal?(name: string): string
  } = {},
) {
  const cancelled = () => new DocsError("DOCS_SOURCE_CANCELLED", "Source extraction was cancelled.")
  function check() {
    if (access.signal?.aborted) throw cancelled()
  }
  function resolveExternal(name: string) {
    if (!access.resolveExternal)
      throw new DocsError("DOCS_SOURCE_PERMISSION", "No external input was granted.", {
        source: name,
      })
    return access.resolveExternal(name)
  }
  const files = new Map<string, ReturnType<ReadSource>>()
  const pending = new WeakMap<object, Map<string, Promise<unknown>>>()
  const read: ReadSource = (path) => {
    check()
    if (access.allowsPath && !access.allowsPath(path))
      throw new DocsError("DOCS_SOURCE_PERMISSION", "Source input is outside the granted scope.", {
        source: path,
      })
    let file = files.get(path)
    if (!file) files.set(path, (file = input(path)))
    return file
  }
  function run<T>(
    instance: object,
    key: string,
    restore: () => Promise<T | undefined>,
    extract: () => Promise<T> | T,
  ) {
    check()
    let entries = pending.get(instance)
    if (!entries) pending.set(instance, (entries = new Map()))
    const existing = entries.get(key)
    if (existing) return existing as Promise<T>
    const signal = access.signal
    let abort: (() => void) | undefined
    const work = Promise.resolve().then(async () => {
      check()
      const cached = await restore()
      check()
      return cached === undefined ? extract() : cached
    })
    const result = signal
      ? Promise.race([
          work,
          new Promise<never>((_, reject) => {
            abort = () => reject(cancelled())
            signal.addEventListener("abort", abort, { once: true })
            if (signal.aborted) abort()
          }),
        ]).finally(() => signal.removeEventListener("abort", abort!))
      : work
    entries.set(key, result)
    return result
  }
  function reader(captured: ReadSource): ReadSource {
    return Object.assign(captured, {
      signal: access.signal,
      external: (name: string) => captured(resolveExternal(name)),
    })
  }
  return {
    read: reader(read),
    reader,
    resolveExternal,
    check,
    run,
    accessRevision: access.revision,
  }
}
export type ExtractionSession = ReturnType<typeof createExtractionSession>
