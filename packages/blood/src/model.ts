import { DocsError } from "@docs-sdk-dev/core"

export interface BloodMember {
  name: string
  ty?: string
  doc?: string
}

export interface BloodSymbol {
  name: string
  kind: string
  sig: string
  file?: string
  doc?: string
  members?: BloodMember[]
  /** 1-based input line for a declaration read directly from a release index. */
  line?: number
}

export interface BloodSelection {
  /** Match complete namespace segments, including descendants. */
  namespaces?: readonly string[]
  excludeNamespaces?: readonly string[]
  /** Workspace-relative directories, e.g. ["pkg/regex"]. */
  directories?: readonly string[]
  /** Require a literal pub modifier in addition to compiler visibility. */
  explicitPublicOnly?: boolean
}

export interface BloodSnapshot {
  format: "docs-sdk-blood/1"
  compiler: string
  sigs: BloodSymbol[]
  /** Names in the release index without a compiler documentation record. */
  unresolved: string[]
}

export function invalid(source: string, message: string, line?: number): never {
  throw new DocsError("DOCS_SOURCE_INVALID", message, { source, line })
}

export function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function relativePath(value: string) {
  return (
    value.length > 0 &&
    !/^(?:[A-Za-z]:|\/)/.test(value) &&
    !/[\0-\x1f]/.test(value) &&
    !value.split("/").some((part) => !part || part === "." || part === "..")
  )
}

export function selectSymbols(items: BloodSymbol[], options: BloodSelection, source: string) {
  const directories = options.directories?.map((dir) =>
    dir.replaceAll("\\", "/").replace(/\/$/, ""),
  )
  if (directories?.some((dir) => !relativePath(dir)))
    invalid(source, "Expected workspace-relative member directories.")
  const publicOwners = new Set(
    items
      .filter((row) => /^(?:trait|service)$/.test(row.kind) && /^pub\s/.test(row.sig))
      .map((row) => row.name),
  )
  const selected = new Set<string>()
  const result = items.filter((item) => {
    const matches = (prefix: string) => item.name === prefix || item.name.startsWith(prefix + ".")
    if (options.namespaces && !options.namespaces.some(matches)) return false
    if (options.excludeNamespaces?.some(matches)) return false
    if (directories && !directories.some((dir) => item.file?.startsWith(dir + "/"))) return false
    if (
      options.explicitPublicOnly &&
      !/^pub\s/.test(item.sig) &&
      !(item.kind === "fn" && publicOwners.has(item.name.split(".").slice(0, -1).join(".")))
    )
      return false
    if (selected.has(item.name))
      invalid(
        source,
        "Duplicate Blood symbol " + item.name + ". Select a single workspace member.",
        item.line,
      )
    selected.add(item.name)
    return true
  })
  if (!result.length)
    invalid(
      source,
      "No public Blood declarations matched. Check the input and namespace or directory selection.",
    )
  return result.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

export function members(value: unknown, source: string): BloodMember[] | undefined {
  if (value === undefined) return
  if (!Array.isArray(value)) invalid(source, "Expected an array of Blood members.")
  return value.map((member) => {
    if (
      !object(member) ||
      typeof member.name !== "string" ||
      (member.ty !== undefined && typeof member.ty !== "string") ||
      (member.doc !== undefined && typeof member.doc !== "string")
    )
      invalid(source, "Invalid Blood member.")
    return {
      name: member.name,
      ...(member.ty && { ty: member.ty }),
      ...(member.doc && { doc: member.doc }),
    }
  })
}

// Blood map includes synthetic impl records and may include private names with --all.
// Only the provider's own cleaned snapshot is allowed to omit visibility.
export function readMap(value: unknown, source: string): BloodSymbol[] {
  if (!object(value)) invalid(source, "Expected Blood compiler JSON.")
  if (value.ok === false)
    invalid(source, String(value.message ?? value.error ?? "Blood map failed."))
  if (value.skipped)
    invalid(source, "Blood skipped inputs. Resolve compiler diagnostics before capturing the API.")
  const snapshot = value.format === "docs-sdk-blood/1"
  if (value.format !== undefined && !snapshot) invalid(source, "Unknown Blood snapshot format.")
  if (!Array.isArray(value.sigs))
    invalid(source, "Expected sigs from blood map --json --sig --docs.")
  const result: BloodSymbol[] = []
  for (const [i, row] of value.sigs.entries()) {
    if (!object(row)) invalid(source, "Invalid Blood record at sigs[" + i + "].")
    if (row.visibility !== "pub" && !(snapshot && row.visibility === undefined)) {
      if (typeof row.visibility !== "string")
        invalid(source, "Missing visibility at sigs[" + i + "].")
      continue
    }
    if (row.kind === "impl" || row.kind === "test") continue
    const { name, kind, sig, doc } = row
    if (
      typeof name !== "string" ||
      !/^[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*$/u.test(name) ||
      typeof kind !== "string" ||
      !kind ||
      typeof sig !== "string" ||
      !sig.trim() ||
      (doc !== undefined && typeof doc !== "string")
    )
      invalid(source, "Invalid Blood declaration at sigs[" + i + "].")
    const file = typeof row.file === "string" ? row.file.replaceAll("\\", "/") : undefined
    if ((!file && !snapshot) || (file !== undefined && !relativePath(file)))
      invalid(source, "Expected a relative Blood source path for " + name + ".")
    if (!snapshot && file && /(?:^|[/_])(?:tests?|spec)\.blood$/.test(file)) continue
    const fields = snapshot ? members(row.members, source) : undefined
    if (/^priv\s/.test(sig.trim())) continue
    result.push({
      name,
      kind,
      sig: publicSignature(sig),
      ...(file && { file }),
      ...(doc && { doc }),
      ...(fields?.length && { members: fields }),
    })
  }
  return result
}

/** Read named std.* declarations. The upstream index also lists unrelated packages and impls. */
export function parseStandardLibrary(text: string, source = "std.sig"): BloodSymbol[] {
  const entries: BloodSymbol[] = []
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const sig = raw.trim()
    if (!sig || sig.startsWith("#") || /^impl\b/.test(sig)) continue
    const match =
      /^(?:(?:pub|linear|shareable|extern) )*(fn|type|const|struct|trait|enum|layer|service|bundle) ([\w.-]+)(?=[<(:\s{]|$)/.exec(
        sig,
      )
    if (!match) invalid(source, "Unrecognized Blood signature at line " + (i + 1) + ".", i + 1)
    if (match[2].startsWith("std."))
      entries.push({ name: match[2], kind: match[1], sig: publicSignature(sig), line: i + 1 })
  }
  return selectSymbols(entries, {}, source)
}

// Visibility of nested record fields is absent from member_docs. Never publish the
// body of a mixed-visibility signature. Capture recovers its public fields separately.
function publicSignature(sig: string) {
  return /\bpriv\s/.test(sig) ? sig.replace(/\{[\s\S]*$/, "{ .. }") : sig
}
