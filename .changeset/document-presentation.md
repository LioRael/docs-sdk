---
"@docs-sdk-dev/reader": minor
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/node": minor
---

Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.
