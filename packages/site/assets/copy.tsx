import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { render } from "@solidjs/web"
import { readClientLabels } from "./labels.ts"

export function mount(signal: AbortSignal, source?: HTMLElement) {
  const labels = readClientLabels()
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  for (const block of (source ?? document).querySelectorAll<HTMLPreElement>(
    source ? "pre" : ".prose pre:not([data-docs-example-source])",
  )) {
    const displayed = block.querySelector("code")?.textContent ?? block.textContent
    // The Markdown HTML projection appends one newline to a fenced block's authored value.
    const code = block.hasAttribute("data-docs-bound-code")
      ? displayed.replace(/\n$/, "")
      : displayed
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
      return (
        <CopyButton
          class={fumadocs ? "copy-button" : icon ? "copy copy-icon" : "copy"}
          text={code}
          copied={labels.copied}
          failed={labels.copyFailed}
          feedbackMs={uiFrame ? 1500 : 2000}
          render={(props, state) => {
            const label = () =>
              state.status === "copied"
                ? labels.copied
                : state.status === "failed"
                  ? labels.copyFailed
                  : labels.copyCode
            return (
              <button
                {...props}
                aria-label={fumadocs ? labels.copyCode : icon ? label() : undefined}
                data-copy-idle={fumadocs && state.status === "idle" ? "" : undefined}
              >
                {icon ? (
                  <svg
                    aria-hidden="true"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    {state.status === "copied" ? (
                      <path d="m20 6-11 11-5-5" />
                    ) : (
                      <>
                        <rect x="8" y="8" width="12" height="12" rx="2" />
                        <path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2" />
                      </>
                    )}
                  </svg>
                ) : (
                  label()
                )}
              </button>
            )
          }}
        />
      )
    }, host)
    signal.addEventListener("abort", dispose, { once: true })
  }
}
