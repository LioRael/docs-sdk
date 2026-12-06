/// <reference types="@docs-sdk-dev/astro/client" />
import { resolve } from "node:path"
import { openAstroDocsRequest } from "@docs-sdk-dev/astro/server"
import { sharedPageContext } from "@docs-sdk-dev/reader"
import { nonPublicMetadata } from "@docs-sdk-dev/core/metadata"
import { access } from "../docs/docs.access.js"
import data from "virtual:docs/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

export const publicSearchIndex = data.search
export const publication = createCompiledPublication(data)
export const publicRuntime = createDocsRuntime({ reader: publication })
const routes = new Map(publication.manifest.documents.map((entry) => [entry.route, entry]))

export async function requestPublication(getRequest: () => Request, headers: Headers) {
  if (!data.accessRequired) return
  const session = await openAstroDocsRequest(getRequest(), {
    file: process.env.DOCS_ASTRO_PRIVATE_FILE ?? resolve("docs/.docs-sdk/private.json"),
    access,
    publicRevision: publication.manifest.buildRevision,
  })
  session.applyHeaders(headers)
  return session
}

export function staticPaths() {
  return [...routes.keys()].map((route) => ({
    params: { slug: route.slice(1, -1) || undefined },
  }))
}

export function resolvePage(
  slug: string | undefined,
  session?: Awaited<ReturnType<typeof requestPublication>>,
  parameters?: URLSearchParams,
) {
  const route = slug ? "/" + slug + "/" : "/"
  const target = session
    ? session.reader.manifest.documents.find((entry) => entry.route === route)
    : routes.get(route)
  if (target)
    return (session?.runtime ?? publicRuntime).resolvePage({
      identity: target.identity,
      context:
        parameters &&
        sharedPageContext(target.identity.dimensions, parameters.get("pm"), parameters),
      match: "exact",
    })
}

export async function readPage(
  slug: string | undefined,
  session?: Awaited<ReturnType<typeof requestPublication>>,
) {
  const page = resolvePage(slug, session)
  if (page?.status !== "exact") return
  const document = await page.loadCompiledDocument()
  if (!document) return
  return {
    document,
    navigation: page.navigation,
    outline: page.outline,
    locale: page.locale,
    metadata: session ? nonPublicMetadata(document.title) : page.metadata,
    themeLabels: (session?.reader ?? publication).readLabels(page.locale),
    context: page.readContext(),
    contextBindings: page.readContextBindings(),
    ...(session && { private: true as const }),
  }
}
