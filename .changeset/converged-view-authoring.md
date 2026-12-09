---
"@docs-sdk-dev/reader": minor
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/node": patch
---

Remove `defineView` from `@docs-sdk-dev/core/authoring` and `@docs-sdk-dev/reader/collection`. Use `defineSourceView` to query Source records and `defineDocumentView` to place a query over published documents. Compose document bodies with an Include in an authored document, or pass a `ContentView` from `@docs-sdk-dev/reader` to `docs.compose(view)`. Headless hosts that supply records under a source name use `defineQueryView` from `@docs-sdk-dev/reader/collection`.

Remove the legacy `provider` value reference, `value.provider(...)` and `values.providers`. Register trusted calculations in `values.computed` and read them with `{{compute.name}}` or `value.compute(name)`. The trusted computation type is now `ValueComputation`.
