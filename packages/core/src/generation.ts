import { canonicalJson } from "@docs-sdk-dev/reader"
import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"
import type { Contents, Document, Template } from "./model.js"

export interface GenerationRevision {
  implementation: string
  configuration?: string
  environment?: string
  validator?: string
}
export interface GenerationPlan {
  generator: string
  revision: GenerationRevision
  inputs: readonly { source: string; revision: string }[]
  target: JsonValue
}
export const generationKey = (plan: GenerationPlan) => canonicalJson(plan)

/** Coalesce work without making one caller's cancellation abort another caller's result. */
export function createGenerationCache<T>(capacity = 1024) {
  type InFlight = { controller: AbortController; promise: Promise<T>; consumers: number }
  const pending = new Map<string, InFlight>()
  const completed = new Map<string, T>()
  let hits = 0,
    misses = 0
  return {
    async run(
      key: string,
      generate: (signal: AbortSignal) => T | Promise<T>,
      signal?: AbortSignal,
    ) {
      signal?.throwIfAborted()
      if (completed.has(key)) {
        hits++
        const value = completed.get(key)!
        completed.delete(key)
        completed.set(key, value)
        return structuredClone(value)
      }
      let entry = pending.get(key)
      if (!entry) {
        misses++
        const controller = new AbortController()
        const promise = Promise.resolve()
          .then(() => {
            controller.signal.throwIfAborted()
            return generate(controller.signal)
          })
          .then((value) => {
            controller.signal.throwIfAborted()
            completed.set(key, value)
            if (completed.size > capacity) completed.delete(completed.keys().next().value!)
            return value
          })
          .finally(() => {
            if (pending.get(key)?.controller === controller) pending.delete(key)
          })
        entry = { controller, promise, consumers: 0 }
        pending.set(key, entry)
      } else hits++
      entry.consumers++
      let stop: (() => void) | undefined
      try {
        const cancelled =
          signal &&
          new Promise<never>((_, reject) => {
            stop = () => reject(signal.reason)
            signal.addEventListener("abort", stop, { once: true })
          })
        return structuredClone(
          await (cancelled ? Promise.race([entry.promise, cancelled]) : entry.promise),
        )
      } finally {
        if (stop) signal!.removeEventListener("abort", stop)
        if (--entry.consumers === 0 && pending.get(key) === entry) {
          pending.delete(key)
          entry.controller.abort()
        }
      }
    },
    stats() {
      return { hits, misses, size: completed.size + pending.size }
    },
  }
}

export type TemplateInputs<Data> = {
  data: Data
  source: string
  context: Readonly<Record<string, string>>
  meta?: Readonly<NonNullable<Document["meta"]>>
}
export function defineDerivedSection<Data, Inputs extends JsonValue>(definition: {
  id: string
  title?: string
  required?: boolean
  inputs(entry: TemplateInputs<Data>): Inputs
  revision?: GenerationRevision
  dependencies?(entry: TemplateInputs<Data>): GenerationPlan["inputs"]
  validate?(output: Contents | null, inputs: Inputs): void
  generate(inputs: Inputs): Contents | null
}): Template<Data>["sections"][number] {
  const {
    inputs,
    generate,
    validate,
    dependencies,
    revision = { implementation: "1" },
    ...section
  } = definition
  function produce(selected: Inputs) {
    const result = generate(selected)
    validate?.(result, selected)
    return result
  }
  return {
    ...section,
    build: (entry) => produce(inputs({ ...entry, context: entry.context ?? {} })),
    prepare(entry) {
      const selected = inputs(entry)
      const plan: GenerationPlan = {
        generator: section.id,
        revision,
        target: selected,
        inputs: dependencies?.(entry) ?? [],
      }
      return { plan, key: generationKey(plan), generate: () => produce(selected) }
    },
  }
}
