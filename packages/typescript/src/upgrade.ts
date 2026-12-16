import { createHash } from "node:crypto"
import { relative, resolve, sep } from "node:path"
import ts from "typescript"
import type { Provenance } from "@docs-sdk-dev/core"

interface UsageFile {
  path: string
  role: "source" | "example"
}
interface Evidence {
  complete: boolean
  uses: { source: string; line: number; role: UsageFile["role"] }[]
  unchecked: string[]
}

/** Match actual TypeChecker declarations against the exact source bytes and declaration lines of exported facts. */
export function inspectTypeScriptUses(
  program: ts.Program,
  input: {
    packageDirectory: string
    files: readonly UsageFile[]
    facts: Record<string, readonly Provenance[]>
  },
) {
  const checker = program.getTypeChecker()
  const indexes = new Map<ts.SourceFile, { hash: string; symbols: Map<string, ts.Declaration[]> }>()
  const names = new Map<ts.Declaration, Set<string>>()
  function declarations(file: ts.SourceFile) {
    let index = indexes.get(file)
    if (index) return index
    const symbols = new Map<string, ts.Declaration[]>()
    function visit(node: ts.Node) {
      if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
        const symbol = checker.getSymbolAtLocation(node)
        for (const declaration of symbol?.declarations ?? []) {
          if ((declaration as ts.NamedDeclaration).name !== node) continue
          const key = checker.getFullyQualifiedName(symbol!).replace(/^".*"\./, "")
          const group = symbols.get(key) ?? []
          group.push(declaration)
          symbols.set(key, group)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
    index = { hash: createHash("sha256").update(file.text).digest("hex"), symbols }
    indexes.set(file, index)
    return index
  }
  const evidence = Object.create(null) as Record<string, Evidence>
  for (const [name, sources] of Object.entries(input.facts)) {
    const result: Evidence = { complete: false, uses: [], unchecked: [] }
    evidence[name] = result
    const extracted = sources.filter((source) => source.evidence === "extracted")
    if (!extracted.length) result.unchecked.push("No extracted declaration.")
    for (const source of extracted) {
      const path = resolve(input.packageDirectory, source.source)
      const local = relative(input.packageDirectory, path)
      const file =
        local === ".." || local.startsWith(".." + sep) ? undefined : program.getSourceFile(path)
      const index = file && declarations(file)
      const matches =
        file && index && index.hash === source.revision && source.symbol && source.range
          ? (index.symbols.get(source.symbol) ?? []).filter((decl) => {
              const line = file.getLineAndCharacterOfPosition(decl.getStart()).line + 1
              return line >= source.range!.start && line <= source.range!.end
            })
          : []
      if (!matches.length)
        result.unchecked.push(`Unmatched declaration: ${source.source}#${source.symbol ?? ""}`)
      for (const declaration of matches) {
        const exports = names.get(declaration) ?? new Set()
        exports.add(name)
        names.set(declaration, exports)
      }
    }
  }
  const unchecked = []
  for (const { path, role } of input.files) {
    const source = program.getSourceFile(resolve(path))
    if (!source) {
      unchecked.push(`Missing program source: ${path}`)
      continue
    }
    if (
      program.getSyntacticDiagnostics(source).length ||
      program.getSemanticDiagnostics(source).length
    )
      unchecked.push(`Baseline has diagnostics: ${path}`)
    const seen = new Set<string>()
    function visit(node: ts.Node) {
      if (ts.isElementAccessExpression(node) && !ts.isStringLiteralLike(node.argumentExpression))
        unchecked.push(
          `Dynamic member access: ${path}:${source!.getLineAndCharacterOfPosition(node.getStart()).line + 1}`,
        )
      if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
        let symbol = checker.getSymbolAtLocation(node)
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
        const parent = node.parent
        if (
          (ts.isPropertyAssignment(parent) || ts.isShorthandPropertyAssignment(parent)) &&
          node === parent.name
        )
          symbol = checker.getContextualType(parent.parent)?.getProperty(node.text) ?? symbol
        for (const decl of symbol?.getDeclarations() ?? []) {
          for (const name of names.get(decl) ?? []) {
            const location = source!.getLineAndCharacterOfPosition(node.getStart()).line + 1
            const key = JSON.stringify([name, location])
            if (seen.has(key)) continue
            seen.add(key)
            evidence[name]!.uses.push({ source: path, line: location, role })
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
export function compareTypeScriptDiagnostics(
  before: ts.Program,
  after: ts.Program,
  files: readonly {
    before: string
    after: string
    role: UsageFile["role"]
  }[],
) {
  function check(program: ts.Program, path: string) {
    const file = program.getSourceFile(resolve(path))
    if (!file) return
    return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)].map(
      (diagnostic) => ({
        line: file.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1,
        code: diagnostic.code,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
      }),
    )
  }
  return files.map((file) => {
    const old = check(before, file.before),
      current = check(after, file.after)
    if (!old || !current) return { ...file, status: "unchecked" as const }
    const keys = new Set(old.map((record) => JSON.stringify(record)))
    return {
      ...file,
      status: "checked" as const,
      baseline: old,
      introduced: current.filter((record) => !keys.has(JSON.stringify(record))),
      candidate: current,
    }
  })
}

/** Inspect selected consumers against their own installed packages. No project plug-ins or emit. */
export function inspectUpgradeFiles(input: {
  packageDirectory: string
  facts: Record<string, readonly Provenance[]>
  files: readonly { before: string; after: string; role: "source" | "example" }[]
}) {
  const program = (side: "before" | "after") =>
    ts.createProgram(
      input.files.map((file) => file[side]),
      {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
      },
    )
  const before = program("before")
  return {
    uses: inspectTypeScriptUses(before, {
      packageDirectory: input.packageDirectory,
      facts: input.facts,
      files: input.files.map((file) => ({ path: file.before, role: file.role })),
    }),
    diagnostics: compareTypeScriptDiagnostics(before, program("after"), input.files),
  }
}
