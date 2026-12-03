import { dynamic } from "@solidjs/web"
import type { NativeContentProjection } from "@docs-sdk-dev/solid/native-page"
import { nativeBodyAttribute } from "@docs-sdk-dev/web/renderers"

const Fragment = dynamic(() => "div" as const)

export function renderNativeFragment(projection: NativeContentProjection) {
  return Fragment({
    class: "docs-native-content",
    "data-docs-native-fragment": projection.key,
    [nativeBodyAttribute]: projection.canonical ? "" : undefined,
    innerHTML: projection.html,
  })
}
