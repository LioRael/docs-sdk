import type { Document, ResourcePreview } from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/core/document-reader"
import type { IslandResource } from "./island-preload.js"
import type { IslandLoader, IslandMount, IslandMountFunction } from "./island-adapter.js"

export function resourcePreviewUrl(base: string) {
  return (path: string) =>
    base.replace(/\/$/, "") + "/" + path.split("/").map(encodeURIComponent).join("/")
}

export function resourcePreviewPlan(
  resource: ResourcePreview,
  assetUrl: (path: string) => string,
): IslandResource | undefined {
  if (!resource.files || !resource.revision) return
  return {
    revision: resource.revision,
    files: resource.files.map(({ path, kind, bytes }) => ({ href: assetUrl(path), kind, bytes })),
  }
}

export function* resourcePreviewCandidates(document: Document, base: string, intent = false) {
  if (document.nativeView && !document.nativeView.semantic) return
  const assetUrl = resourcePreviewUrl(base)
  for (const section of document.sections)
    for (const artifact of section.artifacts) {
      for (const example of [artifact.example, ...(artifact.embeddedExamples ?? [])]) {
        if (
          !example?.variants?.some(
            (variant) => variant.resource && (intent || variant.preload === "eager"),
          )
        )
          continue
        const fixed = new Set([
          ...Object.keys(document.identity.dimensions),
          ...(example.contextScope?.locked ?? []),
        ])
        if (
          example.variants.some(({ context }) =>
            Object.keys(context).some((key) => !fixed.has(key)),
          )
        )
          continue
        const selected = resolveContext(example.variants, {
          ...(example.projectionContext ?? document.identity.dimensions),
          ...example.contextScope?.values,
        })
        if (
          selected.status !== "exact" ||
          (intent ? selected.value.preload === "none" : selected.value.preload !== "eager") ||
          !selected.value.resource
        )
          continue
        const plan = resourcePreviewPlan(selected.value.resource, assetUrl)
        if (plan) yield plan
      }
    }
}

type PreviewStyle = { link: HTMLLinkElement; uses: number; ready: Promise<void>; cancel(): void }
const stylesheets = new WeakMap<Element | ShadowRoot, Map<string, PreviewStyle>>()

async function useStyles(root: Element | ShadowRoot, urls: readonly string[], signal: AbortSignal) {
  signal.throwIfAborted()
  const existing = stylesheets.get(root) ?? new Map<string, PreviewStyle>()
  stylesheets.set(root, existing)
  const keys = [...new Set(urls.map((url) => new URL(url, root.ownerDocument.baseURI).href))]
  if (!keys.length) return () => {}
  const styles = keys.map((href) => {
    let style = existing.get(href)
    if (style) {
      style.uses++
      return style
    }
    const link = root.ownerDocument.createElement("link")
    link.rel = "stylesheet"
    link.href = href
    let cancel!: () => void
    const ready = new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout)
        link.onload = link.onerror = null
        if (error) reject(error)
        else resolve()
      }
      const timeout = setTimeout(
        () => finish(new Error("The preview stylesheet took too long to load.")),
        20_000,
      )
      link.onload = () => finish()
      link.onerror = () => finish(new Error("Could not load the preview stylesheet."))
      cancel = () => finish(new Error("The preview stylesheet was released."))
    })
    style = { link, uses: 1, ready, cancel }
    existing.set(href, style)
    root.append(link)
    return style
  })
  const release = () => {
    for (const [index, style] of styles.entries()) {
      if (--style.uses > 0) continue
      style.link.remove()
      style.cancel()
      existing.delete(keys[index]!)
    }
  }
  let abort!: () => void
  const aborted = new Promise<never>((_resolve, reject) => {
    abort = () => reject(signal.reason)
  })
  signal.addEventListener("abort", abort, { once: true })
  try {
    await Promise.race([Promise.all(styles.map((style) => style.ready)), aborted])
    signal.throwIfAborted()
    return release
  } catch (error) {
    release()
    throw error
  } finally {
    signal.removeEventListener("abort", abort)
  }
}

export function resourceIsland(
  resource: ResourcePreview,
  assetUrl: (path: string) => string,
  context?: (signal: AbortSignal) => IslandMount["context"],
): IslandLoader {
  const loader: IslandLoader = async () => {
    const entry = assetUrl(resource.entry)
    const module: Record<string, unknown> = await import(
      /* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ entry
    )
    const mount = module[resource.export]
    if (typeof mount !== "function")
      throw new Error("Missing resource preview export " + resource.export)
    return async (input: IslandMount) => {
      const { signal, host, portalRoot } = input
      signal.throwIfAborted()
      const remove = await useStyles(
        portalRoot ?? host.ownerDocument.head,
        resource.css.map(assetUrl),
        signal,
      )
      try {
        const output = await (mount as IslandMountFunction)({
          ...input,
          context: context?.(signal) ?? input.context,
        })
        const instance = typeof output === "function" ? { dispose: output } : output
        if (!instance || typeof instance.dispose !== "function")
          throw new Error("Expected a disposable resource preview.")
        if (signal.aborted) {
          instance.dispose()
          signal.throwIfAborted()
        }
        return {
          ...(instance.update && { update: instance.update.bind(instance) }),
          dispose() {
            try {
              instance.dispose()
            } finally {
              remove()
            }
          },
        }
      } catch (error) {
        remove()
        throw error
      }
    }
  }
  loader.resources = resourcePreviewPlan(resource, assetUrl)
  if (resource.css.length) loader.connectedHost = true
  return loader
}
