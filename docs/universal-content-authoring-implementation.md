# Universal Content Authoring implementation

This work builds on the shared multi-framework Web stack merged in [PR #523](https://github.com/LioRael/docs-sdk/pull/523) and the request-scoped access policies from [PR #527](https://github.com/LioRael/docs-sdk/pull/527). Its acceptance criteria come from the [Universal Content Authoring RFC](https://chatgpt.com/space/page_726a38b00c548191a656d04bf894b4df).

## Authoring contract

| Author exports                                     | Meaning                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| Default Content API block, array or group          | A portable document in either `.ts` or `.tsx`                                  |
| Default native component                           | A view compiled by the host's normal JSX toolchain                             |
| `body` alongside a native component                | The canonical semantic body for publication                                    |
| `projection.markdown` alongside a native component | An authored Markdown fallback for the view                                     |
| `meta`                                             | Standard page metadata, dimensions and custom metadata                         |
| `layout` or named `Layout`                         | Theme shell, full width, bare page or custom composition of the host's regions |
| `interactive`                                      | Explicit route-level activation for Solid and standalone React                 |
| `"use client"`                                     | Next.js App Router client boundary                                             |

Document source selection, identity and editions still belong to the existing filesystem discovery. The default Site discovers `content/pages`. A project without configuration or scoped pages can use the flat `content` layout. `pageDiscovery` supports project-relative include and exclude patterns and a path mapping. Helpers can live in underscore-prefixed directories. Shape errors carry the source and line when available. Files sharing an authored identity and edition produce a collision diagnostic.

Producing canonical content and rendering a user interface are separate operations. Core sees a validated Content Tree and an optional native module reference. The Node host verifies authored data inputs against the captured snapshot. Native hosts compile the selected view. The publication preserves the existing Markdown, manifest, search, semantic shards and Reader contracts. There is no Semantic JSX runtime or transform.

Use `views: [{ file, view: { module } }]` or a View declaration to present an existing page with a native component. The module can receive the canonical body as a child slot. Solid authors can also call `<Content />` and React authors can render additional fragments with the host's `Content` component. The build checks visible heading order, anchor uniqueness and placement of the canonical content. The document compiler supplies the registry, facts and resolved context to the canonical body. Extra fragments use the same composition and projection APIs. Authors can supply a scoped projection registry or explicit fact resolver to those fragments.

The default Solid Site builds native JavaScript only for interactive views. Client activation uses the published markup on initial navigation and releases each route's state when leaving it. Next uses App Router to own server rendering, prerendering, revalidation and client boundaries. The starter generates native leaf entries from the same document manifest. Shared catch-all routes continue to serve the remaining documents and omit the selected native modules from their initial client graph. Private presentation is selected on an authorized request and remains outside the public registry, static routes and Agent endpoints.

A native view with no portable data emits a projection loss. The static Solid host can index visible and uniquely anchored headings from the rendered native region as Web observations. These observations carry the source and an explicit search origin. They do not become portable content or semantic facts.

## Reproduce the performance measurements

Build the packages in both checkouts and run the same benchmark script against each. A mixed run replaces a quarter of the Markdown pages with the equivalent semantic TS API and two pages with native TSX. It asserts the same source summary and heading anchor in the representative outputs.

```sh
bun run build:packages
node scripts/bench-universal-authoring.mjs /path/to/baseline 100 markdown 5
node scripts/bench-universal-authoring.mjs . 100 markdown 5
node scripts/bench-universal-authoring.mjs . 100 mixed 5
```

The script reports per-run fresh, same-input and one-page rebuild times, assembly and Web cache reuse, and the gzip size of browser entry scripts and their static module imports.

## Observed performance

The five 100-page samples compared against `76c559b6` using Node 26.10 on an Apple M2 Pro. The table counts the complete initial static import graph, including declared module preloads. Cold and rebuild times on the shared verification machine varied with concurrent builds, so they do not establish a build-time speedup or regression.

| Site route                                    | Gzip bytes | Initial modules | Native activation |
| --------------------------------------------- | ---------: | --------------: | ----------------- |
| Baseline Markdown                             |     89,793 |              21 | —                 |
| Markdown-only project                         |     89,829 |              21 | —                 |
| Markdown, TS or static TSX in a mixed project |     89,910 |              21 | —                 |
| Interactive TSX in a mixed project            |    114,635 |              23 | Enabled           |

Both 100-page projects reused all 100 page assemblies on a warm build. Editing one Markdown file or the imported TypeScript fragment reused 99 assemblies and the existing Web build. The benchmark verifies that the changed imported text appears in the published artifact.

Next.js production HTML references 11 initial scripts for the ordinary guide, totaling 273,635 gzip bytes. The RSC native example with a client counter references 11 scripts and 273,841 gzip bytes. The direct client-authored example references 13 scripts and 436,070 gzip bytes on its own route. A runtime-free Reader installation contains zero transitive packages.

## RFC acceptance checks

| RFC criterion                            | Verification                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Discovery and collisions              | Package-free and installed Site projects exercise all five formats, inferred titles, folder metadata, helper exclusion, explicit discovery rules and conflicting authored identities.                                                                                                                                                                                                                                        |
| 2. Type safety and dependency boundaries | The TypeScript Content API and an installed, scoped content registry cover direct blocks, collections, includes, facts and registered projections. A portable publication can be read after its executable source is changed.                                                                                                                                                                                                |
| 3. Native and hybrid views               | The installed starters exercise semantic bodies, the default shell and native TSX. The Solid and Next production fixtures cover native interactivity, layout selection, Context and native children. A separate Site fixture reuses Markdown and a Template through a Document View.                                                                                                                                         |
| 4. Projection and provenance             | Tests compare Markdown, HTML anchors, Reader output, Outline and search. The renderer rejects hidden or reordered canonical headings and marks portable projection losses.                                                                                                                                                                                                                                                   |
| 5. Host isolation and permissions        | Packed installs exercise the individual hosts. Next production tests cover RSC and Client Components, public SSG and revalidation, standalone server deployment, a private native server View and denied public Reader/Agent access. Build tests check that protected native sources and their receipts stay out of public inputs. The access graph suppresses a View when its authored content is redacted for the request. |
| 6. Lifecycle and safety                  | Chromium exercises Solid hydration without replacing the initial DOM, verifies disposal on soft navigation, and checks imported styles and assets. Live React and Next tests exercise a transitive edit and route rename. Security tests cover module and publication boundaries.                                                                                                                                            |
| 7. Static cost and incremental reuse     | The benchmark compares the complete initial static script graph and page reuse. Reader package tests check the independent install tree.                                                                                                                                                                                                                                                                                     |
| 8. Author and Agent guidance             | The official authoring guide, extension guide, Web host guide, starter guidance and CLI Skill are part of the distribution. Their checked examples and generated copies are tested against the public package exports.                                                                                                                                                                                                       |

## Host boundaries

The build resolves and audits the published body at the captured revision. Editing that body changes the portable facts. Interactive state created in a native component is owned by its host. Solid’s activated view reuses semantic fragments from the server render. A fragment first constructed after hydration needs an authored server-rendered variant or a native client representation.

In Next.js, prefer a Server Component page with Client Component children when the page needs an interactive control. A direct client-authored page can carry its own body builder into that page’s client bundle. A named native Layout is a Server Component and can host client descendants. Publication and generated native App Router entries use the public snapshot. Private views are selected under the request’s authorization contract.

A Web-only heading observation uses visible, explicitly identified markup from static Site rendering. Portable Outline, Markdown and semantic facts use the authored body or an explicit projection. Structural editing tools continue to operate on source shapes with a supported mapping. Use native file edits for TypeScript modules.

Use an authorized server loader for a protected native View in Next.js. The generated registry and native App Router entries contain public views. If access filtering hides a section, block or fact required by a view, the request renders the authorized semantic projection. The standalone Solid Site likewise serves the authorized projection for protected routes without publishing their native module or activation assets.
