import remarkMdx from "remark-mdx"
import { markdownParser } from "./markdown-parser.js"
import { valueTokenPattern } from "./values.js"
import { pageBodyOffset } from "./pages.js"

const createMdxParser = () => markdownParser().use(remarkMdx)
let mdx: ReturnType<typeof createMdxParser> | undefined
export function parseMdx(text: string) {
  const parser = (mdx ??= createMdxParser())
  const tokens = valueTokenPattern(true)
  if (!tokens.test(text)) return parser.parse(text)
  let open = 0xe000
  while (text.includes(String.fromCharCode(open))) open++
  let close = open + 1
  while (text.includes(String.fromCharCode(close))) close++
  const opening = String.fromCharCode(open)
  const closing = String.fromCharCode(close)
  // Treat Docs value tokens as Markdown text while preserving the original UTF-16 positions.
  const tree = parser.parse(
    text.replace(
      valueTokenPattern(true),
      (_, qualified?: string, bare?: string) =>
        opening.repeat(2) + (qualified ?? bare ?? "") + closing.repeat(2),
    ),
  )
  function restore(node: object) {
    for (const key of Object.keys(node)) {
      const value: unknown = Reflect.get(node, key)
      if (typeof value === "string" && value.includes(opening))
        Reflect.set(node, key, value.replaceAll(opening, "{").replaceAll(closing, "}"))
      else if (value && typeof value === "object") restore(value)
    }
  }
  restore(tree)
  return tree
}

/** MDX parses a double-brace identifier as an object expression. Only this exact form is a Value. */
export function mdxNamedValue(expression: string) {
  return /^\{\s*([a-zA-Z_][\w]*)\s*\}$/.exec(expression)?.[1]
}

export function maskMdxFrontmatter(source: string, file: string) {
  const offset = pageBodyOffset(source, file)
  // Keep original lines and UTF-16 offsets for diagnostics, losses and source slices.
  return offset ? source.slice(0, offset).replace(/[^\r\n]/g, " ") + source.slice(offset) : source
}

export interface MdxSourceOptions {
  file?: string
  page?: boolean
}
