import { record } from "@docs-sdk-dev/reader/content-schema"
import type { Plugin } from "vite"
import { join, sep, resolve, dirname, relative } from "node:path"
import { DocsError, componentModules } from "@docs-sdk-dev/core"
import { fileURLToPath, pathToFileURL } from "node:url"
import { digest } from "./adapter-cache.js"
import { isBuiltin, createRequire } from "node:module"
import type { WebComponentModules } from "@docs-sdk-dev/node/internal/web-build"
import { islandRuntimeFile, islandRuntimeSource } from "@docs-sdk-dev/node/internal/web-build"
import { readFile } from "node:fs/promises"

export const virtualExamples = "virtual:docs-examples"
export const virtualExamplePreviews = "virtual:docs-example-previews"
export const virtualTheme = "virtual:docs-theme"
export const virtualNativePages = "virtual:docs-native-pages"
const virtualNativeRenderer = "virtual:docs-native-renderer"
const virtualNativeClient = "virtual:docs-native-client"
export const virtualNativeLoaders = "virtual:docs-native-loaders"
const virtualPersistence = "virtual:docs-persistence"

export function persistencePlugin(entries: readonly string[]): Plugin {
  const virtual = "\0" + virtualPersistence
  const sources = entries.map((entry) => (entry.startsWith("./") ? "/" + entry.slice(2) : entry))
  return {
    name: "docs-sdk-persistence",
    async resolveId(source, importer) {
      if (source === virtualPersistence) return virtual
      if (importer !== virtual || source.startsWith("/") || !sources.includes(source)) return
      const entry = await this.resolve(
        source,
        join(this.environment.getTopLevelConfig().root, "package.json"),
        { skipSelf: true },
      )
      if (!entry || entry.external)
        throw new DocsError("DOCS_SITE_INVALID", `Cannot bundle persistence module ${source}.`)
      return entry
    },
    load(id) {
      if (id !== virtual) return
      if (!sources.length) return "export const loadPersistenceModules = undefined"
      const imports = sources.map((source) => `import(${JSON.stringify(source)})`).join(", ")
      return `export const loadPersistenceModules = async () => {
        const adapters = new Map()
        const migrations = Object.create(null)
        const modules = await Promise.allSettled([${imports}])
        for (const module of modules) {
          if (module.status === "rejected") {
            console.warn("Could not load a Docs SDK persistence module.", module.reason)
            continue
          }
          const declaration = module.value.default
          for (const adapter of Array.isArray(declaration?.adapters) ? declaration.adapters : []) {
            if (typeof adapter?.id !== "string" || !adapter.id.trim() ||
                adapter.id === "memory" || adapters.has(adapter.id) ||
                typeof adapter.read !== "function" || typeof adapter.write !== "function" ||
                typeof adapter.remove !== "function") {
              console.warn("Invalid or duplicate Docs SDK persistence adapter.", adapter?.id)
              continue
            }
            adapters.set(adapter.id, adapter)
          }
          for (const [id, migrate] of Object.entries(declaration?.migrations ?? {})) {
            if (!id.trim() || typeof migrate !== "function" || Object.hasOwn(migrations, id)) {
              console.warn("Invalid or duplicate Docs SDK persistence migration.", id)
              continue
            }
            migrations[id] = migrate
          }
        }
        return { adapters: Array.from(adapters.values()), migrations }
      }`
    },
  }
}

export type NativeModule = [module: string, interactive: boolean]

export function nativePagePlugin(
  pages: readonly NativeModule[],
  target: "server" | "client" | "activation",
  staged?: ReadonlyMap<string, string>,
  framework: "solid" | "react" = "solid",
): Plugin {
  const browser = target === "activation"
  const pagesId = framework === "react" ? "virtual:docs-react-native-pages" : virtualNativePages
  const loadersId =
    framework === "react" ? "virtual:docs-react-native-loaders" : virtualNativeLoaders
  const nativeRenderer = fileURLToPath(new URL("../assets/native-view.tsx", import.meta.url))
  const routes = new Map(
    pages
      .filter(([, interactive]) => target === "server" || interactive)
      .map(([module]) => ["/" + module, digest(module).slice(0, 16)]),
  )
  const clientGraph = new Set<string>()
  for (const module of routes.keys()) {
    if (
      (!module.endsWith(".ts") && !module.endsWith(".tsx")) ||
      /[\\?#:]/.test(module) ||
      module
        .slice(1)
        .split("/")
        .some((part) => !part || part === "." || part === "..")
    )
      throw new DocsError(
        "DOCS_NATIVE_PAGE_INVALID",
        "Expected a project-relative TypeScript view module.",
        { source: module.slice(1) },
      )
  }
  const privateModule =
    /(?:^|\/)server-only(?:\/|$)|(?:^|\/)\.env(?:[.\/]|$)|\.server(?:\.[cm]?[jt]sx?)?(?:\?|$)/
  return {
    name: "docs-sdk-native-pages",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (target === "server" && source === virtualNativeRenderer)
        return framework === "solid" && routes.size ? nativeRenderer : "\0" + source
      if (
        (target === "server" && source === pagesId) ||
        (target === "client" && source === virtualNativeClient) ||
        (browser && source === loadersId)
      )
        return "\0" + source
      if (!browser || !importer) return
      const entry = importer === "\0" + loadersId && routes.has(source)
      if (!entry && !clientGraph.has(importer)) return
      if (isBuiltin(source) || privateModule.test(source))
        throw new DocsError(
          "DOCS_NATIVE_PAGE_CLIENT",
          "An interactive native page imports a server-only module. Keep this import in a static view or server boundary.",
          { source: importer },
        )
      const local = source.startsWith(".") || source.startsWith("/")
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (resolved && !resolved.external) {
        const file = resolved.id.split("?")[0]!
        const inside = file.startsWith(this.environment.getTopLevelConfig().root + sep)
        if (local && !inside && !staged?.has(file))
          throw new DocsError(
            "DOCS_NATIVE_PAGE_CLIENT",
            "An interactive native page imports a local file outside its project.",
            { source: importer },
          )
        if (inside && !file.includes(sep + "node_modules" + sep)) {
          if (privateModule.test(file))
            throw new DocsError(
              "DOCS_NATIVE_PAGE_CLIENT",
              "An interactive native page imports a server-only module.",
              { source: importer },
            )
          clientGraph.add(resolved.id)
        }
      }
      return resolved
    },
    transform(code, id) {
      if (
        clientGraph.has(id) &&
        /^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*["']use server["']\s*;?/.test(code)
      )
        throw new DocsError(
          "DOCS_NATIVE_PAGE_CLIENT",
          "A server module cannot be bundled for an interactive native page.",
          { source: id },
        )
    },
    load(id) {
      if (id === "\0" + virtualNativeRenderer)
        return "export const nativePage = () => undefined; export const renderNativeView = () => undefined"
      if (id === "\0" + pagesId) {
        const entries = [...routes].map(
          ([path, key]) =>
            `import(${JSON.stringify(path)}).then(page => [${JSON.stringify(path.slice(1))}, { page, key: ${JSON.stringify(key)} }])`,
        )
        return entries.length
          ? `export default Object.fromEntries(await Promise.all([${entries.join(",\n")}]))`
          : "export default {}"
      }
      if (id === "\0" + virtualNativeClient)
        return routes.size
          ? "export default source => import(/* @vite-ignore */ source)"
          : "export default undefined"
      if (id === "\0" + loadersId)
        return `export default {${[...routes]
          .map(
            ([path, key]) =>
              `${JSON.stringify(key)}: () => import(${JSON.stringify(path)}).then(({default: Page, body}) => ({default: Page, body}))`,
          )
          .join(",\n")}}`
    },
  }
}

/**
 * Bundle exactly the examples that documents declare, each as its own on-demand chunk. Paths are project-relative;
 * the client maps an example's declared source to its loader.
 */
export function examplesPlugin(
  root: string,
  examples: readonly string[],
  sources: readonly string[],
  compiled: Set<string>,
  components: WebComponentModules,
): Plugin {
  // Framework examples use the island loader. Count their executable modules once,
  // without adding another import or treating raw source requests as compilations.
  const islands = Object.entries(components).flatMap(([key, entry]) =>
    key.startsWith("example:") ? [entry.module] : [],
  )
  const tracked = new Set([...examples, ...sources, ...islands].map((file) => resolve(root, file)))
  for (const file of examples) {
    if (file.startsWith("/") || file.split("/").includes("..") || !/\.[jt]sx?$/.test(file))
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "Examples must be project-relative JavaScript or TypeScript modules.",
        { source: file },
      )
  }
  const resolved = "\0" + virtualExamples
  return {
    name: "docs-sdk-examples",
    transform(_code, id) {
      if (tracked.has(id)) compiled.add(id)
    },
    resolveId: (source) => (source === virtualExamples ? resolved : undefined),
    load: (id) =>
      id === resolved
        ? `export const sources = {${[...new Set(sources)]
            .sort()
            .map(
              (file) =>
                JSON.stringify(file) +
                ": () => import(" +
                JSON.stringify("/" + file + "?raw") +
                ")",
            )
            .join(",")}};
export default {${[...new Set(examples)]
            .sort()
            .map((file) => `${JSON.stringify(file)}: () => import(${JSON.stringify("/" + file)})`)
            .join(",\n")}}`
        : undefined,
  }
}

export type ExamplePreviews = Readonly<Record<string, "solid" | "react">>

export function examplePreviewsPlugin(entries: ExamplePreviews): Plugin {
  const id = "\0" + virtualExamplePreviews
  return {
    name: "docs-sdk-example-previews",
    resolveId: (source) => (source === virtualExamplePreviews ? id : undefined),
    load(source) {
      if (source !== id) return
      const files = Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))
      if (!files.length)
        return "export const renderReact = undefined, renderSolid = undefined; export default {}"
      const react = files.some(([, framework]) => framework === "react")
      const solid = files.some(([, framework]) => framework === "solid")
      return `
        ${react ? 'import { createElement } from "react"; import { renderToString } from "react-dom/server";' : ""}
        ${solid ? 'import { createComponent, renderToString as renderSolidString } from "@solidjs/web";' : ""}
        export const renderSolid = ${solid ? "(Component, props) => renderSolidString(() => createComponent(Component, props), {noScripts:true})" : "undefined"};
        export const renderReact = ${react ? "(Component, props) => renderToString(createElement(Component, props))" : "undefined"};
        export default Object.fromEntries((await Promise.allSettled([
          ${files.map(([file]) => `import(${JSON.stringify("/" + file)}).then(module => [${JSON.stringify(file)}, module])`).join(",\n")}
        ])).flatMap(result => result.status === "fulfilled" ? [result.value] : []))
      `
    },
  }
}

// A missing export value contains no import edge for Vite to discover.
const featureEntries = {
  examples: "examples.tsx",
  islands: "components.tsx",
  islandPlan: "island-plan.ts",
  islandPreloader: "@docs-sdk-dev/web/islands",
  navigationPrefetch: "navigation-prefetch.ts",
  accordions: "accordions.tsx",
  tabs: "tabs.tsx",
  externalPage: "external-page.tsx",
  apiRequest: "api-request-panel.tsx",
  diagrams: "diagrams.ts",
  imageZoom: "image-zoom.ts",
  twoslash: "twoslash.ts",
  askAi: "ask-ai.ts",
  banner: "banner.ts",
  pageCopy: "page-copy.tsx",
  codeCopy: "copy.tsx",
  dimensions: "scoped-context.ts",
  dimensionControls: "dimension-controls.tsx",
  documentMotion: "context-motion.ts",
  persistence: "browser-persistence.ts",
  contextBridge: "context-bridge.ts",
  outlineRange: "outline-range.ts",
  fumadocsToc: "fumadocs-toc.ts",
} as const

export type ClientFeature = keyof typeof featureEntries | "editorSource"
export const clientFeaturesOption: unique symbol = Symbol()

export function clientFeaturesPlugin(
  enabled: readonly ClientFeature[] | undefined,
  framework: "solid" | "react",
  builtInStyles: boolean,
): Plugin {
  const specifier = "virtual:docs-client-features"
  const id = "\0" + specifier
  return {
    name: "docs-sdk-client-features",
    resolveId: (source) => (source === specifier ? id : undefined),
    load(source) {
      if (source !== id) return
      const loaders = Object.entries(featureEntries)
        .map(([feature, module]) => {
          const target = module.startsWith("@")
            ? module
            : fileURLToPath(new URL("../assets/" + module, import.meta.url))
          const available =
            (builtInStyles || feature !== "documentMotion") &&
            (framework === "solid" || feature === "outlineRange" || feature === "documentMotion")
          const loader =
            available && (!enabled || enabled.includes(feature as ClientFeature))
              ? `() => import(${JSON.stringify(target)})`
              : "undefined"
          return `export const ${feature} = ${loader}`
        })
        .join("\n")
      return `export const editorSource = ${enabled?.includes("editorSource") ?? false}\n${loaders}`
    },
  }
}

/** Suppress styles owned by the built-in lazy Site controls, not styles imported by authors. */
export function omitBuiltInStyleImports(): Plugin {
  const assets = fileURLToPath(new URL("../assets/", import.meta.url)).replaceAll("\\", "/")
  const styles = new Set([
    "@docs-sdk-dev/web/api-request.css",
    "@docs-sdk-dev/web/segmented-control.css",
    "@docs-sdk-dev/web/preview.css",
    "@docs-sdk-dev/web/internal/navigation-hover.css",
    "./install-motion.css",
    "./external-page-theme.css",
  ])
  const id = "\0docs-sdk-unskinned-control-style"
  return {
    name: "docs-sdk-omit-built-in-style-imports",
    enforce: "pre",
    resolveId(source, importer) {
      return importer?.replaceAll("\\", "/").startsWith(assets) && styles.has(source)
        ? id
        : undefined
    },
    load(source) {
      return source === id ? "export {}" : undefined
    },
  }
}

export const virtualComponents = "virtual:docs-components"
export const islandRuntime = (framework: import("@docs-sdk-dev/core").ComponentFramework) =>
  `virtual:docs-${framework}-islands`
/**
 * Bundle the modules of the project components pages use, each as an on-demand chunk keyed by component name. The
 * client mounts one only where its wrapper is on the page. A React, Vue or Svelte component also loads that
 * framework's mount runtime.
 */
export function componentsPlugin(components: WebComponentModules): Plugin {
  for (const [name, { module, packageModule, framework }] of Object.entries(components)) {
    const allowed = componentModules[framework ?? "solid"]
    if (
      !allowed ||
      module.startsWith("/") ||
      module.split("/").includes("..") ||
      (!packageModule && !allowed.pattern.test(module))
    )
      throw new DocsError(
        "DOCS_COMPONENT_INVALID",
        `${name}.web must be a project-relative module: ${allowed?.label ?? "one for solid, react, vue or svelte"}.`,
        { source: module },
      )
  }
  const resolved = "\0" + virtualComponents
  return {
    name: "docs-sdk-components",
    resolveId: (source) => (source === virtualComponents ? resolved : undefined),
    load: (id) =>
      id === resolved
        ? `export default {${Object.entries(components)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(
              ([name, { module, packageModule, framework, export: symbol }]) =>
                `${JSON.stringify(name)}: { load: () => import(${JSON.stringify(packageModule ? module : "/" + module)})${symbol && symbol !== "default" ? `.then(m => ({default: m[${JSON.stringify(symbol)}]}))` : ""}${`, runtime: () => import(${JSON.stringify(islandRuntime(framework ?? "solid"))})`} }`,
            )
            .join(",\n")}}`
        : undefined,
  }
}

export function islandRuntimesPlugin(components: WebComponentModules): Plugin {
  const used = new Map(
    Object.values(components).map(
      ({ framework = "solid" as const }) => [islandRuntime(framework), framework] as const,
    ),
  )
  return {
    name: "docs-sdk-island-runtimes",
    resolveId: (source) => (used.has(source) ? "\0" + source : undefined),
    load(id) {
      const framework = id.startsWith("\0") ? used.get(id.slice(1)) : undefined
      if (!framework) return
      this.addWatchFile(fileURLToPath(islandRuntimeFile(framework)))
      return islandRuntimeSource(framework)
    },
  }
}

/** The Vite plugin that compiles each framework's component files, installed by the project that uses it. */
const frameworkCompilers = {
  vue: {
    name: "Vue",
    plugin: "@vitejs/plugin-vue",
    runtime: "vue",
    export: "default",
    arguments: [],
  },
  // svelte.config.js is not read, so the build depends only on inputs its cache key records.
  svelte: {
    name: "Svelte",
    plugin: "@sveltejs/vite-plugin-svelte",
    runtime: "svelte",
    export: "svelte",
    arguments: [{ configFile: false }],
  },
} as const

/** The installed package's manifest, found by walking up from a file it resolves to. */
async function packageManifest(file: string, name: string) {
  for (
    let directory = dirname(file);
    directory !== dirname(directory);
    directory = dirname(directory)
  ) {
    const text = await readFile(join(directory, "package.json"), "utf8").catch(() => undefined)
    if (text === undefined) continue
    const manifest: unknown = JSON.parse(text)
    if (record(manifest) && manifest.name === name)
      return { path: join(directory, "package.json"), text }
  }
  throw new Error(`Cannot find the package.json of ${name} above ${file}.`)
}

/**
 * Find the compiler plugins for the Vue and Svelte components a build uses, in the project, without loading them yet.
 * A missing package fails with the packages to install. The revision covers the installed manifests, for the cache key.
 */
export async function frameworkPlugins(root: string, components: WebComponentModules) {
  const host = createRequire(join(root, "package.json"))
  const used = new Map<"vue" | "svelte", string[]>()
  for (const [name, { framework }] of Object.entries(components).sort(([a], [b]) =>
    a < b ? -1 : 1,
  ))
    if (framework === "vue" || framework === "svelte")
      used.set(framework, [...(used.get(framework) ?? []), name])
  return Promise.all(
    [...used]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(async ([framework, names]) => {
        const compiler = frameworkCompilers[framework]
        const packages = [compiler.plugin, compiler.runtime]
        const entries = packages.map((name) => {
          try {
            return host.resolve(name)
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "MODULE_NOT_FOUND") throw error
            throw new DocsError(
              "DOCS_COMPONENT_INVALID",
              `${names.join(", ")} ${names.length > 1 ? "are" : "is a"} ${compiler.name} component${names.length > 1 ? "s" : ""}. Install ${packages.join(" and ")} in this project to build ${names.length > 1 ? "them" : "it"}.`,
              { source: components[names[0]!]!.module },
            )
          }
        })
        const manifests = await Promise.all(
          packages.map((name, index) => packageManifest(entries[index]!, name)),
        )
        return {
          framework,
          revision: digest(
            JSON.stringify(manifests.map((manifest) => [manifest.path, manifest.text])),
          ),
          async load() {
            const module: unknown = await import(pathToFileURL(entries[0]!).href)
            const factory = record(module) && module[compiler.export]
            const result: unknown =
              typeof factory === "function" ? factory(...compiler.arguments) : undefined
            const plugins: unknown[] = Array.isArray(result) ? result : [result]
            if (
              !plugins.every(
                (plugin): plugin is Plugin => record(plugin) && typeof plugin.name === "string",
              )
            )
              throw new DocsError(
                "DOCS_COMPONENT_INVALID",
                compiler.plugin + " did not export a Vite plugin factory.",
              )
            return plugins
          },
        }
      }),
  )
}

/**
 * Compile React component modules, and the local modules they import, with React's JSX runtime instead of Solid's.
 * It runs before the Solid compiler, which then finds no JSX left in them. React and react-dom come from the project.
 */
export function reactIslandsPlugin(components: WebComponentModules, reactHost = false): Plugin {
  const entries = new Set(
    Object.values(components)
      .filter((item) => item.framework === "react")
      .map((item) => "/" + item.module),
  )
  const react = new Set<string>()
  return {
    name: "docs-sdk-react-islands",
    enforce: "pre",
    async resolveId(source, importer, options) {
      const fromRegistry =
        (importer === "\0" + virtualComponents || importer === "\0" + virtualExamplePreviews) &&
        entries.has(source)
      const file =
        importer && source.startsWith(".") && !importer.startsWith("\0")
          ? "/" +
            relative(this.environment.getTopLevelConfig().root, resolve(dirname(importer), source))
              .split(sep)
              .join("/")
          : undefined
      // A Solid example enables its compiler for the whole Vite build. Keep the React
      // host's local theme, native views and their dependencies in the React JSX graph.
      const fromHost =
        reactHost &&
        source.startsWith("/") &&
        (importer === "\0virtual:docs-react-theme" ||
          importer === "\0virtual:docs-react-native-pages" ||
          importer === "\0virtual:docs-theme-client")
      const entry = fromHost || fromRegistry || (file !== undefined && entries.has(file))
      if (!entry && !(importer && react.has(importer))) return
      if (!entry && !source.startsWith(".") && !source.startsWith("/")) return
      const found = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (
        found &&
        !found.external &&
        /\.[cm]?[jt]sx?$/.test(found.id.split("?")[0]!) &&
        !found.id.includes("/node_modules/")
      )
        react.add(found.id)
      return found
    },
    async transform(code, id) {
      if (!react.has(id)) return
      const { transformWithOxc } = await import("vite")
      const result = await transformWithOxc(code, id.split("?")[0]!, {
        jsx: { runtime: "automatic", importSource: "react" },
      })
      return { code: result.code, map: result.map }
    },
  }
}

export function mathPlugin(enabled: boolean): Plugin {
  const id = "virtual:docs-math"
  const renderer = fileURLToPath(new URL("../assets/math.ts", import.meta.url))
  return {
    name: "docs-sdk-math",
    resolveId: (key) => (key === id ? (enabled ? renderer : "\0" + id) : undefined),
    load: (key) => (key === "\0" + id ? "export default undefined" : undefined),
  }
}

export type ThemePluginEntry = import("@docs-sdk-dev/core/extensions").SiteThemeLayer

const reactThemePlugins = new Map<string, readonly [string, string]>([
  ["@docs-sdk-dev/site/plugins/page-actions", ["page-actions", "pageActionsTheme"]],
  ["@docs-sdk-dev/site/plugins/image-zoom", ["image-zoom", "imageZoomTheme"]],
  ["@docs-sdk-dev/site/plugins/ask-ai", ["ask-ai", "askAiTheme"]],
] as const)

export function themePlugin(
  file?: string,
  installed?: string,
  client = false,
  local?: { layout?: boolean; page?: boolean; renderers?: boolean; client?: boolean },
  plugins: readonly ThemePluginEntry[] = [],
  scoped: readonly (readonly [string, string])[] = [],
  framework: "solid" | "react" = "solid",
): Plugin {
  if (
    file &&
    (!/\.[jt]sx?$/.test(file) ||
      /[\\?#:]/.test(file) ||
      file.split("/").some((part) => !part || part === "." || part === ".."))
  )
    throw new DocsError("DOCS_SITE_INVALID", "Expected a project-relative theme module.", {
      source: file,
    })
  const id = client
    ? "virtual:docs-theme-client"
    : framework === "react"
      ? "virtual:docs-react-theme"
      : virtualTheme
  const virtual = "\0" + id
  return {
    name: "docs-sdk-theme",
    async resolveId(key, importer) {
      if (key === id) return virtual
      if (
        importer === virtual &&
        (key === installed || plugins.some((layer) => layer.package && key === layer.server))
      ) {
        const entry = await this.resolve(
          key,
          join(this.environment.getTopLevelConfig().root, "package.json"),
          { skipSelf: true },
        )
        if (!entry || entry.external)
          throw new DocsError("DOCS_SITE_INVALID", `Cannot bundle installed theme entry ${key}.`)
        return entry
      }
    },
    load(key) {
      if (key !== virtual) return
      if (client) {
        const source = installed ?? (local?.client ? "/site/theme-client.ts" : undefined)
        const load = source ? `() => import(${JSON.stringify(source)})` : "undefined"
        const clients = plugins.flatMap(({ id, client }) =>
          client ? [`[${JSON.stringify(id)}, () => import(${JSON.stringify("/" + client)})]`] : [],
        )
        return `export const loadThemeClient = ${load};
export const themeClientOnReading = ${!!installed};
export const themePluginClients = ${clients.length ? `[${clients.join(",")}]` : "undefined"};`
      }
      const source = installed ?? (file && "/" + file)
      const base = source ? `import base from ${JSON.stringify(source)}` : "const base = {}"
      const entries = plugins.map(({ server, export: name, package: installed }, index) => {
        const reactPlugin =
          framework === "react" && installed ? reactThemePlugins.get(server) : undefined
        if (reactPlugin) {
          const [entry, exported] = reactPlugin
          return `import { ${exported} as plugin${index} } from "@docs-sdk-dev/react/${entry}"
import "@docs-sdk-dev/react/${entry}.css"`
        }
        const entry = JSON.stringify(installed ? server : "/" + server)
        return name
          ? `import { ${name} as plugin${index} } from ${entry}`
          : `import plugin${index} from ${entry}`
      })
      const composed = entries.length
        ? `import { composeSiteTheme } from "@docs-sdk-dev/site/theme-plugins"
import { composeThemes as composeRendererThemes } from "@docs-sdk-dev/${framework}/theme"
const activeTheme = composeSiteTheme(base, [${plugins
            .map(({ id, server, factory }, index) => {
              const imported = `plugin${index}`
              const options = JSON.stringify(factory?.options)
              const markdown =
                framework === "react" && server === "@docs-sdk-dev/site/plugins/page-actions"
              const layer = factory
                ? markdown
                  ? `${imported}({ ...${options ?? "{}"}, markdown: route => "/content" + route + "index.md" })`
                  : `${imported}(${options ?? ""})`
                : imported
              return `[${JSON.stringify(id)}, ${JSON.stringify(server)}, ${layer}]`
            })
            .join(",")}], composeRendererThemes)`
        : "const activeTheme = base"
      const theme = local?.renderers
        ? `import renderers from "/site/renderers.tsx"
import { defineTheme } from "@docs-sdk-dev/${framework}/theme"
export default defineTheme({ extends: activeTheme, renderers })`
        : "export default activeTheme"
      const layout = local?.layout
        ? 'export { default as localLayout } from "/site/layout.tsx"'
        : "export const localLayout = undefined"
      const page = local?.page
        ? 'export { default as localPage } from "/site/render-page.ts"'
        : "export const localPage = undefined"
      const scopedImports = scoped.map(
        ([, path], index) =>
          `const { default: scoped${index} } = await import(${JSON.stringify("/" + path)})`,
      )
      const scopedExport = `export const scopedThemes = Object.fromEntries([${scoped
        .map(([key], index) => `[${JSON.stringify(key)}, scoped${index}]`)
        .join(",")}])`
      return [base, ...entries, composed, theme, layout, page, ...scopedImports, scopedExport].join(
        "\n",
      )
    },
  }
}

export const adapterVirtualModulesRevision = digest(await readFile(new URL(import.meta.url)))
