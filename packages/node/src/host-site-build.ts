export {
  type BuildOptions,
  type BuildPhaseProfile,
  buildPhases,
  buildSnapshot,
  startBuildPhase,
} from "./build.js"
export { openCompilationStores } from "./projection-cache.js"
export { annotateDocuments } from "./code-annotations.js"
export {
  type OgCacheObservation,
  prepareMetadata,
  type PublishedMetadata,
} from "./metadata-publication.js"
export {
  assetFiles,
  brokenLinkMessage,
  checkSite,
  type OutputBuilders,
  preparePublication,
  prepareDevRoute,
  publicationOptions,
  publish,
  siteAccessAssets,
  siteAccessFile,
  siteBasePath,
  siteRoot,
  siteSettings,
  siteTitle,
  type StoredSiteAccess,
  validateSemantics,
  withDelivery,
} from "./web.js"
export {
  type CodePresentation,
  type SiteAssets,
  type SiteAuthPresentation,
  type SitePageRenderInput,
  type SiteRender,
  type SiteRenderTheme,
  type SiteSsrInput,
  type SiteStyleFeature,
  type WithWeb,
} from "./web-adapter.js"
export {
  applyArchive,
  archivedPages,
  previewArchive,
  applyWorkbench,
  previewWorkbench,
  renderWorkbenchDraft,
  scaffoldWorkbenchSource,
  workbenchSource,
  workbenchSettings,
  inlineWorkbenchSource,
  sidebarWorkbenchDraft,
} from "./workbench.js"
export { hasPassiveThemeSlots } from "./theme-markup-analysis.js"
export {
  devConfigDraft,
  patchDevConfig,
  previewDevConfig,
  readDevConfig,
  readDevLayout,
  saveDevConfig,
  saveDevLayout,
} from "./dev-config.js"

export { createSidebarPage, organizeSidebar } from "./sidebar-organization.js"
