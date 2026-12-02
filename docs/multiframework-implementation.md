# Multi-framework architecture implementation

The December 3 RFC defines the scope for native Solid, React and Next.js support. This report covers the implementation submitted in [PR #523](https://github.com/LioRael/docs-sdk/pull/523). The comparison baseline is `c87c771b`, which includes the official manual and Site request-time SSR.

## Package boundaries

| Package | Responsibility |
| --- | --- |
| Core and Reader | Core compiles content and resolves semantic facts. The standalone Reader reads publications with zero runtime dependencies. |
| Web | Common presentation and navigation, search state, UI SDK Copy primitive, theme contracts and CSS, Context bridge and island lifecycle. |
| Solid and React | Native bindings, components and themes. Solid uses signals and React uses Hooks and external-store subscriptions. Each adapter installs independently. |
| Next | App Router routing, metadata, server publication, public Markdown/search/Agent delivery and request-scoped private resolution. |
| Node and Site | Node implements capture, config evaluation, compilation and atomic publication. Site supplies the Vite adapter, assets, preview, dev server and production SSR. |
| CLI | The `docs` executable and command, operation and Agent contracts. Web delivery loads Site as needed. |

UI SDK Core, Solid and React were tested at `0.1.0-beta.16`. Its public `definePrimitive` and both native `createParts` adapters share Copy. Native Command, Dialog, Tree, Tabs and Accordion parts supply the generic interaction and accessibility behavior. Clipboard writes still use the browser API. With the installed React Tabs adapter, switching a persisted panel with `hiddenUntilFound` could leave its body hidden after the selected trigger changed. Progressive tabs use `keepMounted` and link-driven selection. Core retains the no-JavaScript list fallback. [UI SDK React server rendering](https://ui-sdk.dev/docs/react/server-rendering), [UI SDK React primitive rendering](https://ui-sdk.dev/docs/react/rendering).

## Compatibility

- Install `@docs-sdk-dev/cli` alongside Site and run `docs`. `docs-site` forwards to the installed CLI. `@docs-sdk-dev/site` retains its programmatic build and development entry points.
- Use `@docs-sdk-dev/site/build-profile` for Vite resource profiles. `@docs-sdk-dev/site-solid` is a forwarding package for the existing builder, workbench and build-profile exports. Existing Solid low-level calls resolve Site first and can still use an installed older adapter.
- Use each native adapter's `defineTheme()` for components, slots and renderers. Use `defineTokens()` for token presets. The Site configuration and old Solid alias accept their legacy callers.
- Bundled consumers can keep their Solid scroll-spy import. A host serving a single, unbundled scroll-spy module should serve `@docs-sdk-dev/web/scroll-spy` or give the browser an import map.
- For a hydratable island, pass the same publication revision to `createIslandLoader` and the SSR container resolver. A missing or different revision uses the mount path.
- `docs init --framework react|next` shares authored content, config and command contracts with the default Solid Site. `docs prepare-web` creates a server-side input in `.docs-sdk`.

## Verification

- `bun run check` checks dependency boundaries and TypeScript declarations. The unit suite covers shared behavior, publication and Reader contracts. The Chromium suite includes Solid Site, independent React hydration, cross-framework islands and the production Next host.
- The Next fixture checks the prerender manifest, its 60-second revalidation policy, the client reference manifest, no-JavaScript navigation, public handlers and separate authorized request-time responses. The private fixture has `Cache-Control: no-store` and is absent from public static output and endpoints.
- `bun run test:pack` installs the Solid Site and CLI package set. `bun run test:framework-pack` installs separate React and Next tarballs, checks TypeScript and forbidden dependencies, renders the shared Copy primitive through React SSR, then builds both generated starters. The native packages pin the UI SDK Core peer to the same beta used by Web. An independent install otherwise selected a newer Core peer and failed to prerender the primitive.
- The React starter prerenders the document in Node, then hydrates Copy and search in the browser. This starter bundles its browser entry with esbuild. Next loads native Client Components from its RSC document and uses the App Router build.

## Performance

The one-thousand-page corpus uses windowed navigation and identical inputs. Both checkouts were compiled before the run. The harness created sibling scratch projects in the same temporary directory and alternated execution order. Cold is one run. Warm and one-page-edit numbers are medians of three runs. The first worktree-local measurements showed slower warm builds. The same-directory rerun did not reproduce that difference.

| Measurement | Baseline | Candidate |
| --- | ---: | ---: |
| Cold Site build | 2,432 ms | 2,135 ms |
| Warm Site build | 2,053 ms | 1,930 ms |
| Rebuild after one page edit | 1,432 ms | 1,424 ms |
| HTML for the measured page | 11,029 B | 11,029 B |
| Initial script and preload gzip bytes | 17,380 B | 17,438 B |
| All emitted JS gzip bytes | 231,134 B | 232,413 B |

All warm and edit samples hit the Web adapter cache. These measurements cover the Site build and emitted assets on one development machine. They do not establish a cross-framework hydration or navigation latency comparison.

```sh
node scripts/bench-web-hosts.mjs <compiled-baseline-checkout> <compiled-candidate-checkout> 1000
```

## Open acceptance work

- React still needs full parity for Context-bound and variant-driven content, interactive reference and playground shells, and custom-renderer anchor enforcement. The main remaining gap is product assembly across the native hosts.
- The Next fixture demonstrates a Solid island. Vue and Svelte previews are covered by the Solid Site suite. Next-host parity for those adapters and example build profiles remains open.
- Next production coverage includes public static generation and ISR configuration, accessible controls, private request isolation and public route handlers. Edge, static export, live Vercel deployment and the full Fumadocs migration exercise remain open.
- The React starter's browser bundle hydrates the composed page. Smaller activation scopes and a complete standalone interactive layout remain open.
- Cross-host interaction benchmarks, full visual parity and the release process remain open.
