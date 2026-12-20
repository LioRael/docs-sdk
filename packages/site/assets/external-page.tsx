import "./external-page-theme.css"
import { createSignal, Show } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"

export function mount(signal: AbortSignal) {
  for (const host of document.querySelectorAll<HTMLElement>('[data-docs-widget="external-page"]')) {
    const props = JSON.parse(host.dataset.docsProps!) as {
      title: string
      url: string
      scripts: boolean
    }
    const url = new URL(
      props.url.startsWith("/")
        ? (document.documentElement.dataset.docsRoot ?? "/") + props.url.slice(1)
        : props.url,
      location.origin,
    )
    if (url.protocol !== "https:" && !(url.origin === location.origin && url.protocol === "http:"))
      continue
    const dispose = render(() => {
      const [open, setOpen] = createSignal(false)
      return (
        <>
          <Button aria-expanded={open() ? "true" : "false"} onClick={() => setOpen(!open())}>
            {open() ? "Close interactive page" : "Open interactive page"}
          </Button>
          <Show when={open()}>
            <iframe
              title={props.title}
              src={url.href}
              sandbox={props.scripts ? "allow-scripts" : ""}
              referrerpolicy="no-referrer"
              data-docs-external-page-frame=""
            />
          </Show>
        </>
      )
    }, host)
    signal.addEventListener("abort", dispose, { once: true })
  }
}
