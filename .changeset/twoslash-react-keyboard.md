---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/next": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/solid": patch
---

Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

- Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
- Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
- Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
- The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.
