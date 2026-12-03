# @docs-sdk-dev/react/banner

## Exports

Import from `@docs-sdk-dev/react/banner`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BannerOptions

### BannerText

Text for every language, or one text per locale or language, such as `{ en: "New", fr: "Nouveau" }`.

### bannerStorageKey

The localStorage key that records a dismissal of the banner with this ID.

### bannerTheme

A site-wide announcement above the header, with the same markup and stylesheet as the Site plugin:
`defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })`. A dismissed banner stays
hidden, without a flash, until its ID changes.
