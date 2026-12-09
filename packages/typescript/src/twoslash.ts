import { createRequire } from "node:module"
import { join, resolve } from "node:path"
import type ts from "typescript"
import { createTwoslasher, TwoslashError } from "twoslash"
import { DocsError } from "@docs-sdk-dev/core"

/** A range of the shown code with a message. Offsets are UTF-16 code units. */
export interface TwoslashAnnotation {
  start: number
  length: number
  text: string
}

/** What Twoslash found in one code block, in the shape the Site's code annotations take. */
export interface TwoslashAnnotations {
  code: string
  hovers: (TwoslashAnnotation & { docs?: string })[]
  queries: TwoslashAnnotation[]
  errors: (TwoslashAnnotation & { code?: number | string })[]
}

export interface TwoslashOptions {
  /** The folder whose `node_modules` code blocks import from. Defaults to the current working directory. */
  root?: string
  /**
   * Compiler options for every block, on top of Twoslash's defaults (strict, ESNext). When the project has
   * `@types/node`, blocks also see Node's types. A block can override them with a Twoslash compiler-option comment, such as one that sets `jsx` to `react-jsx`.
   */
  compilerOptions?: ts.CompilerOptions
}

const extensions: Record<string, string> = {
  ts: "ts",
  typescript: "ts",
  tsx: "tsx",
  mts: "mts",
  cts: "cts",
  js: "js",
  javascript: "js",
  jsx: "jsx",
  mjs: "mjs",
  cjs: "cjs",
}

/** True when a fence's info string opts the block into Twoslash: it names the `twoslash` flag. */
export const isTwoslashMeta = (meta: string) => /(?:^|\s)twoslash(?:\s|$)/.test(meta)

function hasNodeTypes(root: string) {
  try {
    createRequire(join(root, "package.json")).resolve("@types/node/package.json")
    return true
  } catch {
    return false
  }
}

/**
 * Create a code annotator that runs Twoslash on each TypeScript or JavaScript block whose fence says `twoslash`.
 * Readers see each identifier's type, queried types, and the errors a block declares.
 * A block with an error it does not declare fails the build, so published examples type-check.
 */
export function createTwoslashAnnotator(options: TwoslashOptions = {}) {
  const root = resolve(options.root ?? process.cwd())
  const twoslash = createTwoslasher({
    vfsRoot: root,
    compilerOptions: {
      ...(hasNodeTypes(root) && { types: ["node"] }),
      ...options.compilerOptions,
    },
  })
  const cache = new Map<string, TwoslashAnnotations>()
  return function annotate(input: {
    code: string
    language: string
    meta: string
    source?: string
  }): TwoslashAnnotations | undefined {
    const extension = extensions[input.language]
    if (!extension || !isTwoslashMeta(input.meta)) return undefined
    const key = `${extension}\n${input.code}`
    const cached = cache.get(key)
    if (cached) return cached
    let result: ReturnType<typeof twoslash>
    try {
      result = twoslash(input.code, extension)
    } catch (error) {
      if (!(error instanceof TwoslashError)) throw error
      throw new DocsError(
        "DOCS_TWOSLASH",
        [
          `Twoslash could not check a ${input.language} block: ${error.title}.`,
          error.description,
          error.recommendation,
        ]
          .filter(Boolean)
          .join("\n"),
        { source: input.source },
      )
    }
    const annotations: TwoslashAnnotations = {
      code: result.code,
      hovers: result.hovers.map(({ start, length, text, docs }) => ({
        start,
        length,
        text,
        ...(docs && { docs }),
      })),
      queries: result.queries.map(({ start, length, text }) => ({ start, length, text })),
      errors: result.errors.map(({ start, length, text, code }) => ({
        start,
        length,
        text,
        ...(code !== undefined && { code }),
      })),
    }
    cache.set(key, annotations)
    return annotations
  }
}
