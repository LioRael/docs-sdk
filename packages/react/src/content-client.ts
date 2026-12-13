"use client"

export { CodeBlock, createCodeBlockBehavior, type CodeSource } from "./code-block.js"
export {
  Accordion,
  CodeGroup,
  ContentTabs,
  createAccordionBehavior,
  createContentTabsBehavior,
  createChoiceBehavior,
  createSegmentedControlBehavior,
  SegmentedControl,
} from "./choices.js"
export {
  ApiReference,
  FileTree,
  Heading,
  MediaZoom,
  PackageInstall,
  Playground,
  createFileTreeBehavior,
  createMediaZoomBehavior,
} from "./content-interactive.js"
export { VariantPlayground, usePlaygroundBehavior } from "./playground.js"
export { ReferencePreview, createReferencePreviewBehavior } from "./reference-parts.js"
export { useReferencePreview } from "./reference.js"
export { ApiRequestPanel, useApiRequestBehavior } from "./api-request.js"
export {
  Callout,
  Cards,
  FileList,
  Media,
  Reference,
  Steps,
  Table,
  TypeTable,
} from "./content-primitives.js"
export { createHeadingBehavior } from "@docs-sdk-dev/web/anchor-navigation"
export {
  createPlaygroundStore as createPlaygroundBehavior,
  type PlaygroundValue,
} from "@docs-sdk-dev/web/playground"
export {
  createReferenceBehavior,
  classifyLink,
  type ReferenceTarget,
  type ResolvedReference,
} from "@docs-sdk-dev/web/reference"
export {
  createApiRequestBehavior,
  buildRequest,
  initialValues,
  parameterKey,
  credentialKey,
  type BuiltRequest,
  type PanelProps,
  type RequestSnapshot,
} from "@docs-sdk-dev/web/api-request"

export type PreviewSlotProps = import("@docs-sdk-dev/web/playground").PreviewSlotProps<
  import("react").ReactNode
>
export type PreviewSlots = import("@docs-sdk-dev/web/playground").PreviewSlots<
  import("react").ReactNode
>
