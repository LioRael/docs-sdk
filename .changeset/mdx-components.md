---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/site": minor
---

MDX pages can use project components declared with `defineComponent` in `docs.config.ts`. Each component takes literal props checked against its declaration and has a required Markdown projection. Published Markdown, search, `llms-full.txt` and agents read that projection. An optional Solid `web` module replaces the projection on the site as an island, once it is near the viewport. Readers without JavaScript keep the projection. Editing a projection recompiles the pages that use it, including in `docs dev`.
