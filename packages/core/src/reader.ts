export * from "./document-reader.js"
export {
  createReferenceReader,
  createSemanticLoader,
  createSemanticReader,
  decodeSemanticShard,
  type Resolution,
  type RegisteredDimension,
  localeDimension,
  dimensionPersistenceBinding,
  createDimensionInspector,
  type ExternalReference,
  type TraceOptions,
  type TraceStep,
  type RelationQuery,
} from "@docs-sdk-dev/reader"
export * from "./navigation.js"
export * from "./edition-model.js"
export * from "./impact.js"
export * from "./contracts.js"
export * from "./search.js"
export * from "./artifacts.js"
export * from "./projection-catalog.js"
export { auditReferenceCoverage, type CoveragePage } from "./coverage.js"
export {
  navigationPath,
  selectNavigationView,
  defineOutline,
  semanticOutline,
  outlineTree,
  outlineViews,
  type OutlineDefinition,
  type OutlineProjection,
  type OutlineSetting,
  type OutlineBranch,
  type PublishedNavigation,
  type NavigationPlacement,
  type OutlineEntry,
  type OutlineContribution,
  type OutlineView,
} from "@docs-sdk-dev/reader"
