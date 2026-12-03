/**
 * Request samples for an API reference page, written from the operation's facts: its server, path, required query and
 * header parameters, authentication and request body example. Nothing here reads the network or runs code.
 */
export type CodeSampleLanguage = "curl" | "javascript" | "python"
export const codeSampleLanguages: readonly CodeSampleLanguage[] = ["curl", "javascript", "python"]

/** A sample the spec declares with `x-codeSamples`, kept as written. */
export interface DeclaredCodeSample {
  lang: string
  label?: string
  source: string
}

interface SampleParameter {
  name: string
  in: string
  required: boolean
  examples?: { value: unknown }[]
}
interface SampleScheme {
  type: string
  label: string
  in?: string
  parameter?: string
}
export interface SampleOperation {
  method: string
  path: string
  server?: string
  parameters: readonly SampleParameter[]
  security?: readonly (readonly SampleScheme[])[]
}
export interface SampleBody {
  contentType: string
  example?: unknown
}

const scalar = (value: unknown) =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"
const example = (parameter: SampleParameter) => {
  const value = parameter.examples?.[0]?.value
  return scalar(value) ? String(value) : undefined
}

/** The request a sample makes: absolute URL, headers in a stable order and the JSON body, if any. */
function request(operation: SampleOperation, body?: SampleBody) {
  const path = operation.path.replace(/\{([^}]+)\}/g, (match, name: string) => {
    const parameter = operation.parameters.find((item) => item.in === "path" && item.name === name)
    const value = parameter && example(parameter)
    return value === undefined ? match : encodeURIComponent(value)
  })
  const query = operation.parameters
    .filter((parameter) => parameter.in === "query" && parameter.required)
    .map((parameter) => {
      const value = example(parameter)
      return `${encodeURIComponent(parameter.name)}=${value === undefined ? `<${parameter.name}>` : encodeURIComponent(value)}`
    })
  const headers: [string, string][] = []
  // The first alternative that needs credentials; one that needs none means the call works without them.
  const schemes = operation.security?.find((alternative) => alternative.length) ?? []
  for (const scheme of schemes) {
    if (scheme.type === "http" && /basic/i.test(scheme.label))
      headers.push(["Authorization", "Basic <credentials>"])
    else if (scheme.type === "http" || scheme.type === "oauth2" || scheme.type === "openIdConnect")
      headers.push(["Authorization", "Bearer <token>"])
    else if (scheme.type === "apiKey" && scheme.in === "header" && scheme.parameter)
      headers.push([scheme.parameter, "<api-key>"])
    else if (scheme.type === "apiKey" && scheme.in === "query" && scheme.parameter)
      query.push(`${encodeURIComponent(scheme.parameter)}=<api-key>`)
  }
  for (const parameter of operation.parameters)
    if (parameter.in === "header" && parameter.required)
      headers.push([parameter.name, example(parameter) ?? `<${parameter.name}>`])
  const json =
    body && /[/+]json\b/.test(body.contentType) && body.example !== undefined
      ? body.example
      : undefined
  if (json !== undefined) headers.push(["Content-Type", body!.contentType])
  const url =
    operation.server!.replace(/\/$/, "") + path + (query.length ? "?" + query.join("&") : "")
  return { method: operation.method.toUpperCase(), url, headers, json }
}

const quoted = (text: string) => JSON.stringify(text)
const shellQuoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

function curl({ method, url, headers, json }: ReturnType<typeof request>) {
  const lines = [
    `curl${method === "GET" ? "" : ` -X ${method}`} ${quoted(url)}`,
    ...headers.map(([name, value]) => `  -H ${quoted(`${name}: ${value}`)}`),
    ...(json === undefined ? [] : [`  -d ${shellQuoted(JSON.stringify(json, null, 2))}`]),
  ]
  return lines.join(" \\\n")
}

function javascript({ method, url, headers, json }: ReturnType<typeof request>) {
  const options = [
    ...(method === "GET" ? [] : [`  method: ${quoted(method)},`]),
    ...(headers.length
      ? [
          `  headers: {\n${headers.map(([name, value]) => `    ${quoted(name)}: ${quoted(value)},`).join("\n")}\n  },`,
        ]
      : []),
    ...(json === undefined
      ? []
      : [`  body: JSON.stringify(${JSON.stringify(json, null, 2).replaceAll("\n", "\n  ")}),`]),
  ]
  return [
    `const response = await fetch(${quoted(url)}${options.length ? `, {\n${options.join("\n")}\n}` : ""})`,
    "const data = await response.json()",
  ].join("\n")
}

/** A JSON value as a Python literal, indented like JSON.stringify(value, null, 4). */
function python(value: unknown, depth = 1): string {
  const pad = "    ".repeat(depth),
    close = "    ".repeat(depth - 1)
  if (value === null) return "None"
  if (value === true) return "True"
  if (value === false) return "False"
  if (Array.isArray(value))
    return value.length
      ? `[\n${value.map((item) => pad + python(item, depth + 1)).join(",\n")},\n${close}]`
      : "[]"
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    return entries.length
      ? `{\n${entries.map(([key, item]) => `${pad}${quoted(key)}: ${python(item, depth + 1)}`).join(",\n")},\n${close}}`
      : "{}"
  }
  return JSON.stringify(value)
}

function requests({ method, url, headers, json }: ReturnType<typeof request>) {
  const name = method.toLowerCase()
  const known = ["get", "post", "put", "patch", "delete", "head", "options"].includes(name)
  const args = [
    ...(known ? [] : [`    ${quoted(method)},`]),
    `    ${quoted(url)},`,
    ...(headers.length ? [`    headers=${python(Object.fromEntries(headers), 2)},`] : []),
    ...(json === undefined ? [] : [`    json=${python(json, 2)},`]),
  ]
  return [
    "import requests",
    "",
    `response = requests.${known ? name : "request"}(\n${args.join("\n")}\n)`,
    "data = response.json()",
  ].join("\n")
}

const writers: Record<
  CodeSampleLanguage,
  { label: string; language: string; write(made: ReturnType<typeof request>): string }
> = {
  curl: { label: "cURL", language: "bash", write: curl },
  javascript: { label: "JavaScript", language: "js", write: javascript },
  python: { label: "Python", language: "python", write: requests },
}

/** A fenced block longer than any backtick run inside it, titled for the web and kept literal in Markdown. */
function fenced(code: string, language: string, title: string) {
  const fence = "`".repeat(
    Math.max(3, ...[...code.matchAll(/`+/g)].map((match) => match[0].length + 1)),
  )
  return `${fence}${language} title=${JSON.stringify(title)}\n${code}\n${fence}`
}

/**
 * The page's sample blocks. Samples the spec declares win; otherwise one per requested language, when the operation
 * has an absolute server URL to call. An empty list means the page has no samples section.
 */
export function codeSampleBlocks(
  operation: SampleOperation & { codeSamples?: readonly DeclaredCodeSample[] },
  languages: readonly CodeSampleLanguage[],
  body?: SampleBody,
): string[] {
  if (operation.codeSamples?.length)
    return operation.codeSamples.map((sample) =>
      fenced(
        sample.source.replace(/\n$/, ""),
        sample.lang.toLowerCase(),
        sample.label ?? sample.lang,
      ),
    )
  if (!languages.length || !operation.server || !/^https?:\/\//.test(operation.server)) return []
  const made = request(operation, body)
  return languages.map((language) =>
    fenced(writers[language].write(made), writers[language].language, writers[language].label),
  )
}
