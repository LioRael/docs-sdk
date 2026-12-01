import { createHash } from "node:crypto"
import { relative, resolve, sep } from "node:path"
import ts from "typescript"
import type { Provenance } from "@docs-sdk-dev/core"

interface UsageFile { path: string; role: "source" | "example" }
interface Evidence {
  complete: boolean
  uses: { source: string; line: number; role: UsageFile["role"] }[]
  unchecked: string[]
}

/** Match actual TypeChecker declarations against the exact source bytes and declaration lines of exported facts. */
export function inspectTypeScriptUses(program: ts.Program, input: {
  packageDirectory: string
  files: readonly UsageFile[]
  facts: Record<string, readonly Provenance[]>
}) {
  const checker = program.getTypeChecker()
  const hashes = new Map<ts.SourceFile, string>()
  const declarations = new Map<ts.SourceFile, { name: string; symbol: string; start: number; end: number }[]>()
  const evidence: Record<string, Evidence> = Object.create(null)
  const matched = new Set<string>()
  for (const [name, sources] of Object.entries(input.facts)) {
    const result = evidence[name] = { complete: false, uses: [], unchecked: [] } as Evidence
    for (const source of sources) {
      if (source.evidence !== "extracted" || !source.revision || !source.range || !source.symbol) continue
      const path = resolve(input.packageDirectory, source.source)
      const local = relative(input.packageDirectory, path)
      if (local === ".." || local.startsWith(".." + sep)) continue
      const file = program.getSourceFile(path)
      if (!file) continue
      if (!hashes.has(file)) hashes.set(file, createHash("sha256").update(file.text).digest("hex"))
      if (hashes.get(file) !== source.revision) continue
      const rows = declarations.get(file) ?? []
      rows.push({ name, symbol: source.symbol.split(".").at(-1)!, ...source.range })
      declarations.set(file, rows)
      matched.add(name)
    }
    if (!matched.has(name)) result.unchecked.push("No exact extracted declaration in this TypeScript program.")
  }
  const unchecked = []
  for (const { path, role } of input.files) {
    const source = program.getSourceFile(resolve(path))
    if (!source) { unchecked.push(`Missing program source: ${path}`); continue }
    if (program.getSyntacticDiagnostics(source).length || program.getSemanticDiagnostics(source).length)
      unchecked.push(`Baseline has diagnostics: ${path}`)
    const seen = new Set<string>()
    function visit(node: ts.Node) {
      if (ts.isElementAccessExpression(node) && !ts.isStringLiteralLike(node.argumentExpression))
        unchecked.push(`Dynamic member access: ${path}:${source!.getLineAndCharacterOfPosition(node.getStart()).line + 1}`)
      if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
        let symbol = checker.getSymbolAtLocation(node)
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
        const parent = node.parent
        if ((ts.isPropertyAssignment(parent) || ts.isShorthandPropertyAssignment(parent)) && node === parent.name)
          symbol = checker.getContextualType(parent.parent)?.getProperty(node.text) ?? symbol
        for (const decl of symbol?.getDeclarations() ?? []) {
          const file = decl.getSourceFile()
          const line = file.getLineAndCharacterOfPosition(decl.getStart()).line + 1
          for (const row of declarations.get(file) ?? []) {
            if (line < row.start || line > row.end || symbol!.name !== row.symbol) continue
            const location = source!.getLineAndCharacterOfPosition(node.getStart()).line + 1
            const key = JSON.stringify([row.name, location])
            if (seen.has(key)) continue
            seen.add(key)
            evidence[row.name]!.uses.push({ source: path, line: location, role })
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  if (!input.files.length) unchecked.push("No inspection files.")
  for (const result of Object.values(evidence)) {
    result.unchecked.push(...unchecked)
    result.complete = !result.unchecked.length
  }
  return evidence
}

/** Run the real compiler checks on paired files and retain pre-existing failures separately. */
export function compareTypeScriptDiagnostics(before: ts.Program, after: ts.Program, files: readonly {
  before: string; after: string; role: UsageFile["role"]
}[]) {
  function check(program: ts.Program, path: string) {
    const file = program.getSourceFile(resolve(path))
    if (!file) return
    return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)].map(diagnostic => ({
      line: file.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1, code: diagnostic.code,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    }))
  }
  return files.map(file => {
    const old = check(before, file.before), current = check(after, file.after)
    if (!old || !current) return { ...file, status: "unchecked" as const }
    const keys = new Set(old.map(record => JSON.stringify(record)))
    return { ...file, status: "checked" as const, baseline: old,
      introduced: current.filter(record => !keys.has(JSON.stringify(record))), candidate: current }
  })
}
