import { createMemo } from "solid-js"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { staticRegion } from "@docs-sdk-dev/web/theme"
import { bannerHideScript } from "@docs-sdk-dev/web/banner"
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

const textFor = (value: BannerText, locale: string) =>
  typeof value === "string"
    ? value
    : (value[locale] ?? value[locale.split("-")[0]!] ?? Object.values(value)[0] ?? "")

export { bannerStorageKey } from "@docs-sdk-dev/web/banner"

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
      const labels = createMemo(() => labelsFor(props.locale, options.labels, props.labels))
      const link = options.link
      return (
        <>
          <div
            class="docs-banner"
            role="region"
            aria-label={labels().announcement}
            data-docs-banner={options.id}
            data-tone={options.tone ?? "info"}
          >
            <p>
              {textFor(options.message, props.locale)}
              {link && (
                <>
                  {" "}
                  <a href={link.href}>{textFor(link.text, props.locale)}</a>
                </>
              )}
            </p>
            {dismissible && (
              <button
                type="button"
                class="docs-banner-dismiss"
                data-docs-banner-dismiss=""
                aria-label={labels().dismissBanner}
                hidden
              >
                ×
              </button>
            )}
          </div>
          {/* Hide a dismissed banner before the page paints. */}
          {dismissible && <script innerHTML={bannerHideScript(options.id)} />}
          {props.children}
        </>
      )
    }),
  }
}
