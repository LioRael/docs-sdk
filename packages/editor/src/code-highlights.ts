import { codeText } from "./fenced-code.ts"

type Piece = { text: string; light?: string; dark?: string }
type CodeTokens = {
  editorCodeTokens(
    source: string,
    language: string,
    light?: string,
    dark?: string,
  ): Piece[][] | null
}
type Ink = { color: string; range: Range }

const moduleURL = "/__docs/workbench/code-tokens.js"
const hex = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
let load: Promise<CodeTokens | undefined> | undefined

/** Color text without replacing the editable nodes or touching the browser's undo stack. */
export function mountCodeHighlights(article: HTMLElement) {
  const doc = article.ownerDocument
  const registry = doc.defaultView?.CSS.highlights
  if (!registry || typeof Highlight === "undefined") return

  const life = new AbortController()
  const { signal } = life
  const style = doc.createElement("style")
  doc.head.append(style)
  const entries = new Map<HTMLElement, Ink[]>()
  const pending = new Set<HTMLElement>()
  let names: string[] = []
  let timer: ReturnType<typeof setTimeout> | undefined

  function paint() {
    const colors = new Map<string, Range[]>()
    for (const [pre, ink] of entries) {
      if (!article.contains(pre)) {
        entries.delete(pre)
        continue
      }
      for (const { color, range } of ink) {
        const ranges = colors.get(color)
        if (ranges) ranges.push(range)
        else colors.set(color, [range])
      }
    }
    for (const name of names) registry!.delete(name)
    names = []
    const rules: string[] = []
    for (const [color, ranges] of colors) {
      const name = "docs-dev-code-" + names.length
      const ink = new Highlight()
      for (const range of ranges) ink.add(range)
      registry!.set(name, ink)
      names.push(name)
      rules.push(`::highlight(${name}) { color: ${color}; }`)
    }
    style.textContent = rules.join("\n")
  }

  async function flush() {
    load ??= (import(/* @vite-ignore */ moduleURL) as Promise<CodeTokens>).catch(() => {
      load = undefined
      return undefined
    })
    const highlighter = await load
    if (!highlighter || signal.aborted) return
    for (const pre of pending) {
      entries.delete(pre)
      if (!article.contains(pre)) continue
      const language =
        pre.dataset.docsEditorFence?.slice(3).toLowerCase() ??
        [...(pre.firstElementChild?.classList ?? [])]
          .find((name) => name.startsWith("language-"))
          ?.slice(9)
      if (!language) continue
      const spans: { node: Text; offset: number }[] = []
      let source: string
      try {
        source = codeText(pre, (node, offset) => spans.push({ node, offset }))
      } catch {
        continue
      }
      if (source.length > 24_000) continue
      const { docsSyntaxLight, docsSyntaxDark } = doc.documentElement.dataset
      const lines = highlighter.editorCodeTokens(source, language, docsSyntaxLight, docsSyntaxDark)
      if (!lines) continue
      const ink: Ink[] = []
      let offset = 0
      let cursor = 0
      for (const line of lines) {
        for (const piece of line) {
          const start = offset
          offset += piece.text.length
          if (!piece.light || !piece.dark || !hex.test(piece.light) || !hex.test(piece.dark))
            continue
          const color = `light-dark(${piece.light}, ${piece.dark})`
          while (spans[cursor] && spans[cursor]!.offset + spans[cursor]!.node.length <= start)
            cursor++
          for (let i = cursor; i < spans.length; i++) {
            const span = spans[i]!
            if (span.offset >= offset) break
            const range = doc.createRange()
            range.setStart(span.node, Math.max(0, start - span.offset))
            range.setEnd(span.node, Math.min(span.node.length, offset - span.offset))
            ink.push({ color, range })
          }
        }
        offset++
      }
      entries.set(pre, ink)
    }
    pending.clear()
    paint()
  }

  function schedule() {
    const node = doc.getSelection()?.focusNode
    const pre = (node instanceof HTMLElement ? node : node?.parentElement)?.closest<HTMLElement>(
      'pre[data-docs-editor-field="code"]',
    )
    if (!pre) {
      if ([...entries.keys()].some((edited) => !article.contains(edited))) paint()
      return
    }
    pending.add(pre)
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), 45)
  }
  article.addEventListener(
    "input",
    (event) => {
      if (!event.isComposing) schedule()
    },
    { signal },
  )
  article.addEventListener("compositionend", schedule, { signal })

  return () => {
    life.abort()
    clearTimeout(timer)
    for (const name of names) registry.delete(name)
    style.remove()
  }
}
