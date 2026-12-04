import { DocsError } from "@docs-sdk-dev/core"
import type { InlineConfig, Plugin, UserConfig } from "vite"

export interface SiteVitePhase {
  command: "build" | "serve"
  mode: "production"
  target: "server" | "client" | "native"
}

/** Site owns entry points, output, publication, and the build environment. */
export type SiteViteOptions = Pick<UserConfig, "plugins" | "css" | "define" | "optimizeDeps"> & {
  resolve?: Pick<NonNullable<UserConfig["resolve"]>, "alias">
  server?: { proxy?: Readonly<Record<string, string>> }
}
export type SiteViteConfig =
  SiteViteOptions | ((phase: SiteVitePhase) => SiteViteOptions | Promise<SiteViteOptions>)

const cacheDiagnostic =
  "Site Vite cache disabled because site.vite can depend on inputs outside the captured project."

function invalid(field: string, message: string): never {
  throw new DocsError("DOCS_SITE_INVALID", message, { field: "site.vite." + field })
}

function fields(input: object, allowed: readonly string[], prefix = "") {
  for (const key of Object.keys(input))
    if (!allowed.includes(key))
      invalid(prefix + key, `Site manages Vite's ${prefix + key} setting.`)
}

export function siteViteConfig(site: object | undefined): SiteViteConfig | undefined {
  if (!site || !("vite" in site) || site.vite === undefined) return
  if (!site.vite || !["object", "function"].includes(typeof site.vite) || Array.isArray(site.vite))
    throw new DocsError("DOCS_SITE_INVALID", "Expected site.vite options or a phase function.", {
      field: "site.vite",
    })
  return site.vite as SiteViteConfig
}

export async function customizeSiteVite(
  vite: SiteViteConfig | undefined,
  phase: SiteVitePhase,
  config: InlineConfig,
): Promise<InlineConfig> {
  if (!vite) return config
  const custom = typeof vite === "function" ? await vite(phase) : vite
  if (!custom || typeof custom !== "object" || Array.isArray(custom))
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "Expected objects from the site.vite phase function.",
      {
        field: "site.vite",
      },
    )
  fields(custom, ["plugins", "css", "define", "resolve", "optimizeDeps", "server"])
  if (custom.resolve) fields(custom.resolve, ["alias"], "resolve.")
  if (custom.server) fields(custom.server, ["proxy"], "server.")
  const proxy = custom.server?.proxy
  if (proxy && phase.target === "client") {
    for (const [prefix, target] of Object.entries(proxy)) {
      if (
        !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\/?$/.test(prefix) ||
        ["/__docs", "/@vite", "/@fs", "/@id", "/assets"].some(
          (path) => prefix === path || prefix.startsWith(path + "/"),
        )
      )
        invalid("server.proxy", `Invalid Docs Site proxy prefix ${JSON.stringify(prefix)}.`)
      const url = typeof target === "string" && URL.parse(target)
      if (
        !url ||
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.hash
      )
        invalid(
          "server.proxy",
          "Use an HTTP(S) proxy destination without embedded credentials or fragments.",
        )
    }
  }
  return {
    ...config,
    css: custom.css,
    define: custom.define,
    resolve: custom.resolve,
    optimizeDeps: custom.optimizeDeps,
    plugins: [...(config.plugins ?? []), ...(custom.plugins ?? []), ownedConfig(config)],
    ...(proxy && phase.command === "serve" && phase.target === "client" && { server: { proxy } }),
  } satisfies InlineConfig
}

/** A post-config hook catches accidental overrides by plugin config hooks. Plugins are trusted build code. */
function ownedConfig(config: InlineConfig): Plugin {
  const rootSettings = [
    "root",
    "envDir",
    "envFile",
    "envPrefix",
    "base",
    "publicDir",
    "mode",
    "appType",
    "configFile",
    "environments",
    "builder",
  ] as const
  const buildSettings = [
    "outDir",
    "ssr",
    "manifest",
    "emitAssets",
    "write",
    "emptyOutDir",
    "lib",
    "target",
    "watch",
  ] as const
  const bundlerSettings = ["input", "output", "preserveEntrySignatures"] as const
  function owned(value: InlineConfig) {
    return [
      ...rootSettings.map((key) => [key, value[key]] as const),
      ...buildSettings.map((key) => ["build." + key, value.build?.[key]] as const),
      ...bundlerSettings.map(
        (key) =>
          [
            "build.rolldownOptions." + key,
            value.build?.rolldownOptions?.[key] ?? value.build?.rollupOptions?.[key],
          ] as const,
      ),
    ]
  }
  const expected = new Map(owned(config).map(([key, value]) => [key, JSON.stringify(value)]))
  return {
    name: "docs-sdk-site-owned-config",
    enforce: "post",
    config: {
      order: "post",
      handler(user) {
        for (const [key, value] of owned(user))
          if (JSON.stringify(value) !== expected.get(key))
            invalid(key, `Site manages Vite's ${key} setting.`)
      },
    },
  }
}

export { cacheDiagnostic }
