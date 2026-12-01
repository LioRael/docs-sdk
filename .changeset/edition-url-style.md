---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/site": minor
---

Edition URLs can lead with their values. The new, opt-in `urls` setting takes `editions: "values"` for `/fr/v2/cli/install/` or `/v2/cli/install/` (in `dimensions` order), `omitDefaults` to make the short URL of the default version and language canonical, and `redirectPairs` to redirect the previous pairs-style URLs after switching. Without `urls`, URLs are unchanged. Redirects, scope roots (including `/fr/cli/` and `/fr/`), links, the sitemap, switchers and search follow the new routes. The build rejects a value that would also read as a top-level section, a generated directory or another dimension's value, at the page that uses it. `docs migrate fumadocs` accepts Fumadocs i18n (`--locales`, `--default-locale`, `--i18n-parser`, `--hide-locale`). It writes locale editions and proposes the values style, so translated Fumadocs URLs keep working.
