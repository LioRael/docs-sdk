import { DocsError } from "@docs-sdk-dev/core"
import type { AstroConfig, AstroIntegration } from "astro"
import { docsPlugin, type DocsPluginOptions } from "@docs-sdk-dev/vite"

/** Compile a Docs SDK project alongside the routes and renderers owned by Astro. */
export function docsAstro(options: Omit<DocsPluginOptions, "base"> = {}): AstroIntegration {
  return {
    name: "@docs-sdk-dev/astro",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        if (options.privateOutput && command === "build" && config.output !== "server")
          throw new DocsError(
            "DOCS_ACCESS_DELIVERY",
            "Set Astro output to server for a request-only Docs publication.",
          )
        const plugin = docsPlugin({ ...options, base: config.base })
        const vite: AstroConfig["vite"] = { plugins: [plugin] }
        updateConfig({ vite })
      },
    },
  }
}
