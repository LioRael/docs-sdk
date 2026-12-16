import { DocsError, type Identity } from "@docs-sdk-dev/reader"

export type AccessRule<Name extends string = string> =
  Name | { all?: readonly Name[]; any?: readonly Name[] }
export type AccessRules = readonly AccessRule[]

type Context = Readonly<Record<string, string>>

export type AccessResource =
  | { kind: "site" | "publication" }
  | { kind: "collection"; id: string; scope: string }
  | { kind: "document" | "edition"; identity: Identity; route: string; context?: Context }
  | { kind: "section"; identity: Identity; route: string; section: string; context?: Context }
  | {
      kind: "block"
      identity: Identity
      route: string
      section: string
      block?: string
      context?: Context
    }
  | { kind: "fact"; id: string; context: Readonly<Record<string, string>> }
  | { kind: "asset"; path: string }

type Awaitable<T> = T | Promise<T>
type Policy<Context> = (
  context: Readonly<Context>,
  resource: Readonly<AccessResource>,
) => Awaitable<boolean>
export interface AccessAccount {
  name?: string
}

export interface AccessDefinition<Name extends string = string> {
  readonly names: readonly Name[]
  rule(rule: AccessRule<Name>): AccessRule<Name>
  session(request: Request): {
    evaluate(policy: Name, resource: AccessResource): Promise<boolean>
    account?(): Promise<AccessAccount | undefined>
  }
  readonly handle?: (request: Request) => Awaitable<Response | undefined>
}

const validName = (name: unknown): name is string =>
  typeof name === "string" && /^[A-Za-z][A-Za-z0-9_.:-]*$/.test(name)

function invalid(message: string, source?: string): never {
  throw new DocsError("DOCS_ACCESS_INVALID", message, {
    ...(source && { source }),
    field: "access",
  })
}

/** Define server policies alongside the host's session resolver. Context is inferred from the resolver. */
export function defineAccess<Context, const Name extends string>(definition: {
  context(request: Request): Awaitable<Context>
  policies: { [Key in Name]: Policy<NoInfer<Context>> }
  account?(context: Readonly<NoInfer<Context>>): Awaitable<AccessAccount | undefined>
  handle?: AccessDefinition["handle"]
}): AccessDefinition<Name> {
  if (
    !definition ||
    typeof definition.context !== "function" ||
    !definition.policies ||
    typeof definition.policies !== "object" ||
    Array.isArray(definition.policies) ||
    (definition.handle !== undefined && typeof definition.handle !== "function") ||
    (definition.account !== undefined && typeof definition.account !== "function")
  )
    invalid("defineAccess requires a context resolver and named policy functions.")
  const policies = Object.assign(
    Object.create(null) as Record<Name, Policy<Context>>,
    definition.policies,
  )
  const names = Object.keys(policies) as Name[]
  if (names.some((name) => !validName(name) || typeof policies[name] !== "function"))
    invalid("Access policy names and values must be valid names and functions.")
  const { context, handle, account } = definition
  const access: AccessDefinition<Name> = {
    names: Object.freeze(names),
    rule(rule) {
      validateAccessRules(accessRules(rule), access)
      return rule
    },
    session(request) {
      let resolved: Promise<Context> | undefined
      const resolve = () => (resolved ??= Promise.resolve().then(() => context(request)))
      return {
        async evaluate(name, resource) {
          if (!Object.hasOwn(policies, name)) return false
          request.signal.throwIfAborted()
          const result = await policies[name](await resolve(), resource)
          request.signal.throwIfAborted()
          return result === true
        },
        ...(account && {
          async account() {
            const visible = await account(await resolve())
            return visible && (typeof visible.name === "string" ? { name: visible.name } : {})
          },
        }),
      }
    },
    ...(handle && { handle }),
  }
  return Object.freeze(access)
}

/** Normalize one declaration. Every enclosing rule is retained and must pass. */
export function accessRules(value: unknown, source?: string): AccessRules {
  if (value === undefined) return []
  if (validName(value)) return [value]
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid("Expected a named access policy or an all/any rule.", source)
  const keys = Object.keys(value)
  if (!keys.length || keys.some((key) => key !== "all" && key !== "any"))
    invalid("An access rule requires all, any, or both.", source)
  const rule: { all?: string[]; any?: string[] } = {}
  for (const key of ["all", "any"] as const) {
    if (!Object.hasOwn(value, key)) continue
    const names = (value as Record<string, unknown>)[key]
    if (!Array.isArray(names) || !names.length || ![...(names as unknown[])].every(validName))
      invalid(`Access rule ${key} requires a nonempty list of policy names.`, source)
    rule[key] = [...new Set<string>(names)]
  }
  return [rule]
}

export function validateAccessRules(
  rules: AccessRules,
  definition?: Pick<AccessDefinition, "names">,
  source?: string,
) {
  for (const rule of rules) {
    if (rule === undefined) invalid("An inherited access rule is missing.", source)
    accessRules(rule, source)
    if (!definition || !Array.isArray(definition.names))
      invalid(
        "Declare access with defineAccess in docs.config before using access policies.",
        source,
      )
    for (const name of typeof rule === "string"
      ? [rule]
      : [...(rule.all ?? []), ...(rule.any ?? [])])
      if (!definition.names.includes(name))
        invalid(`Unknown access policy ${JSON.stringify(name)}.`, source)
  }
}

export function isAccessPrefetch(request: Request) {
  const { headers } = request
  return (
    headers.has("next-router-prefetch") ||
    headers.has("next-router-segment-prefetch") ||
    /\b(?:prefetch|prerender)\b/i.test(
      [headers.get("purpose"), headers.get("sec-purpose")].join(" "),
    )
  )
}

/** A request owns its session and must create a fresh one after authorization changes. */
export function createAccessSession(definition: AccessDefinition, request: Request) {
  const { evaluate, account } = definition.session(request)
  return {
    async account() {
      try {
        return await account?.()
      } catch {
        return undefined
      }
    },
    async allows(rules: AccessRules, resource: AccessResource): Promise<boolean> {
      try {
        validateAccessRules(rules, definition)
        for (const rule of rules) {
          const all = typeof rule === "string" ? [rule] : (rule.all ?? [])
          for (const name of all) if ((await evaluate(name, resource)) !== true) return false
          if (typeof rule !== "string" && rule.any) {
            let allowed = false
            for (const name of rule.any) {
              if ((await evaluate(name, resource)) === true) {
                allowed = true
                break
              }
            }
            if (!allowed) return false
          }
        }
        return true
      } catch {
        return false
      }
    },
  }
}
