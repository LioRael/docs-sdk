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
    ...props.parameters.map(
      (parameter) => [parameterKey(parameter), parameter.value ?? ""] as const,
    ),
    ...(props.body ? [["body", props.body.value] as const] : []),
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

export function requestPanelFields(data: PanelProps) {
  const { text } = data
  const locations = [
    ["path", text.pathParameters],
    ["query", text.queryParameters],
    ["header", text.headerParameters],
  ] as const
  return {
    note:
      text.tryItNote.replace("{server}", data.server) +
      (data.credentials ? " " + text.tryItCredentials : ""),
    groups: locations.flatMap(([location, label]) => {
      const fields = data.parameters
        .filter((parameter) => parameter.in === location)
        .map((parameter) => ({
          key: parameterKey(parameter),
          label: parameter.name,
          required: parameter.required,
          description: [parameter.type, parameter.description].filter(Boolean).join(" · "),
        }))
      return fields.length ? [{ location, label, fields }] : []
    }),
    credentials: data.credentials?.flatMap((credential) => {
      const key = credentialKey(credential)
      if (credential.kind === "basic")
        return [
          { key, label: text.username, secret: false },
          { key: credentialKey(credential, "password"), label: text.password, secret: true },
        ]
      const label = credential.kind === "bearer" ? text.token : credential.parameter
      return [{ key, label: label + " (" + credential.scheme + ")", secret: true }]
    }),
    bodyRows: data.body
      ? Math.min(16, Math.max(4, data.body.value.split("\n").length + 1))
      : undefined,
  }
}

export function parseRequestPanel(raw: string): PanelProps | undefined {
  try {
    const panel = JSON.parse(raw) as PanelProps | null
    if (
      panel &&
      typeof panel.method === "string" &&
      typeof panel.path === "string" &&
      typeof panel.server === "string" &&
      /^https?:\/\//i.test(panel.server) &&
      Array.isArray(panel.parameters) &&
      typeof panel.text?.tryIt === "string"
    )
      return panel
  } catch {
    return undefined
  }
}

export interface RequestResult {
  status: string
  headers: [string, string][]
  body: string
}

export interface RequestSnapshot {
  values: Readonly<Record<string, string>>
  pending: boolean
  status: string
  result?: RequestResult
  bodyError: string
}

export function createApiRequestBehavior(
  data: PanelProps,
  options: { signal?: AbortSignal; fetch: typeof fetch; onInvalid?(): void },
) {
  const serverSnapshot: RequestSnapshot = {
    values: initialValues(data),
    pending: false,
    status: "",
    bodyError: "",
  }
  let snapshot = serverSnapshot
  let controller: AbortController | undefined
  const listeners = new Set<() => void>()

  function update(next: Partial<RequestSnapshot>) {
    snapshot = { ...snapshot, ...next }
    for (const listener of listeners) listener()
  }

  function dispose() {
    controller?.abort()
    controller = undefined
    snapshot = serverSnapshot
  }

  async function send() {
    if (options.signal?.aborted) return
    controller?.abort()
    controller = undefined
    let request: BuiltRequest
    try {
      request = buildRequest(data, snapshot.values)
    } catch (error) {
      const message = (error as Error).message
      update({ bodyError: message, status: message, pending: false })
      options.onInvalid?.()
      return
    }
    const own = (controller = new AbortController())
    const stop = () => {
      own.abort()
      if (controller === own) {
        controller = undefined
        update({ pending: false })
      }
    }
    options.signal?.addEventListener("abort", stop, { once: true })
    update({ pending: true, result: undefined, bodyError: "", status: data.text.sending })
    const started = performance.now()
    try {
      const fetchRequest = options.fetch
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
      const body = formatBody(received, response.headers.get("content-type"))
      const result = {
        status: line,
        headers: [...response.headers],
        body: body.length > 100_000 ? body.slice(0, 100_000) + "\n…" : body,
      }
      update({ result, status: `${line} · ${Math.round(performance.now() - started)} ms` })
    } catch {
      if (!own.signal.aborted) update({ status: data.text.requestFailed })
    } finally {
      options.signal?.removeEventListener("abort", stop)
      if (controller === own) {
        controller = undefined
        update({ pending: false })
      }
    }
  }

  return {
    snapshot: () => snapshot,
    serverSnapshot: () => serverSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set: (key: string) => (value: string) => {
      if (snapshot.values[key] !== value)
        update({
          values: { ...snapshot.values, [key]: value },
          ...(key === "body" && { bodyError: "" }),
        })
    },
    value: (key: string) => snapshot.values[key] ?? "",
    pending: () => snapshot.pending,
    status: () => snapshot.status,
    result: () => snapshot.result,
    bodyError: () => snapshot.bodyError,
    setBodyError: (bodyError: string) => update({ bodyError }),
    send,
    dispose,
  }
}
