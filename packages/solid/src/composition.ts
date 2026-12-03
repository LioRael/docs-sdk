import { createMemo, type Accessor } from "solid-js"
import { composeView, type DocumentView } from "@docs-sdk-dev/core/content"

export function useComposedView(
  view: Accessor<DocumentView>,
  reader: Accessor<Parameters<typeof composeView>[1]>,
  extensions?: Parameters<typeof composeView>[2],
) {
  return createMemo(() => composeView(view(), reader(), extensions))
}
