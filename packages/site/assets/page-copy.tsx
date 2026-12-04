import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

/** Replace each page's script-only Copy page placeholder with a button that copies the page's published Markdown. */
export function mount(signal: AbortSignal, onCopied?: () => void) {
  const labels = readClientLabels()
  for (const placeholder of document.querySelectorAll<HTMLButtonElement>(
    "[data-docs-page-actions] [data-docs-copy-page]",
  )) {
    const url = placeholder.closest<HTMLElement>("[data-docs-page-actions]")?.dataset.docsMarkdown
    if (!url) continue
    const label = placeholder.textContent || labels.copyPage
    const inOutline = placeholder.classList.contains("outline-action")
    const host = document.createElement("span")
    host.dataset.docsCopyPage = ""
    placeholder.replaceWith(host)
    const dispose = render(
      () => (
        <CopyButton
          class={placeholder.className}
          text={url}
          onCopied={onCopied}
          copied={labels.copied}
          failed={labels.copyFailed}
          write={() => copyPageMarkdown(url)}
          render={(props, state) => (
            <button {...props}>
              {inOutline && (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <rect x="8" y="8" width="12" height="12" rx="2" />
                  <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
                </svg>
              )}
              <span>{copyFeedback(state.status, label, labels.copied, labels.copyFailed)}</span>
            </button>
          )}
        />
      ),
      host,
    )
    signal.addEventListener(
      "abort",
      () => {
        dispose()
        host.replaceWith(placeholder)
      },
      { once: true },
    )
  }
}
