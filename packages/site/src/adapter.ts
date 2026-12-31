import {
  digest,
  adapterCacheRevision,
  type ModuleSource,
  lookup,
  cssDependencies,
  modulesPlugin,
  includePackageManifests,
  prune,
} from "./adapter-cache.js"
import { readFile, realpath, mkdir, writeFile, cp, rm, rename, readdir } from "node:fs/promises"
import {
  type SiteViteConfig,
  type SiteVitePhase,
  customizeSiteVite,
  cacheDiagnostic,
} from "./vite-options.js"
import {
  type ExamplePreviews,
  type NativeModule,
  type ThemePluginEntry,
  frameworkPlugins,
  reactIslandsPlugin,
  nativePagePlugin,
  examplePreviewsPlugin,
  themePlugin,
  persistencePlugin,
  mathPlugin,
  examplesPlugin,
  componentsPlugin,
  clientFeaturesOption,
  clientFeaturesPlugin,
  omitBuiltInStyleImports,
  type ClientFeature,
  islandRuntimesPlugin,
  islandRuntime,
} from "./adapter-virtual-modules.js"
import { adapterVirtualModulesRevision } from "./adapter-virtual-modules.js"
import { type ThemeConfig, type ThemeTokens, resolveTheme } from "@docs-sdk-dev/core/theme"
import type { WebComponentModules } from "@docs-sdk-dev/node/internal/web-build"
import { join, sep, relative, posix, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { islandRuntimeSource } from "@docs-sdk-dev/node/internal/web-build"
import { capturedModules } from "./adapter-inputs.js"
import { adapterInputsRevision } from "./adapter-inputs.js"
import type { InlineConfig, Manifest } from "vite"
import { DocsError } from "@docs-sdk-dev/core"
import { randomUUID } from "node:crypto"
import type {
  SiteRender as Render,
  SiteRenderTheme,
  SiteStyleFeature,
} from "@docs-sdk-dev/node/internal/site-build"
import {
  compileGeneratedStyle,
  rendererStylePlan,
  featureRuleOwners,
  needsWholeRendererStyles,
  partitionRendererStylesheet,
} from "./style-graph.js"
import { themeStyles } from "./adapter-theme.js"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { createRequire } from "node:module"
import { staticChunkClosure } from "./chunk-closure.js"
import type { IslandResource, IslandResourceFile } from "@docs-sdk-dev/web/islands"
import { annotateDocuments } from "@docs-sdk-dev/node/internal/site-build"
import { prepareSiteSsrBundle, type SiteSsrInput, prepareSiteSsr } from "./server-renderer.js"
import { openStart, prepareStart, startFile, startSourceRevision } from "./start.js"
import { searchFiles, searchWriterRevision } from "./adapter-search.js"
export { searchFiles, type SiteSearchRecord, type SearchFilterOptions } from "./adapter-search.js"

export { openSiteSsr, type SiteSsrInput } from "./server-renderer.js"
export type {
  SitePageRenderInput,
  SiteRenderTheme,
  CodePresentation,
} from "@docs-sdk-dev/node/internal/site-build"

const adapterRevision = digest(
  JSON.stringify([
    digest(await readFile(new URL(import.meta.url))),
    adapterCacheRevision,
    adapterInputsRevision,
    adapterVirtualModulesRevision,
    startSourceRevision,
  ]),
)

/**
 * Build the Solid renderer and client bundle into `stage`. With `cache`, a previous build is reused when the toolchain
 * revision, this adapter, the declared examples and every bundled source module are unchanged; any edit to a bundled
 * file is a miss. The stylesheet is written after reuse, so it never affects the cache.
 */
export async function buildSiteAssets(
  root: string,
  stage: string,
  css?: string,
  examples: readonly string[] = [],
  cache?: { directory: string; toolchain: string },
  options: {
    renderer?: "solid" | "react"
    vite?: SiteViteConfig
    dev?: boolean
    liveThemeStyles?: boolean
    protected?: boolean
    exampleSources?: readonly string[]
    examplePreviews?: ExamplePreviews
    themeConfig?: ThemeConfig
    local?: { layout?: boolean; page?: boolean; renderers?: boolean; client?: boolean }
    components?: WebComponentModules
    [clientFeaturesOption]?: {
      required: readonly ClientFeature[]
      withTheme?: readonly ClientFeature[]
    }
    nativePages?: readonly NativeModule[]
    persistenceModules?: readonly string[]
    themePlugins?: readonly ThemePluginEntry[]
    scopedThemes?: readonly (readonly [string, string])[]
    theme?: string
    themePackage?: string
    themeClientPackage?: string
    math?: boolean
    diagrams?: boolean
    moduleSource?: ModuleSource
    prepareSourceRoot?: (directory: string) => Promise<void>
  } = {},
) {
  const server = join(stage, "server")
  const output = join(stage, "public")
  const rendererModule = pathToFileURL(join(server, "render.mjs")).href
  const builtInStyles = (options.themeConfig?.cssMode ?? "extend") === "extend"
  const framework = options.renderer ?? "solid"
  const react = framework === "react"
  const renderer = fileURLToPath(
    new URL(react ? "../assets/react-render.ts" : "../assets/render.tsx", import.meta.url),
  )
  const client = fileURLToPath(
    new URL(react ? "../assets/react-client.ts" : "../assets/client.tsx", import.meta.url),
  )
  const projectRoot = await realpath(root)
  if (options.vite) cache = undefined
  let devProxy: Readonly<Record<string, string>> | undefined
  const mode = "production"
  let envDir = projectRoot
  if (options.moduleSource) {
    envDir = join(stage, "environment")
    await mkdir(envDir, { recursive: true })
    for (const name of [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`]) {
      const input = options.moduleSource(join(projectRoot, name), "cache")
      if (input) await writeFile(join(envDir, name), input.bytes?.() ?? input.text)
    }
  }
  const common = {
    root: projectRoot,
    envDir,
    mode,
    configFile: false as const,
    logLevel: "silent" as const,
    publicDir: false as const,
  }
  const vite = await import("vite")
  const recordGraph = process.env.DOCS_SDK_WEB_BUILD_GRAPH === "1"
  const environment = cache && vite.loadEnv(mode, envDir)
  // Compiler plugins run in Node, outside the bundle, so the key records their installed versions instead.
  const compilers = await frameworkPlugins(projectRoot, options.components ?? {})
  const examplePreviews = options.protected ? {} : (options.examplePreviews ?? {})
  const nativePages = options.nativePages ?? []
  const hasThemeModules = !!(
    options.theme ||
    options.scopedThemes?.length ||
    options.themePlugins?.length ||
    options.themePackage ||
    options.themeClientPackage
  )
  const hydrateNative = nativePages.some(([, interactive]) => interactive)
  const runtimes = new Set(
    Object.values(options.components ?? {}).map(({ framework = "solid" as const }) => framework),
  )
  const runtimeRevisions =
    cache &&
    (await Promise.all(
      [...runtimes]
        .sort()
        .map(async (framework) => [framework, digest(await islandRuntimeSource(framework))]),
    ))
  const key =
    cache &&
    digest(
      JSON.stringify({
        format: 3,
        renderer: framework,
        builtInStyles,
        recordGraph,
        capturedModules: !!options.moduleSource,
        sourceRoot: !!options.prepareSourceRoot,
        adapter: adapterRevision,
        islandRuntimes: runtimeRevisions,
        toolchain: cache.toolchain,
        theme: options.theme,
        themePlugins: options.themePlugins,
        scopedThemes: options.scopedThemes,
        local: options.local,
        themePackage: options.themePackage,
        themeClientPackage: options.themeClientPackage,
        math: !!options.math,
        root,
        runtime: [
          process.versions.node,
          process.platform,
          process.arch,
          process.env.NODE_ENV ?? "production",
        ],
        environment: Object.entries(environment!).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        examples: [...new Set(examples)].sort(),
        exampleSources: [...new Set(options.exampleSources ?? [])].sort(),
        examplePreviews: Object.entries(examplePreviews).sort(([a], [b]) => a.localeCompare(b)),
        components: Object.entries(options.components ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)),
        nativePages,
        clientFeatures: options[clientFeaturesOption],
        persistenceModules: options.persistenceModules,
        compilers: compilers.map((compiler) => [compiler.framework, compiler.revision]),
      }),
    )
  const slot = cache && key ? join(cache.directory, key) : undefined
  let status: "hit" | "miss" | "off" = cache ? "miss" : "off"
  const compiledExamples = new Set<string>()
  const found = slot ? await lookup(slot, options.moduleSource) : null
  let inputs: Record<string, string | null>
  if (found) {
    inputs = found.captured
    await cp(join(found.directory, "server"), server, { recursive: true })
    await cp(join(found.directory, "public"), output, { recursive: true })
    status = "hit"
  } else {
    const { build } = vite
    const useSolid = !react || runtimes.has("solid")
    const required = [
      ...(react ? ["@docs-sdk-dev/react/server", "react", "react-dom/server"] : []),
      ...(useSolid ? ["@solidjs/vite-plugin", "@solidjs/web", "solid-js"] : []),
      ...(!react ? ["@docs-sdk-dev/solid/theme", "@ui-sdk/solid/button"] : []),
    ]
    const require = createRequire(join(projectRoot, "package.json"))
    const adapterRequire = createRequire(import.meta.url)
    for (const dependency of required) {
      try {
        require.resolve(dependency)
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "MODULE_NOT_FOUND"
        ))
          throw error
        try {
          adapterRequire.resolve(dependency)
          continue
        } catch (cause) {
          if (!(
            cause &&
            typeof cause === "object" &&
            "code" in cause &&
            cause.code === "MODULE_NOT_FOUND"
          ))
            throw cause
        }
        const name = dependency
          .split("/")
          .slice(0, dependency.startsWith("@") ? 2 : 1)
          .join("/")
        throw new DocsError(
          "DOCS_SITE_INVALID",
          `Install ${name} to use this Site renderer and its configured islands.`,
          { field: "site.renderer" },
        )
      }
    }
    const solid = useSolid ? (await import("@solidjs/vite-plugin")).default : undefined
    // Keep .cts in Vite’s CommonJS pipeline so module.exports is available to default imports.
    const solidOptions = { exclude: /(?:\.cts|\/assets\/react-[^/]+\.tsx)$/ }
    const trackCss = !!slot || !!options.prepareSourceRoot
    const modules = new Set<string>()
    const captured = new Map<string, string>()
    const probes = new Map<string, string | null>()
    const staged = new Map<string, string>()
    if (options.prepareSourceRoot) {
      const directory = join(stage, "sources")
      await mkdir(directory)
      common.root = await realpath(directory)
      await options.prepareSourceRoot(common.root)
    }
    function projectPath(file: string) {
      return common.root !== projectRoot && file.startsWith(common.root + sep)
        ? join(projectRoot, relative(common.root, file))
        : file
    }
    const source = options.moduleSource
    const inputPlugin = capturedModules(
      source && ((file, phase) => source(projectPath(file), phase)),
      captured,
      probes,
      stage,
      staged,
      projectPath,
    )
    async function buildPhase(target: SiteVitePhase["target"], config: InlineConfig) {
      if (react)
        config.oxc = { jsx: { runtime: "automatic", importSource: "react", development: false } }
      const tailored = await customizeSiteVite(
        options.vite,
        {
          command: options.dev ? "serve" : "build",
          mode,
          target,
        },
        { ...common, ...config },
      )
      if (
        target === "client" &&
        tailored.server?.proxy &&
        Object.keys(tailored.server.proxy).length
      ) {
        if (options.protected)
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "Site proxy prefixes cannot be combined with request-authorized Site delivery.",
            {
              field: "site.vite.server.proxy",
            },
          )
        devProxy = Object.fromEntries(
          Object.entries(tailored.server.proxy).filter(
            (pair): pair is [string, string] => typeof pair[1] === "string",
          ),
        )
      }
      const result = await build(tailored)
      if (recordGraph) {
        const chunks = (Array.isArray(result) ? result : [result]).flatMap((bundle) =>
          "output" in bundle
            ? bundle.output.flatMap((chunk) =>
                chunk.type === "chunk"
                  ? [
                      {
                        file: chunk.fileName,
                        imports: chunk.imports,
                        dynamicImports: chunk.dynamicImports,
                        modules: Object.fromEntries(
                          Object.entries(chunk.modules).map(([id, module]) => [
                            id.replaceAll(sep, "/").replace(common.root + "/", ""),
                            module.renderedLength,
                          ]),
                        ),
                      },
                    ]
                  : [],
              )
            : [],
        )
        await mkdir(server, { recursive: true })
        await writeFile(join(server, `graph-${target}.json`), JSON.stringify(chunks))
      }
      return result
    }
    const ssr = await buildPhase("server", {
      // The static host mounts HTML URLs. CSS resources resolve relative to their emitted stylesheet.
      experimental: {
        renderBuiltUrl(file, { hostType }) {
          if (hostType === "css") return "./" + posix.relative("assets", file)
        },
      },
      ssr: {
        noExternal: [
          "katex",
          react ? "@docs-sdk-dev/react" : "@docs-sdk-dev/solid",
          ...(options.themePlugins?.length ? ["@docs-sdk-dev/site"] : []),
          ...(options.themePackage
            ? [
                options.themePackage
                  .split("/")
                  .slice(0, options.themePackage.startsWith("@") ? 2 : 1)
                  .join("/"),
              ]
            : []),
        ],
      },
      plugins: [
        trackCss && cssDependencies(modules),
        reactIslandsPlugin(options.components ?? {}, react && useSolid),
        inputPlugin,
        nativePagePlugin(nativePages, "server", undefined, framework),
        examplePreviewsPlugin(examplePreviews),
        solid?.({ ...solidOptions, ssr: react || hydrateNative }),
        themePlugin(
          options.theme,
          options.themePackage,
          false,
          options.local,
          options.themePlugins,
          options.scopedThemes,
          framework,
        ),
        persistencePlugin(options.persistenceModules ?? []),
        mathPlugin(!!options.math),
        modulesPlugin(modules, captured, staged),
      ],
      build: {
        outDir: server,
        ssr: renderer,
        emitAssets: true,
        manifest: true,
        minify: false,
        rolldownOptions: {
          experimental: { attachDebugInfo: "none" },
          output: { entryFileNames: "render.mjs" },
        },
      },
    })
    const features = options[clientFeaturesOption]
    const theme = features?.withTheme
      ? ((await import(rendererModule)) as { nativeThemeMarkup?: boolean })
      : undefined
    const clientFeatures = theme?.nativeThemeMarkup ? features?.withTheme : features?.required
    const frameworks = await Promise.all(compilers.map((compiler) => compiler.load()))
    await buildPhase("client", {
      base: "./",
      plugins: [
        trackCss && cssDependencies(modules),
        reactIslandsPlugin(options.components ?? {}, react && useSolid),
        nativePagePlugin(nativePages, "client"),
        inputPlugin,
        ...frameworks,
        solid?.(solidOptions),
        examplesPlugin(
          common.root,
          examples,
          options.exampleSources ?? [],
          compiledExamples,
          options.components ?? {},
        ),
        clientFeaturesPlugin(clientFeatures, framework, builtInStyles),
        !builtInStyles && omitBuiltInStyleImports(),
        componentsPlugin(options.components ?? {}),
        islandRuntimesPlugin(options.components ?? {}),
        themePlugin(
          undefined,
          options.themeClientPackage,
          true,
          options.local,
          options.themePlugins,
        ),
        persistencePlugin(options.persistenceModules ?? []),
        modulesPlugin(modules, captured, staged),
      ],
      build: {
        outDir: output,
        manifest: true,
        rolldownOptions: { input: client },
      },
    })
    if (hydrateNative) {
      // Solid's hydration exports share a module with its DOM runtime. A separate entry build keeps their bytes out of ordinary routes.
      const outDir = join(stage, "native-public")
      const input = fileURLToPath(
        new URL(
          react ? "../assets/react-native-client.ts" : "../assets/native-client.tsx",
          import.meta.url,
        ),
      )
      await buildPhase("native", {
        base: "./",
        plugins: [
          trackCss && cssDependencies(modules),
          nativePagePlugin(nativePages, "activation", staged, framework),
          inputPlugin,
          !react && solid?.({ ...solidOptions, ssr: true }),
          modulesPlugin(modules, captured, staged),
        ],
        build: {
          outDir,
          manifest: true,
          rolldownOptions: { input, preserveEntrySignatures: "strict" },
        },
      })
      const nativeManifest = JSON.parse(
        await readFile(join(outDir, ".vite/manifest.json"), "utf8"),
      ) as Manifest
      const entry = Object.values(nativeManifest).find((chunk) => chunk.isEntry)
      if (!entry) throw new Error("Missing native client entry in the Vite manifest.")
      await cp(join(outDir, "assets"), join(output, "assets"), { recursive: true })
      await writeFile(join(server, "native-client.txt"), "/" + entry.file)
    }
    // Theme styles, fonts and images are emitted by the server build alongside the private renderer.
    for (const bundle of Array.isArray(ssr) ? ssr : [ssr]) {
      if (!("output" in bundle)) continue
      for (const asset of bundle.output) {
        if (asset.type === "asset" && asset.fileName.startsWith("assets/"))
          await cp(join(server, asset.fileName), join(output, asset.fileName))
      }
    }
    if (staged.size) {
      // Keep the manifest and build identity independent of the temporary directory.
      const path = join(output, ".vite/manifest.json")
      const manifest = JSON.parse(await readFile(path, "utf8")) as Manifest
      const renamed = new Map<string, string>()
      for (const [key, entry] of Object.entries(manifest)) {
        const original = entry.src && staged.get(resolve(common.root, entry.src))
        if (!original) continue
        delete manifest[key]
        entry.src = relative(common.root, original).split(sep).join("/")
        manifest[entry.src] = entry
        renamed.set(key, entry.src)
      }
      for (const entry of Object.values(manifest)) {
        if (entry.imports) entry.imports = entry.imports.map((key) => renamed.get(key) ?? key)
        if (entry.dynamicImports)
          entry.dynamicImports = entry.dynamicImports.map((key) => renamed.get(key) ?? key)
      }
      await writeFile(path, JSON.stringify(manifest, null, 2))
    }
    for (const file of modules) {
      const original = projectPath(file)
      if (original === file) continue
      const input = source?.(original, "load")
      if (input) {
        captured.set(file, input.revision)
        modules.delete(file)
      }
    }
    inputs = Object.fromEntries(
      [...probes, ...captured]
        .map(([file, revision]) => [projectPath(file), revision] as const)
        .sort(([a], [b]) => a.localeCompare(b)),
    )
    if (!react) await prepareStart(server)
    if (slot && cache) {
      // Write a complete entry beside the cache, then rename it into place, so readers never see half an entry.
      // Entries are named by their recorded sources, so reverting an edit or switching branches finds the old build.
      const temporary = join(cache.directory, `.tmp-${randomUUID()}`)
      try {
        await mkdir(temporary, { recursive: true })
        await cp(server, join(temporary, "server"), { recursive: true })
        await cp(output, join(temporary, "public"), { recursive: true })
        if (hasThemeModules || options.persistenceModules?.length)
          await includePackageManifests(modules)
        const recorded = Object.fromEntries(
          await Promise.all(
            [...modules].sort().map(async (file) => [file, digest(await readFile(file))] as const),
          ),
        )
        const metadata = JSON.stringify({ modules: recorded, captured: inputs })
        await writeFile(join(temporary, "meta.json"), metadata)
        const entry = join(slot, digest(metadata))
        await mkdir(slot, { recursive: true })
        await rm(entry, { recursive: true, force: true })
        await rename(temporary, entry)
        await prune(slot, 4)
        await prune(cache.directory, 4)
      } finally {
        await rm(temporary, { recursive: true, force: true })
      }
    }
  }
  const { htmlPage, placeReadingScript, nativeThemeTokens, nativeThemeAnnotator } = (await import(
    rendererModule
  )) as {
    htmlPage: Render
    placeReadingScript?: string
    nativeThemeTokens?: ThemeTokens
    nativeThemeAnnotator?: import("@docs-sdk-dev/core").CodeAnnotator
  }
  const startRevision = !react ? digest(await readFile(join(server, startFile))) : undefined
  const start = startRevision
    ? await openStart(server, startRevision, { captureHtml: true })
    : undefined
  const manifest = JSON.parse(
    await readFile(join(output, ".vite/manifest.json"), "utf8"),
  ) as Manifest
  const clientEntry = Object.values(manifest).find((chunk) => chunk.isEntry)
  if (!clientEntry) throw new Error("Missing Site client entry in the Vite manifest.")
  const nativeScript = hydrateNative
    ? await readFile(join(server, "native-client.txt"), "utf8")
    : undefined

  const design = resolveTheme(options.themeConfig, nativeThemeTokens)
  const featureStyles: NonNullable<
    import("@docs-sdk-dev/node/internal/site-build").SiteAssets["featureStyles"]
  > = {}
  const styles = new Set<string>()
  async function stylesheet(source: string, feature?: SiteStyleFeature) {
    const href = `/assets/docs-${digest(source).slice(0, 12)}.css`
    await writeFile(join(output, href), source)
    styles.add(href)
    if (feature) featureStyles[href] = feature
  }
  if ((design.cssMode === "replace" || design.cssMode === "replace-skin") && css === undefined)
    throw new DocsError(
      "DOCS_SITE_INVALID",
      `site.theme.cssMode ${design.cssMode} requires site/style.css.`,
    )
  if (design.cssMode === "extend") {
    const theme = await themeStyles(design, output, digest, {
      splitFeatures: !options.liveThemeStyles,
      frameworkShell: react,
      // Custom styles, live theme previews and user modules can select fonts outside the tokens.
      pruneFonts: !(
        options.liveThemeStyles ||
        options.vite ||
        hasThemeModules ||
        Object.values(options.local ?? {}).some(Boolean) ||
        css ||
        nativePages.length ||
        runtimes.size ||
        examples.length
      ),
    })
    const combined =
      !options.liveThemeStyles && theme.islands
        ? compileGeneratedStyle(theme.islands, { scopedNesting: true })
        : ""
    const baseCss = compileGeneratedStyle(theme.base, { scopedNesting: true }) + combined
    await stylesheet(baseCss, theme.documentComponents ? "theme" : undefined)
    if (theme.sidebarDisclosure) {
      await stylesheet(baseCss + theme.sidebarDisclosure, "sidebar-theme")
    }
    if (theme.documentComponents) {
      const componentCss =
        compileGeneratedStyle(theme.documentComponents, { scopedNesting: true }) + combined
      await stylesheet(componentCss, "document-components")
      const callout = theme.features.find(({ feature }) => feature === "callout")?.css
      if (callout) await stylesheet(componentCss + callout, "document-components-callout")
      if (theme.sidebarDisclosure) {
        await stylesheet(componentCss + theme.sidebarDisclosure, "sidebar-document-components")
        if (callout)
          await stylesheet(
            componentCss + theme.sidebarDisclosure + callout,
            "sidebar-document-components-callout",
          )
      }
    }
    await stylesheet(compileGeneratedStyle(theme.codeLines), "code-lines")
    if (theme.islands && !combined) await stylesheet(theme.islands, "islands")
    for (const { feature, css: featureCss } of theme.features) await stylesheet(featureCss, feature)
  }
  if (design.cssMode === "replace-skin")
    await stylesheet(compileGeneratedStyle(themeTokenStyles(design)))
  if (css !== undefined && design.cssMode === "replace") await stylesheet(css)
  const { appearance, density, contrast, preset, skin, cssMode, chrome } = design
  const theme: SiteRenderTheme = {
    appearance,
    chrome,
    cssMode,
    density,
    contrast,
    preset,
    skin,
    navigationPreset: design.navigationPreset,
    ...(design.referenceScopes && { referenceScopes: design.referenceScopes }),
    ...(design.referenceStyle && { referenceStyle: design.referenceStyle }),
    ...(design.guideSidebar !== undefined && { guideSidebar: design.guideSidebar }),
    ...(design.presentation && { presentation: design.presentation }),
    code: {
      light: design.light.code.syntax,
      dark: design.dark.code.syntax,
      lineNumbers: design.light.code.lineNumbers === "visible",
    },
  }
  let diagramScript: string | undefined
  if (options.diagrams) {
    const host = createRequire(join(root, "package.json"))
    let vendor: string | undefined
    try {
      vendor = host.resolve("mermaid/dist/mermaid.min.js")
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "MODULE_NOT_FOUND") throw error
    }
    if (vendor) {
      const bytes = await readFile(vendor)
      diagramScript = `/assets/mermaid-${digest(bytes)}.js`
      await writeFile(join(output, diagramScript), bytes)
    }
  }
  const serverManifest = JSON.parse(
    await readFile(join(server, ".vite/manifest.json"), "utf8"),
  ) as Manifest
  const stylePlan = rendererStylePlan(
    serverManifest,
    nativePages.map(([file]) => file),
    Object.keys(examplePreviews),
    options.scopedThemes?.map(([, path]) => path),
  )
  const featureNames: readonly SiteStyleFeature[] = [
    "twoslash",
    "image-zoom",
    "page-actions",
    "ask-ai",
  ]
  const owners =
    needsWholeRendererStyles(options) || !stylePlan.shell.length
      ? new Map<string, SiteStyleFeature>()
      : featureRuleOwners(
          new Map(
            await Promise.all(
              featureNames.map(
                async (name) =>
                  [
                    name,
                    await readFile(
                      new URL(import.meta.resolve(`@docs-sdk-dev/web/${name}.css`)),
                      "utf8",
                    ),
                  ] as const,
              ),
            ),
          ),
        )
  const styleOccurrences = new Map<string, number>()
  for (const file of stylePlan.shell) {
    const href = "/" + file
    if (!owners.size) {
      styles.add(href)
      continue
    }
    const source = await readFile(join(server, file), "utf8")
    const parts = partitionRendererStylesheet(source, owners)
    if (parts.length === 1) {
      styles.add(href)
      if (parts[0]!.feature) featureStyles[href] = parts[0]!.feature
      continue
    }
    for (const { css, feature } of parts) {
      const hash = digest(css)
      const occurrence = (styleOccurrences.get(hash) ?? 0) + 1
      styleOccurrences.set(hash, occurrence)
      // Repeated slices can have different cascade positions even when their contents match.
      const split = `/assets/style-${occurrence}-${hash.slice(0, 12)}.css`
      await writeFile(join(output, split), css)
      styles.add(split)
      if (feature) featureStyles[split] = feature
    }
  }
  const nativeStyles = Object.fromEntries(
    Object.entries(stylePlan.native).map(([file, css]) => [file, css.map((path) => "/" + path)]),
  )
  const scopedStyles = Object.fromEntries(
    (options.scopedThemes ?? []).flatMap(([key, path]) => {
      const files = stylePlan.scoped[path]
      return files?.length ? [[key, files.map((file) => "/" + file)]] : []
    }),
  )
  if (css !== undefined && design.cssMode !== "replace") await stylesheet(css)
  const built = new Set(
    Object.entries(manifest)
      .filter(([, chunk]) => chunk.isDynamicEntry)
      .map(([file]) => file),
  )
  // What this build ships besides the content: the page renderer, every client chunk (named by its hash) and the
  // stylesheet. Hosts fold it into the build revision, so a changed renderer, script or style is a new revision.
  // Vite keys its private manifest by paths relative to the project. Only the emitted files
  // and selected entry are part of the publication, even when the adapter is installed elsewhere.
  const assetsDirectory = join(output, "assets")
  const assetFiles = (await readdir(assetsDirectory, { withFileTypes: true, recursive: true }))
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(assetsDirectory, join(entry.parentPath, entry.name)).split(sep).join("/"),
    )
    .sort()
  const sizes = new Map<string, number>()
  const listChunks = new Set<string>()
  const assetDigests = await Promise.all(
    assetFiles.map(async (file) => {
      const bytes = await readFile(join(assetsDirectory, file))
      sizes.set("assets/" + file, bytes.length)
      if (
        file.endsWith(".js") &&
        (bytes.includes("data-docs-file-list") || bytes.includes("data-docs-cards"))
      )
        listChunks.add("assets/" + file)
      return [file, digest(bytes)]
    }),
  )
  const identity = digest(
    JSON.stringify([
      await Promise.all(
        [...new Set(Object.values(serverManifest).map(({ file }) => file))]
          .sort()
          .map(async (file) => [file, digest(await readFile(join(server, file)))]),
      ),
      searchWriterRevision,
      startRevision,
      clientEntry.file,
      assetDigests,
      [...styles],
      featureStyles,
      theme,
      diagramScript,
    ]),
  )
  const clientKey = Object.keys(manifest).find((key) => manifest[key] === clientEntry)!
  const shared = staticChunkClosure([clientKey], manifest)
  const clientModules = new Set(shared.modules)
  const clientStyles = new Set(shared.css)
  function ownerClosure(source: string) {
    const entry = Object.keys(manifest).find(
      (key) => key.endsWith("/assets/" + source) || key === "assets/" + source,
    )
    return staticChunkClosure(entry ? [entry] : [], manifest)
  }
  const componentHost = ownerClosure("components.tsx")
  const exampleHost = ownerClosure(react ? "react-examples.ts" : "examples.tsx")
  const contentListModules = new Set<string>()
  function resource(
    entries: readonly string[],
    owner: ReturnType<typeof ownerClosure>,
  ): IslandResource | undefined {
    if (!Object.hasOwn(manifest, entries[0]!)) return
    const closure = staticChunkClosure(entries, manifest)
    // An example can reveal a file list or cards from a lazy import after activation.
    if (
      listChunks.size &&
      staticChunkClosure(entries, manifest, {
        dynamicImports: (key) => manifest[key]?.dynamicImports,
      }).modules.some((file) => listChunks.has(file))
    ) {
      contentListModules.add(manifest[entries[0]!]!.file)
    }
    const file = (path: string, kind: IslandResourceFile["kind"]): IslandResourceFile => ({
      href: path,
      kind,
      bytes: sizes.get(path),
    })
    // The markup already starts the host and its static closure before activation.
    // Per-island hints spend their budget on the additional assets.
    const files = [
      ...closure.css
        .filter((path) => !clientStyles.has(path) && !owner.css.includes(path))
        .map((path) => file(path, "style")),
      ...closure.modules
        .filter((path) => !clientModules.has(path) && !owner.modules.includes(path))
        .map((path) => file(path, "module")),
    ]
    return files.length ? { revision: identity, files } : undefined
  }
  const runtimeKeys = new Map(
    Object.entries(manifest).flatMap(([key, item]) =>
      item.isDynamicEntry ? [[key.split("/").at(-1)!, key]] : [],
    ),
  )
  const componentResources = Object.fromEntries(
    Object.entries(options.components ?? {}).flatMap(([name, component]) => {
      const runtimeKey = runtimeKeys.get(islandRuntime(component.framework ?? "solid"))
      const entry = resource([component.module, ...(runtimeKey ? [runtimeKey] : [])], componentHost)
      return entry ? [[name, entry]] : []
    }),
  )
  const exampleResources = Object.fromEntries(
    examples.flatMap((path) => {
      const entry = resource([path], exampleHost)
      return entry ? [[path, entry]] : []
    }),
  )
  // Compile the inline script in the build host so the deployed renderer does not load Vite.
  const readingRestore = placeReadingScript
    ? (await import("vite"))
        .minifySync("reading-restore.js", placeReadingScript, { compress: true, mangle: true })
        .code.replaceAll(/<\/script/gi, "<\\/script")
    : undefined
  const assets = {
    readingRestore,
    ...(contentListModules.size && { contentListModules: [...contentListModules].sort() }),
    ...(options.scopedThemes?.length && { themeConfig: options.themeConfig, scopedStyles }),
    script: "/" + clientEntry.file,
    styles: [...styles],
    featureStyles,
    theme,
    diagramScript,
    islandResources: {
      revision: identity,
      components: componentResources,
      examples: exampleResources,
    },
    ...(nativePages.length && { nativeStyles, nativeScript }),
  }
  return {
    render: htmlPage,
    ...(start && {
      renderPage: (...args: Parameters<Render>) => {
        const [document, , , , site] = args
        const url = new URL(document.route, site.root || "http://localhost")
        return start(new Request(url), () => htmlPage(...args))
      },
    }),
    assets,
    prepareCode: nativeThemeAnnotator
      ? (documents: import("@docs-sdk-dev/core").Document[]) =>
          annotateDocuments(documents, nativeThemeAnnotator)
      : undefined,
    prepareSsrBundle: (directory: string) =>
      prepareSiteSsrBundle(directory, join(server, "render.mjs"), !react),
    prepareSsr: (directory: string, input: SiteSsrInput) =>
      prepareSiteSsr(directory, input, assets, !react),
    examples: built,
    compiledExamples: compiledExamples.size,
    cache: status,
    ...(options.vite && { cacheReason: cacheDiagnostic }),
    ...(devProxy && { devProxy }),
    identity,
    capturedInputs: inputs,
    search: searchFiles,
  }
}

/** The fields the site's search reads, and the weight each counts for, shared by the index and the search box. */
export { searchFields } from "@docs-sdk-dev/web/search-contract"
