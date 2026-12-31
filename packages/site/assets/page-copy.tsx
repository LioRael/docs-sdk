import { shareProps } from "@docs-sdk-dev/web/internal/share-page"
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"

/** Replace each page's script-only Copy page placeholder with a button that copies the page's published Markdown. */
export function mount(signal: AbortSignal, onCopied?: () => void) {
  const labels = readClientLabels()
  const shares = document.querySelectorAll<HTMLElement>(
    "[data-docs-page-actions] [data-docs-share-page]",
  )
  if (shares.length)
    void import("@docs-sdk-dev/solid/internal/share-page").then(({ SharePageButton }) => {
      if (signal.aborted) return
      for (const button of shares) {
        const host = document.createElement("span")
        host.dataset.docsShareHost = ""
        button.replaceWith(host)
        const dispose = render(() => <SharePageButton {...shareProps(button, labels)} />, host)
        signal.addEventListener(
          "abort",
          () => {
            dispose()
            host.replaceWith(button)
          },
          { once: true },
        )
      }
    })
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
