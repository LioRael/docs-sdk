import { createElement, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { shareProps } from "@docs-sdk-dev/web/internal/share-page"
import { SharePageButton } from "@docs-sdk-dev/react/internal/share-page"
import { CopyButton, CopyCode } from "@docs-sdk-dev/react/client"
import { mountCodeCopy } from "./code-copy.ts"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"

export function mountCopy(signal: AbortSignal) {
  if (signal.aborted) return
  const labels = readClientLabels()
  function enhance(button: HTMLElement, content: ReactNode) {
    const host = document.createElement("span")
    if (button.hasAttribute("data-docs-copy-page")) host.dataset.docsCopyPage = ""
    else host.dataset.docsShareHost = ""
    button.replaceWith(host)
    const root = createRoot(host)
    root.render(content)
    signal.addEventListener(
      "abort",
      () => {
        root.unmount()
        host.replaceWith(button)
      },
      { once: true },
    )
  }

  mountCodeCopy(signal, undefined, (host, text, icon, feedbackMs) => {
    const root = createRoot(host)
    root.render(
      icon
        ? createElement(CopyCode, {
            text,
            label: labels.copyCode,
            copied: labels.copied,
            failed: labels.copyFailed,
            icon,
          })
        : createElement(CopyButton, {
            text,
            className: "copy-button",
            feedbackMs,
            copied: labels.copied,
            failed: labels.copyFailed,
            render: (props, { status }) =>
              createElement(
                "button",
                {
                  ...props,
                  "aria-label": labels.copyCode,
                  "data-copy-idle": status === "idle" ? "" : undefined,
                },
                copyFeedback(status, labels.copyCode, labels.copied, labels.copyFailed),
              ),
          }),
    )
    return () => root.unmount()
  })
  for (const button of document.querySelectorAll<HTMLElement>(
    "[data-docs-page-actions] [data-docs-share-page]",
  ))
    enhance(button, createElement(SharePageButton, shareProps(button, labels)))
  for (const button of document.querySelectorAll<HTMLElement>("[data-docs-copy-page]")) {
    const url = button.closest<HTMLElement>("[data-docs-page-actions]")?.dataset.docsMarkdown
    if (!url) continue
    const label = button.textContent || labels.copyPage
    enhance(
      button,
      createElement(CopyButton, {
        text: url,
        className: button.className,
        copied: labels.copied,
        failed: labels.copyFailed,
        write: () => copyPageMarkdown(url),
        render: (props, { status }) =>
          createElement(
            "button",
            props,
            copyFeedback(status, label, labels.copied, labels.copyFailed),
          ),
      }),
    )
  }
}
