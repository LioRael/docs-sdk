import {
  createDocsAgent,
  createDocumentNavigationActions,
  createPlaygroundActions,
  readingAction,
  type DocumentTarget,
} from "@docs-sdk-dev/solid/agent"
import { pageContext, scoped } from "./package-manager.ts"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

function targets() {
  const siteRoot = document.documentElement.dataset.docsRoot ?? "/"
  const result = new Map<string, DocumentTarget>()
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    '[data-docs-products-fallback] a[href], .docs-product-sections a[href], [data-slot="docs-sidebar"] a[href], [data-docs-toc] a[href], [data-slot="docs-outline"] nav a[href^="#"]',
  )) {
    const url = new URL(link.href)
    if (
      url.origin !== location.origin ||
      !url.pathname.startsWith(siteRoot) ||
      !url.pathname.endsWith("/")
    )
      continue
    const href = url.pathname + url.search + url.hash
    if (!result.has(href))
      result.set(href, {
        href,
        label: (link.querySelector("strong")?.textContent ?? link.textContent).trim(),
        kind: link.closest('[data-docs-toc], [data-slot="docs-outline"]') ? "outline" : "document",
      })
  }
  return [...result.values()]
}

export function connect(navigate: (href: string) => void) {
  const context = () => ({
    url: location.href,
    dimensions: pageContext(),
    buildRevision: document.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content,
    markdown: document.querySelector<HTMLElement>("[data-docs-markdown]")?.dataset.docsMarkdown,
  })
  const agent = createDocsAgent({
    context,
    allow: (action) => readingAction(action, readClientLabels()),
  })
  const playgrounds = createPlaygroundActions(() => true)
  Object.defineProperty(window, "docsAgent", {
    value: Object.assign(agent, {
      dimensionContext: () => scoped?.current()?.state,
      navigation: createDocumentNavigationActions(targets, navigate),
      playgrounds: playgrounds.actions,
    }),
  })
  Object.defineProperty(window, "docsExamples", { value: agent })
  return playgrounds.register
}
