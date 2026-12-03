import { createElement, Fragment, type ReactNode } from "react"
import { bannerHideScript } from "@docs-sdk-dev/web/banner"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"
import { BannerClient } from "./plugin-clients.js"

export { bannerStorageKey } from "@docs-sdk-dev/web/banner"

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

/**
 * A site-wide announcement above the header, with the same markup and stylesheet as the Site plugin:
 * `defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })`. A dismissed banner stays
 * hidden, without a flash, until its ID changes.
 */
export function bannerTheme(options: BannerOptions): ReactDocsTheme {
  if (!/^[A-Za-z0-9._-]+$/.test(options.id))
    throw new Error(
      "A banner id uses letters, digits, dots, underscores and hyphens, such as v2-launch.",
    )
  const dismissible = options.dismissible !== false
  return {
    Header: (props: ThemeRegionProps): ReactNode => {
      const labels = labelsFor(
        props.locale,
        options.labels as Record<string, Record<string, string>> | undefined,
      )
      const link = options.link
      return createElement(
        Fragment,
        null,
        createElement(
          "div",
          {
            className: "docs-banner",
            role: "region",
            "aria-label": labels.announcement,
            "data-docs-banner": options.id,
            "data-tone": options.tone ?? "info",
            // The inline script below may hide the banner before React hydrates it.
            suppressHydrationWarning: true,
          },
          createElement(
            "p",
            null,
            textFor(options.message, props.locale),
            link && " ",
            link && createElement("a", { href: link.href }, textFor(link.text, props.locale)),
          ),
          dismissible &&
            createElement(
              "button",
              {
                type: "button",
                className: "docs-banner-dismiss",
                "data-docs-banner-dismiss": "",
                "aria-label": labels.dismissBanner,
                hidden: true,
                suppressHydrationWarning: true,
              },
              "×",
            ),
        ),
        dismissible &&
          createElement("script", {
            dangerouslySetInnerHTML: { __html: bannerHideScript(options.id) },
          }),
        dismissible && createElement(BannerClient),
        props.children,
      )
    },
  }
}
