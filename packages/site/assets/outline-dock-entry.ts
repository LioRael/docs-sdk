import type { outlineTitle } from "./outline-title.ts"

export function mountConfiguredOutlineDock(
  details: HTMLDetailsElement,
  article: HTMLElement,
  toggle: (animate: boolean) => void,
  signal: AbortSignal,
  animateTitle: typeof outlineTitle,
) {
  const root = document.documentElement
  if (!root.dataset.docsMobileOutline && !document.getElementById("docs-dev-toolbar")) return
  let binding: AbortController | undefined
  function sync() {
    if (root.dataset.docsMobileOutline !== "header" || root.dataset.docsPreset !== "default") {
      binding?.abort()
      binding = undefined
      return
    }
    if (binding) return
    const active = (binding = new AbortController())
    void import("./outline-dock.ts")
      .then(({ mountOutlineDock }) => {
        if (!active.signal.aborted)
          mountOutlineDock(details, article, toggle, active.signal, animateTitle)
      })
      .catch((error) => {
        if (binding === active) binding = undefined
        if (!active.signal.aborted) console.error("Could not mount the header outline.", error)
      })
  }
  const observer = new MutationObserver(sync)
  observer.observe(root, { attributeFilter: ["data-docs-mobile-outline", "data-docs-preset"] })
  signal.addEventListener(
    "abort",
    () => {
      binding?.abort()
      observer.disconnect()
    },
    { once: true },
  )
  sync()
}
