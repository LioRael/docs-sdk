---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/reader": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/next": minor
"@docs-sdk-dev/cli": minor
"create-docs-sdk": minor
---

Discover named Navigation Views from `*.navigation.ts` modules. Use `nav.directory()` to compose published pages and their folder ordering into a named view. Use `fromNavigation()` to publish reading preference values from stable navigation group IDs.

The default theme resolves English, French and Simplified Chinese labels from the page's language. Override individual keys in `site/labels/<locale>.json`, register reusable packs through an Extension, or supply programmatic `site.labels`. Declare `role: "locale"` when the language edition dimension uses a name other than `locale`.
