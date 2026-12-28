import { spawnSync } from "node:child_process"
import {
  accessSync,
  constants,
  realpathSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import {
  invalid,
  members,
  object,
  parseStandardLibrary,
  readMap,
  selectSymbols,
  type BloodSelection,
  type BloodSnapshot,
} from "./model.js"

export interface CaptureBloodOptions extends BloodSelection {
  cwd?: string
  compiler?: string
  expectVersion?: string
  /** Discover share/skill/std.sig in the installed Blood toolchain. */
  stdlib?: boolean
  /** A matching release std.sig. Omit for ordinary projects. */
  signatures?: string
}

function installedIndex(compiler: string, cwd: string) {
  const binary =
    process.platform === "win32" && !compiler.endsWith(".exe") ? compiler + ".exe" : compiler
  const paths = /[\\/]/.test(binary)
    ? [binary]
    : (process.env.PATH ?? "").split(delimiter).map((dir) => resolve(cwd, dir, binary))
  for (const path of paths) {
    try {
      accessSync(path, constants.X_OK)
    } catch {
      continue
    }
    const file = join(dirname(realpathSync(path)), "share", "skill", "std.sig")
    try {
      accessSync(file, constants.R_OK)
    } catch {
      invalid(file, "Cannot find the installed std.sig. Pass a matching index with --signatures.")
    }
    return file
  }
  invalid(cwd, "Cannot find Blood. Set --compiler to the installed executable.")
}

/** Query the installed compiler once per batch. Never run the project or install dependencies. */
export function captureBlood(options: CaptureBloodOptions = {}): BloodSnapshot {
  const cwd = resolve(options.cwd ?? ".")
  const command = options.compiler ?? "blood"
  const compiler = /[\\/]/.test(command) ? resolve(cwd, command) : command
  const index = options.signatures
    ? resolve(cwd, options.signatures)
    : options.stdlib
      ? installedIndex(compiler, cwd)
      : undefined
  const source = index || cwd
  const temp = index ? mkdtempSync(join(tmpdir(), "docs-blood-")) : undefined
  function run(args: string[]) {
    const result = spawnSync(compiler, args, {
      cwd: temp ?? cwd,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60000,
    })
    if (result.error) invalid(source, "Cannot query Blood: " + result.error.message)
    return result
  }
  function query(args: string[]): Record<string, unknown> {
    const { stdout, stderr, status } = run(args)
    let value: unknown
    try {
      value = JSON.parse(stdout)
    } catch {
      invalid(source, stderr.trim() || "Expected JSON from blood " + args[0] + ".")
    }
    if (!object(value)) invalid(source, "Expected a Blood response.")
    if (args[0] === "show" && status === 1 && value.error === "not_found" && args.length === 4)
      return { items: [], missing: [args[3]] }
    const partial =
      args[0] === "show" && status === 1 && Array.isArray(value.missing) && value.missing.length
    if ((status !== 0 || value.ok === false) && !partial)
      invalid(
        source,
        String(value.message ?? value.error ?? (stderr.trim() || "Blood query failed.")),
      )
    return value
  }
  try {
    if (temp) {
      writeFileSync(join(temp, "package.blood"), 'Package { name: "reference" }\n')
      writeFileSync(join(temp, "main.blood"), "pub fn main() -> u8 { 0 }\n")
    }
    const result = run(["--version"])
    const version = /^blood\s+(\S+)/.exec(result.stdout)?.[1]
    if (result.status !== 0 || !version) invalid(source, "Cannot identify Blood version.")
    if (options.expectVersion && version !== options.expectVersion)
      invalid(source, "Expected Blood " + options.expectVersion + ", got " + version + ".")
    if (index && options.explicitPublicOnly)
      invalid(
        source,
        "The standard library index already selects public declarations and omits pub modifiers.",
      )
    if (index && options.directories) invalid(source, "Directory selection requires a project.")
    const rows = index
      ? parseStandardLibrary(readFileSync(index, "utf8"), source)
      : readMap(query(["map", "--json", "--sig", "--docs"]), source)
    const sigs = selectSymbols(rows, options, source)
    const unresolved: string[] = []
    const names = new Set(sigs.map((row) => row.name))
    const operations = new Map<string, string>()
    const batchSize = 128
    function show(keys: string[], docs: boolean) {
      const results = new Map<string, Record<string, unknown>>()
      for (let i = 0; i < keys.length; i += batchSize) {
        const batch = keys.slice(i, i + batchSize)
        const response = query(["show", ...(docs ? ["--docs"] : []), "--json", ...batch])
        for (const item of Array.isArray(response.items) ? response.items : [response]) {
          if (
            !object(item) ||
            typeof item.name !== "string" ||
            results.has(item.name) ||
            !batch.includes(item.name)
          )
            invalid(source, "Invalid Blood show record.")
          results.set(item.name, item)
        }
        for (const name of batch)
          if (
            !results.has(name) &&
            (!Array.isArray(response.missing) || !response.missing.includes(name))
          )
            invalid(source, "Incomplete response for " + name + ".")
      }
      return results
    }
    // The release index already lists trait and service operations. For projects,
    // discover candidates in owner declarations and require a compiler lookup.
    const owners = sigs.filter((row) => !index && (row.kind === "trait" || row.kind === "service"))
    const declarations = show(
      owners.map((row) => row.name),
      false,
    )
    for (const owner of owners) {
      const text = declarations.get(owner.name)?.text
      if (typeof text !== "string" || !owner.file)
        invalid(source, "Cannot inspect " + owner.name + ".")
      for (const match of text.matchAll(/(?:^|[;{])\s*(?:pub\s+)?fn\s+(\w+)\s*[(<]/gm)) {
        const key = owner.name + "." + match[1]
        if (!names.has(key)) operations.set(key, owner.file)
      }
    }
    const docs = show([...names, ...operations.keys()], true)
    for (const [name, file] of operations) {
      const item = docs.get(name)
      if (typeof item?.sig !== "string" || !/^(?:pub\s+)?fn\s/.test(item.sig))
        invalid(source, "Cannot resolve operation " + name + ".")
      sigs.push({ name, file, sig: item.sig, kind: "fn" })
    }
    const withFields = sigs
      .filter((row) => row.kind === "struct" || row.kind === "enum")
      .filter((row) => {
        const fields = docs.get(row.name)?.member_docs
        return Array.isArray(fields) && fields.length
      })
    const definitions = show(
      withFields.map((row) => row.name),
      false,
    )
    for (const row of sigs) {
      const item = docs.get(row.name)
      if (!item) {
        unresolved.push(row.name)
        continue
      }
      if (
        typeof item.file !== "string" ||
        (row.file && row.file !== item.file.replaceAll("\\", "/"))
      )
        invalid(source, "Ambiguous Blood source for " + row.name + ".")
      row.file = item.file.replaceAll("\\", "/")
      if (typeof item.doc === "string" && item.doc) row.doc = item.doc
      const fields = members(item.member_docs, source)
      if (fields?.length && (row.kind === "struct" || row.kind === "enum")) {
        const text = definitions.get(row.name)?.text
        if (typeof text !== "string") invalid(source, "Cannot inspect fields for " + row.name + ".")
        const hidden = new Set(Array.from(text.matchAll(/\bpriv\s+(\w+)/g), (match) => match[1]))
        const visible = fields.filter((field) => !hidden.has(field.name))
        if (visible.length) row.members = visible
      }
    }
    const snapshot = { format: "docs-sdk-blood/1" as const, compiler: version, sigs, unresolved }
    return {
      ...snapshot,
      sigs: selectSymbols(readMap(snapshot, source), options, source),
    }
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true })
  }
}
