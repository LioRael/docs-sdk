export * from "./reader.js"
export * from "./semantic.js"
export * from "./model.js"
export * from "./publication.js"
export * from "./projection-catalog.js"
export {
  decodeArtifactInventory,
  diffArtifacts,
  isPublicationPath,
  type ArtifactInventory,
} from "./artifacts.js"
export * from "./module.js"
export * from "./references.js"
export * from "./open-docs.js"
export * from "./navigation-view.js"
export * from "./presentation.js"
export {
  defineOutline,
  outlineTree,
  outlineViews,
  semanticOutline,
  selectPublishedOutline,
  validateOutlineSetting,
  type OutlineBranch,
  type OutlineContribution,
  type OutlineDefinition,
  type OutlineDocument,
  type OutlineEntry,
  type OutlineProjection,
  type OutlineSetting,
  type OutlineView,
  type ProjectedOutline,
} from "./outline.js"
export {
  availableContextValues,
  dimensionValueIds,
  type DimensionValueId,
  type DimensionValue,
  defineDimensions,
  validateContext,
  type ContextPolicy,
  type Dimension,
  type DimensionRole,
  localeDimension,
  type DimensionDefinitions,
  type DimensionSelection,
  type PreferenceChoices,
} from "./dimensions.js"
export * from "./directory-navigation.js"
export * from "./context-store.js"
export {
  createPersistenceRuntime,
  definePersistenceAdapter,
  validPersistenceId,
  validPersistencePolicy,
  type ContextPersistenceBinding,
  type ContextScopeIdentity,
  type ContextScopeKind,
  type PersistenceAdapter,
  type PersistenceAdapterContext,
  type PersistenceAdapterId,
  type PersistenceDiagnostic,
  type PersistenceMigration,
  type PersistenceOptions,
  type PersistencePolicy,
  type PersistenceRuntime,
  type PersistenceRuntimeOptions,
  type PersistenceSlot,
  type PersistenceSnapshot,
  type PublishedPersistencePolicy,
} from "./persistence.js"

export {
  createDimensionInspector,
  createDimensionRegistry,
  createDimensionRuntime,
  dimensionPersistenceBinding,
  resolveDocumentContext,
  type DimensionDeclaration,
  type DimensionInspection,
  type DimensionOwner,
  type DimensionPublication,
  type DimensionReason,
  type DimensionRequest,
  type DimensionStatus,
  type PublishedDimensionPolicy,
  type RegisteredDimension,
} from "./dimension-runtime.js"
export * from "./context-search.js"

export { createDocumentSelector } from "./document-selection.js"

export {
  all,
  any,
  match,
  not,
  matchesCondition,
  selectContextProjection,
  conditionReferences,
  documentApplies,
  type Condition,
  type ConditionMatch,
} from "./condition.js"
