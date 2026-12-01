---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
---

`docs lsp` serves a language server for Markdown and MDX pages over stdio. While you type, it reports broken site links and fragments, relative file links, MDX without a text projection, component prop errors, frontmatter errors (including the project's `frontmatter` schema) and the page's contract findings. It completes routes, anchors, component names, component props and entity IDs in `references`, shows page, component and entity details on hover, and jumps to the linked page or the component's declaration. It compiles the unsaved page against the saved project, without a site build. `brokenLinks` takes a `check` option to read only some documents' links.
