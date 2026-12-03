import { hydrate, render } from "@solidjs/web"
import {
  Content,
  NativePageProvider,
  nativeContentKey,
  type NativePageProps,
} from "@docs-sdk-dev/solid/native-page"
import type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import loaders from "virtual:docs-native-loaders"
import { renderNativeFragment } from "./native-fragment.ts"

export async function mount(
  host: HTMLElement,
  signal: AbortSignal,
  initial: boolean,
  context?: IslandContext,
) {
  const loader = loaders[host.dataset.docsNativeModule!]
  if (!loader) return
  const { default: Page, body } = await loader()
  if (signal.aborted) return
  const page = JSON.parse(host.dataset.docsNativePage!) as NativePageProps["document"]
  const fragments = new Map(
    Array.from(host.querySelectorAll<HTMLElement>("[data-docs-native-fragment]"), (element) => [
      element.dataset.docsNativeFragment!,
      { html: element.innerHTML, canonical: element.hasAttribute("data-docs-native-body") },
    ]),
  )
  const scope: Parameters<typeof NativePageProvider>[0]["value"] = {
    page: { document: page, docsContext: context?.(page.route, undefined, signal) },
    render: renderNativeFragment,
    project({ content }) {
      const key = nativeContentKey(content, body)
      const fragment = fragments.get(key)
      if (!fragment)
        throw new Error(
          "Render semantic fragments during the native page's server render before activating them.",
        )
      return { key, ...fragment }
    },
  }
  const app = () => (
    <NativePageProvider value={scope}>
      <Page {...scope.page}>{fragments.get("body")?.canonical && <Content />}</Page>
    </NativePageProvider>
  )
  const renderId = host.dataset.docsNativeModule!
  const dispose = initial
    ? hydrate(app, host, { renderId })
    : render(app, host, [...host.childNodes], { renderId })
  signal.addEventListener("abort", dispose, { once: true })
}
