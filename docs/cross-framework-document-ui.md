# Cross-framework Document UI

Source audit and implementation against main `536dee81` for the Cross-framework Theme & UI SDK Reuse RFC. The default Site theme uses the existing tokens, styles and native Solid markup.

| Area | Source of truth | Host integration and remaining distinctions |
| --- | --- | --- |
| Navigation | `packages/core/src/navigation.ts` and Reader's navigation view supply identity, placements, and routes. `packages/web/src/navigation.ts` turns placements into UI SDK Tree items and resolves activation. | Solid and React render UI SDK Tree and real links. React consumes the published sidebar placement. Site keeps its drawer and partial-navigation lifecycle. |
| Search | `packages/web/src/search-behavior.ts` owns requests, stale work, status, history, result grouping, IDs and shared slots. UI SDK Command and Dialog own keyboard interaction and focus. | Solid and React offer custom input, result and footer rendering. Site retains its lazily loaded Command and index. Access-controlled Site search keeps its server-side form and request-specific results. |
| Dimensions | `packages/core/src/edition-model.ts` resolves editions and fallback labels. `packages/web/src/dimension.ts` supplies presentation data for the native UI SDK Select. | Site and React use the same choice semantics and emit links for editions during SSR. Site owns the placement of its appearance and preference controls. |
| Content Tabs | `packages/core/src/bound-tabs.ts` emits portable content. `packages/web/src/choices.ts` shares choice validation, Context binding and fragment selection. | Solid, React and Site use UI SDK Tabs when interactive. An ordinary link to a heading inside another tab works against the static fallback. React keeps panels mounted via UI SDK Tabs. The installed React adapter leaves `hidden="until-found"` on newly selected panels, so React uses the shared fragment watcher and mounted panels for heading links. |
| Context and preview | Reader owns scopes and grants. `packages/web/src/context-bridge.ts` shares branch observation and variant dependency keys. | Site and React subscribe through native lifecycles. Next loads the React client boundary and uses its trusted host preview registry. |
| TOC | `packages/web/src/scroll-spy.ts` and `anchor-navigation.ts` own active headings, hash links and scoped targets. | Site and React retain list and link markup. React adds a narrow-screen outline. The optional Fumadocs theme keeps its progress indicator and animation. |
| Playground and Request | `packages/web/src/playground.ts` already owns example control state. `packages/web/src/api-request.ts` now owns field models, validation, stable snapshots and cancellation without a framework dependency. | Site and React use native UI SDK form controls and mount the request form on demand. Next inherits React's request renderer. |
| Appearance | `packages/web/src/appearance.ts` uses UI SDK's color scheme and local storage and shares the prepaint script. | Hosts render the same UI SDK toggle group with native elements. The default Site keeps its existing appearance controls and optional presets keep their own placement. |
| Code | `packages/web/src/copy.ts` defines the Copy primitive. `packages/web/src/code-block.ts` shares exact copy text, frame placement, and the state used by headless code components. | Solid and React expose native code parts. Site still tokenizes fences during its build. React renders code frames and authored text from the compiled publication. |
| Layout | `packages/web/src/theme.ts` defines the shell's region order and shared DOM attributes. Theme composition remains in `packages/web/src/renderers.ts`. | Solid and React render each region natively. Site supplies its controls and navigation, and Next uses React. Themes can still supply a layout, individual regions and renderer profiles. |

Core and Reader still own portable semantics. Web has no framework runtime dependency. The adapters own framework state subscriptions and rendering. Next owns routing, loading and request authorization, and delegates document UI to React.

## Verification

The browser tests use a generated React application, the Next.js production standalone example, the default Site and bundled Solid and React fixtures. The React starter test builds the same Markdown project with both Site and React. It compares body colors, header height and color, brand typography and guide title typography at 1440px dark and 390px light. Separate fixtures cover the shared keyboard and focus contracts, SSR fallbacks, Context and URL changes, lazy OpenAPI requests and isolated Solid, Vue and Svelte previews in Next.js.

Three default Site captures compared pixel-for-pixel with the baseline. The samples were the official home at 1440px light and the same guide at 1440px dark and 390px light. The default Site search dialog also matched at desktop and mobile sizes. These comparisons cover the selected views. Site still provides build-time syntax token colors and host-specific chrome.

### Local gates

| Check | Result |
| --- | --- |
| `bun run check` | Package declarations and workspace types passed |
| `node --import tsx --test --test-concurrency=4 tests/*.test.ts` | 727 passed |
| `bun run build`, `bun run build:playground`, `bun run test:playground`, then `bunx playwright test` | 132 passed in Chromium |
| `bun run test:pack` and `bun run test:framework-pack` | Installed declarations, default Site static and server deliveries, and independent React and Next.js starter builds passed |
| `bun run docs eval --root apps/web` | Recall@3 of 1.0 with all four citations correct |
| `bun run guide` and `bun run docs:package` | The CLI package ships the updated guides and skills |

### Performance samples

| Chromium measurement | Base `536dee81` | Candidate sample |
| --- | ---: | ---: |
| Official guide CSS, cold gzip transfer | 12,001 B | 12,001 B |
| Official guide JS, cold gzip transfer | 123,178 B | 127,406 B |
| Official Site search, median shortcut to first result | 1,810 ms | 1,657 ms |
| Official Site search, median search and JS transferred after opening | 130,594 B | 129,466 B |
| Generated React guide JS, cold gzip transfer | 272,468 B | 289,332 B |
| Generated React guide CSS, cold gzip transfer | 9,240 B | 9,240 B |
| Generated React guide, median navigation to search input focus | 439 ms | 436 ms |

The Site search sample uses five alternating cold pairs with 4× CPU throttling and simulated network latency. All 30 characters reached the input in each trial. The candidate sample included the combined work and preceded the final search result ID compatibility adjustment. The React sample uses five alternating cold contexts over localhost with 4× CPU throttling. The measured readiness ranges overlap. The request-specific React chunk transferred 4,815 gzip bytes on the API route, with no request for that chunk on the guide.

To repeat the search measurement, build the baseline and candidate with `bun run build`, then run `node scripts/bench-search-interaction.mjs <before>/apps/web/dist/site <after>/apps/web/dist/site 5 "TypeScript references › Exports › components"`.

## Startup bundle follow-up

Core's compiled-document Markdown helpers are now available through the read entry. Core declares its modules side-effect free so browser bundles can drop unused compiler exports. The generated React host's initial bundle keeps its HTML renderer and hydration controls. An integration test caps the reference guide's compressed JavaScript at 250,000 bytes.

Site loads dimension enhancement when the page declares switchers. Edition links and status use the lightweight enhancer. The UI SDK Select loads for preference controls.

| Cold Chromium visit | Before | After |
| --- | ---: | ---: |
| Generated React guide, gzip JavaScript | 290,311 B | 220,212 B |
| Generated React guide, gzip CSS | 9,240 B | 9,240 B |
| Official Site home and guide, gzip JavaScript | 127,406 B | 107,506 B |
| Official Site home and guide, gzip CSS | 12,001 B | 12,001 B |

The baseline is `1465a9a1`. Both hosts served production builds. Each page used a fresh Chromium context. The three official Site screenshots described above were pixel-identical before and after this optimization. Workspace types, 25 focused unit tests and 63 Chromium tests passed. The React and Next.js tarballs installed and their generated starters built independently.
