import type { EntityInput } from "./semantic.js"
import type { ProviderReceipt } from "./providers.js"
import type { ReadSource } from "./model.js"

/** One captured project and authority. Record adapters and legacy fact providers use this same extraction queue. */
export function createExtractionSession(input: ReadSource) {
  const files = new Map<string, ReturnType<ReadSource>>()
  const providers = new Map<string, { facts: readonly EntityInput[]; receipt: ProviderReceipt }>()
  const pending = new WeakMap<object, Map<string, Promise<unknown>>>()
  const read: ReadSource = path => {
    let file = files.get(path)
    if (!file) files.set(path, file = input(path))
    return file
  }
  function run<T>(instance: object, key: string, restore: () => Promise<T | undefined>, extract: () => Promise<T> | T) {
    let entries = pending.get(instance)
    if (!entries) pending.set(instance, entries = new Map())
    const existing = entries.get(key)
    if (existing) return existing as Promise<T>
    const result = Promise.resolve().then(async () => {
      const cached = await restore()
      return cached === undefined ? extract() : cached
    })
    entries.set(key, result)
    return result
  }
  return { read, run, providers }
}
export type ExtractionSession = ReturnType<typeof createExtractionSession>
