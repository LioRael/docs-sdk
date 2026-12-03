import { createSignal } from "solid-js"
/**
 * The request a "Try it" panel sends, from its props and what the reader typed. Kept free of the DOM so it can be
 * tested on its own. The props come from `@docs-sdk-dev/openapi` (`requestPanel`); this file reads them by shape.
 */
export type PanelParameter = {
  name: string
  in: "path" | "query" | "header"
  required: boolean
  type: string
  description?: string
  value?: string
}
export type PanelCredential =
  | { scheme: string; kind: "bearer" }
  | { scheme: string; kind: "basic" }
  | { scheme: string; kind: "apiKey"; in: "header" | "query"; parameter: string }
export type PanelText = Record<
  | "tryIt"
  | "tryItNote"
  | "tryItCredentials"
  | "pathParameters"
  | "queryParameters"
  | "headerParameters"
  | "authentication"
  | "token"
  | "username"
  | "password"
  | "showSecret"
  | "bodyLabel"
  | "send"
  | "sending"
  | "response"
  | "responseHeaders"
  | "responseBody"
  | "requestFailed"
  | "invalidJson"
  | "emptyBody",
  string
>
export type PanelProps = {
  method: string
  server: string
  path: string
  parameters: PanelParameter[]
  credentials?: PanelCredential[]
  body?: { contentType: string; required: boolean; json: boolean; value: string }
  text: PanelText
}

/** Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`. */
export const parameterKey = (parameter: Pick<PanelParameter, "in" | "name">) =>
  `param:${parameter.in}:${parameter.name}`
export const credentialKey = (credential: Pick<PanelCredential, "scheme">, part = "") =>
  `credential:${credential.scheme}${part && ":" + part}`

export type BuiltRequest = {
  method: string
  url: string
  headers: [string, string][]
  body?: string
}

function base64(text: string) {
  let binary = ""
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
 * `field: "body"` so the panel can point at it.
 */
export function buildRequest(
  props: PanelProps,
  values: Readonly<Record<string, string>>,
): BuiltRequest {
  const value = (key: string) => values[key] ?? ""
  const path = props.path.replace(/\{([^}]+)\}/g, (match, name: string) => {
    const parameter = props.parameters.find((item) => item.in === "path" && item.name === name)
    return parameter ? encodeURIComponent(value(parameterKey(parameter))) : match
  })
  const query = new URLSearchParams()
  const headers: [string, string][] = []
  for (const parameter of props.parameters) {
    const entered = value(parameterKey(parameter))
    if (!entered || parameter.in === "path") continue
    if (parameter.in === "query") query.append(parameter.name, entered)
    else headers.push([parameter.name, entered])
  }
  for (const credential of props.credentials ?? []) {
    const entered = value(credentialKey(credential))
    if (credential.kind === "basic") {
      const password = value(credentialKey(credential, "password"))
      if (entered || password)
        headers.push(["Authorization", "Basic " + base64(entered + ":" + password)])
    } else if (!entered) continue
    else if (credential.kind === "bearer") headers.push(["Authorization", "Bearer " + entered])
    else if (credential.in === "header") headers.push([credential.parameter, entered])
    else query.append(credential.parameter, entered)
  }
  let body: string | undefined
  const method = props.method.toUpperCase()
  if (props.body && method !== "GET" && method !== "HEAD") {
    const text = value("body")
    if (text.trim()) {
      if (props.body.json) {
        try {
          JSON.parse(text)
        } catch {
          throw Object.assign(new Error(props.text.invalidJson), { field: "body" })
        }
      }
      body = text
      headers.push(["Content-Type", props.body.contentType])
    }
  }
  const search = query.toString()
  return {
    method,
    url: props.server + path + (search ? "?" + search : ""),
    headers,
    ...(body !== undefined && { body }),
  }
}

/** The starting value of every field: parameter examples and the body example. Credentials always start empty. */
export function initialValues(props: PanelProps): Record<string, string> {
  return Object.fromEntries([
    ...props.parameters.map((parameter) => [parameterKey(parameter), parameter.value ?? ""]),
    ...(props.body ? [["body", props.body.value]] : []),
  ])
}

/** A response body for reading: JSON indented when the response says it is JSON and parses, otherwise as received. */
export function formatBody(text: string, contentType: string | null) {
  if (contentType && /[/+]json\b/.test(contentType)) {
    try {
      return JSON.stringify(JSON.parse(text), null, 2)
    } catch {
      return text
    }
  }
  return text
}

export function createApiRequestBehavior(
  data: PanelProps,
  options: { signal: AbortSignal; fetch: typeof fetch; onInvalid?(): void },
) {
  const fetchRequest = options.fetch
  const text = data.text
  const shownBody = 100_000
  type Result = { status: string; headers: [string, string][]; body: string }
  const [values, setValues] = createSignal<Record<string, string>>(initialValues(data))
  const set = (key: string) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }))
  const value = (key: string) => values()[key] ?? ""
  const [pending, setPending] = createSignal(false)
  const [status, setStatus] = createSignal("")
  const [result, setResult] = createSignal<Result>()
  const [bodyError, setBodyError] = createSignal("")
  let controller: AbortController | undefined
  const dispose = () => controller?.abort()

  async function send() {
    if (options.signal.aborted) return
    let request: ReturnType<typeof buildRequest>
    try {
      request = buildRequest(data, values())
    } catch (error) {
      setBodyError((error as Error).message)
      setStatus((error as Error).message)
      options.onInvalid?.()
      return
    }
    controller?.abort()
    const own = (controller = new AbortController())
    const stop = () => own.abort()
    options.signal.addEventListener("abort", stop, { once: true })
    setPending(true)
    setResult(undefined)
    setStatus(text.sending)
    const started = performance.now()
    try {
      const response = await fetchRequest(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        signal: own.signal,
        credentials: "omit",
        cache: "no-store",
      })
      const received = await response.text()
      if (own.signal.aborted) return
      const line = `${response.status} ${response.statusText}`.trim()
      const formatted = formatBody(received, response.headers.get("content-type"))
      setResult({
        status: line,
        headers: [...response.headers],
        body: formatted.length > shownBody ? formatted.slice(0, shownBody) + "\n…" : formatted,
      })
      setStatus(`${line} · ${Math.round(performance.now() - started)} ms`)
    } catch {
      if (!own.signal.aborted) setStatus(text.requestFailed)
    } finally {
      options.signal.removeEventListener("abort", stop)
      if (controller === own) setPending(false)
    }
  }

  return { set, value, pending, status, result, bodyError, setBodyError, send, dispose }
}
