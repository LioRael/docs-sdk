import { readClientLabels } from "./labels.ts"

interface Mermaid {
  initialize(config: object): void
  render(id: string, source: string, container: HTMLElement): Promise<{ svg: string }>
}

export function mount(script: HTMLScriptElement) {
  const runtime = () => (window as Window & { mermaid?: Mermaid }).mermaid
  const draw = async () => {
    const mermaid = runtime()
    if (!mermaid) return
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true,
      flowchart: { htmlLabels: false } })
    const label = readClientLabels().diagramSource
    for (const [index, code] of [...document.querySelectorAll(".prose pre > code.language-mermaid")].entries()) {
      const block = code.parentElement!
      const scratch = document.createElement("div")
      block.after(scratch)
      let url: string | undefined
      try {
        const { svg } = await mermaid.render(`docs-mermaid-${index}`, code.textContent ?? "", scratch)
        const img = new Image()
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
        img.src = url
        await img.decode()
        img.alt = new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("title")?.textContent || "Mermaid"
        img.style.maxWidth = "100%"
        const source = document.createElement("details")
        const summary = document.createElement("summary")
        summary.textContent = label
        block.before(img, source)
        source.append(summary, block)
      } catch { /* Keep the original fence readable when rendering fails. */ }
      finally {
        scratch.remove()
        if (url) URL.revokeObjectURL(url)
      }
    }
  }
  if (runtime()) void draw()
  else script.addEventListener("load", draw, { once: true })
}
