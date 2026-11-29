# @docs-sdk-dev/solid

## 0.3.0

### Minor Changes

- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.

### Patch Changes

- 8a4c159: Preserve authored accordion fragment IDs, check links to them, and reveal the linked answers when navigating a site. Match Fumadocs single-open behavior when the group omits its type.
- 380b120: Allow sites to opt into automatic sidebar sizing. The full directory switches to windowed navigation above 100 distinct pages, counting editions together.
- 7aa1b54: Use captured dotenv files for Vite builds and cache lookups when a project snapshot supplies the build inputs. Replaying a snapshot keeps its environment even after the live dotenv files change.
- e536868: Preserve a custom navigation summary's inline content, accessible name and description when enhancing the mobile menu or a folder.
- e0ee3b8: Invalidate cached web bundles when a nested CSS import or a referenced stylesheet asset changes.
- 2899399: Build project stylesheets from captured source bytes, including nested imports and CSS asset URLs, and record their revisions for impact analysis.
- e9be9ea: Expose the scope breadcrumb path as a portable navigation primitive and reuse it in the Fumadocs theme.
- f107d7e: Publish theme stylesheets and their referenced assets with the static site, including sites deployed under a subpath.
- 37281db: Publish literal MDX Audio and Video components with native players and Markdown links. Accept site-owned media paths in portable content, validate local media files during publication, and preserve the links under a site mount.
- f629feb: Add a language filter to browser search on multilingual sites. Switching reruns the current query against the selected language’s index while preserving the other edition dimensions.
- ecfab36: Bound large sibling folder and section lists when using window navigation. Readers can still reach each section and folder through static links.
- Updated dependencies [8a4c159]
- Updated dependencies [8fc3021]
- Updated dependencies [cd5cfcc]
- Updated dependencies [5a45639]
- Updated dependencies [44ae069]
- Updated dependencies [abe6130]
- Updated dependencies [548eb61]
- Updated dependencies [cbdfba7]
- Updated dependencies [0b6b73b]
- Updated dependencies [1643cf6]
- Updated dependencies [89d1499]
- Updated dependencies [06f69da]
- Updated dependencies [8f5256f]
- Updated dependencies [8c7c97b]
- Updated dependencies [2b9c2f0]
- Updated dependencies [118ddd6]
- Updated dependencies [caee211]
- Updated dependencies [82b4ab6]
- Updated dependencies [a466831]
- Updated dependencies [e965b1e]
- Updated dependencies [bcd834b]
- Updated dependencies [99e9c6b]
- Updated dependencies [34ae7ec]
- Updated dependencies [e432d18]
- Updated dependencies [2ae7ad2]
- Updated dependencies [e053846]
- Updated dependencies [b25af07]
- Updated dependencies [55dd7e3]
- Updated dependencies [6171a23]
- Updated dependencies [4b236fc]
- Updated dependencies [1331489]
- Updated dependencies [3359961]
- Updated dependencies [39891c6]
- Updated dependencies [a78d28a]
- Updated dependencies [e9be9ea]
- Updated dependencies [94fa010]
- Updated dependencies [37281db]
- Updated dependencies [96c5e76]
- Updated dependencies [70953b2]
- Updated dependencies [891099b]
- Updated dependencies [a3d88d9]
- Updated dependencies [37a85a4]
- Updated dependencies [b4c5124]
- Updated dependencies [3e6c114]
  - @docs-sdk-dev/core@0.3.0
  - @docs-sdk-dev/typescript@0.3.0
  - @docs-sdk-dev/framework-solid@0.3.0

## 0.2.0

### Patch Changes

- 23cc22d: Build direct project asset imports from captured bytes. Preserve Vite's inline and no-inline choices in static themes and browser examples.
- 590baa2: Build project JavaScript and TypeScript theme and example modules from captured source text. Validate cached bundles against the captured module revisions and diagnose undeclared local module imports in scoped builds.
- fe18e24: Use project snapshot contents for JSON imports and raw text imports in static themes and browser examples. Document the supported imports in the installed guide.
- 92ad88f: Build explicit project URL imports from captured bytes. Publish emitted assets used by a server-rendered theme and retain project-relative asset names in the client manifest.
- 69c73cb: Resolve extensionless local theme and example imports from captured files in Vite extension order, including directory indexes. Invalidate cached bundles when a higher-priority file appears.
- 780fa5f: Resolve local JavaScript output names to the TypeScript inputs present in a captured project. Invalidate the web cache when an exact JavaScript file or a preferred TypeScript source appears. Preserve CommonJS exports from CTS modules in themes and examples.
- 0218d04: Resolve captured theme and example entry points and exact local imports from the snapshot after their source files move. Keep temporary staging paths out of the renderer identity.
- 672633a: Record captured web dependencies and resolution candidates in the publication so impact reports can detect changes to theme and example inputs across builds.
- 95bba61: Expose the optional UI SDK section search used by Docs Site and embedded Solid apps. Report legacy configuration during validation and allow explicit root definitions to override discovered collections and providers.
- Updated dependencies [672633a]
- Updated dependencies [5fff745]
- Updated dependencies [95bba61]
- Updated dependencies [0b12cdf]
  - @docs-sdk-dev/core@0.2.0
  - @docs-sdk-dev/framework-solid@0.2.0
  - @docs-sdk-dev/typescript@0.2.0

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
