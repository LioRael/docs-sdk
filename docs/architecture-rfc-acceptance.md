# Architecture and DX RFC acceptance

The baseline for this review is `4ea86ed` on main. The evidence below applies to the source with the accompanying changes. The published v0.1.0 tag predates these changes. The historical inventory in RFC sections 1–3 describes the original six-package checkout. The examples and names in sections 5 and 8 are proposals. The numbered rows below follow the requirements in the [Architecture and DX RFC](https://chatgpt.com/space/page_2946e265e30c81919b696e674c16c985).

## Section 11 acceptance criteria

| Requirement | Observed behavior and reproduction |
| --- | --- |
| 1. Start and build plain Markdown without config | The Markdown-only case in `tests/dev.test.ts` creates one file under `content/pages/guide`, starts the public Site dev server, requests the page over HTTP, performs a production build and reads the identity from the manifest. |
| 2. Small root config and separate extensions | `tests/root-config.test.ts` discovers a collection and a provider, imports a separate settings module, edits it and checks the updated title. The repository's `docs.config.ts` imports the actual collections and site settings. |
| 3. Authors define collections without CLI registration | The modern loader takes Core collections, including the array returned by a config factory, and constructs its internal registry. Run the root-config test and the packed starter build in `scripts/test-pack.ts`. |
| 4. Standalone Foundation | The pack test installs Core into an isolated consumer, projects Markdown, reads content and checks store contracts. It then installs providers independently. Core and both provider source trees were also checked for imports of UI SDK, Solid, React, Vite and Node builtins. |
| 5. Host-owned routing, loading and presentation | The embedded Solid browser test uses the app's hash router, layout and artifact loader, switches pages and locales, searches by keyboard and checks a missing identity. It also server-renders the same panel from a real manifest and loader. The isolated headless Framework install checks that Site, CLI, Vite and UI SDK are absent. |
| 6. Complete default Site | The packed creator scaffolds an installable project and the installed commands validate, check and build it. `tests/site.spec.ts`, `tests/site-mount.spec.ts`, `tests/sitemap.test.ts` and `tests/editions.test.ts` exercise the shell, deep links, search, navigation, examples, MDX, localized/versioned routes, SEO and deployment under a path prefix. Product quality here is assessed by these tasks. |
| 7. Shared content and view contracts | `tests/content.test.ts` builds a composed Site page and checks the blog response against the same API fact and fragment. `tests/embedded-solid.spec.ts` renders the sign-in article in two locales through the Framework composition hook. `tests/collection-view.test.ts` uses the same selection and source receipts at different routes. |
| 8. Preserve composition, provenance, editing and publication | Content and semantic tests exercise includes, overrides, stale pins, dependency impact, shard integrity and detachment. Workflow, apply-safety, legacy/interrupted publication and store-conformance tests exercise captured revisions, conflicting writes, replay, recovery and rollback. |
| 9. Real consumers | Chromium drives the Site, embedded app, blog, editor and interactive API example. The React example renders from published artifacts. Package tests run consumers outside the monorepo against packed files. |

## Sections 4–8 and 10: architecture, config and adoption

| Clause | Implementation and check |
| --- | --- |
| §4 Foundation and CLI | The model, compiler, semantic reader, projections, collections and operation contracts live in Core. The CLI captures filesystem state, checks permissions, runs operations and coordinates publication. Operation and MCP tests exercise the shared registry and read/write boundaries. Core-only installation is covered by the pack test. |
| §4 Framework, §8 integration | `createDocsRuntime`, `DocsProvider`, `useDocument`, `createDocumentPresenter` and `useComposedView` provide loading, context, search, parts, navigation and composition. Site uses the presenter at static build time. The embedded server uses Solid SSR; its browser uses the host router. Store and editing adapters are exercised by the editor and store-conformance tests. `tests/react-example.test.ts` exercises the independent React reader. |
| §4 Site, §5 package boundaries | `@docs-sdk-dev/site` exposes build, dev, config and the Site executable. It composes the CLI host and compatibility renderer. The renderer imports Framework; Framework imports Core. Source build and isolated package installation exercise both the existing and new entry points. |
| §6.1 Defaults and discovery | Markdown-only dev and production build with no config, as in acceptance criterion 1. |
| §6.2 Typed root config | `DocsConfig` and `defineConfig` are public from Site/config and CLI/config. Project and packed-consumer TypeScript checks exercise imports. |
| §6.3 Hide compiler and registration | Authors supply collections and providers. Compilation and registration are in `packages/cli/src/load-config.ts`. The starter and the repository's own config build through the same path. |
| §6.4 Small configs, §7 project layout | Collections and providers have discovery directories. Templates and settings can live in imported modules. The configuration guide, starter and root-config tests cover these layouts; only the pages directory is needed for the minimal Site. |
| §6.5 Explicit overrides | A root entry replaces a discovered entry with the same ID. Duplicate declarations within one group are rejected. The root-config test covers collection overrides, duplicate explicit collections and provider overrides. |
| §6.6 Config loader boundary | Discovery, legacy-mode selection and collection normalization live in the loader; the public type lives in `config.ts`. The Node host supplies the snapshot, module importer and environment. Root-config and snapshot-input tests exercise the interface. |
| §6.7 Legacy compatibility and migration | The legacy named-export format still builds. Validation of an active legacy file returns an informational `DOCS_LEGACY_CONFIG` diagnostic. A root config takes precedence and the ignored legacy file is never evaluated in the root-config test. |
| §10 P0 | Config, discovery, compatibility, starter and Agent documentation are covered above; generated package guides and the skill are checked for drift. |
| §10 P1 | The default Site owns the theme, bundles and full-page renderer. The Solid host and React reader have separate executable consumer tests. |
| §10 P2 | Content, embedded Solid and blog tests exercise shared views and query-backed archives. Installed-package tests cover Foundation, Framework and complete-Site dependency boundaries. |

## Section 9: Document View

| Clause | Acceptance evidence |
| --- | --- |
| 1. Preserve composition primitives | `tests/content.test.ts` exercises includes, semantic references, slots, fact pins, dependency receipts, impact and detachment. |
| 2. Coordinate selection, placement, navigation and projection | `composeView` materializes an identified document in context. `resolveQueryView` returns selected editions, source evidence, link targets and portable projected content. Content tests exercise successful and ambiguous, missing or stale inputs. |
| 3. Reuse one document in multiple placements | The sign-in document uses the same semantic ID in the Site, embedded help and blog. Route and locale belong to the consumer placement. See acceptance criterion 7. |
| 4. Query-backed views | The blog filters published records, sorts and groups them and renders a navigable archive and RSS. Collection-view tests check ordering, group membership changes, pagination and displacement. |
| 5. Static pins and private request-time views | Published readers verify the inventory and individual artifacts. The audience-feed test sends requests as different users, changes visible content, revokes access and rolls back; visible IDs and conditional responses follow each caller's authorized publication. The feed is a request handler outside the static build. |
| 6. Keep domain roles distinct | The help collection uses a template for structure, semantic references for facts and context-selected fragments for reusable instructions. The blog uses record editions for query selection. Both examples run against the Core contracts. |
| 7. Progressive adoption | Markdown-only build and dev use a file and its heading; no query language, view or graph declaration is required. |

## Section 12: design decisions

The Site and CLI expose the same typed config. Core-only and artifact-reading Framework hosts require no project config. The loader discovers files matching `*.collection.ts` and `*.provider.ts` under the corresponding content directories; explicit definitions win by ID. The headless adapter is `framework-solid`, the complete product is `site`, the executable is `docs-site`, and the existing creator remains `create-docs-sdk`. The legacy config has migration guidance and no scheduled removal date. The document and query view APIs are separate operations over shared contracts. The CMS/SaaS/Studio, full framework matrix and untrusted executable MDX are explicit RFC non-goals.

## Section 13: first-party Web UI

| Requirement | Verification |
| --- | --- |
| Use SDK behaviors, parts, actions, focus and keyboard interaction | Site uses Dialog and Command for search, Tabs for authored panels, Accordion/Collapsible for disclosures, and SDK controls for appearance, copy and examples. The browser suite covers shortcuts, focus restoration, single selection, keyboard navigation, locale and mobile behavior. |
| Compose existing controls; keep presentation styles local | The network editor uses the SDK Button's returned-Promise contract. The pending test holds a real sync request, checks `aria-busy`, sends a second keypress and verifies one request. The network recovery test confirms retry and reconciliation after a lost response. |
| Official Framework integration remains opt-in | `@docs-sdk-dev/framework-solid/search-ui` exposes the same UI SDK Command used by Site and embedded Solid. The host supplies search and navigation; the required headless install test excludes the optional presentation peers. The Site Agent Bridge test queries and operates the same Command. |
| Apply the rule to maintained examples | The API console uses UI SDK Collapsible and Button and displays the response from the pinned OpenAPI publication. A second browser flow opens the upstream Swagger distribution at `/swagger/`. That package owns its HTML, CSS, request editor and widget behavior. The host supplies assets, the spec URL and demo endpoint. Both consumers execute the same POST and display 204. The integrity test rejects modified specification bytes before starting either UI. |
| Specialized editor behavior and accessibility | UI SDK supplies editor actions, fields, selects and disclosures. ProseMirror owns rich-text transactions, selection, undo and collaborative rebasing. Editor browser tests exercise the labelled editing surface, keyboard formatting, selections and drafts. Static document links, no-script native disclosures and noninteractive projections retain semantic HTML. |
| Dependency boundary | UI SDK stays in presentation modules. Core, providers, read operations and the headless Framework entry do not import it. Package tests check the installed dependency graph. Browser tests cover Chromium and targeted WebKit interactions. These checks do not certify every assistive-technology/device combination. |

## Verification run

| Check | Result |
| --- | --- |
| Frozen Bun install, generated CLI guide, generated package guides and TypeScript check | Exit 0 |
| Unit suite | 317 passed, 0 failed or skipped |
| Production Site build | 57 documents |
| Retrieval evaluation | Recall@3 1.0, MRR 0.9476, 25/25 correct citations |
| Chromium browser suite | 52 passed |
| Targeted WebKit run | 10 passed, covering embedded help, the two API clients, draft sync, search, accordions, tabs and appearance |
| Installed tarballs | Eight packages packed; isolated installs, declarations, headless reads and the generated project's checks and build passed |

Run `bun run check`, `bun run test`, `bun run build`, `bun run docs eval`, `bun run test:browser` and `bun run test:pack` from the repository root. For the targeted WebKit run:

```sh
bunx playwright test --browser=webkit tests/embedded-solid.spec.ts tests/editor.spec.ts tests/api-client.spec.ts tests/site.spec.ts \
  -g 'Solid app owns|SDK console|Sync draft stays|independent browsers|keyboard shortcut|while search is still loading|authored accordion|authored single accordion|authored tabs|appearance follows'
```
