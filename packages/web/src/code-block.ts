export interface CodeSource {
  value: string
  language?: string
  title?: string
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

/** A range of the shown code with a message, such as a type or an error. Offsets are UTF-16 code units. */
export interface CodeAnnotation {
  readonly start: number
  readonly length: number
  readonly text: string
}

/** Type information for one code block. Offsets index into `code`, the code readers see. */
export interface CodeAnnotations {
  /** The code to show. Setup lines an author cut and query markers are gone. */
  readonly code: string
  /** The type of each identifier, shown when a reader points at it. */
  readonly hovers: readonly (CodeAnnotation & { readonly docs?: string })[]
  /** Types the author asked to show under their line. */
  readonly queries: readonly CodeAnnotation[]
  /** Errors the author expects, underlined and shown under their line. */
  readonly errors: readonly (CodeAnnotation & { readonly code?: number | string })[]
}

/** A fenced code block a code annotator may annotate. `meta` is the rest of the fence's info string. */
export interface CodeAnnotationInput {
  readonly code: string
  readonly language: string
  readonly meta: string
  /** The file the block comes from, for error messages. */
  readonly source?: string
}

/** Annotate a code block at build time, or return undefined to leave it as it is. */
export type CodeAnnotator = (input: CodeAnnotationInput) => CodeAnnotations | undefined
