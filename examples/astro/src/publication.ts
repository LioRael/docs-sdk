/// <reference types="@docs-sdk-dev/astro/client" />
import { resolve } from "node:path"
import { openAstroDocsRequest } from "@docs-sdk-dev/astro/server"
import { sharedPageContext } from "@docs-sdk-dev/reader"
import type { NativePageModule } from "@docs-sdk-dev/react/server"
import { nativeViews } from "virtual:docs/modules"
import { nonPublicMetadata } from "@docs-sdk-dev/core/metadata"
import { access } from "../docs/docs.access.js"
import data from "virtual:docs/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { createPageContextPresenter } from "@docs-sdk-dev/web/context-bridge"

export const publicSearchIndex = data.search
export const publication = createCompiledPublication(data)
export const publicRuntime = createDocsRuntime({ reader: publication })
const presentContext = createPageContextPresenter(publication.manifest)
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
      context: parameters && sharedPageContext(target.identity.dimensions, null, parameters),
      match: "exact",
    })
}

export async function readPage(
  slug: string | undefined,
  session?: Awaited<ReturnType<typeof requestPublication>>,
  request?: Request,
) {
  const page = resolvePage(slug, session, request && new URL(request.url).searchParams)
  if (page?.status !== "exact") return
  const document = await page.loadCompiledDocument()
  if (!document) return
  const nativePath = document.nativeView?.module
  const publicEntry = routes.get(document.route)
  // The build registry includes only the native modules in the public publication.
  const module =
    nativePath && publicEntry?.key === document.key && Object.hasOwn(nativeViews, nativePath)
      ? await nativeViews[nativePath as keyof typeof nativeViews]?.()
      : undefined
  const native: NativePageModule | undefined =
    typeof module?.default === "function"
      ? {
          default: module.default as NativePageModule["default"],
          ...(typeof module.Layout === "function" && {
            Layout: module.Layout as NativePageModule["Layout"],
          }),
        }
      : undefined
  const presentation = session
    ? undefined
    : await presentContext(document.identity, page.readContext(), { request })
  return {
    ...presentation,
    ...(native && { native }),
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
