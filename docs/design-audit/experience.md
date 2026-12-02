# Experience, consolidation, theme and Hybrid rendering

This audit starts at `a307725e` and includes the changes in this revision. Paths in the tables are repository-relative. Test references identify the assertion owner. The verification section distinguishes this run from previously recorded benchmarks. Physical phone and tablet testing and manual real-device acceptance were excluded by the user. Workbench and further Fumadocs experiments were also excluded. Keyboard interaction, browser viewports, server output and pinned artifact reads are in scope.

## 05 · Experience Architecture

[Original design and later decisions](https://chatgpt.com/space/page_cf53bf7017b88191958a992c5da01ebd)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–2 | A Markdown folder builds directly. Advanced consumers import authoring, Reader and Site separately. The compatibility facade forwards calls. | `tests/progressive-start.test.ts`, `tests/package-exports.test.ts`, `packages/reader/package.json` |
| 3 | Collection discovery binds captured files, TS exports, OpenAPI operations, JSON, CMS and custom records with source revisions. | `tests/experience.test.ts`, `tests/source-composition.test.ts`, `tests/cms-sources.test.ts`, `tests/database-source.test.ts` |
| 4 | Include combines local or authorized package sections. References keep fact identity and revision. Template order, partial overrides, inheritance and complete replacement go through Core. | `tests/core.test.ts`, `tests/module-imports.test.ts`, `tests/experience.test.ts` |
| 5 | Pinned Reader reads edition-specific sections, composes and searches. Its optional typegen runs through the CLI and TypeScript checks the consumer. | `tests/experience.test.ts`, `tests/private-knowledge.test.ts`, `tests/documentation-dependency.test.ts` |
| 6 | Installed documentation resolves from the consumer location. Package exports, retained upstream revisions, transport authorization and compatibility are tested separately. | `tests/module-imports.test.ts`, `tests/documentation-dependency.test.ts`, `tests/legacy-publication.test.ts` |
| 7 | An application supplies identity, reading, navigation, search and authorization. Private reads are isolated by session. | `examples/embedded-solid/src/server.tsx`, `tests/embedded-solid.spec.ts`, `tests/react-example.test.ts` |
| 8 | Impact identifies changed inputs. Context returns source evidence. Check runs the same operation through CLI and MCP. | `tests/impact.test.ts`, `tests/context.test.ts`, `tests/mcp.test.ts`, `tests/isolated-build.test.ts` |
| 9 | The reviewer chose the existing UI SDK reading theme. Desktop/mobile candidate evidence and the withdrawal commit are recorded. | `docs/experience-theme-review/README.md`, `tests/reading-layouts.spec.ts` |
| 10 | Historical native/adapted/hosted adoption results state which routes preserve source and which use an upstream fallback. New migration experiments are excluded. | `docs/experience-architecture-acceptance.md`, `docs/fumadocs-migration-coverage.md` |
| 11–12 | Starter, independently packed packages, scoped diagnostics, help, source adapters and published examples provide the staged DX. | `tests/starter.test.ts`, `tests/commands.test.ts`, `scripts/test-pack.ts`, `tests/experience.test.ts` |
| 13 | Install/build, portable reads, source tracing, isolated edits, local publication, no-JS and edition tests have executable consumers. Cold/hot build, browser bytes and search have recorded, scoped measurements. Real account deployment and universal percentage savings are not inferred. | `docs/experience-architecture-acceptance.md`, `docs/competitive-maintenance.md`, `docs/reading-benchmark.md`, `docs/search-lazy-benchmark.md` |
| 14.1–14.2 | MD, MDX and native document JSON support authored bodies. An explicit template may generate structure. A captured CMS body can publish directly. | `tests/content-json.test.ts`, `tests/cms-sources.test.ts`, `tests/experience.test.ts` |
| 14.3 | Section identities and generation inputs survive template reuse, order changes and partial overrides. | `tests/core.test.ts`, `tests/derivation.test.ts` |
| 14.4 | Discovery uses captured membership, revisions and declared inputs. Source additions/removals invalidate the affected selections. | `tests/source-cache.test.ts`, `tests/typescript-sdk-reference.test.ts`, `tests/experience.test.ts` |
| 14.5 | Portable publication can omit the website. Materialization checks reviewed inputs and target contracts. Source edits require a separate reviewed operation. | `tests/derivation.test.ts`, `tests/publication-targets.test.ts`, `tests/apply-safety.test.ts` |
| 14.6 | Authored takeover and restoration keep stable identities. Stale or conflicting overlays surface diagnostics. | `packages/cli/src/entry-overlays.ts`, `tests/experience.test.ts` |
| 14.7 | The repository records the component lifecycle, declaration inputs, clean/incremental publication parity and registry upgrades. | `docs/experience-architecture-acceptance.md`, `tests/eject.test.ts`, `tests/page-assembly-cache.test.ts` |
| 15.1 | Fact bindings resolve captured declarations, carry their evidence and reject stale references. | `tests/fact-evidence.test.ts`, `tests/value-reference.test.ts` |
| 15.2 | Edition and reading preferences drive independently resolved contexts, projections and examples. | `tests/scoped-context.test.ts`, `tests/general-dimensions.test.ts`, `tests/contextual-example.spec.ts` |
| 15.3 | The evidence reader distinguishes checked, failed and stale claims and verifies pinned external example reports. | `tests/fact-evidence.test.ts`, `tests/example-runtime.test.ts` |
| 15.4 | Reviewed edits use source ownership, expected revisions and atomic writes. | `tests/apply-safety.test.ts`, `packages/cli/src/entry-overlays.ts` |
| 15.5 | Record queries resolve editions, membership, order and grouping. A routed query publishes a directory. Moving that directory preserves identity. | `tests/collection-view.test.ts`, `tests/source-views.test.ts` |
| 15.6 | Federated docs keep package identities, mounts and pins. | `packages/cli/src/federation.ts`, `tests/module-imports.test.ts`, `docs/experience-architecture-acceptance.md` |
| 15.7 | Legacy packages contribute their available declarations and documentation with explicit missing evidence. | `tests/legacy-publication.test.ts`, `tests/typescript-sdk-reference.test.ts` |
| 15.8 | Workbench excluded by the user. | Scope decision |
| 15.9–16 | Local verification and recorded benchmarks cover their fixtures. The original 50% experimental target was not established for general tasks. | `docs/competitive-maintenance.md`, `docs/competitive-agent-benchmark.md` |

## 07 · Architecture Consolidation

[Original design](https://chatgpt.com/space/page_2be5389f48748191b290c0b50c78e99c)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1 | Public compatibility and installed consumers resolve the same Reader and compiler contracts. | `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 2.1 | File and CMS article bodies publish directly from sources, collections and views, with upstream provenance. | `tests/cms-sources.test.ts`, `tests/source-views.test.ts` |
| 2.2 | Metadata-only rows can join a collection and produce facts without empty documents. | `tests/catalog-sources.test.ts`, `tests/cms-sources.test.ts` |
| 2.3 | Explicit templates assemble structured bodies, validate inputs and keep section identities. | `tests/derivation.test.ts`, `tests/core.test.ts` |
| 2.4 | Site presets contribute optional collections and templates. Ordinary file pages still work alongside them. | `tests/site-presets.test.ts`, `tests/progressive-start.test.ts` |
| 2.5 | Entry data and query fields follow the adapter type. Clean/cached builds preserve the same published bytes. | `tests/source-views.test.ts`, `tests/cms-sources.test.ts` |
| 3 | Established providers integrate with source sessions. Typed references select a captured file, named module export or installed declaration. | `tests/source-composition.test.ts`, `tests/source-references.test.ts`, `docs/source-provider-lifecycle.md` |
| 4.1–4.2 | Earlier template and collection callers still work through the public package entry points. Reader remains independently installable. | `tests/core.test.ts`, `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 5.1 | Theme configuration, tokens, presets and compatibility paths normalize together. | `tests/theme.test.ts`, `tests/installed-theme.test.ts` |
| 5.2 | Standard schemas validate external fields and scoped extension inputs. | `tests/frontmatter-schema.test.ts`, `tests/content-registry.test.ts` |
| 5.3 | Declared dimensions distinguish editions and reading preferences, including explicit fallback and inaccessible variants. | `tests/general-dimensions.test.ts`, `tests/scoped-context.test.ts` |
| 5.4 | Typed operations describe effects and permissions. Content checks, audit and eval retain their separate semantics. | `tests/operations.test.ts`, `tests/site-audit.test.ts`, `tests/authoring-eval.test.ts` |
| 6 | Content semantics, projections, layouts, registration, reads and publication remain independently consumable. | `tests/projection.test.ts`, `tests/embedded-solid.spec.ts`, `tests/publication-targets.test.ts` |
| 7.1–7.2 | Starter and zero-config launch exercise real pages. Optional preset contributions have explicit collision rules. | `tests/starter.test.ts`, `tests/progressive-start.test.ts`, `tests/site-presets.test.ts` |
| 7.3–7.4 | Adapters import independently. Filesystem navigation reads metadata, and named navigation views select exact edition placements. | `tests/source-views.test.ts`, `tests/navigation-views.test.ts`, `tests/navigation.test.ts` |
| 7.5 | Default MDX projects Callout/Tabs/Steps/Cards/Files/PackageInstall/TypeTable. CodeBlock/Diff/Math/Mermaid use native fences, Playground resolves a registered example, and APIReference resolves a pinned API fact and links its published page. MathML is server-rendered. Mermaid keeps readable source if the optional renderer is absent. | `packages/core/src/markdown.ts`, `tests/default-mdx.test.ts`, `tests/mdx-components.test.ts`, `tests/source-references.test.ts` |
| 7.6 | Ejected theme, layout and renderers become editable project files. Repeated apply checks the prior body and upstream revision. | `tests/eject.test.ts` |
| 7.7 | Isolated builds, checks and evaluation keep live preview and committed writes separate. | `tests/isolated-build.test.ts`, `tests/apply-safety.test.ts` |
| 8.1 | A pinned Reader supports read/resolve/search and distinguishes authorization, missing and integrity outcomes. | `tests/documentation-dependency.test.ts`, `tests/private-knowledge.test.ts` |
| 8.2 | Ordered extension hooks transform navigation per edition. Errors identify the responsible extension. | `tests/navigation-views.test.ts`, `tests/content-registry.test.ts` |
| 8.3 | One catalog lists templates and the source kinds component, theme, layout, source, extension, example, contract and skill. Copy mode uses dependency disclosure, digest review and local-edit protection. Package dependency consumers use installed module exports. Templates additionally offer pinned package-mode bindings. | `packages/core/src/catalog-sources.ts`, `packages/cli/src/registry-install.ts`, `tests/eject.test.ts`, `tests/installed-theme.test.ts` |
| 8.4 | A host mounts the help panel, injects routing and authorizes reads. Inline search, navigation and independent scroll surfaces also run separately. | `tests/embedded-solid.spec.ts`, `tests/search-behavior.spec.ts`, `tests/navigation-host.spec.ts` |
| 8.5 | Source records and registered props are type-checked. Typegen provides optional document IDs. Unknown extension inputs fail validation. | `tests/experience.test.ts`, `tests/content-registry.test.ts`, `tests/frontmatter-schema.test.ts`, `tests/source-views.test.ts` |
| 9–10 | Public authoring uses define/open/read/select/compose; the CLI delegates to the operation registry. Advanced operations and compatibility entry points remain available. | `packages/cli/src/commands.ts`, `tests/commands.test.ts`, `tests/operations.test.ts` |
| 11–13 | The four levels use the same publication contract: zero-config Markdown, configured Site, authored composition and an independent framework host. | `tests/progressive-start.test.ts`, `tests/site-presets.test.ts`, `tests/content-json.test.ts`, `tests/embedded-solid.spec.ts` |

## 09 · Theme System

[Original design](https://chatgpt.com/space/page_eebd23d7a0c4819180aee90b9f462d15)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–3 | Default theme and Lenso branding have independent ownership. UI SDK supplies interaction. The original source inventory is historical. | `docs/experience-theme-review/README.md`, `packages/solid/src/content-interactive.ts` |
| 4.1 | Typed tokens resolve inherited and custom values. | `packages/core/src/theme.ts`, `tests/theme.test.ts` |
| 4.2 | Presets coexist with separate appearance, density and contrast preferences. | `tests/theme.test.ts`, `tests/theme.spec.ts` |
| 4.3 | Typed region/slot overrides and an installed theme render in SSR and survive soft navigation. | `tests/installed-theme.test.ts`, `tests/theme.spec.ts`, `tests/eject.test.ts` |
| 4.4 | Two reading layouts work in a static Site and an independently embedded app. | `tests/reading-layouts.spec.ts`, `tests/framework-theme.test.ts` |
| 4.5 | Theme configuration and executable renderer ownership have canonical entries with backwards-compatible facades. | `packages/core/src/theme.ts`, `packages/solid/src/theme-definition.ts`, `tests/package-exports.test.ts` |
| 5–7 | Optional configuration selects styles/tokens and layouts. User CSS layers over the base. Headless reads remain independent of CSS and DOM. | `tests/theme.test.ts`, `tests/installed-theme.test.ts`, `tests/framework-theme.test.ts` |
| 8, 9A | Foundation preceded the visual candidate. Theme, parts, styles and responsive behavior can be tested independently of a redesign. | `docs/experience-theme-review/README.md`, `tests/theme.spec.ts` |
| 9B–C | The candidate in `8f5df713` was reviewed and withdrawn in `1b2bd198`. The user selected the existing reading theme. | `docs/experience-theme-review/README.md` contains the decision, source and desktop/mobile captures. |
| 9D | Chromium exercises responsive and keyboard behavior in separate hosts. Earlier runs and captures cover the selected design. Real-device/manual real-device acceptance is excluded by user decision. | `tests/reading-layouts.spec.ts`, `tests/theme.spec.ts`, `tests/navigation-host.spec.ts` |
| 10 | Future theme choices remain review decisions. No further baseline replacement was requested. | `docs/experience-theme-review/README.md` |

## 10 · Hybrid Rendering and Composable SDK

[Original design](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–3 | Plain Site reads static artifacts. Selective SSR uses the sanitized render plan and preserves child ranges. Islands activate independently. Historical baseline is distinct from current behavior. | `tests/hybrid-render.test.ts`, `tests/island-host.spec.ts` |
| 4 | Registry inheritance resolves defaults, profiles, variants and disabled renderers. Nested semantic elements retain their original anchors. | `packages/solid/src/renderers.ts`, `tests/hybrid-render.test.ts` |
| 5 | Keyboard/focus and field actions are shared with UI SDK. Host policy and document context remain in the Docs SDK. | `packages/solid/src/content-interactive.ts`, `tests/navigation-host.spec.ts`, `tests/search-behavior.spec.ts` |
| 6 | Code/heading/copy, group tabs/install choices, table alignment, callouts, steps, cards, accordions, file trees, media, references, requests and playground controls are independently exported. Default MDX can reach the code, formula, diagram, example and API projections. | `packages/solid/src/content.ts`, `tests/solid-content.test.ts`, `tests/hybrid-render.test.ts`, `tests/default-mdx.test.ts`, `tests/openapi-try-it.spec.ts` |
| 7.1 | Reader publishes routable tree placements, breadcrumbs and pagination. A host supplies href/history and can window the tree. | `tests/navigation-views.test.ts`, `tests/navigation-host.spec.ts`, `tests/compact-navigation.test.ts` |
| 7.2 | Outline targets exist without JavaScript. Host scrolling supports changing headings, focus and reduced motion. | `packages/solid/src/anchor-navigation.ts`, `tests/navigation-host.spec.ts` |
| 7.3 | Inline search uses the same backend/cancellation/selection contract as the optional dialog. | `packages/solid/src/search-behavior.ts`, `tests/search-behavior.spec.ts` |
| 7.4 | Context controls map edition identities and preserve compatible dimensions. Hosts decide navigation and persistence. | `packages/solid/src/dimension-picker.ts`, `tests/general-dimensions.test.ts`, `tests/contextual-example.spec.ts` |
| 7.5 | Metadata, source, progress, feedback, editing and reference previews take host policies and published data. | `tests/solid-document.test.ts`, `tests/embedded-solid.spec.ts` |
| 8 | Islands expose static/visible/eager/idle/interaction activation, error fallback and disposal. Project Agent actions require opt-in and an action-time grant. | `packages/solid/src/islands.ts`, `packages/solid/src/agent.ts`, `tests/island-host.spec.ts`, `tests/site.spec.ts` |
| 9 | Solid SDK and Site packaging remain separate. Compatibility paths forward to the shared implementations. | `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 10–12 | Portable output is independent of theme-only changes. Benchmarks compare static, selective SSR and islands. New migration experiments and Workbench are excluded. | `tests/hybrid-projections.test.ts`, `tests/web-cache.test.ts`, `docs/hybrid-rendering-benchmark.md` |
| 13 | Solid/React/Vue/Svelte examples use real native runtimes. Selected assets, fallback, update and disposal have independent host coverage. | `tests/registered-examples.spec.ts`, `docs/context-preview-acceptance.md` |
| 14 | Component projections preserve native semantics, evidence, nested fallback and target losses. Third-party content uses project registration. | `tests/content-registry.test.ts`, `tests/hybrid-projections.test.ts`, `tests/projection.test.ts` |
| 15.1 | Content builders emit portable structures without requiring Markdown serialization. | `tests/content-json.test.ts`, `tests/hybrid-projections.test.ts` |
| 15.2 | Standard schemas cross frontmatter, props and source boundaries. Errors retain location. | `tests/frontmatter-schema.test.ts`, `tests/content-registry.test.ts` |
| 15.3 | Example identity, source module/export, controls, fallback and framework execution use a registered asset. | `tests/source-references.test.ts`, `tests/registered-examples.spec.ts`, `tests/default-mdx.test.ts` |
| 15.4 | Semantic children and declared slots validate names, nesting and duplication. | `tests/content-registry.test.ts`, `packages/core/src/markdown.ts` |
| 15.5 | Projection targets can build independently and report losses. | `tests/projection.test.ts`, `tests/publication-targets.test.ts`, `docs/projection-target-benchmark.md` |
| 15.6 | File, package and named module references validate assigned scope, version and export. | `tests/source-references.test.ts`, `tests/code-module-reference.test.ts` |
| 15.7–15.8 | Theme recipes use canonical configuration. General dimensions distinguish edition identity from preferences. | `tests/theme.test.ts`, `tests/general-dimensions.test.ts` |
| 15.9–15.10 | Installed hosts inject Reader, runtime and registration. Browser-only affordances are optional. | `tests/embedded-solid.spec.ts`, `tests/content-registry.test.ts` |
| 16.1–16.2 | Content type IDs, schemas and extension-local registration are checked for clashes and authorization. | `tests/content-registry.test.ts`, `tests/fixtures/content-extension/index.mjs` |
| 16.3 | Registered MDX aliases and native JSON nodes use the same canonical type. | `tests/content-registry.test.ts`, `tests/hybrid-projections.test.ts` |
| 16.4 | Native fallback, semantic projection, UI behavior and renderer selection can be supplied independently. | `tests/hybrid-render.test.ts`, `tests/solid-content.test.ts` |
| 16.5–16.6 | An installed extension fixture loads through public paths. An independent reader consumes the result with no project code. | `tests/fixtures/extension-reader.mjs`, `tests/content-registry.test.ts` |
| 17.1–17.2 | Custom facts and relations enforce scoped registry contracts. Extension dependencies define deterministic hook order. | `tests/content-registry.test.ts`, `tests/navigation-views.test.ts`, `tests/semantic.test.ts` |
| 17.3–17.4 | Explicit/automatic navigation emits real edition-aware routes. Outline contributions preserve references, levels and anchors. | `tests/navigation-views.test.ts`, `tests/source-views.test.ts`, `tests/navigation-host.spec.ts` |
| 17.5–17.6 | Registry operations validate input, effects, grants and diagnostics; MCP uses the same contract. | `tests/operations.test.ts`, `tests/mcp.test.ts` |
| 17.7 | Publication targets choose portable artifacts or Site output, keeping revision checks and independent verification. | `tests/publication-targets.test.ts`, `tests/offline-publication.test.ts` |
| 17.8–17.9 | A scoped registry reaches runtime types and public package exports. Optional Site and UI dependencies stay outside standalone Reader. | `tests/content-registry.test.ts`, `tests/package-exports.test.ts`, `scripts/test-pack.ts` |

## Verification on this worktree

Type checking, packaged authoring guides and the repository Site build passed. The 18 targeted Node suites passed 95 tests covering source installation, public MDX, rendering and registry contracts, standalone hosts, navigation and isolated building. The four Chromium suites `embedded-solid`, `navigation-host`, `reading-layouts` and `search-behavior` passed 9 tests. The checked-out registry consumer installed an auto-discovered source and an imported navigation extension, built a real Site and read the resulting article and navigation label. This run did not repeat the historical migration, benchmarking, publishing or device experiments.
