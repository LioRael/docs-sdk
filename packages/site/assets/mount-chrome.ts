export type EnhanceChrome = <Module>(
  module: Promise<Module>,
  mount: (module: Module) => void,
) => void
export function mountChrome(signal: AbortSignal, enhance: EnhanceChrome) {
  const query = document.querySelector.bind(document)
  if (query("[data-docs-toc], [data-docs-compact-outline]"))
    enhance(import("./outline.ts"), ({ mount }) => mount(signal))
  const root = document.documentElement
  if (root.hasAttribute("data-docs-islands-site")) {
    enhance(import("./scroll-edges.ts"), ({ mountSiteChrome }) => mountSiteChrome(signal, enhance))
  }
}
