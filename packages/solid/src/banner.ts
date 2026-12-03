import { dynamic, type JSX } from "@solidjs/web"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { staticRegion } from "@docs-sdk-dev/web/theme"
import type { SolidDocsTheme } from "./theme.js"

/** Text for every language, or one text per locale or language, such as `{ en: "New", fr: "Nouveau" }`. */
export type BannerText = string | Readonly<Record<string, string>>

export interface BannerOptions {
  /** Names the announcement. A dismissed banner stays hidden until its ID changes. */
  id: string
  message: BannerText
  /** An optional link after the message. */
  link?: { href: string; text: BannerText }
  tone?: "info" | "warning"
  /** Whether readers can dismiss it. Defaults to true. */
  dismissible?: boolean
  /** Replacements for the banner's control names, by locale or language. */
  labels?: Record<string, Partial<Record<"announcement" | "dismissBanner", string>>>
}

const element = (tag: string, props: Record<string, unknown>) => dynamic(() => tag)(props as never)
const textFor = (value: BannerText, locale: string) =>
  typeof value === "string"
    ? value
    : (value[locale] ?? value[locale.split("-")[0]!] ?? Object.values(value)[0] ?? "")

/** The localStorage key that records a dismissal of the banner with this ID. */
export const bannerStorageKey = (id: string) => `docs-banner:${id}`

/**
 * A site-wide announcement above the header. The default theme has none; compose this into a project theme:
 * `defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })`. It renders the same markup on
 * every page of a language, so soft navigation keeps working.
 */
export function bannerTheme(options: BannerOptions): SolidDocsTheme {
  if (!/^[A-Za-z0-9._-]+$/.test(options.id))
    throw new Error(
      "A banner id uses letters, digits, dots, underscores and hyphens, such as v2-launch.",
    )
  const dismissible = options.dismissible !== false
  return {
    Header: staticRegion((props) => {
      const labels = labelsFor(
        props.locale,
        options.labels as Record<string, Record<string, string>> | undefined,
      )
      const link = options.link
      const banner = element("div", {
        class: "docs-banner",
        role: "region",
        "aria-label": labels.announcement,
        "data-docs-banner": options.id,
        "data-tone": options.tone ?? "info",
        children: [
          element("p", {
            children: [
              textFor(options.message, props.locale),
              link && [
                " ",
                element("a", { href: link.href, children: textFor(link.text, props.locale) }),
              ],
            ],
          }),
          dismissible &&
            element("button", {
              type: "button",
              class: "docs-banner-dismiss",
              "data-docs-banner-dismiss": "",
              "aria-label": labels.dismissBanner,
              hidden: true,
              children: "×",
            }),
        ],
      })
      // Hide a dismissed banner before the page paints, so it never flashes.
      const hide =
        dismissible &&
        element("script", {
          innerHTML: `try{if(localStorage.getItem(${JSON.stringify(bannerStorageKey(options.id))}))document.currentScript.previousElementSibling.hidden=true}catch(e){}`,
        })
      return [banner, hide, props.children] as unknown as JSX.Element
    }),
  }
}
