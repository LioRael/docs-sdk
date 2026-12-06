import remarkMdx from "remark-mdx"
import { markdownParser } from "./markdown-parser.js"
import { pageBodyOffset } from "./pages.js"

const createMdxParser = () => markdownParser().use(remarkMdx)
let mdx: ReturnType<typeof createMdxParser> | undefined
export const parseMdx = (text: string) => (mdx ??= createMdxParser()).parse(text)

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
