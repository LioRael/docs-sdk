"use client"

import { createElement, useEffect, useState, type ReactNode } from "react"
import { mountAskAi } from "@docs-sdk-dev/web/ask-ai"
import { mountBanner } from "@docs-sdk-dev/web/banner"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { mountImageZoom, type ImageZoomLabels } from "@docs-sdk-dev/web/image-zoom"
import { copyPageMarkdown } from "@docs-sdk-dev/web/page-actions"
import { CopyButton } from "./copy.js"

function useMount(mount: (signal: AbortSignal) => void, dependencies: readonly unknown[] = []) {
  useEffect(() => {
    const controller = new AbortController()
    mount(controller.signal)
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies)
}

/** Enables zoom for the page's marked images. Renders nothing. */
export function ImageZoomClient({ labels }: { labels: ImageZoomLabels }): null {
  useMount((signal) => mountImageZoom(signal, labels))
  return null
}

/** Shows the banner's dismiss button and remembers a dismissal. Renders nothing. */
export function BannerClient(): null {
  useMount(mountBanner)
  return null
}

/** Wires the Ask AI dialog, sending the page's reading context with each question. Renders nothing. */
export function AskAiClient({
  context,
  base,
}: {
  context: Record<string, string>
  base?: string
}): null {
  const key = JSON.stringify(context)
  useMount((signal) => mountAskAi(signal, { context: () => context, base }), [key, base])
  return null
}

/** Copies the page's published Markdown. Hidden until scripts run, since copying needs one. */
export function CopyPageButton({
  markdown,
  label,
  copied,
  failed,
  className,
}: {
  markdown: string
  label: string
  copied: string
  failed: string
  className: string
}): ReactNode {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return createElement(CopyButton, {
    text: markdown,
    copied,
    failed,
    write: () => copyPageMarkdown(markdown),
    className,
    render: (props, { status }) =>
      createElement(
        "button",
        { ...props, "data-docs-copy-page": "", hidden: !ready },
        createElement("span", null, copyFeedback(status, label, copied, failed)),
      ),
  })
}
