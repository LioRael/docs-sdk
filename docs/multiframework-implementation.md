# Multi-framework architecture implementation

The December 3 RFC defines the scope for native Solid, React and Next.js support. This report covers the implementation submitted in [PR #523](https://github.com/LioRael/docs-sdk/pull/523). The comparison baseline is `c87c771b`, which includes the official manual and Site request-time SSR.

## Package boundaries

| Package         | Responsibility                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core and Reader | Core compiles content and resolves semantic facts. The standalone Reader reads publications with zero runtime dependencies.                                     |
| Web             | Common presentation and navigation, search state, UI SDK Copy primitive, theme contracts and CSS, Context bridge and island lifecycle.                          |
| Solid and React | Native bindings, components and themes. Solid uses signals and React uses Hooks and external-store subscriptions. Each adapter installs independently.          |
| Next            | App Router routing, metadata, server publication, public Markdown/search/Agent delivery and request-scoped private resolution.                                  |
| Node and Site   | Node implements capture, config evaluation, compilation and atomic publication. Site supplies the Vite adapter, assets, preview, dev server and production SSR. |
| CLI             | The `docs` executable and command, operation and Agent contracts. Web delivery loads Site as needed.                                                            |

UI SDK Core, Solid and React were tested at `0.1.0-beta.16`. Its public `definePrimitive` and both native `createParts` adapters share Copy. Native Command, Dialog, Tree, Tabs and Accordion parts supply the generic interaction and accessibility behavior. Clipboard writes still use the browser API. With the installed React Tabs adapter, switching a persisted panel with `hiddenUntilFound` could leave its body hidden after the selected trigger changed. Progressive tabs use `keepMounted` and link-driven selection. Core retains the no-JavaScript list fallback. [UI SDK React server rendering](https://ui-sdk.dev/docs/react/server-rendering), [UI SDK React primitive rendering](https://ui-sdk.dev/docs/react/rendering).

## Compatibility

- Install `@docs-sdk-dev/cli` alongside Site and run `docs`. `docs-site` forwards to the installed CLI. `@docs-sdk-dev/site` retains its programmatic build and development entry points.
- Use `@docs-sdk-dev/site/build-profile` for Vite resource profiles. Existing Solid low-level build, search and workbench calls delegate to the installed Site package.
- Use each native adapter's `defineTheme()` for components, slots and renderers. Use `defineTokens()` for token presets. Native page rendering and Solid Site select the authored renderer profile, then fall back to `reference` for a generated document or `page` for other documents. The Site configuration and old Solid alias accept their legacy callers.
- Bundled consumers can keep their Solid scroll-spy import. A host serving a single, unbundled scroll-spy module should serve `@docs-sdk-dev/web/scroll-spy` or give the browser an import map.
- For a hydratable island, pass the same publication revision to `createIslandLoader` and the SSR container resolver. A missing or different revision uses the mount path.
- `docs init --framework react|next` shares authored content, config and command contracts with the default Solid Site. `docs prepare-web` creates a server-side input in `.docs-sdk`.
- Native publications optionally carry the compiled Context contract for each page. `DocsPage` uses it to bind authored tabs, package-manager choices, and compiled content branches. Independent hosts that construct a `PresentedPage` can pass `context`; older publications still render the static projection.
- `ReferencePreview`, `Playground`, and `VariantPlayground` are React client components. Keep example loaders in a client registry and pass the document's slot from the App Router. The shared store validates declared controls, and the shared resolver chooses the example for the effective Context.
- React renderer overrides keep each canonical anchor exactly once in its document section. The generated React host checks the response HTML. A Next project using the native `next build` command directly can call `checkNextRenderedAnchors()` after prerendering, or use `buildNext()` as the starter does. For custom request-time renderers, validate the HTML at your host's response boundary or exercise it in deployment tests.
- Next accepts the shared `defineBuildProfile()` contract and provides an `esbuildBuildProfile()` adapter for captured modules, CSS and assets. Declare runtime packages and versions in the profile, and supply an import map for modules externalized by that adapter. Projects needing other transforms can supply their own build function. The public resource route serves only the published manifest entries. Private preview assets need an application-owned authorized handler.

## Verification

- `bun run check` checks dependency boundaries and TypeScript declarations. The isolated unit run passed 710 tests, and the complete Chromium run passed 118. The focused React and Next Chromium run passed all five tests after the starter, client boundary and cache updates.
- The Next fixture checks the prerender manifest, its 60-second revalidation policy and production cache hits, the client reference manifest, no-JavaScript navigation, public handlers and separate authorized request-time responses. The private fixture has `Cache-Control: no-store` and is absent from public static output and endpoints.
- `bun run test:pack` installs the Solid Site and CLI package set. `bun run test:framework-pack` installs separate React and Next tarballs, checks TypeScript and forbidden dependencies, renders the shared Copy primitive through React SSR, then builds both generated starters. The packed Next starter builds with webpack. The Chromium fixture builds with Turbopack. The native packages pin the UI SDK Core peer to the same beta used by Web. An independent install otherwise selected a newer Core peer and failed to prerender the primitive.
- The React starter prerenders the document in Node, then hydrates Copy and search in the browser. This starter bundles its browser entry with esbuild. Next loads native Client Components from its RSC document and uses the App Router build.

### React Context and the Next deployment

Commit `821484c4` passed 710 local unit tests and 123 Chromium tests. Ten focused Chromium tests covered the standalone React starter, granted Context updates, generated content variants, scope-aware reference previews, playground selection and reset, and lazy activation of Solid, Vue and Svelte. The Next acceptance server runs the traced standalone deployment copied outside the workspace. It exercises RSC, ISR, and separate authorized and unauthorized requests with a temporary publication.

The same commit was deployed to an isolated Vercel staging project. Authenticated Chromium verified runtime switching, reference and playground interactions, and the three framework previews on the deployed origin. On Vercel, the public guide returned `200` with `x-vercel-cache: PRERENDER`. The Markdown, Search, and Agent endpoints returned the expected public content. An unauthorized private request returned `404` with `Cache-Control: private, no-cache, no-store`. The temporary authorized private fixture is exercised by the standalone acceptance test. [Vercel staging deployment](https://docs-sdk-next-preview-crtf5gpzp-leosoutheys-projects.vercel.app/guide/start).

The Fumadocs fixture also passed the migration workflow in a generated Next starter. The reviewed plan wrote five pages, reported three link warnings, and kept all five redirects. The Next production build prerendered the migrated pages. All five old URLs returned a 308 with a single `Location` header. The migrated installation tabs activated in Chromium and its Markdown endpoint retained the warning text.

## Performance

The one-thousand-page corpus uses windowed navigation and identical inputs. Both checkouts were compiled before the run. The harness created sibling scratch projects in the same temporary directory and alternated execution order. Cold is one run. Warm and one-page-edit numbers are medians of three runs. The first worktree-local measurements showed slower warm builds. The same-directory rerun did not reproduce that difference.

| Measurement                           |  Baseline | Candidate |
| ------------------------------------- | --------: | --------: |
| Cold Site build                       |  2,432 ms |  2,135 ms |
| Warm Site build                       |  2,053 ms |  1,930 ms |
| Rebuild after one page edit           |  1,432 ms |  1,424 ms |
| HTML for the measured page            |  11,029 B |  11,029 B |
| Initial script and preload gzip bytes |  17,380 B |  17,438 B |
| All emitted JS gzip bytes             | 231,134 B | 232,413 B |

All warm and edit samples hit the Web adapter cache. These measurements cover the Site build and emitted assets on one development machine.

```sh
node scripts/bench-web-hosts.mjs <compiled-baseline-checkout> <compiled-candidate-checkout> 1000
```

### Production browser comparison

The three generated starters at `fa6f52fd` used the same two pages and one code block. Each trial started in a fresh Chromium context with caches disabled, 4× CPU throttling, 25 ms latency and 1 MB/s downstream. The table shows medians of five rotated trials per host. Copy measures from opening the page to confirmed copy feedback, including Playwright input. Page switch measures from clicking the sidebar link to the destination heading. JavaScript includes same-origin scripts observed through first copy, recompressed with the same gzip settings. These are loopback, small-site results. The Next build used webpack.

| Measurement                          | Solid Site | React starter | Next starter |
| ------------------------------------ | ---------: | ------------: | -----------: |
| DOMContentLoaded                     |     331 ms |        448 ms |       135 ms |
| First confirmed copy                 |     613 ms |        591 ms |       550 ms |
| Sidebar page switch                  |     132 ms |        133 ms |       102 ms |
| JavaScript through first copy (gzip) |   99,776 B |     192,914 B |    240,857 B |

In consecutive five-trial runs before the shared profile update, serving precompressed JavaScript and CSS reduced the React starter's median first copy from 1,027 ms to 579 ms.

To repeat the browser comparison, scaffold all three starters with the same name and add a fenced shell block containing `npm install example` to `content/pages/guide/introduction.md`. Build Solid with `docs build`, React with `npm run build`, and Next with `npm run build -- --webpack`. Start React and Next in production and point the runner to their origins.

```sh
node scripts/bench-native-interaction.mjs <solid-site-output> <react-origin> <next-origin> 5
```

### 1,000-page production acceptance

Baseline `7ddfccf9` and the final acceptance changes built the same generated corpus for each host. Next confirmed all 1,000 guide pages in its prerender manifest. The harness ran candidate, baseline, baseline, candidate with five rotated Chromium trials per run and the same throttling as above. The table gives browser medians across ten trials per host and revision. Build times are medians of two runs.

| Measurement                                   | Solid baseline → candidate | React baseline → candidate | Next baseline → candidate |
| --------------------------------------------- | -------------------------: | -------------------------: | ------------------------: |
| DOMContentLoaded                              |               345 → 343 ms |               743 → 687 ms |              183 → 138 ms |
| First confirmed copy                          |               694 → 657 ms |               940 → 810 ms |              658 → 555 ms |
| Sidebar page switch                           |               158 → 155 ms |               241 → 118 ms |              293 → 113 ms |
| Page HTML + scripts through first copy (gzip) |        113,188 → 113,184 B |        221,550 → 219,243 B |       269,534 → 251,882 B |
| Sidebar links in the measured initial DOM     |              2,000 → 2,000 |                 1,000 → 12 |                1,000 → 12 |

The Next production build took 25.26 → 12.37 s. The generated host reuses its public publication across page reads and refreshes it after an atomic replacement. Request-authorized publications still use independent reads. Shared navigation windowing keeps the current branch and entry links for the other branches. The new preview code added 4,566 B of compressed React scripts and 3,887 B of compressed Next scripts. Smaller page HTML reduced the combined transfer on both hosts.

Worktree-local native publication timings varied with checkout location. A same-directory rerun of the native preparation command with four alternating samples per revision yielded 604 → 482 ms. A separate canonical Site rerun with sibling input directories yielded warm builds of 1,790 → 1,791 ms and single-page edits of 1,314 → 1,323 ms. All measured warm and edit builds hit the adapter cache. These timings describe local development hardware and generated content.

```sh
node scripts/bench-large-native.mjs <compiled-checkout> 1000 5
node scripts/bench-web-hosts.mjs <compiled-baseline-checkout> <compiled-candidate-checkout> 1000
```

## Open acceptance work

- Edge, static export, and the full Fumadocs migration exercise remain open.
- The React starter's browser bundle hydrates the composed page. Smaller activation scopes and a complete standalone interactive layout remain open.
- Full visual parity and the release process remain open.
