import { canonicalJson } from "@docs-sdk-dev/reader"
import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"
import type { Contents, Template } from "./model.js"

export function createGenerationCache<T>(capacity = 1024) {
  const entries = new Map<string, Promise<T>>()
  let hits = 0, misses = 0
  return {
    async run(key: string, generate: () => T | Promise<T>) {
      let entry = entries.get(key)
      if (entry) {
        hits++
        entries.delete(key)
        entries.set(key, entry)
      } else {
        misses++
        const pending = Promise.resolve().then(generate)
        entry = pending.catch(error => {
          if (entries.get(key) === entry) entries.delete(key)
          throw error
        })
        entries.set(key, entry)
        if (entries.size > capacity) entries.delete(entries.keys().next().value!)
      }
      return structuredClone(await entry)
    },
    stats() { return { hits, misses, size: entries.size } },
  }
}

export type TemplateInputs<Data> = { data: Data; source: string; context: Readonly<Record<string, string>> }
export function defineDerivedSection<Data, Inputs extends JsonValue>(definition: {
  id: string; title?: string; required?: boolean
  inputs(entry: TemplateInputs<Data>): Inputs
  generate(inputs: Inputs): Contents | null
}): Template<Data>["sections"][number] {
  const { inputs, generate, ...section } = definition
  return { ...section, build: entry => generate(inputs({ ...entry, context: entry.context ?? {} })), prepare(entry) {
    const selected = inputs(entry)
    return { key: canonicalJson(selected), generate: () => generate(selected) }
  } }
}
