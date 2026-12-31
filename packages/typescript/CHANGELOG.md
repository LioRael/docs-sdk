# @docs-sdk-dev/typescript

## 0.21.4

### Patch Changes

- @docs-sdk-dev/core@0.21.4

## 0.21.3

### Patch Changes

- @docs-sdk-dev/core@0.21.3

## 0.21.2

### Patch Changes

- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1

## 0.21.0

### Patch Changes

- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0

## 0.20.2

### Patch Changes

- @docs-sdk-dev/core@0.20.2

## 0.20.1

### Patch Changes

- @docs-sdk-dev/core@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
  - @docs-sdk-dev/core@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [27bbdd4]
  - @docs-sdk-dev/core@0.17.0

## 0.16.1

### Patch Changes

- @docs-sdk-dev/core@0.16.1

## 0.16.0

### Patch Changes

- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0

## 0.15.1

### Patch Changes

- @docs-sdk-dev/core@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0

## 0.14.0

### Patch Changes

- @docs-sdk-dev/core@0.14.0

## 0.13.2

### Patch Changes

- @docs-sdk-dev/core@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/core@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies [0b88018]
  - @docs-sdk-dev/core@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

### Patch Changes

- Updated dependencies [aa1b0e9]
- Updated dependencies [1ddfc28]
- Updated dependencies [9575a70]
- Updated dependencies [b4b3422]
- Updated dependencies [19973a4]
  - @docs-sdk-dev/core@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- 830cda9: Document and enforce an opt-in, per-instance request quota for the public Documentation API on Vercel. Keep large TypeScript module references navigable through focused topics with stable symbol identifiers.
- Updated dependencies [33e67b0]
  - @docs-sdk-dev/core@0.10.0

## 0.9.0

### Minor Changes

- 7d36b03: Match guides to a local project, compare installed documentation releases, look up diagnostic codes and review aggregate feedback. Verify trusted tutorials and shared interactions across framework examples. Release tarballs now expose a version-pinned setup guide.

  Set `CHOKIDAR_USEPOLLING=true` for environments that silently drop watch events.

### Patch Changes

- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- Updated dependencies [8ddf986]
- Updated dependencies [727f242]
- Updated dependencies [cb838aa]
- Updated dependencies [7d36b03]
  - @docs-sdk-dev/core@0.9.0

## 0.8.1

### Patch Changes

- @docs-sdk-dev/core@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
  - @docs-sdk-dev/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies
- Updated dependencies [e059914]
  - @docs-sdk-dev/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [9d3c2cf]
- Updated dependencies [769aaf6]
- Updated dependencies [da274f9]
  - @docs-sdk-dev/core@0.5.0

## 0.4.0

### Minor Changes

- b26ad8f: **Breaking changes.** Declare producers with Source and collections with `from` in the default export of `docs.config.ts`. Use `@docs-sdk-dev/core/authoring` for documents and templates, `@docs-sdk-dev/core/sources` for producer adapters, and `@docs-sdk-dev/core/context` for Context grants and bindings. Activate Site theme layers through extensions. Published dimensions own finite reading choices and bound writes use the registered Dimension identity.

  Replace `docs inspect` with `docs explain` for documents and resources or `docs template inspect` for template bindings. Headless consumers use `@docs-sdk-dev/node/config` and `@docs-sdk-dev/node/git-source`. Source sessions and durable cache stores are available from `@docs-sdk-dev/node/sources`.

- 5aa76e8: Consume pinned documentation independently of the Site and compiler, resolve public exports and third-party guides against installed software, and review upgrade evidence. Docs MCP now exposes Context and Check by default. Start it with `--advanced` to retain full operation discovery.
- 8518cbd: Read pinned documentation by identity and install location. Generate component pages from local TypeScript exports, override them with authored pages, and bind project templates to Markdown, MDX and native JSON. Publish named exports with `docs module publish`.

  Discover resource variants, review their transformation paths, verify sparse coverage and open the emitted variants from a pinned Reader. Resolve incomparable selectors with explicit priority. Compare a published agent skill with an installed copy before updating local references.

- 208ba42: Publish selected documentation targets, consume named navigation and semantic outlines through Reader, and build host-specific Solid experiences with typed server renderers and explicit island activation. Register portable content, facts, examples and validated operations through project configuration.

  Import complete Markdown exports from hosted legacy pages with `legacyPages` and `projectionFormat: "document"`. Relative links resolve against the original page URL, and published evidence tracks both source revisions.

  Register scope-aware native previews with portable Markdown and exact source views. Custom hosts can choose native hydration, manual activation, a shadow root or a separately hosted preview with a scoped context channel.

- b9cb60c: Start a project with `docs init`, serve a directory of Markdown, and compose documentation, knowledge base, changelog, component, SDK and API presets. Preview registry resources and copy theme, layout, component renderers or page rendering into project-owned sources. Run an isolated build and evaluate its captured output while a development server remains active.

  Publish a changelog and RSS from immutable Git history, and opt into a dedicated experimental WebMCP tool page with static Markdown links.

  Development builds reuse verified deterministic source extractions across snapshots. TypeScript components and OpenAPI participate with data-only options. Custom source adapters can declare the same tracked-input contract.

  Registered computed value references support portable JSON arguments across Markdown, MDX, native content and typed templates. Published dependency receipts retain parameterized and nested reads.

  Site config and Solid theme modules share full theme composition through `defineTheme`. Use `defineTokens` for visual presets. Existing token and Solid theme call sites remain compatible.

  Edition and preference axes can be declared together using `defineDimensions`. Published preferences use the existing Reader policy without multiplying document identities.
  Publish documentation from locked Notion, Sanity and Contentful response snapshots with optional source adapters. Preserve upstream records as semantic facts and read generated articles offline.

- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- f081425: Track fact and context reads in tabs and dynamic content callbacks, keep published examples synchronized with scoped choices, and honor cancellation and bounded retries during authorized HTTP source captures.

  Add semantic projections for code blocks, diffs, math, diagrams, playgrounds and API references. Resolve registry resource kinds, expose template restoration instructions and mutation permissions, support GitBook migration and GitHub Releases snapshots, and share the installed CLI through the optional Lenso entry point. Preserve incremental compilation when a guide quotes a semantic component in a code example.

  Allow a component source to select named properties from open or union TypeScript types, and reuse ordinary Markdown projections when unrelated component facts change.

- f11050e: Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.

### Patch Changes

- 883d920: Let generated package references include resolved SDK members, callable parameters, overload results, and documented defaults alongside emitted declarations.

  Hash large publication revisions incrementally while preserving the canonical revision format.

- Updated dependencies [2843c6e]
- Updated dependencies [4bd98f2]
- Updated dependencies [487e201]
- Updated dependencies [7fe6e16]
- Updated dependencies [c425b90]
- Updated dependencies [b26ad8f]
- Updated dependencies [1465a9a]
- Updated dependencies [8291930]
- Updated dependencies [536dee8]
- Updated dependencies [bf8bbb3]
- Updated dependencies [8bb10e0]
- Updated dependencies [b8ad126]
- Updated dependencies [5aa76e8]
- Updated dependencies [9b63393]
- Updated dependencies [b3c7753]
- Updated dependencies [8518cbd]
- Updated dependencies [c11c7f8]
- Updated dependencies [7405205]
- Updated dependencies [488f94b]
- Updated dependencies [7acf443]
- Updated dependencies [208ba42]
- Updated dependencies [8ab9656]
- Updated dependencies [dac66db]
- Updated dependencies [f1b0de7]
- Updated dependencies [a767060]
- Updated dependencies [5cf352a]
- Updated dependencies [16d31cb]
- Updated dependencies [5700f39]
- Updated dependencies [028de4f]
- Updated dependencies [002e0ec]
- Updated dependencies [6cd2667]
- Updated dependencies
- Updated dependencies [710a298]
- Updated dependencies [bb7ee5c]
- Updated dependencies [b9cb60c]
- Updated dependencies [7f314e7]
- Updated dependencies [a145ebf]
- Updated dependencies [c298bd5]
- Updated dependencies [152e620]
- Updated dependencies [df06531]
- Updated dependencies [3998d7c]
- Updated dependencies [76936cd]
- Updated dependencies [efa365a]
- Updated dependencies [9a771a2]
- Updated dependencies [44a70e2]
- Updated dependencies [f081425]
- Updated dependencies [a9206cf]
- Updated dependencies [da42ce5]
- Updated dependencies [f11050e]
- Updated dependencies [83600b5]
- Updated dependencies [2933ec2]
- Updated dependencies [4d9c955]
- Updated dependencies [645b64c]
  - @docs-sdk-dev/core@0.4.0

## 0.3.0

### Minor Changes

- b4c5124: Extract public SDK declarations from a host TypeScript Program, including re-exported names, overloads and source evidence. The resulting symbol entities can drive reference pages or be queried independently.

### Patch Changes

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
- Updated dependencies [3e6c114]
  - @docs-sdk-dev/core@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [672633a]
- Updated dependencies [5fff745]
- Updated dependencies [0b12cdf]
  - @docs-sdk-dev/core@0.2.0

## 0.1.0

### Minor Changes

- 652ccfb: Compose context-aware content views from Markdown, structured fragments and independent semantic facts. Track view dependencies, fact and evidence revisions, verify semantic shard reads and report relation changes. Persisting a template plan now requires write permission.
- 334fcc9: Resolve public package entry points under the consumer's TypeScript settings and report export documentation coverage.

### Patch Changes

- 662314f: Support bundling the TypeScript provider for browser editors by loading package metadata without Node filesystem access.
- c62143b: Keep Git ownership and commit evidence for TypeScript component and prop declaration files in both extraction modes.
- Updated dependencies [dfe0535]
- Updated dependencies [b9dc223]
- Updated dependencies [ac981b1]
- Updated dependencies [5d81dc2]
- Updated dependencies [c8113f4]
- Updated dependencies [9eebce2]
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
- Updated dependencies [8fbac4a]
- Updated dependencies [f57a2c1]
- Updated dependencies [97a8995]
  - @docs-sdk-dev/core@0.1.0

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
- Updated dependencies
  - @docs-sdk-dev/core@0.0.3
