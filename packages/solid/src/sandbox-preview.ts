import { isJsonValue, type JsonValue } from "@docs-sdk-dev/reader/content-schema"
import type { ContextController } from "@docs-sdk-dev/core/context"

const protocol = "docs-sdk-context/1"
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
function wireValue(value: unknown): value is JsonValue {
  try {
    const encoded = JSON.stringify(value)
    return typeof encoded === "string" && encoded.length <= 65536 && isJsonValue(value)
  } catch {
    return false
  }
}
function origin(value: string) {
  const url = new URL(value)
  if (
    url.origin !== value ||
    url.origin === location.origin ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
  )
    throw new Error("Expected an explicit, separate HTTPS origin or a loopback test origin.")
  return url.origin
}

/** For an external frame whose server sets its own CSP. Only the declared context fields cross this boundary. */
export function mountSandboxPreview(
  host: HTMLElement,
  options: {
    src: string
    origin: string
    title: string
    context: ContextController
    read: readonly string[]
    write?: readonly string[]
    signal: AbortSignal
  },
) {
  const target = origin(options.origin)
  const src = new URL(options.src)
  if (src.origin !== target || src.username || src.password || !options.title.trim())
    throw new Error("Expected a labelled frame on its declared origin.")
  const read = new Set(options.read)
  const write = new Set(options.write ?? [])
  for (const key of write)
    if (!read.has(key)) throw new Error("A writable field must also be readable.")
  const iframe = host.ownerDocument.createElement("iframe")
  iframe.title = options.title
  iframe.sandbox.add("allow-scripts", "allow-same-origin")
  iframe.referrerPolicy = "no-referrer"
  iframe.src = src.href
  let channel = ""
  let ready = false
  const lifecycle = new AbortController()
  const send = (data: object) =>
    iframe.contentWindow?.postMessage({ protocol, channel, ...data }, target)
  const cleanup: (() => void)[] = []
  function dispose() {
    lifecycle.abort()
    options.signal.removeEventListener("abort", dispose)
    for (const stop of cleanup.splice(0)) stop()
    iframe.remove()
  }
  if (options.signal.aborted) return { iframe, dispose }
  try {
    for (const key of read)
      cleanup.push(
        options.context.subscribe(key, (value) => {
          if (ready) send({ type: "change", key, value })
        }),
      )
    window.addEventListener(
      "message",
      (event) => {
        const data: unknown = event.data
        if (
          event.source !== iframe.contentWindow ||
          event.origin !== target ||
          !object(data) ||
          data.protocol !== protocol
        )
          return
        if (data.type === "hello") {
          if (channel) send({ type: "connect" })
          return
        }
        if (!channel || data.channel !== channel) return
        if (data.type === "ready") {
          const values = Object.fromEntries([...read].map((key) => [key, options.context.get(key)]))
          ready = true
          send({ type: "snapshot", values })
        } else if (ready && data.type === "set" && typeof data.request === "string") {
          let ok = false
          if (typeof data.key === "string" && write.has(data.key) && wireValue(data.value)) {
            try {
              options.context.set(data.key, data.value)
              ok = true
            } catch {
              /* A grant never bypasses the controller's validation. */
            }
          }
          send({ type: "ack", request: data.request, ok })
        }
      },
      { signal: lifecycle.signal },
    )
    iframe.addEventListener(
      "load",
      () => {
        ready = false
        channel = crypto.randomUUID()
        send({ type: "connect" })
      },
      { signal: lifecycle.signal },
    )
    options.signal.addEventListener("abort", dispose, { once: true })
    host.append(iframe)
  } catch (error) {
    dispose()
    throw error
  }
  return { iframe, dispose }
}

export interface SandboxConnection {
  get(key: string): JsonValue | undefined
  set(key: string, value: JsonValue): Promise<boolean>
  subscribe(key: string, listener: (value: JsonValue) => void): () => void
}

/** Inside the sandbox, connect only to the configured embedding origin. Abort releases requests and listeners. */
export function connectSandboxPreview(
  hostOrigin: string,
  signal: AbortSignal,
): Promise<SandboxConnection> {
  const target = origin(hostOrigin)
  if (window.parent === window || signal.aborted)
    return Promise.reject(new Error("An active embedding frame is required."))
  return new Promise((resolve, reject) => {
    let channel = ""
    let connected = false
    const values = new Map<string, JsonValue>()
    const listeners = new Map<string, Set<(value: JsonValue) => void>>()
    const pending = new Map<string, (ok: boolean) => void>()
    const send = (data: object) => parent.postMessage({ protocol, channel, ...data }, target)
    const connection: SandboxConnection = {
      get: (key) => values.get(key),
      set(key, value) {
        if (!connected || !values.has(key)) return Promise.resolve(false)
        const request = crypto.randomUUID()
        return new Promise((done) => {
          pending.set(request, done)
          send({ type: "set", key, value, request })
        })
      },
      subscribe(key, listener) {
        let set = listeners.get(key)
        if (!set) listeners.set(key, (set = new Set()))
        set.add(listener)
        return () => {
          set.delete(listener)
          if (!set.size) listeners.delete(key)
        }
      },
    }
    window.addEventListener(
      "message",
      (event) => {
        const data: unknown = event.data
        if (
          event.origin !== target ||
          event.source !== parent ||
          !object(data) ||
          data.protocol !== protocol ||
          typeof data.channel !== "string"
        )
          return
        if (data.type === "connect") {
          channel = data.channel
          connected = false
          send({ type: "ready" })
          return
        }
        if (!channel || channel !== data.channel) return
        if (
          data.type === "snapshot" &&
          object(data.values) &&
          Object.values(data.values).every(wireValue)
        ) {
          values.clear()
          for (const [key, value] of Object.entries(data.values))
            values.set(key, value as JsonValue)
          connected = true
          resolve(connection)
        } else if (
          connected &&
          data.type === "change" &&
          typeof data.key === "string" &&
          values.has(data.key) &&
          wireValue(data.value)
        ) {
          values.set(data.key, data.value)
          for (const notify of listeners.get(data.key) ?? []) notify(data.value)
        } else if (connected && data.type === "ack" && typeof data.request === "string") {
          pending.get(data.request)?.(data.ok === true)
          pending.delete(data.request)
        }
      },
      { signal },
    )
    send({ type: "hello" })
    signal.addEventListener(
      "abort",
      () => {
        connected = false
        listeners.clear()
        values.clear()
        for (const done of pending.values()) done(false)
        pending.clear()
        reject(new Error("Sandbox connection closed."))
      },
      { once: true },
    )
  })
}
