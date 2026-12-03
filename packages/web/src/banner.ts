/** Dismissal for a theme's site banner, shared by the Solid and React banner plugins. */

/** The localStorage key that records a dismissal of the banner with this ID. */
export const bannerStorageKey = (id: string) => `docs-banner:${id}`

/**
 * An inline script, placed right after the banner, that hides a dismissed banner before the page paints so it never
 * flashes.
 */
export const bannerHideScript = (id: string) =>
  `try{if(localStorage.getItem(${JSON.stringify(bannerStorageKey(id))}))document.currentScript.previousElementSibling.hidden=true}catch(e){}`

/**
 * Show each banner's dismiss button and let readers dismiss it. The dismissal lasts until the banner's ID changes,
 * and focus moves to the page's main content.
 */
export function mountBanner(signal: AbortSignal) {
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
    signal.addEventListener("abort", () => (button.hidden = true), { once: true })
  }
}
