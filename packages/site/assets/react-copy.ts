import { createElement, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { CopyButton, CopyCode } from "@docs-sdk-dev/react/client"
import { codeCopyText, displayedCode } from "@docs-sdk-dev/web/code-block"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"

export function mountCopy(signal: AbortSignal) {
  if (signal.aborted) return
  const labels = readClientLabels()
  function enhance(button: HTMLElement, content: ReactNode) {
    const host = document.createElement("span")
    if (button.hasAttribute("data-docs-copy-page")) host.dataset.docsCopyPage = ""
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

  for (const frame of document.querySelectorAll("[data-docs-code-frame]")) {
    if (frame.closest("[data-docs-react-native]")) continue
    const block = frame.querySelector("pre")
    const button = frame.querySelector<HTMLElement>("button[data-copy-status]")
    if (!block || !button) continue
    const code = block.querySelector("code")
    const text = codeCopyText(
      code ? displayedCode(code) : block.textContent,
      block.hasAttribute("data-docs-bound-code"),
    )
    enhance(
      button,
      createElement(CopyCode, {
        text,
        label: labels.copyCode,
        copied: labels.copied,
        failed: labels.copyFailed,
        icon: button.classList.contains("copy-icon"),
      }),
    )
  }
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
