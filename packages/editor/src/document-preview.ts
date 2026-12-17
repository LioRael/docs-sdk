import type { Snapshot } from "./document-blocks.ts"
import { mountDocumentSurface, type DocumentSurface } from "./headless.ts"

// Keep the original surface and its live widgets together. Each compiled draft
// has a separate set of source stamps, event listeners and editable ranges.
export function documentPreview(
  article: HTMLElement,
  file: string,
  allowed: string[],
  busy: () => boolean,
  notice: (text: string) => void,
) {
  let mounted: { root: HTMLElement; surface?: DocumentSurface; source: string } | undefined
  function restore() {
    mounted?.surface?.dispose()
    mounted?.root.replaceWith(article)
    mounted = undefined
  }
  function show(snapshot: Snapshot, changed: () => void) {
    const { sections, fields, source } = snapshot
    if (!sections || !fields) throw Error("The preview has no editable source map.")
    const root = article.cloneNode(false) as HTMLElement
    root.contentEditable = "false"
    root.setAttribute("data-docs-document-preview", "")
    const consumed = new Set<string>()
    for (const child of article.childNodes) {
      if (
        !(child instanceof HTMLElement) ||
        child.localName !== "section" ||
        !allowed.includes(child.id)
      ) {
        root.append(child.cloneNode(true))
        continue
      }
      const section = sections.find((s) => s.id === child.id)
      if (!section || consumed.has(child.id))
        throw Error("The article sections changed. Reopen the editor.")
      consumed.add(child.id)
      const view = document.createElement("section")
      view.id = child.id
      view.className = child.className
      const prose = document.createElement("div")
      prose.className = "prose"
      const template = document.createElement("template")
      template.innerHTML = section.html
      for (const node of template.content.querySelectorAll(
        "script,style,iframe,object,embed,link,base,meta",
      ))
        node.remove()
      for (const node of template.content.querySelectorAll("*")) {
        for (const attr of node.getAttributeNames())
          if (/^on|^data-docs-island|^autofocus$|^srcdoc$/i.test(attr)) node.removeAttribute(attr)
      }
      prose.append(template.content)
      view.append(prose)
      root.append(view)
    }
    // Layout controls belong to the retained article. Their clones have no event handlers.
    for (const control of root.querySelectorAll("[data-docs-editor-layout-control]"))
      control.remove()
    if (consumed.size !== allowed.length)
      throw Error("The article sections changed. Reopen the editor.")
    const previous = mounted?.root ?? article
    previous.replaceWith(root)
    try {
      const surface = mountDocumentSurface(
        root,
        { ...fields, file, source, bodySections: allowed },
        { busy, notice, change: changed },
      )
      mounted?.surface?.dispose()
      mounted = { root, surface, source }
    } catch (error) {
      root.replaceWith(previous)
      throw error
    }
  }
  return {
    show,
    restore,
    get active() {
      return !!mounted
    },
    get root() {
      return mounted?.root ?? article
    },
    draft() {
      return mounted?.surface ? mounted.surface.draft() : mounted?.source
    },
    get composing() {
      return !!mounted?.surface?.composing
    },
  }
}
