---
description: "Publish a page in several versions or languages as editions of one document, each at its own URL."
---

# Versions and languages

Put editions of a page in `@name=value` folders. A translation that uses another file name sets the shared `id`:

```text
content/pages/cli/@version=v2/@locale=en/install.md
content/pages/cli/@version=v2/@locale=fr/installer.md   (id: install)
```

Both are editions of `cli/install`, published at `/cli/version/v2/locale/en/install/` and `/cli/version/v2/locale/fr/install/`. The `dimensions` setting in `docs.config.ts` sets the order the URL names them in.

## Switch editions

A page with editions shows one switcher per dimension it varies in, such as Version and Language. Each value links to the edition that keeps the others: switching to French stays on v2. A value with no such edition is listed without a link, and All editions lists every combination. Languages are named in their own language, such as Français. The switchers are plain links and work without JavaScript.

The switchers come from the Editions [primitive](/guide/primitives/), which apps and agents can use without a browser.

## Defaults and fallbacks

The `editions` setting in `docs.config.ts` says how editions are published:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ editions: { defaultVersion: "v2", defaultLocale: "en", locales: ["en", "fr", "de"], fallbackToDefaultLocale: true } })
```

- A default gets a shorter URL: `/cli/install/` opens the v2 English edition and `/cli/locale/fr/install/` the v2 French one. The full URL stays the canonical one, and short URLs stay out of the sitemap. To make the short URL canonical, see [Put the language or version first](#put-the-language-or-version-first).
- `locales` lists the languages the site offers, so the language switcher shows each of them on every page.
- With `fallbackToDefaultLocale`, a language a page has not been translated into links to its original, and says so: "Deutsch (in English)".
- The version switcher lists every version the section publishes. When a page is missing from one, that version's `index` page opens instead; `entry` names a different page.

## Put the language or version first

By default an edition URL names each dimension after the section: `/cli/version/v2/locale/fr/install/`. Many sites put the values first instead, as in `/fr/v2/cli/install/` or `/v2/cli/install/`. The `urls` setting switches to that style. `dimensions` sets the order of the values:

```ts title="docs.config.ts"
export default defineConfig({
  dimensions: ["locale", "version"],
  editions: { defaultVersion: "v2", defaultLocale: "en", locales: ["en", "fr"] },
  urls: { editions: "values", omitDefaults: true, redirectPairs: true },
})
```

- `editions: "values"` puts the values first, in `dimensions` order: `/fr/v2/cli/install/`. Keep the default order, `["version", "locale"]`, for `/v2/fr/cli/install/`.
- `omitDefaults: true` leaves the default version and language out of the canonical URL: the v2 English page is `/cli/install/`, and the v2 French one is `/fr/cli/install/`. The full URLs, such as `/en/v2/cli/install/`, redirect there. Without it, the full URL is canonical and the shorter ones redirect, as in the default style.
- Each edition prefix also answers on its own: `/fr/cli/` opens the section's first French page, and `/fr/` opens the first section.
- Links, redirects, the sitemap and its language alternates, the edition switchers, search and the Markdown copies all use the new URLs.

A value can't also be a top-level section name, a folder the build writes (`assets`, `content`, `search` or `semantic`), or a value of another dimension. Otherwise `/fr/...` could mean two things. The build stops with `DOCS_PROJECT_INVALID` at the page that uses the value. Two pages at one URL fail with `DOCS_DOCUMENT_DUPLICATE` and both files.

Switching style moves every edition page. Before you publish the change, run `bun run docs impact`. `removedRoutes` lists each old URL that no longer answers. Add `redirectPairs: true` to redirect all the old pairs-style URLs, including their short forms, to the new ones. You can also declare individual `redirects`.

## Name sections in each language

A section's title can give one text per language, in its folder's `_meta.json` or in `site.navigation.titles`. Each page shows the title for its own language, then for its language without a region, then for `defaultLocale`:

```json title="content/pages/cli/_meta.json"
{ "title": { "en": "Command line", "fr": "Ligne de commande" } }
```

## Track translations

`docs translations` compares each original in `defaultLocale` with every other language the site offers, and says whether each translation is missing, untracked, stale or current:

```sh
bun run docs translations --locale fr
```

Pass `--expected-snapshot <sha256>` with the revision from `docs validate` to check the reviewed sources. For a large report, use `docs translations-page '{"locale":"fr","limit":25}'` or the MCP tool `docs_translations_page`. Continue with the same filters, the returned `snapshotRevision` as `expectedSnapshot`, and `nextCursor` as `cursor`. Each page contains the summary of the whole filtered report. A changed snapshot, filter or result starts a new report.

Each row gives the original's current revision. Once a translation is reviewed, record that revision in the translation's frontmatter:

```md title="content/pages/cli/@version=v2/@locale=fr/installer.md"
---
id: install
translatedFrom: "71b13f94…"
---
```

When someone later edits the original, the translation shows as stale in the report, and `docs check` warns with the new revision to record.

Each edition is a page of its own for readers, search and agents, and they share one document identity, so tools such as `docs trace` and the language alternates search engines read know they are the same page.

## Explain an edition choice

Use `reader.resolve(identity)` for an exact published identity. Use `reader.resolveCompatible(identity)` to select the most specific edition whose declared dimensions match the requested context. The latter uses the semantic reader's selection rule and reports ambiguity when equally specific editions match.

A host that offers navigation fallbacks can use `createEditions(documents, options).explain(identity, context)`. The result includes the strict match, attempted contexts, whether publication order broke a tie, and the final route decision. The same navigation policy drives the dimension switchers. A reader can distinguish an unavailable translation from a link to the original language or a version entry page.

## Declare editions and reading preferences together

A dimension with `kind: "edition"` participates in page identity and navigation. Omitting the kind preserves the existing edition behavior. A dimension with `kind: "preference"` contributes to the same published reading policy as the project's `preferences` option. Declare its allowed values and optional default once. Readers can switch that choice while staying on the same edition.

```ts
import { defineDimensions } from "@docs-sdk-dev/reader"

export const dimensions = defineDimensions({
  locale: { kind: "edition", values: ["en", "fr"], default: "en" },
  packageManager: { kind: "preference", values: ["npm", "bun"], default: "bun" },
})
```

A project can declare shared keys once with `defineContext` from `@docs-sdk-dev/core/context`. Pass the result as the top-level `context` in the site configuration. List keys in `preferences` for shareable reading choices, in `dimensions` for resource selection, and in a component’s `grants` for browser access. Pass the same declaration as the resource resolver’s dimension policy. A numeric preview control can be granted to one component without creating document editions.
