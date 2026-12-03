# Framework capability contract

Use this contract when adding a document feature. Solid and React own their native renderers and lifecycle bindings. Next.js consumes the React components and owns App Router routing, server execution, resource delivery, and request authorization. The default Site consumes Solid.

## Capability matrix

| Capability | Framework-independent contract | Solid and Site | React and Next.js | Regression evidence |
| --- | --- | --- | --- | --- |
| Semantic content, provenance, resource projection | Core compiles the semantic representation. Reader resolves identities, sections, excerpts, editions, and facts. | Site serves compiled HTML and portable artifacts. Solid embeds a pinned Reader. | React renders the compiled content on the server and embeds a Reader. Next.js runs the same React rendering in RSC. | Installed fixture verifies canonical headings, an extension contribution, native TSX, and a published resource on all three hosts. Reader tarball declares zero runtime dependencies. |
| Document composition | Shared section lookup, metadata, source, update time, link eligibility, Reader state, and document presentation. | `solid/document` binds to Solid Runtime. | `react/document` accepts compiled server data or the authorized Runtime. `react/document/client` binds to React Runtime. | `react-document.test.ts` renders the custom server interface and exercises missing-document fallback. Installed React and Next compile the public entries. |
| Static and interactive content | Renderer resolution, semantic anchors, code, tabs, accordion, resource preview, and request/playground state. | `solid/content` and native Site enhancements. | RSC-safe `react/content`, with opt-in behaviors and controls in `react/content/client`. | `react-content.spec.ts` exercises controlled composition, native no-JS fallback, keyboard, intent loading and callback behavior. Site and Next browser specs exercise native content and islands. |
| Outline, reading, feedback | Reader semantic outline and excerpts. Shared anchor navigation, scoped scroll observers, reading preferences, and feedback submission. | `solid/outline`, `solid/reading`, `solid/feedback` and default Site outline. | `react/outline`, `react/reading`, and `react/feedback`; document surfaces can attach the shared binding. | Semantic extension tests cover multi-anchor contributions. Browser tests cover nested surfaces, dynamic content, keyboard/focus, loading, permissions and retry. Independent smoke checks a no-JS outline link. |
| Search, navigation and dimensions | Shared cancellation and result state, directory and named views, windowing, edition choices and Context scope. | Solid client controls, server links, and Site host integration. | React headless search and custom backends, named navigation, controlled tree and dimension/context controls. Next.js supplies its router or uses ordinary links. | `search-behavior.spec.ts`, `navigation-host.spec.ts`, and `document-navigation-model.test.ts` cover host callbacks, routes, keyboard, search submission and Context. |
| Themes | Shared layout regions, tokens, default styles, renderer/profile composition, localized shell labels, and appearance behavior. | Site compiles theme-module tokens. Solid embedded hosts select regions and a token stylesheet. | React and Next.js select the native renderer/layout and apply the shared token stylesheet in the host. | `framework-theme.test.ts` compares inherited token rules and region markup. `react-starter.spec.ts` compares Site and React desktop and mobile styles. Next browser verifies a custom renderer and canonical anchors. |
| Host integration | Publication projections and authorization rules stay at the host boundary. | Site supports static builds and request-time SSR. | React provides an embeddable SDK and standalone starter. Next.js adds App Router, RSC, prerendering, metadata, route-local modules, and request-local Reader/runtime. | `next.spec.ts` verifies production build, static and request-time pages, private scope, route bundles, assets, and no-JS navigation. `test-framework-pack.ts` builds the actual starters from tarballs. |

## Change verification

When a capability is shared, update the regression that exercises the user task through every applicable native host. Use the same fixture for semantic assertions and verify native behavior such as real links, pending states, keyboard or pointer actions, and host callbacks. For Next.js, run a production build and check the client-reference and route artifacts as well as the browser. For a new server-only feature, check that client code and public artifacts omit its private inputs.

`bun run test:framework-pack` installs packed SDK releases into isolated consumer directories and verifies declarations, package boundaries, production builds, and separate authorized and anonymous Readers over the same compiled fixture. With `DOCS_FRAMEWORK_BROWSER=1` and Chromium installed, it also runs the same no-JS navigation, download and interactive tabs scenario in the three built hosts. The runner reports build time and gzip size of the scripts referenced by the comparison page. The timings measure each host’s complete production build. The byte total covers the external scripts referenced in the initial HTML.

## Production fixture measurements

The three installed consumers rendered the same MDX, native TSX body, Context-bound tabs, third-party extension and downloaded resource. Each host exercised an authorized and anonymous Reader. Chromium exercised the theme, no-JS anchor navigation, tabs and search.

| Host | Initial external JavaScript, gzip bytes | Regression ceiling, gzip bytes | Production build |
| --- | ---: | ---: | ---: |
| Solid Site | 20,309 | 50,000 | 3.2 s |
| React | 168,541 | 250,000 | 2.9 s |
| Next.js | 285,775 | 350,000 | 41.8 s |

The measurements come from a single acceptance run on macOS arm64 with Node 26.10.0. The startup measurement covers the scripts linked by the comparison document. Next.js also verifies route-level loading by checking that an unrelated page's client chunks omit the native interactive view.

Vue and Svelte remain supported as islands. The native SDK contracts in this matrix apply to Solid and React. Next.js-specific caching, route generation and Server Components are covered by the Next host contract.
