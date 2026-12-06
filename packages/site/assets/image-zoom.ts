import { mountImageZoom } from "@docs-sdk-dev/web/image-zoom"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"

/** Let readers enlarge the images imageZoomTheme marked. */
export function mount(signal: AbortSignal) {
  mountImageZoom(signal, readClientLabels())
}
