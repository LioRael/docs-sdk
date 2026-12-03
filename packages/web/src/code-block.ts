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
