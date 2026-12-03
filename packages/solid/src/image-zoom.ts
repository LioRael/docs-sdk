import { dynamic } from "@solidjs/web"
import type { SolidDocsTheme } from "./theme.js"

/**
 * Let readers enlarge content images. The default theme does not; compose this into a project theme:
 * `defineTheme({ extends: imageZoomTheme() })`. Each image is wrapped in a marker the Site client turns into a control
 * that opens the image in a dialog; without JavaScript the image is unchanged.
 */
export function imageZoomTheme(): SolidDocsTheme {
  return {
    renderers: {
      image: (props) =>
        dynamic(() => "span")({
          class: "docs-image-zoom",
          "data-docs-image-zoom": "",
          get children() {
            return props.renderDefault()
          },
        } as never),
    },
  }
}
