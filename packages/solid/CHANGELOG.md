# @docs-sdk-dev/solid

## 0.1.0

### Minor Changes

- 7be89c8: Use locale-aware CJK word segmentation for Agent retrieval and static Site search, preserving original result labels.
- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.
- e025bc4: Render Mermaid fences on diagram pages when the site's project supplies Mermaid. Preserve the authored source for Markdown, offline script failures and readers with JavaScript disabled.
- 4643467: Render semantic accordions as native HTML disclosures with keyboard interaction and single-open groups, while retaining all answers in Markdown.
- 4d56b57: Render display TeX fences as static MathML. Only sites containing math fences include the equation renderer in their server build.

### Patch Changes

- 8588bd8: Let readers select light, dark or system appearance in the default site footer, retaining their choice across pages.
- db20b4c: Keep long documentation menus scrollable within the viewport so readers can reach later links without moving the article.
- af1e42e: Progressively enhance semantic MDX Tabs with keyboard navigation while preserving the complete static HTML and Markdown editions.
- 1c00b27: Publish a static site under the pathname in site.url. Navigation, search, example chunks, redirects, Markdown artifacts and canonical URLs follow the deployment prefix.
- b0937b0: Compose server-rendered document regions with a project-owned Solid theme, including default region content and the active navigation model.
- f05680f: Invalidate cached builds when the effective public Vite environment, Node runtime or bundled installed module bytes change.
- 3dc358a: Add an optional windowed Site sidebar for large folders. Static links keep every page reachable and bound the sibling links repeated on each page.
- Updated dependencies [dfe0535]
- Updated dependencies [b9dc223]
- Updated dependencies [ac981b1]
- Updated dependencies [5d81dc2]
- Updated dependencies [c8113f4]
- Updated dependencies [9eebce2]
- Updated dependencies [662314f]
- Updated dependencies [2ef8f36]
- Updated dependencies [7be89c8]
- Updated dependencies [3ea9382]
- Updated dependencies [c46cee0]
- Updated dependencies [78e3181]
- Updated dependencies [652ccfb]
- Updated dependencies [6b6e74b]
- Updated dependencies [6bae494]
- Updated dependencies [a231a18]
- Updated dependencies [97c9672]
- Updated dependencies [8e2516c]
- Updated dependencies [d3eabc5]
- Updated dependencies [4676033]
- Updated dependencies [ea6bdbb]
- Updated dependencies [73d0270]
- Updated dependencies [b338471]
- Updated dependencies [27aef02]
- Updated dependencies [0da35b3]
- Updated dependencies [58a859b]
- Updated dependencies [ca9ed9a]
- Updated dependencies [71ae6c5]
- Updated dependencies [c23a62b]
- Updated dependencies [123e693]
- Updated dependencies [5706c96]
- Updated dependencies [ca6cf6c]
- Updated dependencies [0a130b8]
- Updated dependencies [9310c61]
- Updated dependencies [7720706]
- Updated dependencies [d717d55]
- Updated dependencies [24e0789]
- Updated dependencies [ea359a7]
- Updated dependencies [db58dd9]
- Updated dependencies [38d0cd6]
- Updated dependencies [fb7c12b]
- Updated dependencies [6a9a005]
- Updated dependencies [18141fe]
- Updated dependencies [c03a26a]
- Updated dependencies [5273bce]
- Updated dependencies [79c42d9]
- Updated dependencies [7103a73]
- Updated dependencies [66aafa0]
- Updated dependencies [209ec84]
- Updated dependencies [f6c101e]
- Updated dependencies [ab601e0]
- Updated dependencies [5b432e9]
- Updated dependencies [aaed196]
- Updated dependencies [c07f223]
- Updated dependencies [f35ca59]
- Updated dependencies [e7240b9]
- Updated dependencies [0759d75]
- Updated dependencies [da8cc0a]
- Updated dependencies [d4d9626]
- Updated dependencies [1db7205]
- Updated dependencies [64f633c]
- Updated dependencies [44e797f]
- Updated dependencies [1223961]
- Updated dependencies [0aa706b]
- Updated dependencies [94cc560]
- Updated dependencies [07975c7]
- Updated dependencies [5a7e252]
- Updated dependencies [65c5458]
- Updated dependencies [78e3181]
- Updated dependencies [e90b8f5]
- Updated dependencies [4643467]
- Updated dependencies [a32128f]
- Updated dependencies [6313c63]
- Updated dependencies [935fd14]
- Updated dependencies [af1e42e]
- Updated dependencies [1c00b27]
- Updated dependencies [4a6fe63]
- Updated dependencies [e60ae37]
- Updated dependencies [aaff75a]
- Updated dependencies [a713974]
- Updated dependencies [334fcc9]
- Updated dependencies [c62143b]
- Updated dependencies [8fbac4a]
- Updated dependencies [f57a2c1]
- Updated dependencies [97a8995]
  - @docs-sdk-dev/core@0.1.0
  - @docs-sdk-dev/typescript@0.1.0
  - @docs-sdk-dev/framework-solid@0.1.0

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
- Updated dependencies
  - @docs-sdk-dev/core@0.0.3
  - @docs-sdk-dev/typescript@0.0.3
