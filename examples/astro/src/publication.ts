/// <reference types="@docs-sdk-dev/astro/client" />
import data from "virtual:docs/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

export const publication = createCompiledPublication(data)
const runtime = createDocsRuntime({ reader: publication })
const routes = new Map(publication.manifest.documents.map((entry) => [entry.route, entry]))

export function staticPaths() {
  return [...routes.keys()].map((route) => ({
    params: { slug: route.slice(1, -1) || undefined },
  }))
}

export function resolvePage(slug: string | undefined) {
  const route = slug ? "/" + slug + "/" : "/"
  const target = routes.get(route)
  if (target) return runtime.resolvePage({ identity: target.identity, match: "exact" })
}

export async function readPage(slug: string | undefined) {
  const page = resolvePage(slug)
  if (page?.status !== "exact") return
  const document = await page.loadCompiledDocument()
  if (!document) return
  return {
    document,
    navigation: page.navigation,
    outline: page.outline,
    locale: page.locale,
    metadata: page.metadata,
    themeLabels: publication.readLabels(page.locale),
  }
}
