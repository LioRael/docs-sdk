import { ariaKeyshortcuts, registerShortcut } from "@ui-sdk/core/shortcuts"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"

export function mountSearchEntry(
  container: HTMLElement,
  navigate: (href: string, context?: Record<string, string>) => void,
  eager: boolean,
  report: (error: unknown) => void,
) {
  const load = () => import("./search.tsx")
  let search: Awaited<ReturnType<typeof import("./search.tsx").mountSearch>> | undefined
  const trigger = container.querySelector<HTMLButtonElement>(":scope > button")
  if (!trigger || eager || typeof HTMLDialogElement.prototype.showModal !== "function") {
    if (trigger)
      void load()
        .then(async ({ mountSearch }) => {
          search = await mountSearch(container, navigate, eager)
          container.hidden = false
        })
        .catch(report)
    return {
      close: () => search?.close(),
      update: () => search?.update(),
      reset: () => search?.reset(),
    }
  }

  const listeners = new AbortController()
  const { signal } = listeners
  trigger.disabled = false
  trigger.setAttribute("aria-keyshortcuts", ariaKeyshortcuts(searchShortcut))
  trigger.setAttribute("aria-haspopup", "dialog")
  const warm = () => void load().catch(() => {})
  trigger.addEventListener("pointerenter", warm, { signal, passive: true })
  trigger.addEventListener("focus", warm, { signal })
  let dialog: HTMLDialogElement | undefined

  async function open() {
    if (dialog?.open || search) return
    const labels = readClientLabels()
    const pending = document.createElement("dialog")
    const input = document.createElement("input")
    const close = document.createElement("button")
    pending.className = "ui-search-dialog"
    pending.dataset.slot = "dialog-content"
    pending.dataset.docsSearchLoading = ""
    pending.setAttribute("aria-busy", "true")
    pending.setAttribute("aria-label", labels.searchTitle)
    input.dataset.slot = "command-input"
    input.setAttribute("aria-label", labels.searchQuery)
    input.placeholder = labels.searchPlaceholder
    close.type = "button"
    close.className = "ui-search-close"
    close.setAttribute("aria-label", labels.closeSearch)
    close.textContent = "×"
    close.addEventListener("click", () => pending.close())
    pending.append(input, close)
    pending.addEventListener("close", () => pending.remove(), { once: true })
    container.append(pending)
    dialog = pending
    let composing = false
    input.addEventListener("compositionstart", () => {
      composing = true
    })
    input.addEventListener("compositionend", () => {
      composing = false
    })
    pending.showModal()
    input.focus()
    try {
      const { mountSearch } = await load()
      if (composing && pending.open)
        await new Promise<void>((resolve) => {
          const done = () => {
            input.removeEventListener("compositionend", done)
            pending.removeEventListener("close", done)
            resolve()
          }
          input.addEventListener("compositionend", done)
          pending.addEventListener("close", done)
        })
      if (!pending.open) return
      const draft = {
        query: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      }
      pending.close()
      listeners.abort()
      unregister()
      search = await mountSearch(container, navigate, false, draft)
    } catch (error) {
      if (pending.open) pending.close()
      report(error)
    }
  }

  const unregister = registerShortcut(searchShortcut, () => void open(), { layer: trigger })
  trigger.addEventListener("click", () => void open(), { signal })
  return {
    close() {
      if (dialog?.open) dialog.close()
      search?.close()
    },
    update: () => search?.update(),
    reset: () => search?.reset(),
  }
}
