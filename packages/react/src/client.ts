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
export { SharePageButton } from "./share-page.js"
export { CopyButton, CopyCode } from "./copy.js"
export { Document, useCurrentDocument, type PublishedDocument } from "./document-client.js"
export { Outline, OutlineLink, useOutline, ScrollSpy } from "./outline.js"
export {
  Reading,
  createReadingPreferences,
  useReadingProgress,
  observeReadingProgress,
  RegisteredIslands,
  useIslands,
} from "./reading.js"
export { Feedback, createFeedbackBehavior } from "./feedback.js"
export {
  activateContentIsland,
  createIslandLoader,
  createComponentIslandLoader,
  defineIslandAdapter,
} from "@docs-sdk-dev/web/island-adapter"
export { createContextBridge } from "@docs-sdk-dev/web/context-bridge"
export {
  ContextSurface,
  PersistenceProvider,
  useIslandContext,
  useBoundContext,
  type ContextSurfaceProps,
} from "./context.js"
export {
  Search,
  SearchDialog,
  SectionSearch,
  useSearchBehavior,
  useRuntimeSearchBehavior,
  createSearchStore,
  type SearchBehaviorOptions,
  type SearchSnapshot,
  type SearchDialogProps,
  type SectionSearchProps,
} from "./search.js"
export {
  Accordion,
  CodeGroup,
  ContentTabs,
  createAccordionBehavior,
  createChoiceBehavior,
  createDimensionBehavior,
  createSegmentedControlBehavior,
  SegmentedControl,
} from "./choices.js"
export {
  Dimension,
  DimensionPicker,
  DimensionSelect,
  DimensionSelectParts,
  useDimensionBehavior,
  DocumentDimensionPicker,
  ContextDimensionPicker,
  BoundDimensionPicker,
} from "./dimension-picker.js"
export {
  InteractiveNavigationTree,
  NavigationTreeParts,
  useNavigationTreeModel,
  visibleTreeRows,
  type InteractiveNavigationTreeProps,
} from "./navigation-tree.js"
export { ApiRequestWidget } from "./api-request-widget.js"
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
