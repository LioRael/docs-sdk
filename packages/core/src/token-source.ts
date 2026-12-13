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

interface Group {
  source: string
  type?: string
  base?: string
  members: Set<string>
}

function pointer(ref: unknown, path: string, source: string) {
  const invalid = () =>
    new DocsError("DOCS_TOKEN_SOURCE", path + ": Expected a local JSON Pointer.", { source })
  if (typeof ref !== "string" || !ref.startsWith("#/")) throw invalid()
  let fragment
  try {
    fragment = decodeURIComponent(ref.slice(2))
  } catch {
    throw invalid()
  }
  if (/~(?![01])/.test(fragment)) throw invalid()
  return fragment.split("/").map((name) => name.replaceAll("~1", "/").replaceAll("~0", "~"))
}

function addTokens(
  text: string,
  source: string,
  tokens: Map<string, Token>,
  groups: Map<string, Group>,
) {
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
    const type = optionalText(value.$type, path, "$type")
    const ref = Object.hasOwn(value, "$ref") ? pointer(value.$ref, path, source) : undefined
    const direct = Object.hasOwn(value, "$value")
    if ((direct && ref) || ((direct || ref) && Object.hasOwn(value, "$extends")))
      fail(path, "Use only one of $value, $ref and $extends.")
    if (direct || ref?.includes("$value")) {
      if (groups.has(path)) fail(path, "A token cannot replace a group.")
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
        authored: direct ? value.$value : { $ref: value.$ref },
      })
      return
    }
    if (segments.at(-1) === "$root") fail(path, "$root must contain a token value.")
    if (tokens.has(path)) fail(path, "A group cannot replace a token.")
    const base = ref?.join(".") ?? alias(value.$extends)
    if (value.$extends !== undefined && !base) fail(path, "Expected a group reference in $extends.")
    if (ref?.some((part) => !part || part.includes("."))) fail(path, "Invalid group pointer.")
    const previous = groups.get(path)
    if (previous && ((base && previous.base) || (type && previous.type && previous.type !== type)))
      fail(path, "Conflicting group declarations in " + previous.source + " and " + source + ".")
    const members = previous?.members ?? new Set<string>()
    groups.set(path, {
      source: previous?.base ? previous.source : source,
      base: base ?? previous?.base,
      // A file-level default must not affect independent files in the same set.
      type: path ? (type ?? previous?.type) : undefined,
      members,
    })
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith("$") && key !== "$root") continue
      if (!key.trim() || /[{}.\r\n]/.test(key))
        fail(path, `Invalid token or group name ${JSON.stringify(key)}.`)
      members.add(key)
      walk(child, [...segments, key], type ?? inheritedType)
    }
  }
  const before = tokens.size + groups.size
  walk(input, [])
  if (tokens.size + groups.size === before) fail("", "No token definitions were found.")
}

// Resolve inherited members as ordinary aliases so provenance and impact can follow them.
function extendGroups(groups: Map<string, Group>, tokens: Map<string, Token>) {
  const pending = new Set<string>()
  const complete = new Set<string>()
  function expand(path: string, group: Group) {
    if (complete.has(path)) return
    const fail = (message: string): never => {
      throw new DocsError("DOCS_TOKEN_SOURCE", path + ": " + message, { source: group.source })
    }
    if (pending.has(path)) fail("Circular group extension.")
    pending.add(path)
    if (group.base) {
      const base = groups.get(group.base)
      if (!base) return fail("Unknown group {" + group.base + "}.")
      expand(group.base, base)
      group.type ??= base.type
      for (const name of base.members) {
        const origin = group.base + "." + name
        const next = path + "." + name
        if (tokens.has(next)) continue
        const member = tokens.get(origin)
        if (member) {
          if (!groups.has(next))
            tokens.set(next, {
              source: group.source,
              group: path,
              path: next,
              authored: "{" + origin + "}",
              description: member.description,
            })
        } else {
          const child = groups.get(next) ?? { source: group.source, members: new Set<string>() }
          child.base ??= origin
          groups.set(next, child)
        }
        group.members.add(name)
      }
    }
    for (const name of group.members) {
      const key = path ? path + "." + name : name
      const child = groups.get(key)
      if (child) expand(key, child)
    }
    pending.delete(path)
    complete.add(path)
  }
  for (const [path, group] of groups) expand(path, group)
}

export function readTokenFiles(files: readonly { text: string; source: string }[]) {
  const tokens = new Map<string, Token>()
  const groups = new Map<string, Group>()
  for (const file of files) addTokens(file.text, file.source, tokens, groups)
  extendGroups(groups, tokens)
  if (!tokens.size)
    throw new DocsError("DOCS_TOKEN_SOURCE", "No tokens with $value were found.", {
      source: files[0]?.source,
    })
  function inheritedType(group: string): string | undefined {
    const type = groups.get(group)?.type
    return type || !group
      ? type
      : inheritedType(group.slice(0, Math.max(0, group.lastIndexOf("."))))
  }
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

    const references = new Set<string>()
    const reference = (value: unknown) => {
      const name = alias(value)
      if (name !== undefined) return { name, keys: [] }
      if (!object(value) || !Object.hasOwn(value, "$ref")) return
      if (Object.keys(value).length !== 1) fail(path, "A reference value must contain only $ref.")
      const parts = pointer(value.$ref, path, token.source)
      const marker = parts.indexOf("$value")
      if (marker < 1 || parts.slice(0, marker).some((p) => !p || p.includes(".")))
        fail(path, "Token pointer must target $value.")
      return { name: parts.slice(0, marker).join("."), keys: parts.slice(marker + 1) }
    }
    const whole = reference(token.authored)
    const target = whole && !whole.keys.length ? whole.name : undefined
    const referenced = target === undefined ? undefined : resolveToken(target, path).data
    if (target) references.add(target)
    const type = token.type ?? referenced?.type ?? inheritedType(token.group) ?? token.inheritedType
    if (!type) fail(path, "Set $type on the token or its group.")
    if (referenced && referenced.type !== type)
      fail(path, `Alias {${target}} has type ${referenced.type}, expected ${type}.`)

    function resolveValue(value: unknown): unknown {
      const ref = reference(value)
      if (ref) {
        references.add(ref.name)
        let result = resolveToken(ref.name, path).data.resolved
        for (const key of ref.keys) {
          if (Array.isArray(result) && /^(0|[1-9][0-9]*)$/.test(key) && Object.hasOwn(result, key))
            result = result[Number(key)]
          else if (object(result) && Object.hasOwn(result, key)) result = result[key]
          else fail(path, "Unknown JSON Pointer member " + key + ".")
        }
        return result
      }
      if (Array.isArray(value)) return value.map(resolveValue)
      if (!object(value)) return value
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
    implementationRevision: JSON.stringify([2, scope, source]),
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
