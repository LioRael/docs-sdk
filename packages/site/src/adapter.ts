import type { WebComponentModules } from "@docs-sdk-dev/node/internal/web-modules"
import { islandRuntimes } from "@docs-sdk-dev/node/internal/island-runtime"
import { prepareSiteSsr, prepareSiteSsrBundle, type SiteSsrInput } from "./server-renderer.js"
export { openSiteSsr, type SiteSsrInput } from "./server-renderer.js"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import { resolveTheme, type ThemeConfig, type ThemeTokens } from "@docs-sdk-dev/core/theme"
import { themeStyles } from "./adapter-theme.js"
import { createHash, randomUUID } from "node:crypto"
import {
  cp,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises"
import { createRequire, isBuiltin } from "node:module"
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  sep,
} from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { componentModules, DocsError, type Document, type SearchRecord } from "@docs-sdk-dev/core"
import { scopeLabel } from "@docs-sdk-dev/reader"
import { segmentSearchText } from "@docs-sdk-dev/reader/search"
import { buildStaticIndex } from "@zbsearch/static"
import {
  compileGeneratedStyle,
  featureRuleOwners,
  partitionRendererStylesheet,
  rendererStylePlan,
} from "./style-graph.js"
import type { InlineConfig, Manifest, Plugin } from "vite"
import {
  cacheDiagnostic,
  customizeSiteVite,
  type SiteViteConfig,
  type SiteVitePhase,
} from "./vite-options.js"
import type { IslandResource, IslandResourceFile } from "@docs-sdk-dev/web/islands"
import { staticChunkClosure } from "./chunk-closure.js"

import type {
  SiteRender as Render,
  SiteRenderTheme,
  SiteStyleFeature,
} from "@docs-sdk-dev/node/internal/web-adapter"
import { annotateDocuments } from "@docs-sdk-dev/node/internal/code-annotations"
export type {
  SitePageRenderInput,
  SiteRenderTheme,
  CodePresentation,
} from "@docs-sdk-dev/node/internal/web-adapter"
const virtualExamples = "virtual:docs-examples"
const virtualExamplePreviews = "virtual:docs-example-previews"
const virtualTheme = "virtual:docs-theme"
const virtualNativePages = "virtual:docs-native-pages"
const virtualNativeRenderer = "virtual:docs-native-renderer"
const virtualNativeClient = "virtual:docs-native-client"
const virtualNativeLoaders = "virtual:docs-native-loaders"
const virtualPersistence = "virtual:docs-persistence"

function persistencePlugin(entries: readonly string[]): Plugin {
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

type NativeModule = [module: string, interactive: boolean]

function nativePagePlugin(
  pages: readonly NativeModule[],
  target: "server" | "client" | "activation",
  staged?: ReadonlyMap<string, string>,
): Plugin {
  const browser = target === "activation"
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
        return routes.size ? nativeRenderer : "\0" + source
      if (
        (target === "server" && source === virtualNativePages) ||
        (target === "client" && source === virtualNativeClient) ||
        (browser && source === virtualNativeLoaders)
      )
        return "\0" + source
      if (!browser || !importer) return
      const entry = importer === "\0" + virtualNativeLoaders && routes.has(source)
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
      if (id === "\0" + virtualNativePages) {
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
      if (id === "\0" + virtualNativeLoaders)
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
function examplesPlugin(
  root: string,
  examples: readonly string[],
  sources: readonly string[],
  compiled: Set<string>,
): Plugin {
  const tracked = new Set([...examples, ...sources].map((file) => resolve(root, file)))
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

type ExamplePreviews = Readonly<Record<string, "solid" | "react">>

function examplePreviewsPlugin(entries: ExamplePreviews): Plugin {
  const id = "\0" + virtualExamplePreviews
  return {
    name: "docs-sdk-example-previews",
    resolveId: (source) => (source === virtualExamplePreviews ? id : undefined),
    load(source) {
      if (source !== id) return
      const files = Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))
      if (!files.length) return "export const renderReact = undefined; export default {}"
      const react = files.some(([, framework]) => framework === "react")
      return `
        ${react ? 'import { createElement } from "react"; import { renderToString } from "react-dom/server";' : ""}
        export const renderReact = ${react ? "(Component, props) => renderToString(createElement(Component, props))" : "undefined"};
        export default Object.fromEntries((await Promise.allSettled([
          ${files.map(([file]) => `import(${JSON.stringify("/" + file)}).then(module => [${JSON.stringify(file)}, module])`).join(",\n")}
        ])).flatMap(result => result.status === "fulfilled" ? [result.value] : []))
      `
    },
  }
}

const virtualComponents = "virtual:docs-components"
/** Frameworks other than Solid that a component's web module can use; each brings its own mount runtime. */
type IslandFramework = "react" | "vue" | "svelte"
const islandRuntime = (framework: IslandFramework) => `virtual:docs-${framework}-islands`
/**
 * Bundle the modules of the project components pages use, each as an on-demand chunk keyed by component name. The
 * client mounts one only where its wrapper is on the page. A React, Vue or Svelte component also loads that
 * framework's mount runtime.
 */
function componentsPlugin(components: WebComponentModules): Plugin {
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
                `${JSON.stringify(name)}: { load: () => import(${JSON.stringify(packageModule ? module : "/" + module)})${symbol && symbol !== "default" ? `.then(m => ({default: m[${JSON.stringify(symbol)}]}))` : ""}${
                  framework
                    ? `, framework: ${JSON.stringify(framework)}, runtime: () => import(${JSON.stringify(islandRuntime(framework))})`
                    : ""
                } }`,
            )
            .join(",\n")}}`
        : undefined,
  }
}

function islandRuntimesPlugin(components: WebComponentModules): Plugin {
  const used = new Map(
    Object.values(components).flatMap(({ framework }) =>
      framework ? [[islandRuntime(framework), framework] as const] : [],
    ),
  )
  return {
    name: "docs-sdk-island-runtimes",
    resolveId: (source) => (used.has(source) ? "\0" + source : undefined),
    load: (id) =>
      id.startsWith("\0") && used.has(id.slice(1))
        ? islandRuntimes[used.get(id.slice(1))!]
        : undefined,
  }
}

/** The Vite plugin that compiles each framework's component files, installed by the project that uses it. */
const frameworkCompilers = {
  vue: {
    name: "Vue",
    plugin: "@vitejs/plugin-vue",
    runtime: "vue",
    create: (module: any) => module.default() as Plugin | Plugin[],
  },
  // svelte.config.js is not read, so the build depends only on inputs its cache key records.
  svelte: {
    name: "Svelte",
    plugin: "@sveltejs/vite-plugin-svelte",
    runtime: "svelte",
    create: (module: any) => module.svelte({ configFile: false }) as Plugin | Plugin[],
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
    if (text !== undefined && (JSON.parse(text) as { name?: string }).name === name)
      return { path: join(directory, "package.json"), text }
  }
  throw new Error(`Cannot find the package.json of ${name} above ${file}.`)
}

/**
 * Find the compiler plugins for the Vue and Svelte components a build uses, in the project, without loading them yet.
 * A missing package fails with the packages to install. The revision covers the installed manifests, for the cache key.
 */
async function frameworkPlugins(root: string, components: WebComponentModules) {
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
          load: async () => compiler.create(await import(pathToFileURL(entries[0]!).href)),
        }
      }),
  )
}

/**
 * Compile React component modules, and the local modules they import, with React's JSX runtime instead of Solid's.
 * It runs before the Solid compiler, which then finds no JSX left in them. React and react-dom come from the project.
 */
function reactIslandsPlugin(components: WebComponentModules): Plugin {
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
      const entry = fromRegistry || (file !== undefined && entries.has(file))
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

function mathPlugin(enabled: boolean): Plugin {
  const id = "virtual:docs-math"
  const renderer = fileURLToPath(new URL("../assets/math.ts", import.meta.url))
  return {
    name: "docs-sdk-math",
    resolveId: (key) => (key === id ? (enabled ? renderer : "\0" + id) : undefined),
    load: (key) => (key === "\0" + id ? "export default undefined" : undefined),
  }
}

type ThemePluginEntry = import("@docs-sdk-dev/core/extensions").SiteThemeLayer

function themePlugin(
  file?: string,
  installed?: string,
  client = false,
  local?: { layout?: boolean; page?: boolean; renderers?: boolean; client?: boolean },
  plugins: readonly ThemePluginEntry[] = [],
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
  const id = client ? "virtual:docs-theme-client" : virtualTheme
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
export const themePluginClients = [${clients.join(",")}];`
      }
      const source = installed ?? (file && "/" + file)
      const base = source ? `import base from ${JSON.stringify(source)}` : "const base = {}"
      const entries = plugins.map(({ server, export: name, package: installed }, index) => {
        const entry = JSON.stringify(installed ? server : "/" + server)
        return name
          ? `import { ${name} as plugin${index} } from ${entry}`
          : `import plugin${index} from ${entry}`
      })
      const composed = entries.length
        ? `import { composeSiteTheme } from "@docs-sdk-dev/site/theme-plugins"
const activeTheme = composeSiteTheme(base, [${plugins
            .map(({ id, server, factory }, index) => {
              const imported = `plugin${index}`
              const layer = factory
                ? `${imported}(${JSON.stringify(factory.options) ?? ""})`
                : imported
              return `[${JSON.stringify(id)}, ${JSON.stringify(server)}, ${layer}]`
            })
            .join(",")}])`
        : "const activeTheme = base"
      const theme = local?.renderers
        ? `import renderers from "/site/renderers.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"
export default defineTheme({ extends: activeTheme, renderers })`
        : "export default activeTheme"
      const layout = local?.layout
        ? 'export { default as localLayout } from "/site/layout.tsx"'
        : "export const localLayout = undefined"
      const page = local?.page
        ? 'export { default as localPage } from "/site/render-page.ts"'
        : "export const localPage = undefined"
      return [base, ...entries, composed, theme, layout, page].join("\n")
    },
  }
}

const digest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const adapterRevision = digest(await readFile(new URL(import.meta.url)))

/** Record every source module a build bundled, so a cached build can prove its inputs are unchanged. */
type ModuleSource = (
  file: string,
  phase: "load" | "cache",
) => { readonly text: string; revision: string; bytes?: () => Uint8Array } | undefined

function webInputKind(path: string, suffix: string, assetsInclude: (path: string) => boolean) {
  if (suffix === "?raw") return "raw"
  if (suffix === "?url" || (assetsInclude(path) && ["", "?inline", "?no-inline"].includes(suffix)))
    return "asset"
  if (!suffix && /\.(?:[cm]?[jt]sx?|json|vue|svelte)$/.test(path)) return "module"
}

function capturedModules(
  source: ModuleSource | undefined,
  revisions: Map<string, string>,
  probes: Map<string, string | null>,
  stage: string,
  staged: Map<string, string>,
  projectPath: (id: string) => string,
): Plugin {
  const copies = new Map<string, Promise<string>>()
  function existsInSnapshot(path: string) {
    const file = source?.(path, "cache")
    // A file that was absent can later outrank the module this bundle used.
    probes.set(path, file?.revision ?? null)
    return !!file
  }
  async function stageAsset(path: string, bytes: () => Uint8Array) {
    const folder = join(stage, "url-inputs", digest(path))
    await mkdir(folder, { recursive: true })
    const copy = join(await realpath(folder), basename(path))
    await writeFile(copy, bytes())
    staged.set(copy, path)
    return copy
  }
  return {
    name: "docs-sdk-captured-modules",
    enforce: "pre",
    async resolveId(specifier, importer) {
      if (!source || !importer) return
      const entry =
        importer === "\0" + virtualExamples ||
        importer === "\0" + virtualExamplePreviews ||
        importer === "\0" + virtualTheme ||
        importer === "\0" + virtualComponents ||
        importer === "\0" + virtualNativePages ||
        importer === "\0" + virtualNativeLoaders
      if (!entry && !revisions.has(importer)) return
      const config = this.environment.getTopLevelConfig()
      const name = specifier.split("?")[0]!
      const suffix = specifier.slice(name.length)
      if (!name || specifier.includes("#")) return
      let path
      if (name.startsWith("/") && !name.startsWith("//")) path = resolve(config.root, "." + name)
      else if (!entry && (name.startsWith("./") || name.startsWith("../")))
        path = resolve(dirname(importer), name)
      else return
      if (webInputKind(path, suffix, config.assetsInclude) && existsInSnapshot(path))
        return path + suffix
      if (entry || suffix) return
      const extension = extname(name)
      if (extension) {
        if (!/^\.(?:js|jsx|mjs|cjs)$/.test(extension)) return
        const tsPath = path.slice(0, -extension.length) + extension.replace("js", "ts")
        if (existsInSnapshot(tsPath)) return tsPath
        if (extension === ".js" && existsInSnapshot(tsPath + "x")) return tsPath + "x"
        return
      }
      if (existsInSnapshot(path)) return
      const extensions = this.environment.config.resolve.extensions
      const leaf = name.split("/").at(-1)
      if (leaf && leaf !== "." && leaf !== "..") {
        for (const extension of extensions) {
          if (existsInSnapshot(path + extension)) return path + extension
        }
      }
      // A directory package owns its entry point and conditions.
      if (existsInSnapshot(join(path, "package.json"))) return
      for (const extension of extensions) {
        const index = join(path, "index" + extension)
        if (existsInSnapshot(index)) return index
      }
      // Preserve the host's diagnostic for an existing file omitted from its declared snapshot.
      const originalImporter = projectPath(importer)
      if (originalImporter !== importer) {
        const live = await this.resolve(specifier, originalImporter, { skipSelf: true })
        if (live && isAbsolute(live.id)) source(live.id, "load")
      }
    },
    async load(id) {
      if (!source || !isAbsolute(id)) return
      const query = id.indexOf("?")
      const suffix = query >= 0 ? id.slice(query) : ""
      const path = query >= 0 ? id.slice(0, query) : id
      if (staged.has(path)) return
      const kind = webInputKind(path, suffix, this.environment.getTopLevelConfig().assetsInclude)
      if (!kind) return
      const file = source(path, "load")
      if (file) {
        if (kind === "asset") {
          if (!file.bytes) return
          // Different URL modes can load concurrently. Give Vite one completed immutable file for all of them.
          let copy = copies.get(path)
          if (!copy) copies.set(path, (copy = stageAsset(path, file.bytes)))
          revisions.set(id, file.revision)
          return {
            code: `export { default } from ${JSON.stringify((await copy) + suffix)}`,
            moduleType: "js",
          }
        }
        revisions.set(id, file.revision)
        return kind === "raw"
          ? { code: `export default ${JSON.stringify(file.text)}`, moduleType: "js" }
          : file.text
      }
    },
  }
}

/** Vite reports CSS imports and asset dependencies to the bundler while transforming each stylesheet.
 * Rolldown does not expose the build's watch list on the output hook context. Record those same
 * files as they are registered, preserving the original transform, filter and watcher behavior.
 */
function cssDependencies(files: Set<string>): Plugin {
  return {
    name: "docs-sdk-css-dependencies",
    configResolved(config) {
      const css = config.plugins.find((plugin) => plugin.name === "vite:css")
      const transform = css?.transform
      if (!css || !transform || typeof transform === "function")
        throw new Error("Unsupported Vite CSS transform hook.")
      const handler = transform.handler
      css.transform = {
        ...transform,
        handler(code, id, options) {
          const context = Object.create(this) as typeof this
          context.addWatchFile = (file) => {
            files.add(file)
            this.addWatchFile(file)
          }
          return handler.call(context, code, id, options)
        },
      }
    },
  }
}

function modulesPlugin(
  modules: Set<string>,
  captured: Map<string, string>,
  staged: Map<string, string>,
): Plugin {
  return {
    name: "docs-sdk-modules",
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue
        for (const id of output.moduleIds) {
          const file = id.split("?")[0]!
          // Linked workspaces and locally patched installed packages may change without a lockfile edit.
          if (isAbsolute(file) && !captured.has(id) && !staged.has(file)) modules.add(file)
        }
      }
    },
  }
}

/** An installed module's public export target can change while the previous file still exists. */
async function includePackageManifests(modules: Set<string>) {
  const visited = new Set<string>()
  for (const file of [...modules]) {
    let directory = dirname(file)
    while (!visited.has(directory)) {
      visited.add(directory)
      const manifest = join(directory, "package.json")
      if (
        await stat(manifest).then(
          (info) => info.isFile(),
          (error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error
            return false
          },
        )
      ) {
        modules.add(manifest)
        break
      }
      if (directory === dirname(directory)) break
      directory = dirname(directory)
    }
  }
}

async function unchanged(modules: Record<string, string>) {
  for (const [file, expected] of Object.entries(modules)) {
    const actual = await readFile(file).then(digest, () => null)
    if (actual !== expected) return false
  }
  return true
}

/** Keep the newest few entries in a directory; older ones belong to sources or toolchains no longer in use. */
async function prune(directory: string, keep: number) {
  const entries = await Promise.all(
    (await readdir(directory).catch(() => [] as string[]))
      .filter((name) => /^[0-9a-f]{64}$/.test(name))
      .map(async (name) => ({ name, time: (await stat(join(directory, name))).mtimeMs })),
  )
  for (const { name } of entries.sort((left, right) => right.time - left.time).slice(keep))
    await rm(join(directory, name), { recursive: true, force: true })
}

/** Entries under one key differ only by source contents; return the first whose recorded modules all still match. */
async function lookup(directory: string, source?: ModuleSource) {
  for (const name of await readdir(directory).catch(() => [] as string[])) {
    if (!/^[0-9a-f]{64}$/.test(name)) continue
    const meta = await readFile(join(directory, name, "meta.json"), "utf8").then(
      (text) =>
        JSON.parse(text) as {
          modules: Record<string, string>
          captured: Record<string, string | null>
        },
      () => null,
    )
    if (
      meta &&
      Object.entries(meta.captured).every(
        ([id, revision]) => (source?.(id.split("?")[0]!, "cache")?.revision ?? null) === revision,
      ) &&
      (await unchanged(meta.modules))
    )
      return { directory: join(directory, name), captured: meta.captured }
  }
  return null
}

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
    vite?: SiteViteConfig
    dev?: boolean
    protected?: boolean
    exampleSources?: readonly string[]
    examplePreviews?: ExamplePreviews
    themeConfig?: ThemeConfig
    local?: { layout?: boolean; page?: boolean; renderers?: boolean; client?: boolean }
    components?: WebComponentModules
    nativePages?: readonly NativeModule[]
    persistenceModules?: readonly string[]
    themePlugins?: readonly ThemePluginEntry[]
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
  const renderer = fileURLToPath(new URL("../assets/render.tsx", import.meta.url))
  const client = fileURLToPath(new URL("../assets/client.tsx", import.meta.url))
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
  const environment = cache && vite.loadEnv(mode, envDir)
  // Compiler plugins run in Node, outside the bundle, so the key records their installed versions instead.
  const compilers = await frameworkPlugins(projectRoot, options.components ?? {})
  const examplePreviews = options.protected ? {} : (options.examplePreviews ?? {})
  const nativePages = options.nativePages ?? []
  const hydrateNative = nativePages.some(([, interactive]) => interactive)
  const key =
    cache &&
    digest(
      JSON.stringify({
        format: 3,
        capturedModules: !!options.moduleSource,
        sourceRoot: !!options.prepareSourceRoot,
        adapter: adapterRevision,
        toolchain: cache.toolchain,
        theme: options.theme,
        themePlugins: options.themePlugins,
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
    const { default: solid } = await import("@solidjs/vite-plugin")
    // Keep .cts in Vite’s CommonJS pipeline so module.exports is available to default imports.
    const solidOptions = { exclude: /\.cts$/ }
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
      return build(tailored)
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
          "@docs-sdk-dev/solid",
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
        reactIslandsPlugin(options.components ?? {}),
        inputPlugin,
        nativePagePlugin(nativePages, "server"),
        examplePreviewsPlugin(examplePreviews),
        solid({ ...solidOptions, ssr: hydrateNative }),
        themePlugin(
          options.theme,
          options.themePackage,
          false,
          options.local,
          options.themePlugins,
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
    const frameworks = await Promise.all(compilers.map((compiler) => compiler.load()))
    await buildPhase("client", {
      base: "./",
      plugins: [
        trackCss && cssDependencies(modules),
        reactIslandsPlugin(options.components ?? {}),
        nativePagePlugin(nativePages, "client"),
        inputPlugin,
        ...frameworks,
        solid(solidOptions),
        examplesPlugin(common.root, examples, options.exampleSources ?? [], compiledExamples),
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
      const input = fileURLToPath(new URL("../assets/native-client.tsx", import.meta.url))
      await buildPhase("native", {
        base: "./",
        plugins: [
          trackCss && cssDependencies(modules),
          nativePagePlugin(nativePages, "activation", staged),
          inputPlugin,
          solid({ ...solidOptions, ssr: true }),
          modulesPlugin(modules, captured, staged),
        ],
        build: {
          outDir,
          manifest: true,
          rolldownOptions: { input, preserveEntrySignatures: "strict" },
        },
      })
      const nativeManifest: Manifest = JSON.parse(
        await readFile(join(outDir, ".vite/manifest.json"), "utf8"),
      )
      const entry = Object.values(nativeManifest).find((chunk) => chunk.isEntry)
      if (!entry) throw new Error("Missing Solid native client entry in the Vite manifest.")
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
      const manifest: Manifest = JSON.parse(await readFile(path, "utf8"))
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
    if (slot && cache) {
      // Write a complete entry beside the cache, then rename it into place, so readers never see half an entry.
      // Entries are named by their recorded sources, so reverting an edit or switching branches finds the old build.
      const temporary = join(cache.directory, `.tmp-${randomUUID()}`)
      try {
        await mkdir(temporary, { recursive: true })
        await cp(server, join(temporary, "server"), { recursive: true })
        await cp(output, join(temporary, "public"), { recursive: true })
        if (
          options.themePackage ||
          options.themeClientPackage ||
          options.persistenceModules?.length
        )
          await includePackageManifests(modules)
        const recorded = Object.fromEntries(
          await Promise.all(
            [...modules].sort().map(async (file) => [file, digest(await readFile(file))]),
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
  const {
    htmlPage,
    nativeThemeTokens,
    nativeThemeAnnotator,
  }: {
    htmlPage: Render
    nativeThemeTokens?: ThemeTokens
    nativeThemeAnnotator?: import("@docs-sdk-dev/core").CodeAnnotator
  } = await import(pathToFileURL(join(server, "render.mjs")).href)
  const manifest: Manifest = JSON.parse(await readFile(join(output, ".vite/manifest.json"), "utf8"))
  const clientEntry = Object.values(manifest).find((chunk) => chunk.isEntry)
  if (!clientEntry) throw new Error("Missing Solid client entry in the Vite manifest.")
  const nativeScript = hydrateNative
    ? await readFile(join(server, "native-client.txt"), "utf8")
    : undefined

  const design = resolveTheme(options.themeConfig, nativeThemeTokens)
  const styles = new Set<string>()
  async function stylesheet(source: string) {
    const href = `/assets/docs-${digest(source).slice(0, 12)}.css`
    await writeFile(join(output, href), source)
    styles.add(href)
  }
  if (design.cssMode === "replace" && css === undefined)
    throw new DocsError("DOCS_SITE_INVALID", "site.theme.cssMode replace requires site/style.css.")
  if (design.cssMode === "extend")
    await stylesheet(compileGeneratedStyle(await themeStyles(design, output, digest)))
  if (css !== undefined && design.cssMode === "replace") await stylesheet(css)
  const { appearance, density, contrast, preset, cssMode } = design
  const theme: SiteRenderTheme = {
    appearance,
    cssMode,
    density,
    contrast,
    preset,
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
  const serverManifest: Manifest = JSON.parse(
    await readFile(join(server, ".vite/manifest.json"), "utf8"),
  )
  const stylePlan = rendererStylePlan(
    serverManifest,
    nativePages.map(([file]) => file),
    Object.keys(examplePreviews),
  )
  const featureStyles: NonNullable<
    import("@docs-sdk-dev/node/internal/web-adapter").SiteAssets["featureStyles"]
  > = {}
  const featureNames: readonly SiteStyleFeature[] = [
    "twoslash",
    "image-zoom",
    "page-actions",
    "ask-ai",
  ]
  const customClient =
    options.local?.client ||
    options.themeClientPackage ||
    options.themePlugins?.some(({ client }) => client)
  const owners =
    options.vite || customClient || !stylePlan.shell.length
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
  if (css !== undefined && design.cssMode === "extend") await stylesheet(css)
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
  const assetDigests = await Promise.all(
    assetFiles.map(async (file) => {
      const bytes = await readFile(join(assetsDirectory, file))
      sizes.set("assets/" + file, bytes.length)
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
  function resource(entries: readonly string[]): IslandResource | undefined {
    if (!Object.hasOwn(manifest, entries[0]!)) return
    const closure = staticChunkClosure(entries, manifest)
    const file = (path: string, kind: IslandResourceFile["kind"]): IslandResourceFile => ({
      href: path,
      kind,
      bytes: sizes.get(path),
    })
    const files = [
      ...closure.css.filter((path) => !clientStyles.has(path)).map((path) => file(path, "style")),
      ...closure.modules
        .filter((path) => !clientModules.has(path))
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
      const runtimeKey = component.framework && runtimeKeys.get(islandRuntime(component.framework))
      const entry = resource([component.module, ...(runtimeKey ? [runtimeKey] : [])])
      return entry ? [[name, entry]] : []
    }),
  )
  const exampleResources = Object.fromEntries(
    examples.flatMap((path) => {
      const entry = resource([path])
      return entry ? [[path, entry]] : []
    }),
  )
  const assets = {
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
    assets,
    prepareCode: nativeThemeAnnotator
      ? (documents: import("@docs-sdk-dev/core").Document[]) =>
          annotateDocuments(documents, nativeThemeAnnotator)
      : undefined,
    prepareSsrBundle: (directory: string) =>
      prepareSiteSsrBundle(directory, join(server, "render.mjs")),
    prepareSsr: (directory: string, input: SiteSsrInput) =>
      prepareSiteSsr(directory, input, assets),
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

/**
 * The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
 * box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
 * result shows; agents read the full index (search.json) instead.
 */
export async function searchFiles(
  records: readonly SiteSearchRecord[],
  options: { labels?: Readonly<Record<string, string>>; localeDimension?: string } = {},
) {
  const { files } = await buildStaticIndex({
    records: records.map((record) => {
      const segment = (text: string) =>
        segmentSearchText(text, record.context[options.localeDimension ?? "locale"])
      const labels = [record.title, record.heading].filter(Boolean).join(" ")
      const segmentedLabels = segment(labels)
      return {
        title: record.title,
        ...(record.heading ? { heading: record.heading } : {}),
        ...(segmentedLabels === labels ? {} : { segmentedLabels }),
        subheadingText: segment(
          (record.subheadings ?? []).map((subheading) => subheading.text).join(" "),
        ),
        ...(record.description ? { description: segment(record.description) } : {}),
        text: segment(record.text),
        document: record.document,
        route: record.route,
        snippet: record.snippet,
        context: record.context,
        ...(record.projection && { projection: record.projection }),
        ...(record.subheadings ? { subheadings: record.subheadings } : {}),
        ...(record.tags?.length ? { tags: record.tags } : {}),
        ...(record.products?.length ? { products: record.products } : {}),
      }
    }),
    schema: Object.fromEntries(searchFields.map((field) => [field, "string" as const])),
  })
  const filters = searchFilters(records, options.labels)
  if (filters) {
    // The search box reads the manifest before its first query anyway, so the filters cost no request of their own.
    const manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json")))
    files.set(
      "manifest.json",
      new TextEncoder().encode(JSON.stringify({ ...manifest, docsFilters: filters })),
    )
  }
  return files
}

/** A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results. */
export type SiteSearchRecord = SearchRecord & {
  tags?: readonly string[]
  products?: readonly string[]
}

/**
 * What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
 * navigation order (when there are two or more), labels for those whose navigation label is not the default one for
 * their scope, and every tag pages declare. Absent when there is nothing to narrow by.
 */
export interface SearchFilterOptions {
  sections?: string[]
  labels?: Record<string, string>
  tags?: string[]
}

function searchFilters(
  records: readonly SiteSearchRecord[],
  labels: Readonly<Record<string, string>> = {},
): SearchFilterOptions | undefined {
  const sections = [
    ...new Set(
      records.flatMap((record) =>
        record.document ? [record.document.slice("document:".length).split("/")[0]!] : [],
      ),
    ),
  ]
  const tags = [...new Set(records.flatMap((record) => record.tags ?? []))].sort()
  const named = Object.fromEntries(
    sections.flatMap((scope) =>
      labels[scope] && labels[scope] !== scopeLabel(scope) ? [[scope, labels[scope]]] : [],
    ),
  )
  const filters: SearchFilterOptions = {
    ...(sections.length > 1
      ? { sections, ...(Object.keys(named).length ? { labels: named } : {}) }
      : {}),
    ...(tags.length ? { tags } : {}),
  }
  return Object.keys(filters).length ? filters : undefined
}
