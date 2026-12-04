export * from "./model.js"
export * from "./code-annotations.js"
export {
  defineAccess,
  createAccessSession,
  type AccessDefinition,
  type AccessResource,
  type AccessRule,
} from "./access.js"
export {
  buildNavigation,
  createNavigation,
  documentParts,
  editSource,
  editionLabel,
  localeAlternates,
  pageOutline,
  scopeBreadcrumbs,
  type EditionLink,
  type Navigation,
  type NavigationOptions,
  type OutlineItem,
  type ScopeBreadcrumb,
} from "./navigation.js"
export * from "./edition-model.js"
export * from "./impact.js"
export * from "./contracts.js"
export {
  buildSearchIndex,
  indexSearchRecords,
  searchRecords,
  createSearchRecordBuilder,
  evaluateRetrieval,
  evaluateAnswers,
  type SearchRecord,
  type RetrievalQuestion,
  type RetrievalDataset,
  type EvaluationAnswers,
} from "./search.js"
export { auditReferenceCoverage, type CoveragePage } from "./coverage.js"
export * from "./template.js"
export * from "./outputs.js"
export * from "./semantic.js"
export * from "./operations.js"
export * from "./events.js"
export * from "./pages.js"
export * from "./metadata.js"
export {
  defineMetadata,
  metadataDefinition,
  metadataImageReferences,
  type MetadataDefinition,
} from "./metadata-authoring.js"
export * from "./og.js"
export * from "./editions.js"
export {
  analyzeDerivations,
  filterDerivations,
  type ContentDerivation,
  type DerivationAcknowledgements,
  type DerivationEndpoint,
  type DerivationFilter,
  type DerivationOptions,
  type DerivationRow,
  type DerivationSource,
  type DerivationStatus,
  type RevisionKind,
} from "./content-derivation.js"
export {
  markdownAsMdx,
  materializeFumadocsConditions,
  inspectMdx,
  markdownDependencies,
  contextualMarkdown,
  markdownLinks,
  semanticComponents,
  type ResolveMdxFact,
  type ResolveDocumentInclude,
  type ResolvePackageInclude,
  type MdxConstruct,
} from "./markdown.js"
export * from "./providers.js"
export * from "./extraction.js"
export * from "./components.js"
export * from "./frontmatter.js"

export * from "./schema.js"
export * from "./diagnostics.js"

export * from "./source-reference.js"

export * from "./navigation-builder.js"
export { dimensionContext, documentDimensions, scopedContext } from "./dimension-context.js"
export {
  type DimensionDefinitions,
  type Dimension,
  type DimensionRole,
  localeDimension,
} from "@docs-sdk-dev/reader"
export {
  defineDimensions,
  fromNavigation,
  publishedDimensionValueIds,
  type AuthorDimensionDefinitions,
  type DerivedDimensionValues,
  type DimensionValueResources,
  type DimensionSelection,
} from "./dimension-values.js"
export * from "./context.js"
export * from "./values.js"

export {
  createGenerationCache,
  defineDerivedSection,
  type GenerationPlan,
  type GenerationRevision,
} from "./generation.js"

export {
  planAccessView,
  publicAccessView,
  requestAccessView,
  type AccessView,
  type AccessViewPlan,
} from "./access-view.js"
