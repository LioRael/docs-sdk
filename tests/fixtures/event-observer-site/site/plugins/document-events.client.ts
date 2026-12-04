import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
import { documentationReading } from "@docs-sdk-dev/web/reading"
import { createScrollSpyBehavior } from "@docs-sdk-dev/web/scroll-spy"

const channel = createDocumentationEvents("client")
channel.subscribe((event) => {
  window.dispatchEvent(new CustomEvent("documentation-observed", { detail: event }))
})

let previous: string | undefined
export function mountTheme(root: Document, signal: AbortSignal) {
  const marker = root.querySelector<HTMLElement>('[data-docs-plugin="document-events"]')
  const revision = root.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content
  if (!marker?.dataset.document || !revision) return
  const document = marker.dataset.document
  const context = JSON.parse(marker.dataset.context!)
  const reading = documentationReading(
    { channel, visibility: "public", signal },
    { document, revision, context },
    signal,
    previous !== undefined && previous !== document,
  )
  // A second enhancement for this visit shares the page lifetime.
  documentationReading({ channel, visibility: "public", signal }, { document, revision, context }, signal)
  previous = document
  createScrollSpyBehavior({
    surface: root,
    signal,
    links: () => [...root.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")],
    onChange: reading.section,
  })
}


export function documentationEvents(root: Document, signal: AbortSignal) {
  const marker = root.querySelector<HTMLElement>('[data-docs-plugin="document-events"]')
  const document = marker?.dataset.document
  const revision = root.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content
  if (!document || !revision) return
  return { channel, visibility: "public", signal, subject: () => ({ document, revision }) } as const
}
