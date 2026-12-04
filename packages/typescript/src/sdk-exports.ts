import ts from "typescript"
import { DocsError, type Context, type EntityInput, type Provenance } from "@docs-sdk-dev/core"

import { sdkMembers, type SdkMember } from "./sdk-members.js"

export interface SdkExport {
  name: string
  declarationName: string
  declaration: string
  description: string
  members?: readonly SdkMember[]
}

export interface SdkExportOptions {
  /** Name of the entry file in the host Program. */
  source: string
  /** Stable subject for this public entry, such as sdk/site-config. */
  scope: string
  /** Public names in documentation order. Omit to include all public names. */
  exports?: readonly string[]
  context?: Context
  /** Include the resolved public member contract alongside emitted signatures. */
  includeMembers?: boolean
}

type SourceLocation = Pick<Provenance, "source" | "git"> & { revision: string }

const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed })

function declarationStatements(file: ts.SourceFile, name: string): ts.Statement[] {
  const statements: ts.Statement[] = []
  for (const node of file.statements) {
    if (ts.isVariableStatement(node)) {
      const variables = node.declarationList.declarations.filter(
        (item) => ts.isIdentifier(item.name) && item.name.text === name,
      )
      if (variables.length)
        statements.push(
          ts.factory.updateVariableStatement(
            node,
            node.modifiers,
            ts.factory.updateVariableDeclarationList(node.declarationList, variables),
          ),
        )
    } else if (
      ts.isFunctionDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isModuleDeclaration(node)
    ) {
      if (
        node.name?.text === name ||
        (name === "default" &&
          ts.getModifiers(node)?.some((token) => token.kind === ts.SyntaxKind.DefaultKeyword))
      )
        statements.push(node)
    } else if (name === "default" && ts.isExportAssignment(node) && !node.isExportEquals) {
      if (ts.isIdentifier(node.expression) && node.expression.text !== name)
        statements.push(...declarationStatements(file, node.expression.text))
      statements.push(node)
    }
  }
  return statements
}

/** Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit. */
export function extractSdkExports(
  program: ts.Program,
  options: SdkExportOptions,
  locate: (file: ts.SourceFile) => SourceLocation,
): EntityInput<SdkExport>[] {
  const fail = (message: string): never => {
    throw new DocsError("DOCS_TYPESCRIPT_REFERENCE", message, { source: options.source })
  }
  const entry =
    program.getSourceFile(options.source) ?? fail("The SDK entry is not in the host Program.")
  const checker = program.getTypeChecker()
  const module = checker.getSymbolAtLocation(entry) ?? fail("Expected a TypeScript module.")
  const symbols = new Map(checker.getExportsOfModule(module).map((symbol) => [symbol.name, symbol]))
  const names = options.exports ?? [...symbols.keys()].sort()
  if (new Set(names).size !== names.length) fail("Each requested export needs a unique name.")
  const output = new Map<ts.SourceFile, ts.SourceFile>()

  function declarations(file: ts.SourceFile) {
    if (file.isDeclarationFile) return file
    let emitted = output.get(file)
    if (emitted) return emitted
    const result = program.emit(
      file,
      (path, text) => {
        if (/\.d\.[cm]?ts$/.test(path))
          emitted = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
      },
      undefined,
      true,
    )
    const diagnostic = result.diagnostics.find(
      (item) => item.category === ts.DiagnosticCategory.Error,
    )
    if (diagnostic) fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"))
    if (!emitted)
      return fail(
        `Cannot emit declarations for ${locate(file).source}. Enable declaration emit in the host Program.`,
      )
    output.set(file, emitted)
    return emitted
  }
  function evidence(node: ts.Node, symbol: string): Provenance {
    const file = node.getSourceFile()
    return {
      ...locate(file),
      symbol,
      range: {
        start: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
        end: file.getLineAndCharacterOfPosition(node.getEnd() - 1).line + 1,
      },
    }
  }

  return names.map((name) => {
    const exported = symbols.get(name) ?? fail(`Missing public export "${name}".`)
    const symbol =
      exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported
    const publicDeclarations = exported.getDeclarations() ?? []
    const original = symbol.getDeclarations() ?? []
    const aliases = exported !== symbol ? publicDeclarations : []
    const namespace = aliases.find(ts.isNamespaceExport)
    const sources = new Set(
      original.filter((node) => !ts.isSourceFile(node)).map((node) => node.getSourceFile()),
    )
    const parts = namespace
      ? [namespace.parent.getText()]
      : [...sources].flatMap((file) => {
          const emitted = declarations(file)
          return declarationStatements(emitted, symbol.name).map((node) =>
            printer.printNode(ts.EmitHint.Unspecified, node, emitted),
          )
        })
    if (!parts.length) fail(`Cannot render the public declaration of "${name}".`)
    const provenance = [
      ...aliases.map((node) => evidence(node, name)),
      ...original
        .filter((node) => !ts.isSourceFile(node))
        .map((node) => evidence(node, symbol.name)),
    ]
    return {
      id: `symbol:${options.scope}/${encodeURIComponent(name)}`,
      type: "symbol",
      context: options.context,
      data: {
        name,
        declarationName: namespace ? name : symbol.name,
        declaration: parts.join("\n"),
        description: ts.displayPartsToString(symbol.getDocumentationComment(checker)),
        ...(options.includeMembers && { members: sdkMembers(checker, symbol) }),
      },
      provenance,
    }
  })
}
