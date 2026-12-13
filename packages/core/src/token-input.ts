import { DocsError } from "./model.js"
import type { SourceContext } from "./source.js"
import { tokenStyle } from "./token-styles.js"

/** Convert a captured file to a DTCG token tree. Return undefined for built-in readers. */
export type TokenAdapter = (file: { source: string; text: string }) => unknown

function property(name: string, value: string) {
  const alias = /^var\(\s*--([\w-]+)\s*\)$/.exec(value)
  if (alias) return { $value: "{" + alias[1] + "}" }
  if (/font-family/i.test(name))
    return {
      $type: "fontFamily",
      $value: value.split(",").map((part) => part.trim().replace(/^["']|["']$/g, "")),
    }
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
  if (/^-?\d+(?:\.\d+)?$/.test(value))
    return { $type: /font-weight/i.test(name) ? "fontWeight" : "number", $value: Number(value) }
  return { $type: "string", $value: value }
}

function rootProperties(text: string, source: string) {
  const declarations = new Map<string, unknown>()
  const fail = (message: string): never => {
    throw new DocsError("DOCS_TOKEN_SOURCE", message, { source })
  }
  // Only static custom properties apply here. Never infer a cascade or load an import.
  let root = false,
    part = "",
    quote = "",
    depth = 0
  function declaration() {
    if (!part.trim()) return
    const match = /^\s*--([\w-]+)\s*:\s*(.+)$/s.exec(part)
    if (!match || !match[2]!.trim()) return fail("Expected a CSS custom property declaration.")
    const name = match[1]!
    if (declarations.has(name)) fail("Duplicate CSS property --" + name + ".")
    declarations.set(name, property(name, match[2]!.trim()))
    part = ""
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === "\\") {
      if (++i === text.length) fail("Unclosed CSS escape.")
      part += c + text[i]
    } else if (quote) {
      if (c === quote) quote = ""
      part += c
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2)
      if (end < 0) fail("Unclosed CSS comment.")
      i = end + 1
      part += " "
    } else if (c === "'" || c === '"') {
      quote = c
      part += c
    } else if (!root && c === "{") {
      const selectors = part.split(",").map((s) => s.trim())
      if (
        !selectors.includes(":root") ||
        selectors.some((s) => s !== ":root" && !/^\.[\w-]+$/.test(s))
      )
        fail("Expected at least one :root block. Put theme variants in separate edition files.")
      root = true
      part = ""
    } else if (root && depth === 0 && (c === ";" || c === "}")) {
      declaration()
      if (c === "}") root = false
    } else {
      if (c === "{" || c === "}") fail("Unexpected CSS block.")
      if (c === "(") depth++
      if (c === ")" && --depth < 0) fail("Unexpected closing parenthesis.")
      part += c
    }
  }
  if (root || part.trim() || !declarations.size) fail("Expected complete :root declarations.")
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
