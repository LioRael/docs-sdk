import { createElement, Fragment, useState } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import { ApiRequestWidget } from "@docs-sdk-dev/react/client"
import "@docs-sdk-dev/web/internal/api-request.css"

function ExternalPage({ title, url, scripts }: { title: string; url: string; scripts: boolean }) {
  const [open, setOpen] = useState(false)
  return createElement(
    Fragment,
    null,
    createElement(
      Button,
      { "aria-expanded": open, onClick: () => setOpen(!open) },
      open ? "Close interactive page" : "Open interactive page",
    ),
    open &&
      createElement("iframe", {
        title,
        src: url,
        sandbox: scripts ? "allow-scripts" : "",
        referrerPolicy: "no-referrer",
        style: { display: "block", width: "100%", minHeight: "28rem", border: 0 },
      }),
  )
}

export function mountWidgets(signal: AbortSignal) {
  if (signal.aborted) return
  for (const host of document.querySelectorAll<HTMLElement>(
    '[data-docs-widget="api-request"], [data-docs-widget="external-page"]',
  )) {
    if (host.closest("[data-docs-react-native]")) continue
    const raw = host.dataset.docsProps
    if (!raw) continue
    const content =
      host.dataset.docsWidget === "api-request"
        ? createElement(ApiRequestWidget, { raw })
        : externalPage(raw)
    if (!content) continue
    const root = createRoot(host)
    root.render(content)
    signal.addEventListener("abort", () => root.unmount(), { once: true })
  }
}

function externalPage(raw: string) {
  const props = JSON.parse(raw) as { title: string; url: string; scripts: boolean }
  const base = document.documentElement.dataset.docsRoot ?? "/"
  const url = new URL(
    props.url.startsWith("/") ? base + props.url.slice(1) : props.url,
    location.origin,
  )
  if (url.protocol !== "https:" && !(url.origin === location.origin && url.protocol === "http:"))
    return
  return createElement(ExternalPage, { ...props, url: url.href })
}
