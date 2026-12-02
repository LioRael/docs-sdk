import { operations } from "@docs-sdk-dev/cli"

// Preserve previously published addresses when a guide moves or an example leaves the official manual.
const destinations: Record<string, string[]> = {
  "/get-started/introduction/": ["/guide/", "/guide/overview/"],
  "/get-started/quick-start/": ["/guide/start/", "/guide/getting-started/"],
  "/agent/overview/": ["/guide/agents/"],
  "/site/authoring/": ["/guide/authoring/", "/guide/mdx-components/"],
  "/site/editions/": ["/guide/editions/", "/guide/reading-preferences/"],
  "/site/deploy/": ["/guide/deploy/"],
  "/site/search/": ["/guide/search/"],
  "/framework/rendering/": ["/guide/primitives/", "/guide/existing-host/", "/components/embedded-help/"],
  "/framework/generation/": ["/guide/generating-documentation/", "/guide/component-reference/"],
  "/sdk/reader/": ["/guide/reader-host/"],
  "/sdk/publication/": ["/guide/portable-publication/"],
  "/sdk/contracts/": ["/guide/contracts/", "/guide/impact/"],
  "/reference/api/": ["/guide/api-reference/", "/reference/list-components/", "/reference/get-component/", "/reference/update-component/"],
  "/reference/configuration/": ["/guide/configuration/", "/guide/editors/"],
  "/reference/compatibility/": ["/releases/", "/releases/0.0.1/"],
  "/reference/migration/": ["/guide/migrate-from-fumadocs/", "/guide/migrate-from-lenso-docs/"],
  "/reference/syntax/": ["/components/", "/components/callout/", "/components/locale/en/callout-check/",
    ...["en","fr"].flatMap(locale => [`/components/version/v1/locale/${locale}/disclosure/`, `/components/locale/${locale}/accessibility/`])],
  "/reference/cli/commands/": ["/cli/", "/cli/commands/", ...operations.map(op => "/cli/" + op.id.replaceAll(".", "-") + "/")],
}
export const redirects = Object.entries(destinations).flatMap(([to, paths]) => paths.map(from => ({ from, to })))
