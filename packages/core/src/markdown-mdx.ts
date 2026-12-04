import remarkMdx from "remark-mdx"
import { markdownParser } from "./markdown-parser.js"
import { pageBodyOffset } from "./pages.js"

const createMdxParser = () => markdownParser().use(remarkMdx)
let mdx: ReturnType<typeof createMdxParser> | undefined
export const parseMdx = (text: string) => (mdx ??= createMdxParser()).parse(text)

export function maskMdxFrontmatter(source: string, file: string) {
  const offset = pageBodyOffset(source, file)
  // Keep original lines and UTF-16 offsets for diagnostics, losses and source slices.
  return offset ? source.slice(0, offset).replace(/[^\r\n]/g, " ") + source.slice(offset) : source
}

export interface MdxSourceOptions {
  file?: string
  page?: boolean
}
