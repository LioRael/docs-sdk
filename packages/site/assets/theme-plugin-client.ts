import type { SiteThemePluginClient } from "@docs-sdk-dev/site/theme-plugins"
import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"

let displayedProduct: string | undefined

export async function mountThemePlugins(
  clients: readonly (readonly [string, () => Promise<SiteThemePluginClient>])[],
  signal: AbortSignal,
  refresh: boolean,
  report: (error: unknown) => void,
) {
  const previous = displayedProduct
  const product = document.querySelector<HTMLElement>("[data-docs-search-product]")?.dataset
    .docsSearchProduct
  displayedProduct = product
  const listeners = new Map<DocumentationClientEvents["channel"], DocumentationClientEvents>()
  await Promise.all(
    clients.flatMap(([id, load]) =>
      document.querySelector('[data-docs-plugin="' + id + '"]')
        ? [
            load()
              .then((module) => {
                if (signal.aborted) return
                module.mountTheme?.(document, signal)
                if (document.documentElement.hasAttribute("data-docs-request-authorized")) return
                const binding = module.documentationEvents?.(document, signal)
                if (binding?.visibility !== "public" || listeners.has(binding.channel)) return
                const options = {
                  ...binding,
                  signal: binding.signal ? AbortSignal.any([binding.signal, signal]) : signal,
                }
                listeners.set(binding.channel, options)
                if (!refresh && previous && product && product !== previous) {
                  const subject = options.subject?.()
                  if (subject)
                    void binding.channel.emit(
                      "product.switched",
                      { subject, from: previous, product },
                      options,
                    )
                }
              })
              .catch(report),
          ]
        : [],
    ),
  )
  return (format: "code" | "markdown") => {
    if (signal.aborted) return
    for (const binding of listeners.values()) {
      try {
        const subject = binding.subject?.()
        void binding.channel.emit(
          "content.copied",
          subject ? { format, subject } : { format },
          binding,
        )
      } catch (error) {
        report(error)
      }
    }
  }
}
