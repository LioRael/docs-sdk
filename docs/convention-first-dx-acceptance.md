# Convention-first DX implementation

The work started at `74198c95` on `origin/main` and was integrated with `c0d4651f`. The official artifact comparison uses `c0d4651f`. This change uses the existing Dimension, Resource Discovery, Extension, Navigation Builder, publication and persistence contracts.

## Authoring

The default theme includes English, French and Simplified Chinese. A project declares its language edition and writes the corresponding documents. `locale` carries language semantics by convention. An edition named `language` can opt in with `role: "locale"`. Edition identity, route policy and stored choice keys keep the declared dimension name.

Theme overrides can contain a single key in `site/labels/<locale>.json`. Extensions can supply locale-scoped `themeLabels`, and configuration can set `site.labels`. Within the same locale the configuration takes precedence over the project file, which takes precedence over Extension contributions. A locale-specific key overrides its broader language fallback. Conflicting keys at the same priority, unknown keys, invalid locale identifiers, empty strings and incorrect placeholders produce build diagnostics. The shared Web catalog records each resolved key's origin. Browser code receives the active page's labels. When embedded in a Next.js App Router application, the documentation page sets its language on its own container. The application controls the root document language.

A directory's `_meta`, page order and editions continue to drive ordinary navigation with zero registration. A project can default-export a named view from `content/navigation/<id>.navigation.ts`:

```ts
import { defineNavigation, nav } from "@docs-sdk-dev/core"

export default defineNavigation([
  nav.group("Docs Framework", [nav.directory("framework/components", { role: "section" })], {
    id: "framework",
    role: "product",
  }),
])
```

This view can mix directories, document references, section links, queries and collection entries. Use `children` with `nav.auto()` when explicit entries occupy part of a directory's layout. A named view can also come from an activated Extension or from `site.navigation.views`. Resolution uses the existing resource index and reports collisions within each registration tier. Project declarations can override discovered views, which can override Extension views.

`fromNavigation("products", { role: "product" })` resolves stable placement IDs for a reading preference, in declaration order. Set IDs on the matched groups and their ancestors. A placement must be unconditional and appear in at least one published edition. A navigation transform that removes or relocates a derived placement produces a build error. Requests with access filtering receive only the choices represented in their visible navigation. If a saved value disappears, the existing dimension runtime resumes at the available default. The published Reader consumes plain values and keeps zero runtime dependencies.

## Cross-host product navigation

The default Site, React and Next.js documentation shells can consume a discovered `products` view. Product and section links are server-rendered. React and Next.js retain navigable disclosures with JavaScript disabled and load UI SDK's keyboard-enabled menu on product pages. Their default search starts in the active product. Clearing that scope includes all products in the current locale. Applications with their own search handlers can pass the optional `product` ID to the compiled publication's search method. The search scope is resolved from the authorized manifest, including for server-side private views.

The React starter imports its browser controls from focused entries and loads the search dialog on first use. This keeps the ordinary guide below its existing 250,000-byte gzip startup budget. The Next.js starter imports `@docs-sdk-dev/next/styles.css` so its webpack build preserves the shared stylesheet rules and desktop and mobile navigation visibility.

Where a project declares the `product` preference with local persistence, choosing a product restores its entry in the brand link. React and Next.js use the open page's locale for that entry. Solid Site also applies its stored locale when computing the resume destination.

## Official site

The product definition is now `apps/web/content/navigation/products.navigation.ts`. Its three product groups preserve the IDs that existing local storage uses. The eight component subgroups take their titles and order from directory metadata. The components section needs no navigation edit when a new document is added to one of those folders. Primitives and Behaviors still place intentionally curated cross-directory links and groups while including otherwise unplaced directory pages automatically.

The English and Simplified Chinese getting-started pages now live under `content/pages`. Retrieval fixtures point to those source paths. The migration retains their document identities and URLs. The project's duplicate Simplified Chinese theme dictionary and explicit named-view registration are gone. Its explicit sidebar policy keeps the existing fallback behavior for pages outside the product view.

The [repository-wide authoring audit](convention-dx-audit.md) records the decisions for all seven areas of the design brief. The official component catalog now reuses discovered page titles, descriptions, locale editions and folder names. The before-and-after catalog comparison preserved both complete Markdown outputs byte for byte.

## Performance and DX evidence

- A paired Navigation Builder microbenchmark processed 1,000 documents in three locales with 20 groups. With five warm-ups and ten interleaved samples per variant, explicit authoring took a 3.71 ms median and directory composition took 6.07 ms. Both emitted the same 611,362 bytes of navigation JSON. The authored inputs were 1,000 document placements plus 20 groups, or 20 directory placements.
- The official view went from 296 lines to 236 and removed 37 explicit component page IDs. The two-step DX budget checks cover creating a named directory-based view, adding a page to an existing view, and overriding one label. Each changes a single authored file and leaves `docs.config.ts` untouched. In the DX fixture, the navigation and label changes added zero bytes to the emitted client scripts.
- The official artifact comparison found 566 routes in each build and no changed identities, dropped anchors or changed product preference values. The two locales each have 285 product links with the same order, destination and title path. The sitemap contains the same 566 URLs. Representative bilingual pages keep their canonical and alternate links.

- Across three representative English and Chinese routes, the static entry went from 11,755 to 8,503 gzip bytes. The initial static import graph went from 13 files and 53,595 gzip bytes to 15 files and 54,573 gzip bytes. None of the 113 emitted client JavaScript files contained the selected French or Simplified Chinese dictionary markers. The standalone pinned Reader entry is 8,172 gzip bytes against its existing 8,192-byte limit.

## Verification

| Check                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen install, formatting and TypeScript | Passed                                                                                                                                                                                                                                                                                                                                                                                                   |
| Node unit and integration suite           | All 854 passed.                                                                                                                                                                                                                                                                                                                                                                                          |
| Chromium suite                            | 209 passed on the first run. One request-time Twoslash hover case passed on retry.                                                                                                                                                                                                                                                                                                                       |
| Independent `npm pack` consumers          | Solid Site static and request-time rendering, React and Next.js installed, built and rendered. The fixture covers a renamed language axis, local and Extension labels, discovered products, a derived preference and access-scoped product search. React and Next.js additionally exercise the static menu, keyboard switching, the mobile drawer, scoped versus global search and saved product choice. |
| `bun run test:pack`                       | Passed for independent CLI tasks, package activation and upgrade, standalone Reader, static and request-time deployment, and all five installed starter authoring formats.                                                                                                                                                                                                                               |
| Official reference coverage               | All 283 English documents have a Simplified Chinese edition. All 2,571 declaration anchors across 181 typed public modules passed the semantic checks.                                                                                                                                                                                                                                                   |
| Official search evaluation                | Recall at 3 was 1.0. All 25 citation checks passed.                                                                                                                                                                                                                                                                                                                                                      |
| DX budget                                 | All 10 scripted workflows passed. Adding directory links and overriding labels added zero bytes to the fixture's client scripts.                                                                                                                                                                                                                                                                         |

The full Node and Chromium runs used the functional candidate at `982f565e`. After marking starter and label implementation subpaths internal, the final source at `c6e3dca7` passed 20 affected Node tests, a fresh independent tarball matrix, formatting, type checking, reference coverage and the official static and request-time builds. A one-worker browser run passed all 10 affected React, Next.js and theme tests, including the retried Twoslash case.

The final packed fixtures recorded 11,330 gzip bytes of initial external scripts for Solid, 66,569 for React and 301,133 for Next.js. Each stayed within the fixture's existing budget.

With a live development server, creating, editing and removing the labels folder refreshed the served page on three Web cache hits. A file with an unknown key returned a located diagnostic and the server kept the last successful page. A separate live navigation test exercised the same three resource edits on a configless site.

The official Site runs its sealed request-time output with the existing Twoslash theme. The baseline failed to start because the server eagerly bundled and evaluated the TypeScript compiler. Site now publishes annotations alongside code artifacts for request-time rendering. Its server render module went from 9,351,189 to 1,408,062 bytes on the official fixture. An actual Node server returned both language editions with localized search labels, canonical and alternate links, rendered code types and the 566-entry sitemap. Chromium against the same Node server switched products by keyboard, switched to Simplified Chinese, and restored the combined product and language on the neutral entry route.

Reproduce the official build with `bun run build` or `bun run docs build --ssr --root apps/web`. Serve the request-time revision with `bun run docs start --root apps/web`. For independent installs, use `bun run test:pack` and `DOCS_FRAMEWORK_BROWSER=1 bun run test:framework-pack`. Run `bun run eval:authoring dx` for the single-file authoring budgets and `bun run docs eval --root apps/web` for published search.

The build resolves derived choices through a resource reference, validates the published representation and seals the reference into access-controlled publication plans. Plans generated before the reference change remain readable. Navigation is the implemented source kind and contributes reading preferences. Collection and Source are future resource kinds. Reader continues to receive ordinary finite values. Software-package exports carry their selected documents and facts, and Site and Web presentations include the navigation-derived choices.
