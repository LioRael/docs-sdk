import { splitTextRanges } from "./text-ranges.js"
export interface CodeSource {
  value: string
  language?: string
  title?: string
}

export function packageInstallCommandParts(command: string) {
  const manager = /^(?:npm|pnpm|yarn|bun)(?=[ \t])/.exec(command)?.[0]
  return { manager, args: manager ? command.slice(manager.length) : command }
}

export const codeFrameAttribute = "data-docs-code-frame"
export const codeCopyPlacement = {
  caption: "code-copy-caption",
  floating: "code-copy-float",
} as const

export function isPlainCode(language?: string) {
  return !language || /^(?:ansi|text|txt|plaintext)$/i.test(language)
}

export function defaultCodeLineNumbers(language: string | undefined, code: string) {
  return !isPlainCode(language) && code.includes("\n")
}

export function codeCopyText(projected: string, bound: boolean) {
  // Markdown adds a newline to the fence projection, after the authored text.
  return bound ? projected.replace(/\n$/, "") : projected
}

export function codeLineIndex(lines: readonly string[], number: number) {
  return Number.isInteger(number) && number > 0 && number <= lines.length ? number - 1 : undefined
}

export function codeBlockLines(source: CodeSource) {
  return source.value.split("\n")
}

export function createCodeBlockStore(
  source: () => CodeSource,
  write = (text: string) => navigator.clipboard.writeText(text),
) {
  type State = { collapsed: boolean; selectedLine?: number }
  let state: Readonly<State> = { collapsed: false }
  const listeners = new Set<() => void>()
  const update = (next: State) => {
    if (next.collapsed === state.collapsed && next.selectedLine === state.selectedLine) return
    state = next
    for (const listener of listeners) listener()
  }
  const lines = () => codeBlockLines(source())
  return {
    source,
    write,
    lines,
    copy: () => write(source().value),
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setCollapsed(collapsed: boolean) {
      update({ ...state, collapsed })
    },
    selectLine(line: number) {
      if (codeLineIndex(lines(), line) === undefined) return false
      update({ collapsed: false, selectedLine: line })
      return true
    },
  }
}

/** Marks text inside a code block that annotates the code, such as a queried type, so copying leaves it out. */
export const codeAnnotationAttribute = "data-docs-code-annotation"

/** The text a reader copies from a rendered code block: its code, without annotations. */
export function displayedCode(code: Element) {
  if (!code.querySelector(`[${codeAnnotationAttribute}]`)) return code.textContent ?? ""
  const copy = code.cloneNode(true) as Element
  for (const note of copy.querySelectorAll(`[${codeAnnotationAttribute}]`)) note.remove()
  return copy.textContent ?? ""
}

import type { CodeAnnotations } from "@docs-sdk-dev/core"

/** A run of one code token, with the type a reader can see for it and whether an expected error covers it. */
export interface AnnotatedCodePiece<Token extends { text: string }> {
  readonly token: Token
  /** The part of the token's text in this run. */
  readonly text: string
  readonly type?: { readonly text: string; readonly docs?: string }
  readonly error?: true
}

/** A queried type or an expected error, shown under its line and indented to its column. */
export interface AnnotatedCodeNote {
  readonly kind: "query" | "error"
  readonly lines: readonly string[]
}

export interface AnnotatedCodeLine<Token extends { text: string }> {
  readonly pieces: readonly AnnotatedCodePiece<Token>[]
  readonly notes: readonly AnnotatedCodeNote[]
}

/**
 * Split annotated code into lines of runs a renderer can wrap: each run has at most one type and one error state.
 * `tokens` are the highlighted tokens of each line, whose text joins to that line; without them each line is one run.
 */
export function annotatedCodeLines<Token extends { text: string } = { text: string }>(
  annotations: CodeAnnotations,
  tokens?: readonly (readonly Token[])[],
): AnnotatedCodeLine<Token>[] {
  const source = annotations.code.split("\n")
  const lines = tokens ?? source.map((text) => [{ text } as Token])
  const { hovers, errors, notes: explanations = [] } = annotations
  const ranges = [
    ...hovers.map((hover) => ({ ...hover, kind: "hover" as const })),
    ...explanations.map((note) => ({ ...note, kind: "note" as const })),
    ...errors.map((error) => ({ ...error, kind: "error" as const })),
  ]
  let lineStart = 0
  return lines.map((line, index) => {
    const start = lineStart
    const end = start + source[index]!.length
    lineStart = end + 1
    const runs = splitTextRanges(start, end - start, ranges)
    const pieces: AnnotatedCodePiece<Token>[] = []
    let runIndex = 0
    let position = start
    for (const token of line) {
      const tokenStart = position
      const tokenEnd = position + token.text.length
      while (position < tokenEnd) {
        const run = runs[runIndex]
        const next = Math.min(tokenEnd, run?.end ?? tokenEnd)
        const active = run?.ranges ?? []
        const matching = active.filter((range) => range.kind === "hover")
        const descriptions = active
          .filter((range) => range.kind === "note")
          .map((note) => note.text)
        const docs = [...matching.map((hover) => hover.docs), ...descriptions]
          .filter(Boolean)
          .join("\n\n")
        const type =
          matching.length || docs
            ? {
                text: matching.map((hover) => hover.text).join("\n"),
                ...(docs && { docs }),
              }
            : undefined
        pieces.push({
          token,
          text: token.text.slice(position - tokenStart, next - tokenStart),
          ...(type && { type }),
          ...(active.some((range) => range.kind === "error") && { error: true as const }),
        })
        position = next
        if (next === run?.end) runIndex++
      }
    }
    const notes = [
      ...annotations.queries.map((query) => ({ ...query, kind: "query" as const, marker: "^ " })),
      ...errors.map((error) => ({
        ...error,
        kind: "error" as const,
        marker: "",
        text: error.code === undefined ? error.text : `${error.text} (${error.code})`,
      })),
    ]
      .filter((note) => note.start >= start && note.start <= end)
      .map((note) => {
        const indent = " ".repeat(note.start - start)
        return {
          kind: note.kind,
          lines: (note.marker + note.text)
            .split("\n")
            .map((text, line) => indent + (line ? " ".repeat(note.marker.length) : "") + text),
        }
      })
    return { pieces, notes }
  })
}

export type {
  CodeAnnotation,
  CodeAnnotationInput,
  CodeAnnotations,
  CodeAnnotator,
} from "@docs-sdk-dev/core"
