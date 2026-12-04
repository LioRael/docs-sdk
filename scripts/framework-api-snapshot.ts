import { createHash } from "node:crypto"
import { readdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import ts from "typescript"

const snapshot = new URL("../tests/fixtures/framework-api.snapshot.json", import.meta.url)
const digest = (text: string) => createHash("sha256").update(text).digest("hex")

interface PublicPackage {
  name: string
  exports: Record<string, string | { types?: string }>
}

export async function frameworkApiSnapshot() {
  const modules = new Map<string, string | undefined>()
  for (const entry of await readdir("packages", { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const root = resolve("packages", entry.name)
    const manifest: PublicPackage = JSON.parse(
      await readFile(resolve(root, "package.json"), "utf8"),
    )
    for (const [key, target] of Object.entries(manifest.exports)) {
      if (key.startsWith("./internal/")) continue
      const id = key === "." ? manifest.name : manifest.name + key.slice(1)
      modules.set(
        id,
        typeof target === "string" || !target.types ? undefined : resolve(root, target.types),
      )
    }
  }

  const program = ts.createProgram(
    [...new Set([...modules.values()].filter((file) => file !== undefined))],
    {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      skipLibCheck: true,
    },
  )
  const checker = program.getTypeChecker()
  const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed })
  function print(node: ts.Node) {
    const source = node.getSourceFile()
    const printNode = (value: ts.Node) => printer.printNode(ts.EmitHint.Unspecified, value, source)
    const compare = (left: ts.Node, right: ts.Node) => {
      const a = printNode(left)
      const b = printNode(right)
      return a < b ? -1 : a > b ? 1 : 0
    }
    // Incremental TypeScript emit can reorder union members and inferred object fields.
    // Preserve overload order and snapshot every name, modifier, property and type.
    const result = ts.transform(node, [
      (context) => (root) => {
        function visit(value: ts.Node): ts.Node {
          const visited = ts.visitEachChild(value, visit, context)
          if (ts.isUnionTypeNode(visited))
            return context.factory.updateUnionTypeNode(
              visited,
              context.factory.createNodeArray([...visited.types].sort(compare)),
            )
          if (ts.isTypeLiteralNode(visited) && visited.members.every(ts.isPropertySignature))
            return context.factory.updateTypeLiteralNode(
              visited,
              context.factory.createNodeArray([...visited.members].sort(compare)),
            )
          return visited
        }
        return visit(root)
      },
    ])
    const signature = printNode(result.transformed[0]!)
    result.dispose()
    return signature
  }

  const entries = []
  for (const [id, file] of [...modules].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!file) {
      entries.push([id, null])
      continue
    }
    const source = program.getSourceFile(file)
    if (!source) throw new Error("Missing declaration for " + id)
    const module = checker.getSymbolAtLocation(source)
    const declarations = module
      ? checker
          .getExportsOfModule(module)
          .map((item) => {
            const original =
              item.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(item) : item
            return [item.name, original.declarations?.map(print) ?? []] as const
          })
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      : source.statements.map(print)
    entries.push([id, digest(JSON.stringify(declarations))])
  }
  return JSON.stringify(Object.fromEntries(entries), null, 2) + "\n"
}

export async function committedFrameworkApiSnapshot() {
  return readFile(snapshot, "utf8")
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv[2] !== "--write")
    throw new Error("Pass --write to update the public API snapshot.")
  await writeFile(snapshot, await frameworkApiSnapshot())
}
