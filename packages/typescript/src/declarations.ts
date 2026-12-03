import ts from "typescript"
import type { EntityInput } from "@docs-sdk-dev/core"

/** Adapt named public symbols from a single installed declaration file, without loading its imports. */
export function typescriptDeclarations(options: {
  name: string
  path: string
  exports: Readonly<Record<string, string>>
}) {
  return {
    name: options.name,
    path: options.path,
    kind: "declaration" as const,
    facts(text: string, revision: string, software: string) {
      const path = "/" + options.path
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
      const program = ts.createProgram(
        [path],
        { noLib: true, noResolve: true, types: [] },
        {
          getSourceFile: (name) => (name === path ? source : undefined),
          fileExists: (name) => name === path,
          readFile: (name) => (name === path ? text : undefined),
          getDefaultLibFileName: () => "",
          getCurrentDirectory: () => "/",
          getCanonicalFileName: (name) => name,
          useCaseSensitiveFileNames: () => true,
          getNewLine: () => "\n",
          writeFile() {},
        },
      )
      const checker = program.getTypeChecker()
      const module = checker.getSymbolAtLocation(source)
      const symbols =
        module && !program.getSyntacticDiagnostics(source).length
          ? checker.getExportsOfModule(module)
          : []
      const facts: { name: string; entity: EntityInput }[] = []
      const missing: string[] = []
      for (const [name, symbolName] of Object.entries(options.exports)) {
        const symbol = symbols.find((item) => item.name === symbolName)
        const resolved =
          symbol &&
          (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
        const declarations = resolved?.declarations?.filter(
          (node) => node.getSourceFile() === source,
        )
        if (!declarations?.length) {
          missing.push(symbolName)
          continue
        }
        const id = "symbol:" + software.replace(/^@/, "") + "/" + options.path + "#" + symbolName
        facts.push({
          name,
          entity: {
            id,
            type: "symbol",
            data: {
              name: symbolName,
              declaration: declarations.map((node) => node.getText(source)).join("\n"),
            },
            provenance: declarations.map((node) => ({
              source: options.path,
              revision,
              symbol: symbolName,
              evidence: "extracted",
              extractor: { name: "typescript-declaration", version: ts.version },
              range: {
                start: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
                end: source.getLineAndCharacterOfPosition(node.getEnd() - 1).line + 1,
              },
            })),
          },
        })
      }
      return { facts, missing }
    },
  }
}
