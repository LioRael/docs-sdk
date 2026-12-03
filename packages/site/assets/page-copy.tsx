import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/labels"

/** Replace each page's script-only Copy page placeholder with a button that copies the page's published Markdown. */
export function mount(signal: AbortSignal) {
  const labels = readClientLabels()
  for (const placeholder of document.querySelectorAll<HTMLButtonElement>(
    "[data-docs-page-actions] [data-docs-copy-page]",
  )) {
    const url = placeholder.closest<HTMLElement>("[data-docs-page-actions]")?.dataset.docsMarkdown
    if (!url) continue
    const host = document.createElement("span")
    host.dataset.docsCopyPage = ""
    placeholder.replaceWith(host)
    const dispose = render(
      () => (
        <CopyButton
          class="page-action"
          text={url}
          copied={labels.copied}
          failed={labels.copyFailed}
          write={() => copyPageMarkdown(url)}
          render={(props, state) => (
            <button {...props}>
              {copyFeedback(state.status, labels.copyPage, labels.copied, labels.copyFailed)}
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
