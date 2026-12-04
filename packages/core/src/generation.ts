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
  type InFlight = {
    controller: AbortController
    promise: Promise<{ value: T; portable: boolean }>
    consumers: number
  }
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
      const joined = entry !== undefined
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
            try {
              completed.set(key, structuredClone(value))
              if (completed.size > capacity) completed.delete(completed.keys().next().value!)
              return { value, portable: true }
            } catch {
              return { value, portable: false }
            }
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
        const result = await (cancelled ? Promise.race([entry.promise, cancelled]) : entry.promise)
        if (result.portable) return structuredClone(result.value)
        // A live result may contain callbacks. Each additional consumer constructs its own value.
        return joined ? await generate(signal ?? new AbortController().signal) : result.value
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

export interface GenerationOutputs {
  content: Contents | null
  files: { text: string; files: { path: string; text: string }[] }
}

/** Execute one captured plan and isolate cache entries by output type and host authority. */
export function createGenerationExecutor(capacity = 1024) {
  const content = createGenerationCache<GenerationOutputs["content"]>(capacity)
  const files = createGenerationCache<GenerationOutputs["files"]>(capacity)
  function run<Kind extends keyof GenerationOutputs>(
    kind: Kind,
    plan: GenerationPlan,
    authority: string | undefined,
    produce: (signal: AbortSignal) => GenerationOutputs[Kind] | Promise<GenerationOutputs[Kind]>,
    signal?: AbortSignal,
  ) {
    const cache = (kind === "content" ? content : files) as ReturnType<
      typeof createGenerationCache<GenerationOutputs[Kind]>
    >
    return cache.run(canonicalJson([kind, authority ?? null, plan]), produce, signal)
  }
  return {
    run,
    stats: (kind: keyof GenerationOutputs = "content") =>
      (kind === "content" ? content : files).stats(),
  }
}

export type GenerationExecutor = ReturnType<typeof createGenerationExecutor>

export interface PreparedSection {
  kind: "docs-generation"
  plan: GenerationPlan
  generate(signal: AbortSignal): Contents | null | Promise<Contents | null>
}

export function isPreparedSection(value: unknown): value is PreparedSection {
  return !!value && typeof value === "object" && "kind" in value && value.kind === "docs-generation"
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
  validate?(output: Contents | null, inputs: Inputs): void | Promise<void>
  generate(inputs: Inputs): Contents | null | Promise<Contents | null>
}): Template<Data>["sections"][number] {
  const {
    inputs,
    generate,
    validate,
    dependencies,
    revision = { implementation: "1" },
    ...section
  } = definition
  return {
    ...section,
    build(entry) {
      const input = { ...entry, context: entry.context ?? {} }
      const selected = inputs(input)
      const plan: GenerationPlan = {
        generator: section.id,
        revision,
        target: selected,
        inputs: dependencies?.(input) ?? [],
      }
      return {
        kind: "docs-generation",
        plan,
        async generate(signal) {
          signal.throwIfAborted()
          const result = await generate(selected)
          signal.throwIfAborted()
          await validate?.(result, selected)
          return result
        },
      }
    },
  }
}
