export { listCatalog, openRegistry, type RegistryLocation } from "./registry-catalog.js"
export {
  applySourceResource,
  installPackageResource,
  previewSourceResource,
  type SourceResource,
} from "./registry-source.js"
export {
  applyScaffold,
  previewScaffold,
  type ScaffoldInput,
  writeScaffoldSource,
} from "./scaffold.js"
export {
  applyRegistry,
  listRegistry,
  previewRegistry,
  type RegistryInput,
} from "./template-registry.js"
export { captureThemePackage, themePackageName, themePackagePrefix } from "./theme-packages.js"
export async function installUniversalItem(
  ...args: Parameters<typeof import("./universal-registry.js").installUniversalItem>
) {
  return (await import("./universal-registry.js")).installUniversalItem(...args)
}
