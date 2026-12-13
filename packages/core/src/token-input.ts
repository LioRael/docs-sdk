import { DocsError } from "./model.js"
import type { SourceContext } from "./source.js"
import { tokenStyle } from "./token-styles.js"

/** Convert a captured file to a DTCG token tree. Return undefined for built-in readers. */
export type TokenAdapter = (file: { source: string; text: string }) => unknown

function property(name: string, value: string) {
  const alias = /^var\(\s*--([\w-]+)\s*\)$/.exec(value)
  if (alias) return { $value: "{" + alias[1] + "}" }
  const type = /radius/i.test(name)
    ? "radius"
    : /spacing|space|gap/i.test(name)
      ? "spacing"
      : /font-size/i.test(name)
        ? "fontSize"
        : "dimension"
  for (const candidate of ["color", type]) {
    if (tokenStyle({ path: name, group: "", type: candidate, authored: value, resolved: value }))
      return { $type: candidate, $value: value }
  }
  if (/font-family/i.test(name))
    return {
      $type: "fontFamily",
      $value: value.split(",").map((part) => part.trim().replace(/^["']|["']$/g, "")),
    }
  if (/^-?\d+(?:\.\d+)?$/.test(value))
    return { $type: /font-weight/i.test(name) ? "fontWeight" : "number", $value: Number(value) }
  return { $type: "string", $value: value }
}

function rootProperties(text: string, source: string) {
  const declarations = new Map<string, unknown>()
  const fail = (message: string): never => {
    throw new DocsError("DOCS_TOKEN_SOURCE", message, { source })
  }
  const css = text.replace(/\/\*[\s\S]*?\*\//g, "").trim()
  const root = /^:root\s*\{([^{}]*)\}$/.exec(css)
  if (!root) return fail("Expected one :root block. Put theme variants in separate edition files.")
  for (const declaration of root[1]!.split(";")) {
    if (!declaration.trim()) continue
    const match = /^\s*--([\w-]+)\s*:\s*(.+)$/s.exec(declaration)
    if (!match || !match[2]!.trim()) return fail("Expected a CSS custom property declaration.")
    const name = match[1]!
    if (declarations.has(name)) fail("Duplicate CSS property --" + name + ".")
    declarations.set(name, property(name, match[2]!.trim()))
  }
  return Object.fromEntries(declarations)
}

export async function tokenInput(
  source: string,
  text: string,
  adapter?: TokenAdapter,
  readModule?: SourceContext["readMetadataModule"],
) {
  const result = await adapter?.({ source, text })
  if (result !== undefined) return JSON.stringify(result)
  if (source.endsWith(".css")) return JSON.stringify(rootProperties(text, source))
  if (!/\.[cm]?[jt]s$/.test(source)) return text
  if (!readModule)
    throw new DocsError("DOCS_TOKEN_SOURCE", "A trusted host must load the default token export.", {
      source,
    })
  const tree = await readModule(source)
  if (!tree || typeof tree !== "object")
    throw new DocsError("DOCS_TOKEN_SOURCE", "Expected a default export containing token data.", {
      source,
    })
  return JSON.stringify(tree)
}
