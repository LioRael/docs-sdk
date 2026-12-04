import type { Context } from "@docs-sdk-dev/reader"

export type DocumentationEventPhase = "client" | "server" | "build"

export interface DocumentationEventSubject {
  document: string
  section?: string
  revision: string
  context?: Context
}

export interface DocumentationEventData {
  "document.read": { subject: DocumentationEventSubject }
  "section.read": { subject: DocumentationEventSubject & { section: string } }
  "navigation.changed": { subject: DocumentationEventSubject }
  "product.switched": { subject: DocumentationEventSubject; from: string; product: string }
  "context.changed": { subject: DocumentationEventSubject; dimension: string }
  "search.query": Record<string, never>
  "search.miss": Record<string, never>
  "search.result-clicked": { subject?: DocumentationEventSubject }
  "example.activated": { subject?: DocumentationEventSubject; example: string }
  "example.run": { subject?: DocumentationEventSubject; example: string; snapshotRevision?: string }
  "example.failed": {
    subject?: DocumentationEventSubject
    example: string
    snapshotRevision?: string
  }
  "content.copied": { subject?: DocumentationEventSubject; format: "code" | "markdown" | "link" }
  "feedback.submitted": { subject?: DocumentationEventSubject }
  "agent.read": { subject: DocumentationEventSubject }
  "agent.retrieved": { revision: string }
  "agent.task-feedback": { outcome: "succeeded" | "failed" }
  "build.started": { snapshotRevision: string }
  "build.completed": { snapshotRevision: string; buildRevision: string }
  "build.failed": { snapshotRevision: string }
  "document.changed": {
    subject: DocumentationEventSubject
    change: "added" | "modified" | "removed"
  }
  "publication.started": { snapshotRevision: string }
  "publication.completed": { buildRevision: string; inventoryRevision: string }
  "publication.failed": { snapshotRevision: string }
}

const phases = {
  "document.read": ["client", "server"],
  "section.read": ["client", "server"],
  "navigation.changed": ["client"],
  "product.switched": ["client"],
  "context.changed": ["client"],
  "search.query": ["client", "server"],
  "search.miss": ["client", "server"],
  "search.result-clicked": ["client"],
  "example.activated": ["client"],
  "example.run": ["client", "server", "build"],
  "example.failed": ["client", "server", "build"],
  "content.copied": ["client"],
  "feedback.submitted": ["client", "server"],
  "agent.read": ["server"],
  "agent.retrieved": ["server"],
  "agent.task-feedback": ["server"],
  "build.started": ["build"],
  "build.completed": ["build"],
  "build.failed": ["build"],
  "document.changed": ["build"],
  "publication.started": ["build"],
  "publication.completed": ["build"],
  "publication.failed": ["build"],
} as const satisfies Record<keyof DocumentationEventData, readonly DocumentationEventPhase[]>

export type DocumentationEventName = keyof DocumentationEventData
export type DocumentationEvent<Name extends DocumentationEventName = DocumentationEventName> =
  Name extends DocumentationEventName
    ? Readonly<{
        name: Name
        version: 1
        phase: (typeof phases)[Name][number]
        data: Readonly<DocumentationEventData[Name]>
      }>
    : never

export type DocumentationEventSink<Name extends DocumentationEventName = DocumentationEventName> = (
  event: DocumentationEvent<Name>,
  signal: AbortSignal,
) => void | Promise<void>

export type DocumentationEventHandlers = {
  readonly [Name in DocumentationEventName]?: DocumentationEventSink<Name>
}

export function isDocumentationEventName(value: string): value is DocumentationEventName {
  return Object.hasOwn(phases, value)
}

/** Each host owns its subscriptions. Event data is limited to facts approved for that scope. */
export function createDocumentationEvents<Phase extends DocumentationEventPhase>(
  phase: Phase,
  options: { onError?(name: DocumentationEventName, error: unknown): void } = {},
) {
  type Name = {
    [N in DocumentationEventName]: Phase extends (typeof phases)[N][number] ? N : never
  }[DocumentationEventName]
  const listeners = new Set<{
    sink: DocumentationEventSink
    select?: (event: DocumentationEvent) => boolean
    scope: AbortController
  }>()
  const deduplicated = new WeakMap<object, Set<string>>()
  function subscribe(
    sink: DocumentationEventSink,
    filter?: (event: DocumentationEvent) => boolean,
  ) {
    const listener = { sink, select: filter, scope: new AbortController() }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      listener.scope.abort()
    }
  }
  return {
    subscribe,
    use(handlers: DocumentationEventHandlers) {
      const unsubscribes = Object.entries(handlers).map(([name, sink]) =>
        subscribe(sink as DocumentationEventSink, (event) => event.name === name),
      )
      return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
    },
    async emit<N extends Name>(
      name: N,
      data: DocumentationEventData[N],
      delivery: {
        visibility: "public" | "protected" | "host"
        signal?: AbortSignal
        once?: { scope: object; key: string }
      },
    ) {
      if (
        !listeners.size ||
        delivery.signal?.aborted ||
        delivery.visibility === "protected" ||
        (delivery.visibility === "host" && phase !== "build") ||
        !(phases[name] as readonly DocumentationEventPhase[] | undefined)?.includes(phase)
      )
        return
      if (delivery.once) {
        const { scope, key } = delivery.once
        const signature = name + "\0" + key
        const previous = deduplicated.get(scope) ?? new Set<string>()
        if (previous.has(signature)) return
        previous.add(signature)
        deduplicated.set(scope, previous)
      }
      const event = { name, version: 1, phase, data } as DocumentationEvent
      await Promise.all(
        [...listeners].map(async (listener) => {
          const signal = delivery.signal
            ? AbortSignal.any([delivery.signal, listener.scope.signal])
            : listener.scope.signal
          // Give the host a chance to cancel before invoking observers.
          await Promise.resolve()
          if (signal.aborted) return
          try {
            const payload = structuredClone(event)
            if (!listener.select || listener.select(payload)) await listener.sink(payload, signal)
          } catch (error) {
            try {
              options.onError?.(name, error)
            } catch {
              // Diagnostics cannot interfere with other listeners or the host.
            }
          }
        }),
      )
    },
  }
}

export interface DocumentationClientEvents {
  channel: Pick<ReturnType<typeof createDocumentationEvents<"client">>, "emit">
  visibility: "public" | "protected"
  signal?: AbortSignal
  subject?(): DocumentationEventSubject | undefined
}

export interface DocumentationServerEvents {
  channel: Pick<ReturnType<typeof createDocumentationEvents<"server">>, "emit">
  visibility: "public" | "protected"
  signal?: AbortSignal
}
