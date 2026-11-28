import { buildProjectSite } from "@docs-sdk-dev/cli"
export { serveDev as serveSite } from "@docs-sdk-dev/cli"
export { type SiteTheme, type ThemeRegionProps } from "@docs-sdk-dev/solid"
export * from "./config.js"

export function buildSite(root = process.cwd()) {
  return buildProjectSite(root)
}
