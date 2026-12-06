import type { AstroIntegration } from "astro"
import { watchProjectInputs } from "@docs-sdk-dev/node/internal/project-inputs"
import { buildSite } from "@docs-sdk-dev/site/build"

export function docsSiteDev(root: string): AstroIntegration {
  return {
    name: "docs-site-dev",
    hooks: {
      "astro:config:setup": ({ command, updateConfig, logger }) => {
        if (command !== "dev") return
        let stop: Awaited<ReturnType<typeof watchProjectInputs>> | undefined
        updateConfig({
          vite: {
            plugins: [
              {
                name: "docs-site-dev",
                async configureServer() {
                  stop = await watchProjectInputs(root, async () => {
                    await buildSite(root, { ssr: true })
                    logger.info("Published documentation")
                  })
                },
                closeBundle() {
                  return stop?.()
                },
              },
            ],
          },
        })
      },
    },
  }
}
