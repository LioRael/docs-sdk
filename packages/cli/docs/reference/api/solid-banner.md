# @docs-sdk-dev/solid/banner

## Exports

Import from `@docs-sdk-dev/solid/banner`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BannerOptions

### BannerText

Text for every language, or one text per locale or language, such as `{ en: "New", fr: "Nouveau" }`.

### bannerStorageKey

The localStorage key that records a dismissal of the banner with this ID.

### bannerTheme

A site-wide announcement above the header. The default theme has none; compose this into a project theme:
`defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })`. It renders the same markup on
every page of a language, so soft navigation keeps working.
