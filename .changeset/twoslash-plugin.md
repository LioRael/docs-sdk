---
"@docs-sdk-dev/typescript": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/core": patch
---

Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.
