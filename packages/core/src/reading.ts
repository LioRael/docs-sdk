// Reading hosts use these projections without loading the authoring compiler.
export {
  createEditions,
  editionChoiceText,
  editionParts,
  englishEditionText,
  type EditionSwitcher,
  type EditionText,
} from "./edition-model.js"
export { documentMarkdown, sectionMarkdown } from "./markdown-projection.js"

export { resolveExampleAsset } from "./example-convention.js"
export { packageInstallCommands } from "./package-install.js"
export { exampleModuleKey, webExampleVariants } from "./source-reference.js"
