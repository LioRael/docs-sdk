import { parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5"
import type { ComponentValue } from "@docs-sdk-dev/core"
import { islandPreviewFingerprint } from "./island-adapter.js"

export interface IslandPreview {
  adapter: string
  revision: string
  render(
    props: Readonly<Record<string, ComponentValue>>,
  ): string | undefined | Promise<string | undefined>
}

function passiveMarkup(node: DefaultTreeAdapterTypes.Node): boolean {
  if ("tagName" in node) {
    if (
      ["script", "iframe", "object", "embed", "base", "meta", "link", "style", "template"].includes(
        node.tagName,
      )
    )
      return false
    if (
      node.attrs.some(
        ({ name, value }) =>
          /^on/i.test(name) ||
          /^data-docs-(?:island$|component$|mounted$|example(?:-|$)|ssr(?:-|$))/.test(name) ||
          /^(?:javascript|vbscript):/i.test(value.replace(/[\t\n\r]/g, "").trim()),
      )
    )
      return false
  }
  return !("childNodes" in node) || node.childNodes.every(passiveMarkup)
}

export interface IslandPreviewSnapshot {
  html: string
  attributes: Record<
    "data-docs-ssr-adapter" | "data-docs-ssr-revision" | "data-docs-ssr-markup",
    string
  >
}

/** Render an explicitly registered server adapter. A failed preview leaves the authored projection available. */
export function renderIslandPreview(
  definition: IslandPreview,
  rawProps = "{}",
  onError?: (error: unknown) => void,
): IslandPreviewSnapshot | undefined | Promise<IslandPreviewSnapshot | undefined> {
  if (!definition.adapter || !definition.revision) return
  function snapshot(markup: string | undefined): IslandPreviewSnapshot | undefined {
    if (!markup?.trim()) return
    const fragment = parseFragment(markup, { scriptingEnabled: true })
    if (!passiveMarkup(fragment))
      throw new Error("Island SSR previews must contain passive markup.")
    const html = serialize(fragment)
    return {
      html,
      attributes: {
        "data-docs-ssr-adapter": definition.adapter,
        "data-docs-ssr-revision": definition.revision,
        "data-docs-ssr-markup": islandPreviewFingerprint(html, rawProps),
      },
    }
  }
  try {
    const props: unknown = JSON.parse(rawProps)
    if (!props || typeof props !== "object" || Array.isArray(props)) return
    const result = definition.render(props as Record<string, ComponentValue>)
    return typeof result === "string" || result === undefined
      ? snapshot(result)
      : result.then(snapshot).catch((error) => {
          onError?.(error)
          return undefined
        })
  } catch (error) {
    onError?.(error)
  }
}
