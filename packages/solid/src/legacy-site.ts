import { type ResolvedTheme } from "@docs-sdk-dev/core/theme"

import { type Document } from "@docs-sdk-dev/core"
export type { SolidDocsTheme as SiteTheme, ThemeRegionProps, DocsLayoutProps } from "./theme.js"
export interface CodePresentation {
  light: import("@docs-sdk-dev/core/theme").SyntaxPalette
  dark: import("@docs-sdk-dev/core/theme").SyntaxPalette
  lineNumbers: boolean
}
export type SiteRenderTheme = Pick<ResolvedTheme, "appearance" | "density" | "contrast" | "preset"> & { code: CodePresentation }
type Assets = {
  theme?: SiteRenderTheme
  script: string
  styles: string[]
  diagramScript?: string
}
/**
 * `site.title` names the site in page titles and the header. `site.root` is the validated site URL without a trailing
 * slash; with it, pages name absolute canonical and hreflang links.
 */
type Render = (document: Document, documents: Document[], revision: string, assets: Assets, site: {
  preferences?: import("@docs-sdk-dev/core/document-reader").Manifest["preferences"]
  root?: string
  title: string
  labels?: Record<string, Record<string, string>>
  search?: Record<string, string>
  editUrl?: string
  image?: string
  sidebar?: "all" | "section" | "window" | "auto"
  titles?: Record<string, import("@docs-sdk-dev/core").LocalizedText>
  dimensions?: readonly string[]
  editions?: import("@docs-sdk-dev/core").EditionPolicy
}) => string
/** Frameworks other than Solid that a component's web module can use; each brings its own mount runtime. */
type IslandFramework = "react" | "vue" | "svelte"
type ComponentModules = Readonly<Record<string, {
  module: string
  framework?: IslandFramework
}>>
/** Record every source module a build bundled, so a cached build can prove its inputs are unchanged. */
type ModuleSource = (file: string, phase: "load" | "cache") => {
  readonly text: string
  revision: string
  bytes?: () => Uint8Array
} | undefined
/**
 * Build the Solid renderer and client bundle into `stage`. With `cache`, a previous build is reused when the toolchain
 * revision, this adapter, the declared examples and every bundled source module are unchanged; any edit to a bundled
 * file is a miss. The stylesheet is written after reuse, so it never affects the cache.
 */
export async function buildSite(root: string, stage: string, css?: string, examples?: readonly string[], cache?: {
  directory: string
  toolchain: string
}, options?: {
  resolvedTheme?: ResolvedTheme
  components?: ComponentModules
  theme?: string
  themePackage?: string
  themeClientPackage?: string
  math?: boolean
  diagrams?: boolean
  moduleSource?: ModuleSource
  prepareSourceRoot?: (directory: string) => Promise<void>
}): Promise<{
  render: Render
  assets: {
    script: string
    styles: string[]
    theme: SiteRenderTheme
    diagramScript: string | undefined
  }
  examples: Set<string>
  cache: "hit" | "miss" | "off"
  identity: string
  capturedInputs: Record<string, string | null>
  search: typeof searchFiles
}> {
  return (await legacySiteModule("adapter")).buildSite(root, stage, css, examples, cache, options)
}
export { searchFields, type SiteSearchRecord, type SearchFilterOptions } from "@docs-sdk-dev/web/search-contract"
import type { SiteSearchRecord } from "@docs-sdk-dev/web/search-contract"
/**
 * The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
 * box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
 * result shows; agents read the full index (search.json) instead.
 */
export async function searchFiles(records: readonly SiteSearchRecord[], options?: {
  labels?: Readonly<Record<string, string>>
}): Promise<Map<string, Uint8Array>> {
  return (await legacySiteModule("adapter")).searchFiles(records, options)
}

async function legacySiteModule(entry: "adapter" | "workbench-bundle") {
  const site = "@docs-sdk-dev/site"
  try { return await import(site + "/" + entry) }
  catch (error) {
    if (!(error instanceof Error && "code" in error &&
      (error.code === "ERR_MODULE_NOT_FOUND" && error.message.startsWith("Cannot find package '@docs-sdk-dev/site'") ||
       error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED" && error.message.includes("@docs-sdk-dev/site")))) throw error
    const old = "@docs-sdk-dev/site-solid"
    return import(entry === "adapter" ? old : old + "/workbench")
  }
}

export async function legacyWorkbench(): Promise<string> {
  return (await legacySiteModule("workbench-bundle")).buildWorkbench()
}
