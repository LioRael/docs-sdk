import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import {
  codeCopyPlacement,
  codeCopyText,
  codeFrameAttribute,
  displayedCode,
} from "@docs-sdk-dev/web/code-block"
import { copyFeedback, copyIcon } from "@docs-sdk-dev/web/copy"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

export function mount(signal: AbortSignal, source?: HTMLElement, onCopied?: () => void) {
  const labels = readClientLabels()
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  for (const block of (source ?? document).querySelectorAll<HTMLPreElement>(
    source ? "pre" : ".prose pre:not([data-docs-example-source])",
  )) {
    const element = block.querySelector("code")
    const displayed = element ? displayedCode(element) : block.textContent
    const code = codeCopyText(displayed, block.hasAttribute("data-docs-bound-code"))
    const caption = block.previousElementSibling
    const titled = caption?.matches("figcaption")
    const frame = block.parentElement
    const uiFrame = frame?.hasAttribute(codeFrameAttribute)
    const icon = preset === "default" && (!titled || !block.hasAttribute("data-docs-code-text"))
    const host = document.createElement("span")
    if (fumadocs) {
      host.className = "fumadocs-code-controls"
      const frame = document.createElement("div")
      frame.className = "fumadocs-code"
      block.replaceWith(frame)
      frame.append(block, host)
    } else if (frame && uiFrame) {
      host.className = titled ? codeCopyPlacement.caption : codeCopyPlacement.floating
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
          onCopied={onCopied}
          copied={labels.copied}
          failed={labels.copyFailed}
          feedbackMs={uiFrame ? 1500 : 2000}
          render={(props, state) => {
            const label = () =>
              copyFeedback(state.status, labels.copyCode, labels.copied, labels.copyFailed)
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
                    viewBox={copyIcon.viewBox}
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    {state.status === "copied" ? (
                      <path d={copyIcon.confirm} />
                    ) : (
                      <>
                        <rect {...copyIcon.front} />
                        <path d={copyIcon.outline} />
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
