import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

interface Mermaid {
  initialize(config: object): void
  render(id: string, source: string, container: HTMLElement): Promise<{ svg: string }>
}

let nextDiagramId = 0

export function mount(script: HTMLScriptElement, signal: AbortSignal) {
  const runtime = () => (window as Window & { mermaid?: Mermaid }).mermaid
  const draw = async () => {
    const mermaid = runtime()
    if (!mermaid) return
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      flowchart: { htmlLabels: false },
    })
    const label = readClientLabels().diagramSource
    for (const code of document.querySelectorAll(".prose pre > code.language-mermaid")) {
      if (signal.aborted) break
      const block = code.parentElement!
      const sourceBlock = block.closest("[data-docs-code-frame]") ?? block
      const scratch = document.createElement("div")
      sourceBlock.after(scratch)
      let url: string | undefined
      try {
        const { svg } = await mermaid.render(
          `docs-mermaid-${nextDiagramId++}`,
          code.textContent ?? "",
          scratch,
        )
        const img = new Image()
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
        img.src = url
        await img.decode()
        if (signal.aborted) break
        img.alt =
          new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("title")
            ?.textContent || "Mermaid"
        img.style.maxWidth = "100%"
        const source = document.createElement("details")
        const summary = document.createElement("summary")
        summary.textContent = label
        sourceBlock.before(img, source)
        source.append(summary, sourceBlock)
      } catch {
        /* Keep the original fence readable when rendering fails. */
      } finally {
        scratch.remove()
        if (url) URL.revokeObjectURL(url)
      }
    }
  }
  if (runtime()) void draw()
  else script.addEventListener("load", draw, { once: true, signal })
}
