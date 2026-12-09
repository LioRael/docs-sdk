import { createEffect, createSignal, omit } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import type { ImageZoomLabels } from "@docs-sdk-dev/web/image-zoom"

export function ZoomImage(
  props: JSX.IntrinsicElements["img"] & { labels?: ImageZoomLabels },
): JSX.Element {
  const image = omit(props, "labels")
  const [host, setHost] = createSignal<HTMLSpanElement>()
  createEffect(
    () => [host(), props.labels, image.alt] as const,
    ([scope, labels]) => {
      if (!scope) return
      const lifetime = new AbortController()
      void import("@docs-sdk-dev/web/image-zoom").then(({ mountImageZoom }) =>
        mountImageZoom(
          lifetime.signal,
          labels ?? { enlargeImage: "Enlarge image", closeImage: "Close image" },
          scope,
        ),
      )
      return () => lifetime.abort()
    },
  )
  return dynamic(() => "span" as const)({
    ref: (element: HTMLSpanElement) => {
      setHost(element)
    },
    class: "docs-image-zoom",
    "data-docs-image-zoom": "",
    get children() {
      return dynamic(() => "img" as const)(image)
    },
  })
}
