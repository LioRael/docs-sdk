import { bannerStorageKey } from "@docs-sdk-dev/solid/banner"

/** Let readers dismiss a theme's banner; the dismissal lasts until the banner's ID changes. */
export function mount(signal: AbortSignal) {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-docs-banner-dismiss]")) {
    const banner = button.closest<HTMLElement>("[data-docs-banner]")
    if (!banner) continue
    button.hidden = false
    button.addEventListener(
      "click",
      () => {
        try {
          localStorage.setItem(bannerStorageKey(banner.dataset.docsBanner!), "dismissed")
        } catch {
          // Without storage the banner still closes for this page view.
        }
        banner.hidden = true
        const main = document.querySelector<HTMLElement>("main")
        if (main) {
          main.tabIndex = -1
          main.focus({ preventScroll: true })
        }
      },
      { signal },
    )
  }
}
