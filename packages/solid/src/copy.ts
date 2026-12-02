import { createParts, type Parts } from "@ui-sdk/solid/primitive"
import { copyPrimitive } from "@docs-sdk-dev/web/copy"

type CopyButtonPart = Parts<typeof copyPrimitive, { root: "button" }>["Root"]
export const CopyButton: CopyButtonPart = createParts(copyPrimitive, { root: "button" }).Root
