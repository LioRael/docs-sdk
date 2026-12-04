import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

interface Mermaid {
  initialize(config: object): void
  render(id: string, source: string, container: HTMLElement): Promise<{ svg: string }>
}

let nextDiagramId = 0
let loading: Promise<Mermaid> | undefined

function runtime(source: string) {
  const windowRuntime = () => (window as Window & { mermaid?: Mermaid }).mermaid
  const existing = windowRuntime()
  if (existing) return Promise.resolve(existing)
  loading ??= new Promise<Mermaid>((resolve, reject) => {
    const script = document.createElement("script")
    script.dataset.docsMermaidRuntime = ""
    script.src = source
    script.onload = () => {
      const loaded = windowRuntime()
      if (loaded) resolve(loaded)
      else reject(new Error("Mermaid did not initialize"))
    }
    script.onerror = () => reject(new Error("Could not load Mermaid"))
    document.head.append(script)
  }).catch((error) => {
    loading = undefined
    throw error
  })
  return loading
}

export function mount(source: string, signal: AbortSignal) {
  const blocks = Array.from(
    document.querySelectorAll<HTMLElement>(".prose pre > code.language-mermaid"),
  )
  if (!blocks.length) return
  const root = document.documentElement.dataset.docsRoot ?? "/"
  const url = new URL(source.slice(1), new URL(root, location.origin))

  const draw = async () => {
    const mermaid = await runtime(url.href)
    if (signal.aborted) return
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      flowchart: { htmlLabels: false },
    })
    const label = readClientLabels().diagramSource
    for (const code of blocks) {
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
  const render = () => {
    // The source fence stays readable if the optional runtime is unavailable.
    void draw().catch(() => {})
  }
  if (typeof IntersectionObserver !== "function") {
    render()
    return
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (signal.aborted || !entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      render()
    },
    { rootMargin: "240px" },
  )
  signal.addEventListener("abort", () => observer.disconnect(), { once: true })
  for (const block of blocks) observer.observe(block)
}
