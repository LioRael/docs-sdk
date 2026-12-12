import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import {
  codeCopyPlacement,
  codeCopyText,
  codeFrameAttribute,
  displayedCode,
} from "@docs-sdk-dev/web/code-block"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"

function highlightBlock(block: Element) {
  const code = block.querySelector("code")
  const runs = block.getAttribute("data-docs-tokens")
  if (!runs || !code || code.childElementCount) return
  const source = code.textContent
  const output = document.createDocumentFragment()
  let offset = 0
  for (const run of runs.split(",")) {
    const end = offset + parseInt(run.slice(1), 36)
    if (!(end > offset && end <= source.length)) return
    const text = source.slice(offset, end)
    if (run[0] === "7") output.append(text)
    else {
      const span = document.createElement("span")
      span.dataset.docsToken = run[0]
      span.textContent = text
      output.append(span)
    }
    offset = end
  }
  if (offset !== source.length) return
  code.replaceChildren(output)
  block.setAttribute("data-highlighted", "")
  block.removeAttribute("data-docs-tokens")
}

export function mount(signal: AbortSignal, source?: HTMLElement, onCopied?: () => void) {
  let observer: IntersectionObserver | undefined
  const labels = readClientLabels()
  const skin = document.documentElement.dataset.docsSkin
  const fumadocs = skin === "fumadocs"
  for (const block of (source ?? document).querySelectorAll<HTMLPreElement>(
    source ? "pre" : ".prose pre:not([data-docs-example-source])",
  )) {
    if (block.closest("[data-docs-native-code]")) continue
    if (block.hasAttribute("data-docs-tokens")) {
      if (typeof IntersectionObserver === "undefined") highlightBlock(block)
      else {
        observer ??= new IntersectionObserver(
          (entries, self) => {
            for (const { target, isIntersecting } of entries) {
              if (!isIntersecting || signal.aborted) continue
              self.unobserve(target)
              highlightBlock(target)
            }
          },
          { rootMargin: "600px 0px" },
        )
        observer.observe(block)
      }
    }
    const element = block.querySelector("code")
    const displayed = element ? displayedCode(element) : block.textContent
    const code = codeCopyText(displayed, block.hasAttribute("data-docs-bound-code"))
    const caption = block.previousElementSibling
    const titled = caption?.matches("figcaption")
    const frame = block.parentElement
    const uiFrame = frame?.hasAttribute(codeFrameAttribute)
    const icon = skin !== "fumadocs"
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
    const feedbackMs = uiFrame ? 1500 : 2000
    const dispose = render(
      () =>
        icon ? (
          <CopyCodeIcon
            text={code}
            label={labels.copyCode}
            copied={labels.copied}
            failed={labels.copyFailed}
            feedbackMs={feedbackMs}
            onCopied={onCopied}
          />
        ) : (
          <CopyButton
            class={fumadocs ? "copy-button" : "copy"}
            text={code}
            onCopied={onCopied}
            copied={labels.copied}
            failed={labels.copyFailed}
            feedbackMs={feedbackMs}
            render={(props, state) => (
              <button
                {...props}
                aria-label={fumadocs ? labels.copyCode : undefined}
                data-copy-idle={fumadocs && state.status === "idle" ? "" : undefined}
              >
                {copyFeedback(state.status, labels.copyCode, labels.copied, labels.copyFailed)}
              </button>
            )}
          />
        ),
      host,
    )
    signal.addEventListener("abort", dispose, { once: true })
  }
  if (observer) signal.addEventListener("abort", () => observer.disconnect(), { once: true })
}
