import { generateHydrationScript, renderToString, type JSX } from "@solidjs/web"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import { composeContent, isContentTree, projectContent } from "@docs-sdk-dev/core/content"
import { Content, NativePageProvider, nativeContentKey } from "@docs-sdk-dev/solid/native-page"
import { createContextBridge, type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import {
  nativePageDocument,
  nativeViewAnchorContract,
  nativeViewAnchorContractAttribute,
} from "@docs-sdk-dev/web/renderers"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import entries from "virtual:docs-native-pages"
import { renderNativeFragment } from "./native-fragment.ts"

export function nativePage(document: Document) {
  const view = document.nativeView
  if (!view) return
  const entry = entries[view.module]
  if (
    typeof entry?.page.default !== "function" ||
    (view.layout === "custom" && typeof entry.page.Layout !== "function")
  )
    throw new DocsError(
      "DOCS_NATIVE_PAGE_INVALID",
      "The native page must export its view and any declared Layout component.",
      { source: view.module },
    )
  return { ...entry, view }
}

export function renderNativeView(
  document: Document,
  native: NonNullable<ReturnType<typeof nativePage>>,
  canonicalHtml: string,
  contract: PublishedContext | undefined,
  contextValues: Record<string, string>,
  snapshot: ContextSnapshot | undefined,
  renderFragment: (artifact: Document["sections"][number]["artifacts"][number]) => string,
) {
  const {
    key,
    page: { default: Page, body },
    view,
  } = native
  const metadata = nativePageDocument(document)
  const lifetime = new AbortController()
  const values =
    contract &&
    Object.fromEntries(
      contract.keys.flatMap(({ id }) =>
        Object.hasOwn(contextValues, id) ? [[id, contextValues[id]!]] : [],
      ),
    )
  const bridge =
    contract &&
    createContextBridge(contract, {
      values: snapshot?.values ?? values,
      requested: snapshot?.requested,
      identity: { scope: document.identity.scope, document: document.identity },
      signal: lifetime.signal,
    }).bridge
  const scope: Parameters<typeof NativePageProvider>[0]["value"] = {
    page: { document: metadata, docsContext: bridge?.(document.route, undefined, lifetime.signal) },
    render: renderNativeFragment,
    project({ content, projections, facts }) {
      const fragment = nativeContentKey(content, body)
      if (fragment === "body")
        return { key: fragment, html: canonicalHtml, canonical: !!view.semantic }
      const tree =
        content &&
        ("schemaVersion" in content
          ? content
          : { schemaVersion: 1, blocks: Array.isArray(content) ? content : [content] })
      if (!isContentTree(tree))
        throw new DocsError(
          "DOCS_NATIVE_PAGE_CONTENT",
          "Expected a semantic block, block array or content group.",
          { source: view.module },
        )
      const origin = { kind: "placement" as const, placement: view.module }
      const composed = composeContent(tree, origin, contextValues, projections, facts)
      const source = { source: view.module, layer: "entry" as const }
      const artifact = {
        ...projectContent(composed.content, { source: view.module, origin, renderPlan: true }),
        provenance: [source],
      }
      return { key: fragment, html: renderFragment(artifact), canonical: false }
    },
  }
  let html: string
  let head = ""
  try {
    html = renderToString(
      () => (
        <NativePageProvider value={scope}>
          <Page {...scope.page}>{view.semantic && <Content />}</Page>
        </NativePageProvider>
      ),
      {
        renderId: key,
        noScripts: true,
        onHead(content) {
          head = content
        },
      },
    )
  } finally {
    lifetime.abort()
  }
  const attrs = {
    [nativeViewAnchorContractAttribute]: nativeViewAnchorContract(document),
    "data-docs-native-module": view.interactive ? key : undefined,
    "data-docs-native-page": view.interactive ? JSON.stringify(metadata) : undefined,
  }
  const content = (): JSX.Element => <div data-docs-native-view {...attrs} innerHTML={html} />
  return { content, head: (view.interactive ? generateHydrationScript() : "") + head }
}
