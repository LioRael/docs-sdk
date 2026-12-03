"use client"

import { useMemo, useRef } from "react"
import {
  createIslandLoader,
  defineIslandAdapter,
  useIslandContext,
  useIslands,
} from "@docs-sdk-dev/react/client"

import { vuePreview } from "../site/vue-preview"

const registry = {
  Counter: createIslandLoader(
    defineIslandAdapter<typeof import("../site/counter")>({
      id: "solid-counter",
      async mount({ host, module }) {
        const { render } = await import("@solidjs/web")
        return { dispose: render(() => module.default(), host) }
      },
    }),
    () => import("../site/counter"),
  ),
  VueCounter: createIslandLoader(
    defineIslandAdapter<typeof import("../site/vue-counter.vue")>({
      id: vuePreview.adapter,
      async mount({ host, module }) {
        const { createApp } = await import("vue")
        const app = createApp(module.default)
        app.mount(host)
        return { dispose: () => app.unmount() }
      },
      async hydrate({ host, module }) {
        const { createSSRApp } = await import("vue")
        const app = createSSRApp(module.default)
        app.mount(host)
        return { dispose: () => app.unmount() }
      },
    }),
    () => import("../site/vue-counter.vue"),
    { revision: vuePreview.revision },
  ),
  SvelteCounter: createIslandLoader(
    defineIslandAdapter<typeof import("../site/svelte-counter.svelte")>({
      id: "svelte-counter",
      async mount({ host, module }) {
        const { mount, unmount } = await import("svelte")
        const instance = mount(module.default, { target: host })
        return {
          dispose: () => {
            void unmount(instance)
          },
        }
      },
    }),
    () => import("../site/svelte-counter.svelte"),
  ),
}
const activateLabel = (name: string) =>
  `Open ${name === "Counter" ? "Solid" : name.replace("Counter", "")} counter`

export function PreviewBindings() {
  const root = useRef<HTMLElement | null>(null)
  const context = useIslandContext()
  const options = useMemo<Parameters<typeof useIslands>[2]>(
    () => ({
      activateLabel,
      context:
        context &&
        ((name, wrapper, signal) =>
          context(name, undefined, signal, {
            section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
              .docsContextSection,
          })),
    }),
    [context],
  )
  useIslands(root, registry, options)
  return (
    <span
      hidden
      ref={(element) => {
        root.current = element?.closest<HTMLElement>("[data-docs-page]") ?? null
      }}
    />
  )
}
