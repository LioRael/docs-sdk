"use client"

import {
  createElement,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { ContentScope, Context, IslandPreload, ResourcePreview } from "@docs-sdk-dev/core"
import type { ContextScopeIdentity } from "@docs-sdk-dev/core/context"
import { resolveContext } from "@docs-sdk-dev/core/document-reader"
import { resourceIsland, resourcePreviewUrl } from "@docs-sdk-dev/web/resource-preview"
import { useIslandContext, useVariantSelection } from "./context.js"
import { useIslands } from "./island-effects.js"

const isolated = () => true

function ResourceIsland({
  resource,
  base,
  scope,
  identity,
  preload,
}: {
  resource: ResourcePreview
  base: string
  scope?: ContentScope
  identity?: ContextScopeIdentity
  preload?: IslandPreload
}) {
  const surface = useRef<HTMLDivElement>(null)
  const bridge = useIslandContext()
  const [viewSource, setViewSource] = useState(false)
  const [source, setSource] = useState<string>()
  const url = useMemo(() => resourcePreviewUrl(base), [base])
  const registry = useMemo(
    () => ({
      [resource.id]: resourceIsland(
        resource,
        url,
        bridge && ((signal) => bridge(resource.id, scope, signal, identity)),
      ),
    }),
    [resource, url, bridge, scope, identity],
  )
  const options = useMemo(
    () => ({
      shadow: isolated,
      activateLabel: () => "Run example",
      resources: () => (preload === "none" ? undefined : registry[resource.id].resources),
    }),
    [preload, registry, resource.id],
  )
  useIslands(surface, registry, options)
  useEffect(() => {
    if (!viewSource || source !== undefined) return
    const lifetime = new AbortController()
    void fetch(url(resource.source), { signal: lifetime.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Source unavailable.")
        return response.text()
      })
      .then(
        (text) => {
          if (!lifetime.signal.aborted) setSource(text)
        },
        () => {
          if (!lifetime.signal.aborted) setSource("Source unavailable.")
        },
      )
    return () => lifetime.abort()
  }, [resource.source, url, viewSource, source])
  return createElement(
    "div",
    { ref: surface },
    createElement("div", {
      "data-docs-island": "",
      "data-docs-component": resource.id,
      "data-docs-activation": "interaction",
      "data-docs-preload": preload,
    }),
    createElement(
      "details",
      { onToggle: (event) => setViewSource((event.currentTarget as HTMLDetailsElement).open) },
      createElement("summary", null, "Example source"),
      createElement("pre", null, createElement("code", null, source ?? "Loading source…")),
    ),
  )
}

export function ResourcePreviewControl({
  variants,
  initial,
  scope,
  identity,
  base,
  fallback,
  groupFallback,
  restricted,
}: {
  variants: readonly {
    context: Context
    resource?: ResourcePreview
    fallbackHtml?: string
    preload?: IslandPreload
  }[]
  initial: Context
  scope?: ContentScope
  identity?: ContextScopeIdentity
  base: string
  fallback?: ReactNode
  groupFallback?: string
  restricted?: true
}) {
  const { context, ready } = useVariantSelection(variants, initial, scope, identity)
  const selected = resolveContext(variants, context)
  const original = resolveContext(variants, { ...initial, ...scope?.values })
  const variant = selected.status === "exact" ? selected.value : undefined
  const originalVariant = original.status === "exact" ? original.value : undefined
  const replacement =
    variant !== originalVariant ? (variant?.fallbackHtml ?? groupFallback) : undefined
  const visible =
    replacement === undefined
      ? fallback
      : createElement("div", {
          "data-docs-example-fallback": "",
          dangerouslySetInnerHTML: { __html: replacement },
        })
  const resource = variant?.resource
  return createElement(
    Fragment,
    null,
    visible,
    resource &&
      createElement(ResourceIsland, {
        key: resource.revision ?? resource.entry,
        resource,
        scope,
        identity,
        base,
        preload: restricted || !ready ? "none" : variant?.preload,
      }),
  )
}
