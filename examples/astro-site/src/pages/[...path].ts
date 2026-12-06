import type { APIRoute } from "astro"
import { realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { openSiteFetchHandler } from "@docs-sdk-dev/site/server"

let publication:
  | {
      directory: string
      fetch: ReturnType<typeof openSiteFetchHandler>
    }
  | undefined

export const ALL: APIRoute = async ({ request }) => {
  const root = process.env.DOCS_ASTRO_SITE_ROOT
  if (!root) throw new Error("Set DOCS_ASTRO_SITE_ROOT to the deployed Docs Site project.")
  if (!publication || import.meta.env.DEV) {
    const directory = await realpath(resolve(root, "dist/site"))
    if (publication?.directory !== directory)
      publication = { directory, fetch: openSiteFetchHandler(root, directory) }
  }
  return (await publication.fetch)(request)
}
