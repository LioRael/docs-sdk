# Experience, consolidation, theme and Hybrid rendering

This audit starts at `a307725e` and includes the changes in this revision. Paths in the tables are repository-relative. Test references identify the assertion owner. The verification section distinguishes this run from previously recorded benchmarks. Physical phone and tablet testing and manual real-device acceptance were excluded by the user. Workbench and further Fumadocs experiments were also excluded. Keyboard interaction, browser viewports, server output and pinned artifact reads are in scope.

## 05 · Experience Architecture

[Original design and later decisions](https://chatgpt.com/space/page_cf53bf7017b88191958a992c5da01ebd)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–2 (L5–19) | A Markdown folder builds directly. Advanced consumers import authoring, Reader and Site separately. The compatibility facade forwards calls. | `tests/progressive-start.test.ts`, `tests/package-exports.test.ts`, `packages/reader/package.json` |
| 3 (L20–38) | Collection discovery binds captured files, TS exports, OpenAPI operations, JSON, CMS and custom records with source revisions. | `tests/experience.test.ts`, `tests/source-composition.test.ts`, `tests/cms-sources.test.ts`, `tests/database-source.test.ts` |
| 4 (L39–78) | Include combines local or authorized package sections. References keep fact identity and revision. Template order, partial overrides, inheritance and complete replacement go through Core. | `tests/core.test.ts`, `tests/module-imports.test.ts`, `tests/experience.test.ts` |
| 5 (L79–102) | Pinned Reader reads edition-specific sections, composes and searches. Its optional typegen runs through the CLI and TypeScript checks the consumer. | `tests/experience.test.ts`, `tests/private-knowledge.test.ts`, `tests/documentation-dependency.test.ts` |
| 6 (L103–134) | Installed documentation resolves from the consumer location. Package exports, retained upstream revisions, transport authorization and compatibility are tested separately. | `tests/module-imports.test.ts`, `tests/documentation-dependency.test.ts`, `tests/legacy-publication.test.ts` |
| 7 (L135–149) | An application supplies identity, reading, navigation, search and authorization. Private reads are isolated by session. | `examples/embedded-solid/src/server.tsx`, `tests/embedded-solid.spec.ts`, `tests/react-example.test.ts` |
| 8 (L150–158) | Impact identifies changed inputs. Context returns source evidence. Check runs the same operation through CLI and MCP. | `tests/impact.test.ts`, `tests/context.test.ts`, `tests/mcp.test.ts`, `tests/isolated-build.test.ts` |
| 9 (L159–172) | The reviewer chose the existing UI SDK reading theme. Desktop/mobile candidate evidence and the withdrawal commit are recorded. | `docs/experience-theme-review/README.md`, `tests/reading-layouts.spec.ts` |
| 10 (L173–176) | Historical native/adapted/hosted adoption results state which routes preserve source and which use an upstream fallback. New migration experiments are excluded. | `docs/experience-architecture-acceptance.md`, `docs/fumadocs-migration-coverage.md` |
| 11–12 (L177–195) | Starter, independently packed packages, scoped diagnostics, help, source adapters and published examples provide the staged DX. | `tests/starter.test.ts`, `tests/commands.test.ts`, `scripts/test-pack.ts`, `tests/experience.test.ts` |
| 13 (L196–208) | Install/build, portable reads, source tracing, isolated edits, local publication, no-JS and edition tests have executable consumers. Cold/hot build, browser bytes and search have recorded, scoped measurements. Real account deployment and universal percentage savings are not inferred. | `docs/experience-architecture-acceptance.md`, `docs/competitive-maintenance.md`, `docs/reading-benchmark.md`, `docs/search-lazy-benchmark.md` |
| 14.1–14.2 (L211–242) | MD, MDX and native document JSON support authored bodies. An explicit template may generate structure. A captured CMS body can publish directly. | `tests/content-json.test.ts`, `tests/cms-sources.test.ts`, `tests/experience.test.ts` |
| 14.3 (L243–257) | Section identities and generation inputs survive template reuse, order changes and partial overrides. | `tests/core.test.ts`, `tests/derivation.test.ts` |
| 14.4 (L258–286) | Discovery uses captured membership, revisions and declared inputs. Source additions/removals invalidate the affected selections. | `tests/source-cache.test.ts`, `tests/typescript-sdk-reference.test.ts`, `tests/experience.test.ts` |
| 14.5 (L287–289) | Portable publication can omit the website. Materialization checks reviewed inputs and target contracts. Source edits require a separate reviewed operation. | `tests/derivation.test.ts`, `tests/publication-targets.test.ts`, `tests/apply-safety.test.ts` |
| 14.6 (L290–293) | Authored takeover and restoration keep stable identities. Stale or conflicting overlays surface diagnostics. | `packages/cli/src/entry-overlays.ts`, `tests/experience.test.ts` |
| 14.7 (L294–305) | The repository records the component lifecycle, declaration inputs, clean/incremental publication parity and registry upgrades. | `docs/experience-architecture-acceptance.md`, `tests/eject.test.ts`, `tests/page-assembly-cache.test.ts` |
| 15.1 (L308–320) | Fact bindings resolve captured declarations, carry their evidence and reject stale references. | `tests/fact-evidence.test.ts`, `tests/value-reference.test.ts` |
| 15.2 (L321–329) | Edition and reading preferences drive independently resolved contexts, projections and examples. | `tests/scoped-context.test.ts`, `tests/general-dimensions.test.ts`, `tests/contextual-example.spec.ts` |
| 15.3 (L330–346) | The evidence reader distinguishes checked, failed and stale claims and reads native example verification results. | `tests/fact-evidence.test.ts`, `tests/example-runtime.test.ts` |
| 15.4 (L347–360) | Reviewed edits use source ownership, expected revisions and atomic writes. | `tests/apply-safety.test.ts`, `packages/cli/src/entry-overlays.ts` |
| 15.5 (L361–377) | Record queries resolve editions, membership, order and grouping. A routed query publishes a directory. Moving that directory preserves identity. | `tests/collection-view.test.ts`, `tests/source-views.test.ts` |
| 15.6 (L378–385) | Federated docs keep package identities, mounts and pins. | `packages/cli/src/federation.ts`, `tests/module-imports.test.ts`, `docs/experience-architecture-acceptance.md` |
| 15.7 (L386–398) | Legacy packages contribute their available declarations and documentation with explicit missing evidence. | `tests/legacy-publication.test.ts`, `tests/typescript-sdk-reference.test.ts` |
| 15.8 (L399–400) | Workbench excluded by the user. | Scope decision |
| 15.9–16 (L401–418) | Local verification and recorded benchmarks cover their fixtures. The original 50% experimental target was not established for general tasks. | `docs/competitive-maintenance.md`, `docs/competitive-agent-benchmark.md` |

## 07 · Architecture Consolidation

[Original design](https://chatgpt.com/space/page_2be5389f48748191b290c0b50c78e99c)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1 (L5–11) | Public compatibility and installed consumers resolve the same Reader and compiler contracts. | `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 2.1 (L20–38) | File and CMS article bodies publish directly from sources, collections and views, with upstream provenance. | `tests/cms-sources.test.ts`, `tests/source-views.test.ts` |
| 2.2 (L39–55) | Metadata-only rows can join a collection and produce facts without empty documents. | `tests/catalog-sources.test.ts`, `tests/cms-sources.test.ts` |
| 2.3 (L56–65) | Explicit templates assemble structured bodies, validate inputs and keep section identities. | `tests/derivation.test.ts`, `tests/core.test.ts` |
| 2.4 (L66–75) | Site presets contribute optional collections and templates. Ordinary file pages still work alongside them. | `tests/site-presets.test.ts`, `tests/progressive-start.test.ts` |
| 2.5 (L76–81) | Entry data and query fields follow the adapter type. Clean/cached builds preserve the same published bytes. | `tests/source-views.test.ts`, `tests/cms-sources.test.ts` |
| 3 (L82–95) | Established providers integrate with source sessions. Typed references select a captured file, named module export or installed declaration. | `tests/source-composition.test.ts`, `tests/source-references.test.ts`, `docs/source-provider-lifecycle.md` |
| 4.1–4.2 (L97–122) | Earlier template and collection callers still work through the public package entry points. Reader remains independently installable. | `tests/core.test.ts`, `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 5.1 (L124–126) | Theme configuration, tokens, presets and compatibility paths normalize together. | `tests/theme.test.ts`, `tests/installed-theme.test.ts` |
| 5.2 (L127–139) | Standard schemas validate external fields and scoped extension inputs. | `tests/frontmatter-schema.test.ts`, `tests/content-registry.test.ts` |
| 5.3 (L140–166) | Declared dimensions distinguish editions and reading preferences, including explicit fallback and inaccessible variants. | `tests/general-dimensions.test.ts`, `tests/scoped-context.test.ts` |
| 5.4 (L167–168) | Typed operations describe effects and permissions. Content checks, audit and eval retain their separate semantics. | `tests/operations.test.ts`, `tests/site-audit.test.ts`, `tests/authoring-eval.test.ts` |
| 6 (L169–182) | Content semantics, projections, layouts, registration, reads and publication remain independently consumable. | `tests/projection.test.ts`, `tests/embedded-solid.spec.ts`, `tests/publication-targets.test.ts` |
| 7.1–7.2 (L185–196) | Starter and zero-config launch exercise real pages. Optional preset contributions have explicit collision rules. | `tests/starter.test.ts`, `tests/progressive-start.test.ts`, `tests/site-presets.test.ts` |
| 7.3–7.4 (L197–219) | Adapters import independently. Filesystem navigation reads metadata, and named navigation views select exact edition placements. | `tests/source-views.test.ts`, `tests/navigation-views.test.ts`, `tests/navigation.test.ts` |
| 7.5 (L220–221) | Default MDX projects Callout/Tabs/Steps/Cards/Files/PackageInstall/TypeTable. CodeBlock/Diff/Math/Mermaid use native fences, Playground resolves a registered example, and APIReference resolves a pinned API fact and links its published page. MathML is server-rendered. Mermaid keeps readable source if the optional renderer is absent. | `packages/core/src/markdown.ts`, `tests/default-mdx.test.ts`, `tests/mdx-components.test.ts`, `tests/source-references.test.ts` |
| 7.6 (L222–225) | Ejected theme, layout and renderers become editable project files. Repeated apply checks the prior body and upstream revision. | `tests/eject.test.ts` |
| 7.7 (L226–227) | Isolated builds, checks and evaluation keep live preview and committed writes separate. | `tests/isolated-build.test.ts`, `tests/apply-safety.test.ts` |
| 8.1 (L230–239) | A pinned Reader supports read/resolve/search and distinguishes authorization, missing and integrity outcomes. | `tests/documentation-dependency.test.ts`, `tests/private-knowledge.test.ts` |
| 8.2 (L240–253) | Ordered extension hooks transform navigation per edition. Errors identify the responsible extension. | `tests/navigation-views.test.ts`, `tests/content-registry.test.ts` |
| 8.3 (L254–261) | One catalog lists templates and the source kinds component, theme, layout, source, extension, example, contract and skill. Copy mode uses dependency disclosure, digest review and local-edit protection. Package dependency consumers use installed module exports. Both source resources and templates support reviewed package-mode bindings. | `packages/core/src/catalog-sources.ts`, `packages/cli/src/registry-install.ts`, `tests/eject.test.ts`, `tests/installed-theme.test.ts` |
| 8.4 (L262–282) | A host mounts the help panel, injects routing and authorizes reads. Inline search, navigation and independent scroll surfaces also run separately. | `tests/embedded-solid.spec.ts`, `tests/search-behavior.spec.ts`, `tests/navigation-host.spec.ts` |
| 8.5 (L283–284) | Source records and registered props are type-checked. Typegen provides optional document IDs. Unknown extension inputs fail validation. | `tests/experience.test.ts`, `tests/content-registry.test.ts`, `tests/frontmatter-schema.test.ts`, `tests/source-views.test.ts` |
| 9–10 (L285–318) | Public authoring uses define/open/read/select/compose; the CLI delegates to the operation registry. Advanced operations and compatibility entry points remain available. | `packages/cli/src/commands.ts`, `tests/commands.test.ts`, `tests/operations.test.ts` |
| 11–13 (L319–344) | The four levels use the same publication contract: zero-config Markdown, configured Site, authored composition and an independent framework host. | `tests/progressive-start.test.ts`, `tests/site-presets.test.ts`, `tests/content-json.test.ts`, `tests/embedded-solid.spec.ts` |

## 09 · Theme System

[Original design](https://chatgpt.com/space/page_eebd23d7a0c4819180aee90b9f462d15)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–3 (L2–23) | Default theme and Lenso branding have independent ownership. UI SDK supplies interaction. The original source inventory is historical. | `docs/experience-theme-review/README.md`, `packages/solid/src/content-interactive.ts` |
| 4.1 (L26–36) | Typed tokens resolve inherited and custom values. | `packages/core/src/theme.ts`, `tests/theme.test.ts` |
| 4.2 (L37–38) | Presets coexist with separate appearance, density and contrast preferences. | `tests/theme.test.ts`, `tests/theme.spec.ts` |
| 4.3 (L39–41) | Typed region/slot overrides and an installed theme render in SSR and survive soft navigation. | `tests/installed-theme.test.ts`, `tests/theme.spec.ts`, `tests/eject.test.ts` |
| 4.4 (L42–43) | Two reading layouts work in a static Site and an independently embedded app. | `tests/reading-layouts.spec.ts`, `tests/framework-theme.test.ts` |
| 4.5 (L44–68) | Theme configuration and executable renderer ownership have canonical entries with backwards-compatible facades. | `packages/core/src/theme.ts`, `packages/solid/src/theme-definition.ts`, `tests/package-exports.test.ts` |
| 5–7 (L69–100) | Optional configuration selects styles/tokens and layouts. User CSS layers over the base. Headless reads remain independent of CSS and DOM. | `tests/theme.test.ts`, `tests/installed-theme.test.ts`, `tests/framework-theme.test.ts` |
| 8, 9A (L101–113) | Foundation preceded the visual candidate. Theme, parts, styles and responsive behavior can be tested independently of a redesign. | `docs/experience-theme-review/README.md`, `tests/theme.spec.ts` |
| 9B–C (L114–117) | The candidate in `8f5df713` was reviewed and withdrawn in `1b2bd198`. The user selected the existing reading theme. | `docs/experience-theme-review/README.md` contains the decision, source and desktop/mobile captures. |
| 9D (L118–120) | Chromium exercises responsive and keyboard behavior in separate hosts. Earlier runs and captures cover the selected design. Real-device/manual real-device acceptance is excluded by user decision. | `tests/reading-layouts.spec.ts`, `tests/theme.spec.ts`, `tests/navigation-host.spec.ts` |
| 10 (L121–122) | Future theme choices remain review decisions. No further baseline replacement was requested. | `docs/experience-theme-review/README.md` |

## 10 · Hybrid Rendering and Composable SDK

[Original design](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d)

| Clause | Observable acceptance or decision | Evidence |
| --- | --- | --- |
| 1–3 (L2–27) | Plain Site reads static artifacts. Selective SSR uses the sanitized render plan and preserves child ranges. Islands activate independently. Historical baseline is distinct from current behavior. | `tests/hybrid-render.test.ts`, `tests/island-host.spec.ts` |
| 4 (L28–58) | Registry inheritance resolves defaults, profiles, variants and disabled renderers. Nested semantic elements retain their original anchors. | `packages/solid/src/renderers.ts`, `tests/hybrid-render.test.ts` |
| 5 (L59–78) | Keyboard/focus and field actions are shared with UI SDK. Host policy and document context remain in the Docs SDK. | `packages/solid/src/content-interactive.ts`, `tests/navigation-host.spec.ts`, `tests/search-behavior.spec.ts` |
| 6 (L79–95) | Code/heading/copy, group tabs/install choices, table alignment, callouts, steps, cards, accordions, file trees, media, references, requests and playground controls are independently exported. Default MDX can reach the code, formula, diagram, example and API projections. | `packages/solid/src/content.ts`, `tests/solid-content.test.ts`, `tests/hybrid-render.test.ts`, `tests/default-mdx.test.ts`, `tests/openapi-try-it.spec.ts` |
| 7.1 (L98–112) | Reader publishes routable tree placements, breadcrumbs and pagination. A host supplies href/history and can window the tree. | `tests/navigation-views.test.ts`, `tests/navigation-host.spec.ts`, `tests/compact-navigation.test.ts` |
| 7.2 (L113–114) | Outline targets exist without JavaScript. Host scrolling supports changing headings, focus and reduced motion. | `packages/solid/src/anchor-navigation.ts`, `tests/navigation-host.spec.ts` |
| 7.3 (L115–116) | Inline search uses the same backend/cancellation/selection contract as the optional dialog. | `packages/solid/src/search-behavior.ts`, `tests/search-behavior.spec.ts` |
| 7.4 (L117–118) | Context controls map edition identities and preserve compatible dimensions. Hosts decide navigation and persistence. | `packages/solid/src/dimension-picker.ts`, `tests/general-dimensions.test.ts`, `tests/contextual-example.spec.ts` |
| 7.5 (L119–134) | Metadata, source, progress, feedback, editing and reference previews take host policies and published data. | `tests/solid-document.test.ts`, `tests/embedded-solid.spec.ts` |
| 8 (L135–138) | Islands expose static/visible/eager/idle/interaction activation, error fallback and disposal. Project Agent actions require opt-in and an action-time grant. | `packages/solid/src/islands.ts`, `packages/solid/src/agent.ts`, `tests/island-host.spec.ts`, `tests/site.spec.ts` |
| 9 (L139–165) | Solid SDK and Site packaging remain separate. Compatibility paths forward to the shared implementations. | `tests/package-exports.test.ts`, `scripts/test-pack.ts` |
| 10–12 (L166–186) | Portable output is independent of theme-only changes. Benchmarks compare static, selective SSR and islands. New migration experiments and Workbench are excluded. | `tests/hybrid-projections.test.ts`, `tests/web-cache.test.ts`, `docs/hybrid-rendering-benchmark.md` |
| 13 (L187–193) | Solid/React/Vue/Svelte examples use real native runtimes. Selected assets, fallback, update and disposal have independent host coverage. | `tests/registered-examples.spec.ts`, `docs/context-preview-acceptance.md` |
| 14 (L194–221) | Component projections preserve native semantics, evidence, nested fallback and target losses. Third-party content uses project registration. | `tests/content-registry.test.ts`, `tests/hybrid-projections.test.ts`, `tests/projection.test.ts` |
| 15.1 (L225–242) | Content builders emit portable structures without requiring Markdown serialization. | `tests/content-json.test.ts`, `tests/hybrid-projections.test.ts` |
| 15.2 (L243–251) | Standard schemas cross frontmatter, props and source boundaries. Errors retain location. | `tests/frontmatter-schema.test.ts`, `tests/content-registry.test.ts` |
| 15.3 (L252–267) | Example identity, module/export, controls, framework execution and portable projections belong to the registered asset. Semantic blocks supply the static and Reader content; variants can override the group projection. | `tests/source-references.test.ts`, `tests/example-projection-fidelity.test.ts`, `tests/example-projections.spec.ts`, `tests/registered-examples.spec.ts`, `tests/default-mdx.test.ts` |
| 15.4 (L268–282) | Semantic children and declared slots validate names, nesting and duplication. | `tests/content-registry.test.ts`, `packages/core/src/markdown.ts` |
| 15.5 (L283–289) | Projection targets can build independently and report losses. | `tests/projection.test.ts`, `tests/publication-targets.test.ts`, `docs/projection-target-benchmark.md` |
| 15.6 (L290–297) | File, package and named module references validate assigned scope, version and export. | `tests/source-references.test.ts`, `tests/code-module-reference.test.ts` |
| 15.7–15.8 (L298–319) | Theme recipes use canonical configuration. General dimensions distinguish edition identity from preferences. | `tests/theme.test.ts`, `tests/general-dimensions.test.ts` |
| 15.9–15.10 (L320–333) | Installed hosts inject Reader, runtime and registration. Browser-only affordances are optional. | `tests/embedded-solid.spec.ts`, `tests/content-registry.test.ts` |
| 16.1–16.2 (L336–375) | Content type IDs, schemas and extension-local registration are checked for clashes and authorization. | `tests/content-registry.test.ts`, `tests/fixtures/content-extension/index.mjs` |
| 16.3 (L376–403) | Registered MDX aliases and native JSON nodes use the same canonical type. | `tests/content-registry.test.ts`, `tests/hybrid-projections.test.ts` |
| 16.4 (L404–433) | Native fallback, semantic projection, UI behavior and renderer selection can be supplied independently. | `tests/hybrid-render.test.ts`, `tests/solid-content.test.ts` |
| 16.5–16.6 (L434–457) | An installed extension fixture loads through public paths. An independent reader consumes the result with no project code. | `tests/fixtures/extension-reader.mjs`, `tests/content-registry.test.ts` |
| 17.1–17.2 (L461–514) | Custom facts and relations enforce scoped registry contracts. Extension dependencies define deterministic hook order. | `tests/content-registry.test.ts`, `tests/navigation-views.test.ts`, `tests/semantic.test.ts` |
| 17.3–17.4 (L515–574) | Explicit/automatic navigation emits real edition-aware routes. Outline contributions preserve references, levels and anchors. | `tests/navigation-views.test.ts`, `tests/source-views.test.ts`, `tests/navigation-host.spec.ts` |
| 17.5–17.6 (L575–612) | Registry operations validate input, effects, grants and diagnostics; MCP uses the same contract. | `tests/operations.test.ts`, `tests/mcp.test.ts` |
| 17.7 (L613–636) | Publication targets choose portable artifacts or Site output, keeping revision checks and independent verification. | `tests/publication-targets.test.ts`, `tests/offline-publication.test.ts` |
| 17.8–17.9 (L637–667) | A scoped registry reaches runtime types and public package exports. Optional Site and UI dependencies stay outside standalone Reader. | `tests/content-registry.test.ts`, `tests/package-exports.test.ts`, `scripts/test-pack.ts` |

## Source-line acceptance index

Line numbers refer to the numbered Space exports used for this review. The phase tables in 05 L188–195, 10 L328–333 and 10 L661–665 give suggested ordering. Their percentages and priority labels are planning decisions.

### 05 · Individual acceptance checks

| Original line | Requirement | Evidence and scope |
| --- | --- | --- |
| 05 L197 | Fresh starter, zero-config build, deployment | scripts/test-pack.ts installs the starter tarball in a fresh directory, runs dev/check/build, copies only the generated publication into a separate static HTTP root, requests HTML, JS and CSS, opens its pinned Reader over HTTP and verifies source files are unavailable. tests/progressive-start.test.ts covers zero-config Markdown. |
| 05 L198 | Component, OpenAPI, blog and custom sources | tests/experience.test.ts, tests/site-presets.test.ts and tests/source-composition.test.ts. |
| 05 L199 | Reference, include, composition, authorization, historical pins | tests/module-imports.test.ts, tests/source-references.test.ts, tests/documentation-dependency.test.ts. |
| 05 L200 | Reader-only install, compatibility, cache and typegen | scripts/test-pack.ts, tests/private-knowledge.test.ts and tests/experience.test.ts. |
| 05 L201 | Change, impact, context, edit and check | docs/competitive-maintenance.md describes the measured task. tests/mcp.test.ts covers the default tools. |
| 05 L202 | Incremental parity and performance budgets | tests/page-assembly-cache.test.ts covers parity. docs/reading-benchmark.md and docs/search-lazy-benchmark.md report measurements for their fixtures only. |
| 05 L203 | Independent hosts, keyboard, no JS and design review | tests/embedded-solid.spec.ts, tests/navigation-host.spec.ts and docs/experience-theme-review/README.md. Physical devices were excluded. |
| 05 L204 | Three migration paths | Historical results in docs/fumadocs-migration-coverage.md. User excluded further Fumadocs work. |
| 05 L205 | Repeated Agent comparison and experimental 50% target | docs/competitive-agent-benchmark.md and docs/competitive-maintenance.md report measured configurations and inconclusive savings. No new comparative trial. |
| 05 L206 | Guides, package documentation, examples and release gates | packages/cli/llms.txt, scripts/package-docs.ts and scripts/test-pack.ts. No release was requested. |
| 05 L207 | Public examples execute against exported contracts | tests/public-experience-examples.test.ts executes every displayed example in docs/public-experience-examples.md directly from the guide. The table below maps each design sketch to its runnable public form. |
| 05 L297 | Automatic component discovery with one collection | tests/typescript-sdk-reference.test.ts and tests/experience.test.ts. |
| 05 L298 | Add, edit, remove, rename, export and configuration invalidation | tests/source-cache.test.ts and tests/page-assembly-cache.test.ts exercise captured-input and membership changes. |
| 05 L299 | Authored takeover and restoration across editions | tests/experience.test.ts and packages/cli/src/entry-overlays.ts. |
| 05 L300 | Replace discovery/filter/ID mapping without running modules | tests/typescript-sdk-reference.test.ts and tests/source-composition.test.ts. |
| 05 L301 | Template inheritance, registry install, conflict and upgrade | tests/core.test.ts and tests/eject.test.ts. |
| 05 L302 | Direct and generated MD/MDX/JSON share publication semantics | tests/content-json.test.ts and tests/hybrid-projections.test.ts. |
| 05 L303 | Explicit export, safe scaffold and loss reporting | tests/experience.test.ts exercises public scaffold preview/apply for Markdown, MDX, native JSON and a partial overlay. All formats compare exact reviewed bytes, retain identity/edition/route, reject stale input and occupied destinations, and report flattened section/artifact IDs. Materialized documents report the original interactive-widget loss; the overlay retains the live upstream widget. |
| 05 L304 | Separate runtime host, authorized snapshots | tests/private-knowledge.test.ts and tests/embedded-solid.spec.ts. |
| 05 L305 | Real component library lifecycle and measurements | docs/experience-architecture-acceptance.md records twelve lifecycle states. scripts/competitive/component-lifecycle.mjs measures elapsed time and process RSS per step. docs/reading-benchmark.md records browser bytes and docs/competitive-maintenance.md records the separate Agent task measurements. No new Fumadocs or comparative Agent trial was requested. |
| 05 L403 | Binding updates and invalid or stale evidence | tests/fact-evidence.test.ts and tests/value-reference.test.ts. |
| 05 L404 | Framework, package manager and edition context | tests/scoped-context.test.ts and tests/contextual-example.spec.ts. |
| 05 L405 | Checked, failed and untested evidence | tests/fact-evidence.test.ts and tests/example-runtime.test.ts. |
| 05 L406 | Generated vs owned edits, revision conflicts | packages/cli/src/entry-overlays.ts and tests/experience.test.ts. |
| 05 L407 | Query membership, order, placement and identity | tests/source-views.test.ts and tests/collection-view.test.ts. |
| 05 L408 | Monorepo federation and retained package versions | tests/module-imports.test.ts and docs/experience-architecture-acceptance.md. |
| 05 L409 | Adapt a dependency without SDK-produced artifacts | tests/legacy-publication.test.ts. |
| 05 L410 | Workbench authoring | Excluded by user decision. |
| 05 L411 | Zero-config Markdown, independent Reader, default MCP | tests/progressive-start.test.ts, scripts/test-pack.ts and tests/mcp.test.ts. |

### 07 · Definition of done

| Original line | Requirement | Evidence and scope |
| --- | --- | --- |
| 07 L330 | Canonical entry points, aliases and consumers | tests/package-exports.test.ts and scripts/test-pack.ts. |
| 07 L331 | Shared Source/Provider extraction, cache and provenance | tests/source-composition.test.ts, tests/source-cache.test.ts. |
| 07 L332 | Template-optional variants and missing-content diagnostics | tests/cms-sources.test.ts, tests/catalog-sources.test.ts, tests/site-presets.test.ts and tests/source-views.test.ts. |
| 07 L333 | Compatibility with earlier Collection/Template entries | tests/core.test.ts and tests/experience.test.ts. |
| 07 L334 | Independent Reader install, Solid and compatibility paths | scripts/test-pack.ts and tests/package-exports.test.ts. |
| 07 L335 | Theme/preset, Standard Schema and dimensions | tests/theme.test.ts, tests/frontmatter-schema.test.ts and tests/general-dimensions.test.ts. |
| 07 L336 | Shared operations, diagnostics and default MCP | tests/mcp.test.ts and tests/operations.test.ts. Workbench excluded. |
| 07 L337 | Fresh folder, existing content and five presets | tests/progressive-start.test.ts, tests/starter.test.ts and tests/site-presets.test.ts. |
| 07 L338 | Filesystem navigation, metadata and contextual routes | tests/navigation-views.test.ts and tests/navigation.test.ts. |
| 07 L339 | Registry dependency and source copy, pin/diff/revert | tests/eject.test.ts, tests/installed-theme.test.ts and packages/cli/src/registry-install.ts. Package-mode source resources keep normal package imports and validate the reviewed catalog and source before building. |
| 07 L340 | Default MDX, composition, extensions and typing | tests/default-mdx.test.ts, tests/content-registry.test.ts, tests/embedded-solid.spec.ts and tests/source-views.test.ts. |
| 07 L341 | Concurrent dev/build/eval, errors and cancellation | tests/isolated-build.test.ts terminates a real CLI process during isolated build, contract check and pinned eval, compares the active publication and baseline bytes, then performs an independent source-edit race and retries evaluation. |
| 07 L342 | Task-oriented CLI, starter and comparative DX | tests/commands.test.ts and tests/starter.test.ts cover the CLI. docs/competitive-blume-maintenance.md links the pinned Blume 2.2.7 lock and per-command results from four rounds. docs/experience-architecture-acceptance.md records the historical Fumadocs comparison. |
| 07 L343 | Compatibility, pinned artifacts, static path and cross-framework islands | tests/documentation-dependency.test.ts, tests/hybrid-render.test.ts and tests/registered-examples.spec.ts. |

### 09 · Minimum acceptance, line 120

| Original line | Requirement | Evidence and scope |
| --- | --- | --- |
| 09 L120 | Zero configuration | tests/progressive-start.test.ts |
| 09 L120 | User CSS layering | tests/theme.test.ts and tests/theme.spec.ts |
| 09 L120 | Single-token accent override | tests/theme.test.ts |
| 09 L120 | Separate preset, appearance, density and contrast | tests/theme.spec.ts |
| 09 L120 | Layout dimensions through tokens | packages/core/src/theme.ts and tests/framework-theme.test.ts |
| 09 L120 | Slot override inside the existing shell | tests/installed-theme.test.ts |
| 09 L120 | Shared theme for different layouts | tests/reading-layouts.spec.ts |
| 09 L120 | UI SDK interactions | packages/solid/src/content-interactive.ts |
| 09 L120 | Headless package boundary | tests/package-exports.test.ts and scripts/test-pack.ts |
| 09 L120 | Keyboard and responsive viewport | tests/navigation-host.spec.ts and tests/reading-layouts.spec.ts; physical devices excluded. |
| 09 L120 | Reduced motion | packages/solid/src/anchor-navigation.ts; automated behavior only. |
| 09 L120 | Static/no-script reading | tests/theme.spec.ts |
| 09 L120 | Visual-to-implementation trace | docs/experience-theme-review/README.md records review, withdrawal and selected design. scripts/compare-theme.ts compares rendered pixels from two static publications in desktop light, desktop dark and narrow light viewports. |

### 10 · Content behaviors and public parts

| Original line | Requirement | Evidence and scope |
| --- | --- | --- |
| 10 L82 | Code block · copy, fold, line selection | packages/solid/src/content.ts; tests/solid-content.test.ts exercises exact copy and line bounds. |
| 10 L83 | Code group / tabs · select and retain choice | packages/solid/src/choices.ts; tests/contextual-example.spec.ts. |
| 10 L84 | Package install · shared manager and command | packages/solid/src/content.ts; tests/solid-content.test.ts checks unavailable choices. |
| 10 L85 | Heading · real anchor and escaped fragment copy | tests/solid-content.test.ts asserts a Unicode fragment. |
| 10 L86 | Table / type table · structure and alignment | tests/hybrid-render.test.ts asserts the renderer receives cell alignment. |
| 10 L87 | Callout, steps and cards · labelled/groups/links | packages/solid/src/content.ts; tests/mdx-components.test.ts. |
| 10 L88 | Accordion · open state, focus, single/multiple | tests/site.spec.ts exercises single selection, fragment targeting and static disclosure. tests/accordion-multiple.spec.ts builds an authored MDX host and checks Tab focus, Enter/Space and independent expansion with and without JavaScript. |
| 10 L89 | File tree · hierarchy and expansion | packages/solid/src/content-interactive.ts and tests/mdx-components.test.ts. |
| 10 L90 | Image/media · preview, zoom and captions | packages/solid/src/content-interactive.ts; tests/hybrid-render.test.ts checks media transcript data. |
| 10 L91 | Link/reference · semantic link and preview | packages/solid/src/content.ts and packages/solid/src/content-interactive.ts. |
| 10 L92 | API reference · parameters, request, response | tests/openapi-try-it.spec.ts and packages/solid/src/content.ts. |
| 10 L93 | Playground · controls, preview, source, reset | tests/solid-content.test.ts checks mutable host grants and disposal; tests/registered-examples.spec.ts exercises previews. |
| 10 L94 | Custom extension · schema/fallback/behavior | tests/content-registry.test.ts installs an extension and reads native, MDX and template content. |
| 10 L167 | Static subtree reuse and anchors | tests/hybrid-render.test.ts checks untouched HTML and canonical anchors. |
| 10 L168 | Theme-independent outputs, fragments and losses | tests/hybrid-projections.test.ts compares published portable bytes; tests/projection.test.ts checks losses. |
| 10 L169 | Sanitization, safe URLs, schema and escaped props | tests/content-registry.test.ts and tests/solid-content.test.ts. |
| 10 L170 | Renderer cache invalidation and stable semantics | tests/web-cache.test.ts and tests/hybrid-projections.test.ts. |
| 10 L171 | Windowed trees, dynamic scrolling, teardown and no JS | tests/navigation-host.spec.ts, tests/navigation-views.test.ts and tests/island-host.spec.ts. |
| 10 L172 | Four rendering modes and measurements | docs/hybrid-rendering-benchmark.md records cold/repeat/edit, HTML, gzip, FCP, heap and disposal. Single trials do not establish comparative throughput. |
| 10 L173 | Independent SDK consumers, keyboard, focus and Agent grants | scripts/test-pack.ts, tests/embedded-solid.spec.ts, tests/search-behavior.spec.ts and tests/solid-content.test.ts. |


### Original decision tables

| Original line | Decision or behavior | Implementation, consumer or superseding decision |
| --- | --- | --- |
| 05 L190 | P0 public API, references and types | tests/package-exports.test.ts and tests/source-references.test.ts. |
| 05 L191 | P1 declaration and discovery | tests/experience.test.ts and tests/module-imports.test.ts. |
| 05 L192 | P2 change-aware development | tests/impact.test.ts and tests/isolated-build.test.ts. |
| 05 L193 | P3 UI primitives and design review | tests/solid-content.test.ts and docs/experience-theme-review/README.md. |
| 05 L194 | P4 adoption and release quality | docs/experience-architecture-acceptance.md and scripts/test-pack.ts. Further Fumadocs work excluded. |
| 07 L172 | Source and Collection | tests/catalog-sources.test.ts captures data without automatically producing pages. |
| 07 L173 | Collection and View | tests/source-views.test.ts selects the same documents in independent views. |
| 07 L174 | Content Type and Entity | tests/content-registry.test.ts separately validates authored nodes and graph endpoints. |
| 07 L175 | Template and Theme | tests/core.test.ts assembles content; tests/theme.test.ts resolves its appearance. |
| 07 L176 | Behavior and Primitive | tests/solid-content.test.ts invokes copy independently of the SSR parts. |
| 07 L177 | Example, Playground and Island | tests/registered-examples.spec.ts consumes declared examples; tests/island-host.spec.ts covers activation. |
| 07 L178 | Projection and Publication | tests/projection.test.ts checks target losses; tests/publication-targets.test.ts checks published dependencies. |
| 07 L179 | Reader and Compiler | scripts/test-pack.ts installs a standalone reader against produced artifacts. |
| 07 L180 | SDK and Site | tests/embedded-solid.spec.ts exercises an application independently of the default Site. |
| 07 L181 | Navigation and Outline | tests/navigation-views.test.ts checks placements independently of heading and semantic targets. |
| 07 L259 | Dependency stays installed and pinned | tests/installed-theme.test.ts and tests/module-imports.test.ts. The package-mode registry case in tests/eject.test.ts builds with an installed extension, reviews upgrades, rejects same-version byte drift, rolls back, and protects local binding edits. |
| 07 L260 | Editable project-owned copy | tests/eject.test.ts covers local changes, upgrades and rollback. |
| 07 L288 | define · capability declaration | tests/content-registry.test.ts declares an extension. |
| 07 L289 | create · runtime constructor | tests/private-knowledge.test.ts creates isolated readers. |
| 07 L290 | open · existing artifact | tests/documentation-dependency.test.ts opens a pinned release. |
| 07 L291 | extend · derived definition | tests/core.test.ts covers extending templates. |
| 07 L292 | compose · combine content | tests/experience.test.ts builds composed documents. |
| 07 L293 | use · framework access | examples/embedded-solid/src/server.tsx and tests/embedded-solid.spec.ts. |
| 07 L294 | resolve · identity/context | tests/general-dimensions.test.ts. |
| 07 L295 | read · selected content | tests/documentation-dependency.test.ts. |
| 07 L296 | query · structured selection | tests/collection-view.test.ts. |
| 07 L297 | search · ranked content | tests/search-behavior.spec.ts. |
| 07 L298 | check · deterministic validation | tests/operations.test.ts. |
| 07 L299 | publish · produce versioned artifacts | tests/publication-targets.test.ts. These verbs describe API vocabulary, not twelve mandatory top-level exports. |
| 07 L305 | docs init | packages/cli/src/cli.ts and tests/starter.test.ts. |
| 07 L306 | docs dev | packages/cli/src/cli.ts and tests/theme.spec.ts cover development reloads. |
| 07 L307 | docs build | packages/cli/src/commands.ts dispatches docs.build. |
| 07 L308 | docs preview | packages/cli/src/cli.ts serves an existing published directory. |
| 07 L309 | docs add | packages/cli/src/commands.ts and tests/eject.test.ts cover registry ownership. |
| 07 L310 | docs sync | packages/cli/src/commands.ts forwards to the registered source sync operation. |
| 07 L311 | docs check | packages/cli/src/commands.ts and tests/mcp.test.ts. |
| 07 L312 | docs audit | tests/site-audit.test.ts. |
| 07 L313 | docs eval | tests/authoring-eval.test.ts. |
| 07 L314 | docs doctor | packages/cli/src/commands.ts dispatches docs.doctor. |
| 07 L315 | docs migrate | tests/framework-migration.test.ts and tests/gitbook-migration.test.ts exercise reviewed migration. |
| 07 L316 | docs upgrade | packages/cli/src/commands.ts selects source, template or content upgrade. |
| 07 L317 | docs eject | tests/eject.test.ts pins and applies source into an owning project. |
| 10 L330 | P0 builders, projection, schema, children | tests/content-registry.test.ts and tests/hybrid-projections.test.ts. |
| 10 L331 | P1 example, source reference, targeted output and theme | tests/registered-examples.spec.ts, tests/source-references.test.ts, tests/publication-targets.test.ts and tests/theme.test.ts. |
| 10 L332 | P2 dimensions and Reader-oriented runtime | tests/general-dimensions.test.ts and tests/embedded-solid.spec.ts. |
| 10 L445 | Mandatory content schema and stable ID | tests/content-registry.test.ts validates scoped registered node data. |
| 10 L446 | Mandatory portable projection/fallback, decorative exception | tests/content-registry.test.ts covers decorative wrappers and a pinned independent reader. |
| 10 L447 | Optional MDX adapter | tests/content-registry.test.ts compares installed native and MDX forms. |
| 10 L448 | Optional renderer or island | tests/hybrid-render.test.ts and tests/island-host.spec.ts. |
| 10 L449 | Optional behavior/parts | tests/solid-content.test.ts. |
| 10 L450 | Optional editor integration | Optional contract. Workbench excluded. |
| 10 L451 | Optional permissioned Agent actions | tests/solid-content.test.ts rechecks host permissions and releases stale actions. |
| 10 L452 | Schema migration on version changes | tests/content-registry.test.ts preserves producer bytes on versioned reads. |
| 10 L656 | Authoring | tests/content-json.test.ts and tests/experience.test.ts. |
| 10 L657 | Extending | tests/content-registry.test.ts installs and consumes package contributions. |
| 10 L658 | Reading | tests/documentation-dependency.test.ts. |
| 10 L659 | Building UI | tests/embedded-solid.spec.ts, tests/navigation-host.spec.ts and tests/search-behavior.spec.ts. |
| 10 L660 | Publishing and validation | tests/publication-targets.test.ts and tests/operations.test.ts. |
| 10 L663 | P0 semantic registry, extension ordering and runtime transfer | tests/content-registry.test.ts and tests/navigation-views.test.ts. |
| 10 L664 | P1 navigation, outline, operations and diagnostics | tests/navigation-views.test.ts and tests/operations.test.ts. |
| 10 L665 | P2 composable publication | tests/publication-targets.test.ts and tests/offline-publication.test.ts. |

### 05 L207 · Public forms of the design examples

The RFC contains design sketches as well as executable calls. The guide test creates the consumer files from every displayed fence, runs its Node entry point, publishes a package module and checks both Reader results. The table maps the remaining sketches to their actual package form. Helpers supplied by an application in a sketch do not become implicit globals in the SDK.

| Original example | Public call and observed consumer |
| --- | --- |
| L23–35, L260–266 | The guide uses `components({entry, select})`, `componentTemplate()` and `defineCollection` to discover the exported Button. |
| L41–59, L245–255 | `defineTemplate` accepts a source and named section definitions. The guide runs `extendTemplate` with an array of replacements. The “named template parts” case in `tests/experience.test.ts` checks ordering and lineage. |
| L63–71, L73–77 | `doc`, `entity`, `packageDoc`, `include` and `reference` use published identities. The guide builds a local MDX Include, and the “MDX embeds only authorized package exports” and “inline MDX values” cases in `tests/experience.test.ts` cover cross-package and fact reads. |
| L80–100 | `openDocs`, `withContext`, `read`, `compose` and `search` use injected artifact reads. `tests/experience.test.ts` checks a missing section and changed bytes; the guide reads both exact results from a published inventory. |
| L104–113 | The guide publishes its displayed `defineModule` with a document export. `tests/module-imports.test.ts` resolves nested public exports and checks import locks. |
| L115–123 | `openPackageDocs` resolves the consumer's named package. `tests/documentation-dependency.test.ts` opens physical installations and reads named exports from an offline installation. |
| L124–133 | `defineView({content})` and `include(packageDoc(...))` consume registered sources and captured dependencies. `tests/source-views.test.ts` publishes a composed view and follows source edits. |
| L137–148 | `examples/embedded-solid/src/help.tsx` provides the embedded help example. `tests/embedded-solid.spec.ts` mounts an actual app, routes through its handler and enforces session access. |
| L161–170 | The installed Solid theme supplies real regions and configuration. `tests/installed-theme.test.ts` builds the consumer and detects dependency edits; token and preset shapes use the current public schema in `tests/theme.test.ts`. |
| L217–227, L229–241 | Native document JSON and explicit template instances run in the “component collection” and “project templates bind Markdown, MDX and JSON” cases of `tests/experience.test.ts`. |
| L268–285 | The component source accepts a filter and an ID/title mapping. Custom `defineSource` uses captured discovery and extraction. Both execute in `tests/experience.test.ts`. |
| L310–318 | `tests/value-reference.test.ts` uses the same typed target and field in Markdown, MDX, native JSON and a template, including evidence and escaping. |
| L323–328 | `defineContext` supports reading preferences and the later extended key/dimension policy. `tests/scoped-context.test.ts` selects one resource dimension and validates grants. |
| L332–345 | `defineExample` declares a portable fallback and optional type, build and render checks. `docs verify-examples --allow-execute` runs them against the selected module export; the optional verification provider publishes the results for independent Readers. `tests/verify-examples-cli.spec.ts` exercises the normal CLI, four frameworks, and stale evidence. `tests/source-references.test.ts` renders the named Example. `tests/fact-evidence.test.ts` verifies pinned evidence. `defineClaim` is exercised against a configured project in `tests/experience.test.ts`. |
| L349–359 | Section ownership uses the registered template and authored overlay files. The “explicit partial overlays” case in `tests/experience.test.ts` follows unmodified values and refuses stale pins. The proposed generic `authored()/derived()` spelling is illustrative. |
| L363–376 | Typed `defineView` fields, grouping, ordering and edition-aware routes execute in `tests/source-views.test.ts`. `tests/collection-view.test.ts` resolves changes to group membership. The public record source supplies the query domain. |
| L380–384 | The “workspace federation” case in `tests/experience.test.ts` opens independent package pins, remaps context and checks conflicts and removal. |
| L388–397 | The public Node adapter is `adaptDependencyDocs` with explicit README and declaration descriptors. The “real installed library” case in `tests/experience.test.ts` adapts picocolors and verifies both exports against installed bytes. |

## Verification on this worktree

Type checking, packaged authoring guides and the repository Site build passed. The 18 targeted Node suites passed 95 tests covering source installation, public MDX, rendering and registry contracts, standalone hosts, navigation and isolated building. The four Chromium suites `embedded-solid`, `navigation-host`, `reading-layouts` and `search-behavior` passed 9 tests. The checked-out registry consumer installed an auto-discovered source and an imported navigation extension, built a real Site and read the resulting article and navigation label. This run did not repeat the historical migration, benchmarking, publishing or device experiments.

### Recheck against 7436c628

The four Space texts still match the original line ranges in this matrix. The independent recheck covered the public authoring guide for 05 L207, direct CMS and Source views and default MDX/registry contracts for 07 L332 and L340, installed and embedded themes for 09 L119–120, and semantic rendering, example fallbacks and embedded outlines for 10 L82–94, L113–114 and L167–173. The ten targeted Node files passed 37 tests. Type checking passed. Chromium passed the consumer SSG/theme, keyboard navigation and two embedded outline cases.

The previous outline test installed its target lookup inside one pane and scrolled after changing its contents. It could not detect an out-of-pane heading returned by a global lookup or a changed active heading when the pane resized without scrolling. The new case in `tests/navigation-host.spec.ts` places two documents on one screen, resizes the nested scroll pane, retargets a TOC link and loads an image above the active heading. It checks the current link after each transition. The shared scroll spy now confines targets to the host's surface and scroll root, observes the root's size and schedules measurements after resource loads.

The fresh checks used Chromium on a desktop host. Historical package, deployment, visual comparison and maintenance measurements retain their original fixture and revision boundaries.
