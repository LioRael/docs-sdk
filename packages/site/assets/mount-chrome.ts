import { syncHeadingPermalinks } from "./heading-permalinks.ts"
import { outlineRange } from "virtual:docs-client-features"

export function mountChrome(
  signal: AbortSignal,
  enhance: <Module>(module: Promise<Module>, mount: (module: Module) => void) => void,
) {
  const query = document.querySelector.bind(document)
  if (query("[data-docs-toc], [data-docs-compact-outline]"))
    enhance(import("./outline.ts"), ({ mount }) => mount(signal))
  const root = document.documentElement
  if (root.hasAttribute("data-docs-islands-site")) {
    syncHeadingPermalinks()
    let chrome: AbortController | undefined
    let footerMounted = false
    const syncChrome = () => {
      if (!root.hasAttribute("data-docs-islands-theme")) {
        chrome?.abort()
        chrome = undefined
        footerMounted = false
        return
      }
      if (!chrome) {
        const active = (chrome = new AbortController())
        enhance(import("./scroll-edges.ts"), ({ mount }) => {
          if (!active.signal.aborted) mount(active.signal)
        })
        if (outlineRange && query("[data-docs-outline-range]"))
          enhance(outlineRange(), ({ mountOutlineRange }) => {
            if (!active.signal.aborted) mountOutlineRange(active.signal)
          })
      }
      if (
        !footerMounted &&
        (root.dataset.docsFooter === "scroll" || root.dataset.docsMobileFooter === "scroll")
      ) {
        footerMounted = true
        const active = chrome
        enhance(import("./scroll-footer.ts"), ({ mount }) => {
          if (!active.signal.aborted) mount(active.signal)
        })
      }
    }
    const observer = new MutationObserver(syncChrome)
    observer.observe(root, {
      attributeFilter: ["data-docs-islands-theme", "data-docs-footer", "data-docs-mobile-footer"],
    })
    signal.addEventListener(
      "abort",
      () => {
        observer.disconnect()
        chrome?.abort()
      },
      { once: true },
    )
    syncChrome()
  }
}
