# Convention-first DX implementation

The baseline is `74198c95` on `origin/main`. This change uses the existing Dimension, Resource Discovery, Extension, Navigation Builder, publication and persistence contracts.

## Authoring

The default theme includes English, French and Simplified Chinese. A project declares its language edition and writes the corresponding documents. `locale` carries language semantics by convention. An edition named `language` can opt in with `role: "locale"`. Edition identity, route policy and stored choice keys keep the declared dimension name.

Theme overrides can contain a single key in `site/labels/<locale>.json`. Extensions can supply locale-scoped `themeLabels`, and configuration can set `site.labels`. Within the same locale the configuration takes precedence over the project file, which takes precedence over Extension contributions. A locale-specific key overrides its broader language fallback. Conflicting keys at the same priority, unknown keys, invalid locale identifiers, empty strings and incorrect placeholders produce build diagnostics. The shared Web catalog records each resolved key's origin. Browser code receives the active page's labels.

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

## Official site

The product definition is now `apps/web/content/navigation/products.navigation.ts`. Its three product groups preserve the IDs that existing local storage uses. The eight component subgroups take their titles and order from directory metadata. The components section needs no navigation edit when a new document is added to one of those folders. Primitives and Behaviors still place intentionally curated cross-directory links and groups while including otherwise unplaced directory pages automatically.

The English and Simplified Chinese getting-started pages now live under `content/pages`. Retrieval fixtures point to those source paths. The migration retains their document identities and URLs. The project's duplicate Simplified Chinese theme dictionary and explicit named-view registration are gone. Its explicit sidebar policy keeps the existing fallback behavior for pages outside the product view.

## Performance and DX evidence

- A paired Navigation Builder microbenchmark processed 1,000 documents in three locales with 20 groups. With five warm-ups and ten interleaved samples per variant, explicit authoring took a 3.71 ms median and directory composition took 6.07 ms. Both emitted the same 611,362 bytes of navigation JSON. The authored inputs were 1,000 document placements plus 20 groups, or 20 directory placements.
- The official view went from 296 lines to 236 and removed 37 explicit component page IDs. The two-step DX budget checks cover creating a named directory-based view, adding a page to an existing view, and overriding one label. Each changes a single authored file and leaves `docs.config.ts` untouched. In the DX fixture, the navigation and label changes added zero bytes to the emitted client scripts.
- The first official artifact comparison found 562 routes in each build and no changed identities, dropped anchors or changed product preference values. The two locales each have 283 product links with the same order, destination and title path. The sitemap contains the same 562 URLs. Representative bilingual pages keep their canonical and alternate links.
