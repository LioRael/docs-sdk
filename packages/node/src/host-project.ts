export { analyzeProjectSemantics, prepareProjectAnalysis } from "./project-analysis.js"
export { discoverConfig, type DiscoveredEntry, type ProjectDefinition } from "./load-config.js"
export {
  capture,
  captureExpected,
  createPageAssemblyCache,
  digest,
  editSnapshotInputs,
  loadProject,
  materializeSnapshot,
  navigationFiles,
  pagesDirectory,
  pageTitles,
  presentationRevision,
  project,
  projectPath,
  projectRedirects,
  projectRouteStyle,
  replaceSnapshotInput,
  type Snapshot,
  snapshotFiles,
  snapshotSourceMap,
  type SourceHostOptions,
  toolchainState,
  withProjectCode,
} from "./project.js"
export { StaleCommonJsModule } from "./project-commonjs.js"
export {
  componentProps,
  generateProjectDeclarations,
  projectDeclarations,
  type ProjectSymbol,
  projectSymbols,
  writeProjectDeclarations,
} from "./project-symbols.js"
export { projectAuthoringPaths } from "./project-discovery.js"

export { scopedThemeFile, sectionCompanion } from "./project-discovery.js"
