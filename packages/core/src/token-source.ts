import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import { defineCollection, defineTemplate } from "./authoring.js"
import { DocsError } from "./model.js"
import { inlineCode } from "./template.js"
import type { SourceInstance } from "./source.js"

interface Token {
  source: string
  path: string
  group: string
  type?: string
  inheritedType?: string
  description?: string
  authored: unknown
}

export interface TokenFact {
  path: string
  group: string
  type: string
  description?: string
  authored: unknown
  resolved: unknown
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function tokenFact(value: unknown): value is TokenFact {
  return (
    object(value) &&
    typeof value.path === "string" &&
    typeof value.group === "string" &&
    typeof value.type === "string" &&
    (value.description === undefined || typeof value.description === "string") &&
    Object.hasOwn(value, "authored") &&
    Object.hasOwn(value, "resolved")
  )
}

function alias(value: unknown) {
  return typeof value === "string" ? /^\{([^{}]+)\}$/.exec(value)?.[1] : undefined
}

function readTokens(text: string, source: string) {
  return readTokenFiles([{ text, source }])
}

function addTokens(text: string, source: string, tokens: Map<string, Token>) {
  function fail(path: string, message: string): never {
    throw new DocsError("DOCS_TOKEN_SOURCE", path ? `${path}: ${message}` : message, { source })
  }

  function optionalText(value: unknown, path: string, property: string) {
    if (value === undefined) return
    if (typeof value !== "string" || !value.trim())
      fail(path, `${property} must be a nonempty string.`)
    return value
  }

  let input: unknown
  try {
    input = JSON.parse(text.replace(/^\uFEFF/, ""))
  } catch {
    fail("", "Invalid design token JSON.")
  }

  function walk(value: unknown, segments: readonly string[], inheritedType?: string) {
    const path = segments.join(".")
    if (!object(value)) fail(path, "Expected a token or group object.")
    if (Object.hasOwn(value, "$extends") || Object.hasOwn(value, "$ref"))
      fail(path, "Group extensions and JSON Pointer references are unsupported.")
    const type = optionalText(value.$type, path, "$type")
    if (Object.hasOwn(value, "$value")) {
      if (!path || Object.keys(value).some((key) => !key.startsWith("$")))
        fail(path, "A token needs a name and cannot contain children.")
      const previous = tokens.get(path)
      if (previous) fail(path, "Duplicate token also defined in " + previous.source + ".")
      tokens.set(path, {
        source,
        path,
        group: segments.slice(0, -1).join("."),
        type,
        inheritedType,
        description: optionalText(value.$description, path, "$description"),
        authored: value.$value,
      })
      return
    }
    if (segments.at(-1) === "$root") fail(path, "$root must contain a token value.")
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith("$") && key !== "$root") continue
      if (!key.trim() || /[{}.\r\n]/.test(key))
        fail(path, `Invalid token or group name ${JSON.stringify(key)}.`)
      walk(child, [...segments, key], type ?? inheritedType)
    }
  }
  const before = tokens.size
  walk(input, [])
  if (tokens.size === before) fail("", "No tokens with $value were found.")
}

export function readTokenFiles(files: readonly { text: string; source: string }[]) {
  const tokens = new Map<string, Token>()
  for (const file of files) addTokens(file.text, file.source, tokens)
  function fail(path: string, message: string): never {
    throw new DocsError("DOCS_TOKEN_SOURCE", path + ": " + message, {
      source: tokens.get(path)?.source,
    })
  }

  const resolved = new Map<string, { data: TokenFact; references: Set<string> }>()
  const pending = new Set<string>()
  function resolveToken(path: string, owner: string): { data: TokenFact; references: Set<string> } {
    const cached = resolved.get(path)
    if (cached) return cached
    const token = tokens.get(path)
    if (!token) fail(owner, `Unknown token alias {${path}}.`)
    if (pending.has(path)) fail(owner, `Circular token alias: ${[...pending, path].join(" → ")}.`)
    pending.add(path)

    const target = alias(token.authored)
    const referenced = target === undefined ? undefined : resolveToken(target, path).data
    const type = token.type ?? referenced?.type ?? token.inheritedType
    if (!type) fail(path, "Set $type on the token or its group.")
    if (referenced && referenced.type !== type)
      fail(path, `Alias {${target}} has type ${referenced.type}, expected ${type}.`)

    const references = new Set<string>(target === undefined ? [] : [target])
    function resolveValue(value: unknown): unknown {
      const reference = alias(value)
      if (reference !== undefined) {
        references.add(reference)
        return resolveToken(reference, path).data.resolved
      }
      if (Array.isArray(value)) return value.map(resolveValue)
      if (!object(value)) return value
      if (Object.hasOwn(value, "$ref")) fail(path, "JSON Pointer references are unsupported.")
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, resolveValue(item)]),
      )
    }

    const result = {
      data: {
        path,
        group: token.group,
        type,
        description: token.description,
        authored: token.authored,
        resolved: referenced ? referenced.resolved : resolveValue(token.authored),
      },
      references,
    }
    pending.delete(path)
    resolved.set(path, result)
    return result
  }
  return Array.from(tokens, ([path, token]) => ({
    source: token.source,
    ...resolveToken(path, path),
  }))
}

export function designTokenCatalog({
  scope,
  source,
  title,
}: {
  scope: string
  source: string
  title: string
}) {
  const prefix = `token:${scope}/`
  const id = (path: string) => prefix + encodeURIComponent(path)
  const publisher = defineSource<never>({
    sourceId: scope,
    implementationRevision: JSON.stringify([1, scope, source]),
    async load({ read }) {
      const file = await read(source)
      return {
        facts: readTokens(file.text, source).map(({ data, references }) => ({
          id: id(data.path),
          type: "token",
          data,
          provenance: [{ source, symbol: data.path, revision: file.revision, git: file.git }],
          relations: [...references].map((path) => ({ type: "requires", target: id(path) })),
        })),
      }
    },
  })

  const template = defineTemplate<readonly TokenFact[]>({
    id: scope,
    source,
    sections: [
      {
        id: "values",
        title: "Token values",
        build({ data }) {
          const groups = new Map<string, TokenFact[]>()
          for (const token of data) {
            const group = groups.get(token.group) ?? []
            group.push(token)
            groups.set(token.group, group)
          }
          const markdown = [...groups]
            .map(([group, tokens]) =>
              [
                group ? `### ${inlineCode(group)}` : "### Ungrouped tokens",
                "",
                ...tokens.map((token) => {
                  const authored = JSON.stringify(token.authored)
                  const resolved = JSON.stringify(token.resolved)
                  const reference = authored === resolved ? "" : ` from ${inlineCode(authored)}`
                  const description = token.description
                    ?.replace(/\s+/g, " ")
                    .replace(/[\\`*_\[\]<>&~]/g, "\\$&")
                  return `- ${inlineCode(token.path)} (${inlineCode(token.type)}) is ${inlineCode(resolved)}${reference}.${description ? " " + description : ""}`
                }),
              ].join("\n"),
            )
            .join("\n\n")
          return { source, derivedFrom: data.map((token) => id(token.path)), markdown }
        },
      },
    ],
  })

  function reference() {
    const from = defineSource<readonly TokenFact[]>({
      async load({ readSource }) {
        if (!readSource) throw Error("Token reference requires a project capture.")
        const { facts = [] } = await readSource(publisher)
        const data = facts.flatMap((fact) =>
          fact.id.startsWith(prefix) && tokenFact(fact.data) ? [fact.data] : [],
        )
        return { records: [{ id: "reference", title, source, data }] }
      },
    })
    return defineCollection<readonly TokenFact[]>({ id: scope, scope, template, from })
  }

  return { source: publisher, reference }
}

/** Extract design tokens, resolving aliases and retaining each reference as a typed relation. */
export function designTokens(options: { source: string }): SourceInstance<TokenFact> {
  return defineSource({
    sourceId: "design-tokens",
    load: async ({ scope, read }: SourceContext) => {
      const file = await read(options.source)
      const subject = (path: string) => "token:" + scope + "/" + encodeURIComponent(path)
      return {
        records: readTokens(file.text, options.source).map(({ data, references }) => {
          const provenance = [
            { source: options.source, revision: file.revision, symbol: data.path, git: file.git },
          ]
          const id = data.path
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
          return {
            id,
            title: data.path,
            data,
            source: options.source,
            provenance,
            entities: [
              {
                id: subject(data.path),
                type: "token",
                data,
                provenance,
                relations: [...references].map((path) => ({
                  type: "requires" as const,
                  target: subject(path),
                })),
              },
            ],
          }
        }),
      }
    },
  })
}
