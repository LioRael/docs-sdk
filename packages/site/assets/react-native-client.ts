import { createElement } from "react"
import { hydrateRoot } from "react-dom/client"
import type { NativePageProps } from "@docs-sdk-dev/react/server"
import loaders from "virtual:docs-react-native-loaders"

export async function mount(host: HTMLElement, signal: AbortSignal) {
  const key = host.dataset.docsReactNative
  const load = key && loaders[key]
  if (!load) return
  const { default: Page } = await load()
  if (signal.aborted) return
  const properties = JSON.parse(host.dataset.docsNativeProperties ?? "{}") as Pick<
    NativePageProps,
    "document" | "context"
  >
  const body = host.querySelector("[data-docs-react-native-body]")
  const root = hydrateRoot(
    host,
    createElement(Page, {
      ...properties,
      children: body
        ? createElement("div", {
            "data-docs-react-native-body": "",
            dangerouslySetInnerHTML: { __html: body.innerHTML },
          })
        : undefined,
    }),
    { identifierPrefix: key },
  )
  signal.addEventListener("abort", () => root.unmount(), { once: true })
}
