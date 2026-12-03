/**
 * The props of the web-only request panel ("Try it") on an API reference page, written from the operation's facts.
 * The Web host mounts the panel by its widget name and sends requests from the reader's browser. Nothing here is entity
 * data: the panel's props live only in the web projection.
 */
export const requestPanelWidget = "api-request"

/** A parameter the reader can fill in. Cookie parameters are left out: a browser `fetch` cannot set them. */
export type RequestPanelParameter = {
  name: string
  in: "path" | "query" | "header"
  required: boolean
  type: string
  description?: string
  value?: string
}
/** A credential the reader can enter: a bearer token, Basic user and password, or an API key in a header or the query. */
export type RequestPanelCredential =
  | { scheme: string; kind: "bearer" }
  | { scheme: string; kind: "basic" }
  | { scheme: string; kind: "apiKey"; in: "header" | "query"; parameter: string }
/** The text the panel shows, from the collection's API text. `{server}` is filled in with the server URL. */
export type RequestPanelText = {
  tryIt: string
  tryItNote: string
  tryItCredentials: string
  pathParameters: string
  queryParameters: string
  headerParameters: string
  authentication: string
  token: string
  username: string
  password: string
  showSecret: string
  bodyLabel: string
  send: string
  sending: string
  response: string
  responseHeaders: string
  responseBody: string
  requestFailed: string
  invalidJson: string
  emptyBody: string
}
export type RequestPanel = {
  method: string
  /** The absolute server URL, without a trailing slash. */
  server: string
  path: string
  parameters: RequestPanelParameter[]
  credentials?: RequestPanelCredential[]
  /** The body to start from: JSON text for a JSON media type, otherwise the text the example gives. */
  body?: { contentType: string; required: boolean; json: boolean; value: string }
  text: RequestPanelText
}

interface PanelOperation {
  method: string
  path: string
  server?: string
  parameters: readonly {
    name: string
    in: string
    required: boolean
    type: string
    description: string
    examples?: { value: unknown }[]
  }[]
  security?: readonly (readonly {
    name: string
    type: string
    label: string
    in?: string
    parameter?: string
  }[])[]
  requestBody?: { contentType: string; required: boolean }
}

const scalar = (value: unknown) =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"
const isJson = (contentType: string) => /[/+]json\b/.test(contentType)
/** Media types the panel can send as text typed by the reader. Multipart and binary bodies are not sent. */
const isText = (contentType: string) =>
  isJson(contentType) ||
  /^text\//.test(contentType) ||
  /[/+]xml\b/.test(contentType) ||
  contentType === "application/x-www-form-urlencoded"

/** Whether the panel can call the operation: it needs an absolute http(s) server with every variable resolved. */
export function canTryOperation(operation: { server?: string }) {
  return (
    !!operation.server &&
    /^https?:\/\/[^/{}\s]+/.test(operation.server) &&
    !/[{}]/.test(operation.server)
  )
}

function bodyText(contentType: string, example: unknown) {
  if (example === undefined) return ""
  if (isJson(contentType)) return JSON.stringify(example, null, 2)
  if (typeof example === "string") return example
  if (
    contentType === "application/x-www-form-urlencoded" &&
    example &&
    typeof example === "object" &&
    !Array.isArray(example)
  )
    return new URLSearchParams(
      Object.entries(example)
        .filter(([, value]) => scalar(value))
        .map(([key, value]) => [key, String(value)]),
    ).toString()
  return ""
}

/** The panel's props, or undefined when the operation has no server the browser can call. */
export function requestPanel(
  operation: PanelOperation,
  body: { contentType: string; example?: unknown } | undefined,
  text: RequestPanelText,
): RequestPanel | undefined {
  if (!canTryOperation(operation)) return undefined
  const parameters = operation.parameters.flatMap((parameter): RequestPanelParameter[] => {
    if (parameter.in !== "path" && parameter.in !== "query" && parameter.in !== "header") return []
    const value = parameter.examples?.[0]?.value
    return [
      {
        name: parameter.name,
        in: parameter.in,
        required: parameter.in === "path" || parameter.required,
        type: parameter.type,
        ...(parameter.description && { description: parameter.description }),
        ...(scalar(value) && { value: String(value) }),
      },
    ]
  })
  // The first alternative that needs credentials, as in the code samples. Credentials the browser cannot send are left out.
  const schemes = operation.security?.find((alternative) => alternative.length) ?? []
  const credentials = schemes.flatMap((scheme): RequestPanelCredential[] => {
    if (scheme.type === "http" && /basic/i.test(scheme.label))
      return [{ scheme: scheme.name, kind: "basic" }]
    if (scheme.type === "http" || scheme.type === "oauth2" || scheme.type === "openIdConnect")
      return [{ scheme: scheme.name, kind: "bearer" }]
    if (
      scheme.type === "apiKey" &&
      (scheme.in === "header" || scheme.in === "query") &&
      scheme.parameter
    )
      return [{ scheme: scheme.name, kind: "apiKey", in: scheme.in, parameter: scheme.parameter }]
    return []
  })
  const request = operation.requestBody
  const sendable = request && body && isText(request.contentType)
  return {
    method: operation.method.toUpperCase(),
    server: operation.server!.replace(/\/+$/, ""),
    path: operation.path,
    parameters,
    ...(credentials.length && { credentials }),
    ...(sendable && {
      body: {
        contentType: request.contentType,
        required: request.required,
        json: isJson(request.contentType),
        value: bodyText(request.contentType, body.example),
      },
    }),
    text,
  }
}
