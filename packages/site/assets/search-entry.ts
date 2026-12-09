import { ariaKeyshortcuts, registerShortcut } from "@ui-sdk/core/shortcuts"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import {
  finishPendingSearchMotion,
  mobileSearchMorphStyle,
  mobileSearchOrigin,
  searchStartupFilters,
} from "./search-morph.ts"

export function mountSearchEntry(
  container: HTMLElement,
  navigate: (href: string, context?: Record<string, string>) => void,
  eager: boolean,
  report: (error: unknown) => void,
) {
  const load = () => import("./search.tsx")
  const style = document.head.querySelector<HTMLLinkElement>("link[data-docs-search-style]")
  let styles: Promise<void> | undefined
  let styleReady = !style
  function loadStyles() {
    if (!style || styleReady) return
    return (styles ??= new Promise<void>((done) => {
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = style.href
      link.onload = () => {
        styleReady = true
        done()
      }
      link.onerror = () => {
        link.remove()
        styles = undefined
        done()
      }
      style.after(link)
    }))
  }
  const islands = !!document.querySelector("[data-docs-islands-theme]")
  let search: Awaited<ReturnType<typeof import("./search.tsx").mountSearch>> | undefined
  const trigger = container.querySelector<HTMLButtonElement>(":scope > button")
  if (!trigger || eager || typeof HTMLDialogElement.prototype.showModal !== "function") {
    if (trigger)
      void Promise.all([load(), loadStyles()])
        .then(async ([{ mountSearch }]) => {
          search = await mountSearch(container, navigate, eager, undefined, islands)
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
  const warm = () => {
    void loadStyles()
    void load().catch(() => {})
  }
  trigger.addEventListener("pointerenter", warm, { signal, passive: true })
  trigger.addEventListener("focus", warm, { signal })
  trigger.addEventListener("pointerdown", warm, { signal, passive: true })
  let dialog: HTMLDialogElement | undefined

  async function open() {
    if (
      dialog?.open ||
      search ||
      (islands && document.documentElement.dataset.docsSearchAvailability === "off")
    )
      return
    const overlay = loadStyles()
    const labels = readClientLabels()
    const pending = document.createElement("dialog")
    const input = document.createElement("input")
    const close = document.createElement("button")
    pending.className = "ui-search-dialog"
    pending.dataset.slot = "dialog-content"
    pending.dataset.docsSearchLoading = ""
    pending.setAttribute("aria-busy", "true")
    pending.toggleAttribute("data-docs-search-style-pending", !styleReady)
    pending.setAttribute("aria-label", labels.searchTitle)
    input.dataset.slot = "command-input"
    input.setAttribute("role", "combobox")
    input.setAttribute("aria-expanded", "false")
    input.setAttribute("aria-label", labels.searchQuery)
    input.placeholder = labels.searchPlaceholder
    close.type = "button"
    close.className = "ui-search-close"
    close.setAttribute("aria-label", labels.closeSearch)
    close.textContent = "×"
    const origin = (islands && mobileSearchOrigin(trigger)) || undefined
    const filters = (islands && searchStartupFilters(container, labels)) || undefined
    let surface: HTMLElement | undefined
    if (islands) {
      pending.classList.add("islands-search-dialog")
      close.textContent = ""
      if (origin) {
        pending.dataset.mobileSearchMorph = ""
        for (const [name, value] of Object.entries(mobileSearchMorphStyle(origin)))
          pending.style.setProperty(name, value)
      }
      const pane = document.createElement("div")
      pane.className = "islands-search-pane"
      if (origin) {
        surface = document.createElement("div")
        surface.className = "islands-search-surface"
        surface.append(origin.artwork)
        pane.append(surface)
      }
      const heading = document.createElement("div")
      heading.className = "islands-search-heading"
      const field = document.createElement("div")
      field.className = "islands-search-field"
      field.append(input)
      heading.append(field, close)
      pane.append(heading)
      if (filters) pane.append(filters.row)
      pending.append(pane)
    } else pending.append(input, close)
    const desktopMotion =
      islands &&
      matchMedia("(min-width: 761px) and (prefers-reduced-motion: no-preference)").matches
    const animated = surface ?? (desktopMotion ? pending : undefined)
    function closePending() {
      if (!animated) pending.close()
      else if (!pending.hasAttribute("data-ending-style")) {
        pending.dataset.endingStyle = ""
        void finishPendingSearchMotion(animated).then(() => pending.close())
      }
    }
    close.addEventListener("click", closePending)
    pending.addEventListener("cancel", (event) => {
      event.preventDefault()
      closePending()
    })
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
    trigger?.focus({ preventScroll: true })
    pending.showModal()
    input.focus()
    try {
      if (overlay && !styleReady) {
        await overlay
        if (!pending.open) return
        if (styleReady) pending.dataset.startingStyle = ""
        pending.removeAttribute("data-docs-search-style-pending")
        pending.getBoundingClientRect()
        delete pending.dataset.startingStyle
      }
      const { mountSearch, prepareSearchCommand } = await load()
      await Promise.all([
        animated && pending.open ? finishPendingSearchMotion(animated) : undefined,
        islands ? prepareSearchCommand() : undefined,
      ])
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
      const activeFilter = pending.querySelector("select:focus")
      if (activeFilter && pending.open)
        await new Promise<void>((resolve) => {
          const done = () => {
            activeFilter.removeEventListener("blur", done)
            pending.removeEventListener("close", done)
            resolve()
          }
          activeFilter.addEventListener("blur", done, { once: true })
          pending.addEventListener("close", done, { once: true })
        })
      if (!pending.open || pending.hasAttribute("data-ending-style")) return
      const draft = {
        pending,
        query: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
        origin,
        product: filters?.product(),
        section: filters?.section(),
        locale: filters?.locale(),
      }
      search = await mountSearch(container, navigate, false, draft, islands)
      if (!search) return
      listeners.abort()
      unregister()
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
