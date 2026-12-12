import { render } from "@solidjs/web"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
import { createSignal, onCleanup } from "solid-js"
import { disclosures } from "./navigation-tree.ts"
import { revealSidebarCurrent } from "./sidebar-scroll.ts"

// Enhance the innermost folders first so the parent retains their live controls.
function enhanceDisclosures(root: ParentNode, selector: string, signal?: AbortSignal) {
  const folders = root.querySelectorAll<HTMLDetailsElement>(selector)
  for (const folder of Array.from(folders).reverse()) {
    const summary = folder.querySelector(":scope > summary")
    // A button cannot contain another interactive control. Keep those summaries native.
    if (
      !summary ||
      summary.querySelector(
        "a[href], button, input, select, textarea, [tabindex], [contenteditable]",
      )
    )
      continue
    const children = Array.from(folder.childNodes).filter((node) => node !== summary)
    const host = document.createElement("div")
    for (const attr of folder.attributes)
      if (attr.name !== "open") host.setAttribute(attr.name, attr.value)
    const name = {
      "aria-label": summary.getAttribute("aria-label") ?? undefined,
      "aria-labelledby": summary.getAttribute("aria-labelledby") ?? undefined,
    }
    const restoreFocus = summary.contains(document.activeElement)
    folder.replaceWith(host)
    const mobileMenu =
      document.documentElement.dataset.docsSkin !== "fumadocs" &&
      host.classList.contains("nav-mobile")
    const [open, setOpen] = createSignal(folder.open)
    let trigger!: HTMLButtonElement
    let panel!: HTMLDivElement
    const dispose = render(() => {
      if (mobileMenu) {
        const outside = (event: MouseEvent | FocusEvent) => {
          const target = event.target
          // Choosing a dimension can remove the clicked option before the event reaches document.
          if (!open() || !(target instanceof Element) || event.composedPath().includes(host)) return
          // A selector can temporarily move focus into a popover outside the drawer.
          if (target.closest("[popover]:popover-open")) return
          setOpen(false)
        }
        const escape = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented || !open()) return
          if (host.querySelector("[popover]:popover-open")) return
          setOpen(false)
          host.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.focus()
        }
        const resize = () => {
          if (open() && !trigger.getClientRects().length) setOpen(false)
        }
        window.addEventListener("resize", resize)
        document.addEventListener("click", outside)
        document.addEventListener("focusin", outside)
        document.addEventListener("keydown", escape)
        onCleanup(() => {
          window.removeEventListener("resize", resize)
          document.removeEventListener("click", outside)
          document.removeEventListener("focusin", outside)
          document.removeEventListener("keydown", escape)
        })
      }
      return (
        <Collapsible {...name} open={open()} onOpenChange={setOpen}>
          <CollapsibleTrigger
            {...name}
            class={mobileMenu ? "docs-mobile-menu-trigger" : undefined}
            aria-describedby={summary.getAttribute("aria-describedby") ?? undefined}
            ref={(el) => {
              trigger = el
              el.append(...summary.childNodes)
            }}
          />
          <CollapsiblePanel keepMounted class={mobileMenu ? "docs-mobile-menu-panel" : undefined}>
            <div
              ref={(el) => {
                panel = el
                el.append(...children)
              }}
            />
          </CollapsiblePanel>
        </Collapsible>
      )
    }, host)
    disclosures.set(host, { trigger, panel, setOpen, dispose })
    if (restoreFocus) trigger.focus()
    signal?.addEventListener("abort", dispose, { once: true })
  }
}

export function revealCurrent() {
  for (const list of document.querySelectorAll(
    ".docs-rail [data-docs-nav=sidebar], .docs-rail [data-docs-nav=mobile-sidebar]",
  )) {
    const current = list.querySelector('a[aria-current="page"]')
    for (
      let folder = current?.closest<HTMLDetailsElement>("details.sidebar-folder");
      folder;
      folder = folder.parentElement?.closest<HTMLDetailsElement>("details.sidebar-folder")
    ) {
      folder.open = true
    }
  }
  requestAnimationFrame(() =>
    revealSidebarCurrent(document.querySelector(".ui-sidebar-rail .sidebar")),
  )
}

export function enhanceFolders() {
  enhanceDisclosures(document, "details.nav-folder")
}

export function enhanceEditions(signal: AbortSignal) {
  enhanceDisclosures(document, "details[data-slot=edition-list]", signal)
}

export function mount() {
  enhanceDisclosures(
    document,
    "details.nav-folder, details.nav-mobile:not([data-fumadocs-fallback])",
  )
  revealCurrent()
  mountFumadocsRail()
}

export function closeNavigation() {
  document.querySelector<HTMLDialogElement>(".fumadocs-drawer[open]")?.close()
  const mobile = document.querySelector(".nav-mobile:not([data-fumadocs-fallback])")
  if (mobile) disclosures.get(mobile)?.setOpen(false)
  for (const picker of document.querySelectorAll<HTMLDetailsElement>(
    "details.section-picker[open]",
  ))
    picker.open = false
}

function mountFumadocsRail() {
  const toggle = document.querySelector<HTMLButtonElement>("[data-docs-rail-toggle]")
  const rail = toggle?.closest(".docs-rail")
  if (toggle && rail && document.getElementById(toggle.getAttribute("aria-controls")!)) {
    const key = "docs-sdk:fumadocs-sidebar"
    const setCollapsed = (collapsed: boolean) => {
      rail.toggleAttribute("data-collapsed", collapsed)
      toggle.setAttribute("aria-expanded", String(!collapsed))
    }
    try {
      setCollapsed(localStorage.getItem(key) === "collapsed")
    } catch {
      /* Storage is optional. */
    }
    toggle.hidden = false
    toggle.addEventListener("click", () => {
      const collapsed = !rail.hasAttribute("data-collapsed")
      setCollapsed(collapsed)
      try {
        localStorage.setItem(key, collapsed ? "collapsed" : "expanded")
      } catch {
        /* Keep this page's state. */
      }
    })
  }
  if (!rail) return
  const pickers = rail.querySelectorAll<HTMLDetailsElement>("details.section-picker")
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Node)) return
    for (const picker of pickers) if (!picker.contains(event.target)) picker.open = false
  })
  for (const picker of pickers)
    picker.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !picker.open) return
      event.preventDefault()
      event.stopPropagation()
      picker.open = false
      picker.querySelector("summary")?.focus()
    })

  const trigger = rail.querySelector<HTMLButtonElement>(".drawer-toggle")
  const drawer = rail.querySelector<HTMLDialogElement>(".fumadocs-drawer")
  const content = rail.querySelector(".nav-mobile .drawer-content")
  const drawerNav = drawer?.querySelector(".fumadocs-drawer-panel")
  const toolbar = drawer?.querySelector(".drawer-toolbar")
  const appearance = rail.querySelector(".rail-appearance")
  if (
    !trigger ||
    !drawer ||
    !drawerNav ||
    !toolbar ||
    !content ||
    typeof drawer.showModal !== "function"
  )
    return
  const picker = content.querySelector(".scope-sidebar-switchers")
  if (picker) toolbar.after(picker)
  drawerNav.append(content)
  rail.setAttribute("data-drawer-ready", "")
  trigger.hidden = false
  trigger.addEventListener("click", () => {
    if (appearance) toolbar.prepend(appearance)
    drawer.showModal()
  })
  drawer.addEventListener("click", (event) => {
    if (event.target === drawer) drawer.close()
  })
  drawer.addEventListener("close", () => {
    if (
      getComputedStyle(trigger).display !== "none" &&
      (document.activeElement === document.body || drawer.contains(document.activeElement))
    )
      trigger.focus()
  })
  addEventListener("resize", () => {
    if (getComputedStyle(trigger).display !== "none") return
    if (drawer.open) drawer.close()
    if (appearance?.parentElement === toolbar) rail.insertBefore(appearance, drawer)
  })
}
