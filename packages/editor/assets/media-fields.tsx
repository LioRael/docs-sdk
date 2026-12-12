import { render } from "@solidjs/web"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { createSignal } from "solid-js"
import type { EditSource } from "./document-surface.ts"
import { writeFenceSource } from "./fenced-code.ts"
import { writeImage } from "./media-source.ts"

type Edit = { span: readonly [number, number]; value: string }
const mathModule = "/__docs/workbench/math.js"

export function mountMediaFields(article: HTMLElement, source: EditSource, busy: () => boolean) {
  if (!source.images?.length && !source.fences?.some((item) => item.math)) return
  const doc = article.ownerDocument
  const lifetime = new AbortController()
  const { signal } = lifetime
  const reads: (() => Edit | undefined)[] = []
  const cleanup: (() => void)[] = []
  let active: { hide(): void; trigger: HTMLElement; panel: HTMLElement } | undefined
  function outside(event: Event) {
    if (
      active &&
      event.target instanceof Node &&
      !active.panel.contains(event.target) &&
      !active.trigger.contains(event.target)
    )
      active.hide()
  }
  doc.addEventListener("pointerdown", outside, { capture: true, signal })
  doc.addEventListener("focusin", outside, { signal })
  const elements = new Map<string, HTMLElement | null>()
  for (const node of article.querySelectorAll<HTMLElement>(
    ":scope > section[id] > .prose > :is(p,span.katex)[data-docs-editor-source]",
  )) {
    if (!source.bodySections.includes(node.closest("section[id]")!.id)) continue
    const key = node.getAttribute("data-docs-editor-source")!
    elements.set(key, elements.has(key) ? null : node)
  }

  function attach(
    owner: HTMLElement,
    trigger: HTMLElement,
    label: string,
    fields: () => ReturnType<typeof Input>,
    read: () => Edit | undefined,
  ) {
    const panel = doc.createElement("div")
    panel.setAttribute("data-docs-editor-media-fields", "")
    panel.contentEditable = "false"
    panel.inert = true
    const inner = doc.createElement("div")
    panel.append(inner)
    const oldTab = trigger.getAttribute("tabindex")
    trigger.tabIndex = 0
    trigger.setAttribute("data-docs-editor-media", "")
    trigger.setAttribute("aria-expanded", "false")
    trigger.setAttribute("aria-description", label)
    let dispose: (() => void) | undefined
    function hide() {
      panel.inert = true
      trigger.setAttribute("aria-expanded", "false")
      active = undefined
    }
    function show() {
      if (busy()) return
      if (active?.hide !== hide) active?.hide()
      if (!dispose) {
        owner.after(panel)
        dispose = render(fields, inner)
      }
      active = { hide, trigger, panel }
      trigger.setAttribute("aria-expanded", "true")
      panel.inert = false
      queueMicrotask(() => {
        if (active?.hide === hide) inner.querySelector<HTMLElement>("textarea,input")?.focus()
      })
    }
    trigger.addEventListener(
      "click",
      (event) => {
        event.preventDefault()
        event.stopPropagation()
        show()
      },
      { signal, capture: true },
    )
    trigger.addEventListener(
      "keydown",
      (event) => {
        if (!event.isComposing && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault()
          show()
        }
      },
      { signal },
    )
    panel.addEventListener(
      "keydown",
      (event) => {
        if (event.isComposing) return
        if (
          event.key === "Escape" ||
          (event.key === "Enter" && event.target instanceof HTMLInputElement)
        ) {
          event.preventDefault()
          event.stopPropagation()
          hide()
          trigger.focus({ preventScroll: true })
        }
      },
      { signal },
    )
    reads.push(() => {
      if (!article.contains(owner) || !owner.contains(trigger))
        throw new Error("Undo the change to the original image or formula before saving.")
      return read()
    })
    cleanup.push(() => {
      dispose?.()
      panel.remove()
      for (const name of [
        "data-docs-editor-media",
        "aria-description",
        "aria-expanded",
        "data-docs-math-invalid",
      ])
        trigger.removeAttribute(name)
      if (oldTab === null) trigger.removeAttribute("tabindex")
      else trigger.setAttribute("tabindex", oldTab)
    })
  }

  for (const target of source.images ?? []) {
    const owner = elements.get(source.revision + ":" + target.line)
    const image = owner?.querySelector<HTMLImageElement>(":scope > img:only-child")
    if (!owner || !image || image.alt !== target.alt || image.title !== target.title) continue
    const [alt, setAlt] = createSignal(target.alt)
    const [title, setTitle] = createSignal(target.title)
    attach(
      owner,
      image,
      "Edit image description and title",
      () => (
        <div class="docs-dev-image-fields">
          <label>
            Alt text
            <Input
              value={alt()}
              readonly={busy()}
              onValueChange={(value) => {
                setAlt(value)
                image.alt = value
              }}
            />
          </label>
          <label>
            Image title
            <Input
              value={title()}
              readonly={busy()}
              onValueChange={(value) => {
                setTitle(value)
                if (value) image.title = value
                else image.removeAttribute("title")
              }}
            />
          </label>
        </div>
      ),
      () => {
        const value = writeImage(source.source, target, alt(), title())
        if (value !== undefined) return { span: target.range, value }
      },
    )
    cleanup.push(() => {
      image.alt = target.alt
      if (target.title) image.title = target.title
      else image.removeAttribute("title")
    })
  }

  for (const target of source.fences ?? []) {
    if (!target.math) continue
    const node = elements.get(source.revision + ":" + target.line)
    if (
      !node ||
      node.querySelector('annotation[encoding="application/x-tex"]')?.textContent !==
        target.value.trimEnd()
    )
      continue
    const [tex, setTex] = createSignal(target.value)
    let frame = 0
    let preview: ((value: string) => string | null) | undefined
    let original: Node[] | undefined
    attach(
      node,
      node,
      "Edit formula",
      () => {
        const [message, setMessage] = createSignal("")
        const [invalid, setInvalid] = createSignal(false)
        function refresh() {
          if (!preview || frame || signal.aborted) return
          frame = doc.defaultView!.requestAnimationFrame(() => {
            frame = 0
            const rendered = preview!(tex().trimEnd())
            node!.toggleAttribute("data-docs-math-invalid", !rendered)
            setInvalid(!rendered)
            setMessage(rendered ? "" : "Incomplete TeX. Showing the last valid formula.")
            if (!rendered) return
            // Only the site's own trust-disabled KaTeX renderer supplies markup.
            const template = doc.createElement("template")
            template.innerHTML = rendered
            const math = template.content.querySelector("math")
            if (!math) return
            original ??= Array.from(node!.childNodes)
            node!.replaceChildren(math)
          })
        }
        void import(/* @vite-ignore */ mathModule).then(
          (module) => {
            preview = (module as { default: (tex: string) => string | null }).default
            if (tex() !== target.value) refresh()
          },
          () => {
            if (!signal.aborted) setMessage("Preview unavailable. You can still edit the TeX.")
          },
        )
        return (
          <div class="docs-dev-tex-fields">
            <label>
              Formula (TeX)
              <Textarea
                rows={1}
                value={tex()}
                readonly={busy()}
                aria-invalid={invalid() ? "true" : undefined}
                onValueChange={(value) => {
                  setTex(value)
                  refresh()
                }}
              />
            </label>
            <span aria-live="polite">{message()}</span>
          </div>
        )
      },
      () => {
        const value = writeFenceSource(source.source, target, tex())
        if (value !== undefined) return { span: target.range, value }
      },
    )
    cleanup.push(() => {
      doc.defaultView!.cancelAnimationFrame(frame)
      if (original) node.replaceChildren(...original)
    })
  }
  if (!reads.length) return
  return {
    changes: () => reads.flatMap((read) => read() ?? []),
    dispose() {
      lifetime.abort()
      active = undefined
      for (const reset of cleanup) reset()
    },
  }
}
