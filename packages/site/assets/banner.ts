import { mountBanner } from "@docs-sdk-dev/web/banner"

/** Let readers dismiss a theme's banner; the dismissal lasts until the banner's ID changes. */
export function mount(signal: AbortSignal) {
  mountBanner(signal)
}
