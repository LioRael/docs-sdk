import { createCodeBlockBehavior } from "@docs-sdk-dev/solid/content/code-block"
import { createSignal, onCleanup } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { readClientLabels } from "./labels.ts"

export function mount(signal: AbortSignal, source?: HTMLElement) {
  const labels = readClientLabels()
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  const status = document.createElement("span")
  status.className = "visually-hidden"
  status.setAttribute("role", "status")
  document.body.append(status)
  signal.addEventListener("abort", () => status.remove(), { once: true })
  for (const block of (source ?? document).querySelectorAll<HTMLPreElement>(source ? "pre" : ".prose pre:not([data-docs-example-source])")) {
    const displayed = block.querySelector("code")?.textContent ?? block.textContent
    // The Markdown HTML projection appends one newline to a fenced block's authored value.
    const code = block.hasAttribute("data-docs-bound-code") ? displayed.replace(/\n$/, "") : displayed
    const caption = block.previousElementSibling
    const titled = caption?.matches("figcaption")
    const frame = block.parentElement
    const uiFrame = frame?.hasAttribute("data-docs-code-frame")
    const icon = preset === "default" && (!titled || !block.hasAttribute("data-docs-code-text"))
    const host = document.createElement("span")
    if (fumadocs) {
      host.className = "fumadocs-code-controls"
      const frame = document.createElement("div")
      frame.className = "fumadocs-code"
      block.replaceWith(frame)
      frame.append(block, host)
    } else if (frame && uiFrame) {
      host.className = titled ? "code-copy-caption" : "code-copy-float"
      const container = titled && caption ? caption : frame
      container.append(host)
    } else {
      block.append(host)
      block.classList.add("has-copy")
    }
    const dispose = render(() => {
      const behavior = createCodeBlockBehavior(() => ({ value: code }))
      const [label, setLabel] = createSignal(labels.copyCode)
      let timer: ReturnType<typeof setTimeout>
      onCleanup(() => clearTimeout(timer))
      async function copy() {
        let message = labels.copied
        try { await behavior.copy() } catch { message = labels.copyFailed }
        if (signal.aborted) return
        status.textContent = message
        setLabel(message)
        clearTimeout(timer)
        timer = setTimeout(() => setLabel(labels.copyCode), uiFrame ? 1500 : 2000)
      }
      return <Button class={fumadocs ? "copy-button" : icon ? "copy copy-icon" : "copy"}
        aria-label={fumadocs ? labels.copyCode : icon ? label() : undefined}
        data-copy-idle={fumadocs && label() === labels.copyCode ? "" : undefined} onClick={copy}>
        {icon ? <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          {label() === labels.copied ? <path d="m20 6-11 11-5-5" />
            : <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2" /></>}
        </svg> : label()}
      </Button>
    }, host)
    signal.addEventListener("abort", dispose, { once: true })
  }
}
