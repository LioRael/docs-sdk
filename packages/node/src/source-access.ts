import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { createHash } from "node:crypto"

export interface SourceAccess {
  authority: string
  external: readonly string[]
  timeoutMs?: number
}

/** A named external grant applies to both synchronization and already-captured provider reads. */
export function sourceAccess(
  settings: { sources?: object; access?: SourceAccess } | undefined,
  override?: SourceAccess,
) {
  const names = new Set(Object.keys(settings?.sources ?? {}))
  const policies = [settings?.access, override].filter(
    (policy): policy is SourceAccess => policy !== undefined,
  )
  for (const policy of policies) {
    if (
      !policy ||
      typeof policy.authority !== "string" ||
      !policy.authority.trim() ||
      !Array.isArray(policy.external) ||
      policy.external.some((name) => typeof name !== "string" || !names.has(name)) ||
      new Set(policy.external).size !== policy.external.length ||
      (policy.timeoutMs !== undefined &&
        (!Number.isSafeInteger(policy.timeoutMs) ||
          policy.timeoutMs < 1 ||
          policy.timeoutMs > 120000))
    )
      throw new DocsError(
        "DOCS_SOURCE_PERMISSION",
        "Expected a named authority, registered external inputs and a bounded optional timeout.",
        { source: "docs.sources.json" },
      )
  }
  const allowed = (name: string) =>
    names.has(name) && policies.every((policy) => policy.external.includes(name))
  const allowsPath = (path: string) => {
    const name =
      /^(?:sources|public\/source-assets)\/([^/]+)\//.exec(path)?.[1] ??
      /^([^/]+)\.(?:git|http)-lock\.json$/.exec(path)?.[1]
    return !name || !names.has(name) || allowed(name)
  }
  const timeouts = policies.flatMap((policy) => policy.timeoutMs ?? [])
  return {
    allowed,
    allowsPath,
    timeoutMs: timeouts.length ? Math.min(...timeouts) : undefined,
    revision: policies.length
      ? createHash("sha256")
          .update(canonicalJson(policies.map((p) => [p.authority, [...p.external].sort()])))
          .digest("hex")
      : undefined,
    resolveExternal(name: string) {
      if (!allowed(name))
        throw new DocsError(
          "DOCS_SOURCE_PERMISSION",
          "External input is outside the granted source scope.",
          { source: name },
        )
      if ((settings?.sources as Record<string, { kind?: string }>)[name]?.kind !== "http-json")
        throw new DocsError("DOCS_SOURCE_INVALID", "Expected an HTTP JSON snapshot.", {
          source: name,
        })
      return "sources/" + name + "/snapshot.json"
    },
  }
}
