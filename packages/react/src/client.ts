"use client"

export {
  DocsProvider,
  useDocsRuntime,
  useDocsSearch,
  useDocument,
  useContextValue,
} from "./runtime.js"
export { CodeBlock, createCodeBlockBehavior, type CodeSource } from "./code-block.js"
export { ThemeSwitcher } from "./appearance.js"
export { CopyButton, CopyCode } from "./copy.js"
export { RegisteredIslands, ScrollSpy, useIslands } from "./reading.js"
export {
  activateContentIsland,
  createIslandLoader,
  createComponentIslandLoader,
  defineIslandAdapter,
} from "@docs-sdk-dev/web/island-adapter"
export { createContextBridge } from "@docs-sdk-dev/web/context-bridge"
export { ContextSurface, useIslandContext, useBoundContext } from "./context.js"
export {
  Search,
  SearchDialog,
  SectionSearch,
  type SearchDialogProps,
  type SectionSearchProps,
} from "./search.js"
export {
  Accordion,
  CodeGroup,
  ContentTabs,
  createChoiceBehavior,
  createDimensionBehavior,
} from "./choices.js"
export { DimensionPicker, DimensionSelect } from "./dimension-picker.js"
export { InteractiveNavigationTree } from "./navigation-tree.js"
export { Playground, VariantPlayground } from "./playground.js"
export { ReferencePreview } from "./reference.js"
export {
  readingAction,
  createDocsAgent,
  createDocumentNavigationActions,
  createPlaygroundActions,
} from "@docs-sdk-dev/web/agent"
export type { DocumentTarget } from "@docs-sdk-dev/web/agent"
export type { IslandResource } from "@docs-sdk-dev/web/islands"
