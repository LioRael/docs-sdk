import { createElement, Fragment } from "react"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import type { ReactDocsTheme } from "./theme.js"
import { ImageZoomClient } from "./plugin-clients.js"

export interface ImageZoomOptions {
  /** Replacements for the control names, by locale or language. */
  labels?: Record<string, Partial<Record<"enlargeImage" | "closeImage", string>>>
}

/**
 * Let readers enlarge content images, with the same markup and stylesheet as the Site plugin:
 * `defineTheme({ extends: imageZoomTheme() })`. Each image opens in a dialog; linked images keep their link, and
 * without JavaScript images are unchanged.
 */
export function imageZoomTheme(options: ImageZoomOptions = {}): ReactDocsTheme {
  return {
    renderers: {
      image: (props) => {
        const labels = labelsFor(
          props.context.locale,
          options.labels as Record<string, Record<string, string>> | undefined,
        )
        return createElement(
          Fragment,
          null,
          createElement(
            "span",
            { className: "docs-image-zoom", "data-docs-image-zoom": "" },
            props.renderDefault(),
          ),
          createElement(ImageZoomClient, {
            labels: { enlargeImage: labels.enlargeImage, closeImage: labels.closeImage },
          }),
        )
      },
    },
  }
}
