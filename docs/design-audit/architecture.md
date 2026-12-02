# Architecture and content design audit

The six records below were checked against `a307725e` and the accompanying Lenso extension. Numbers identify the original Space documents and their sections. Each row names a consumer, observable behavior and a repository check. Historical measurements retain the attribution and limits of the original experiment. The user excluded physical-device acceptance. Workbench and Fumadocs are outside this audit.

## 13. Documentation dependencies and next-generation architecture

[Original RFC](https://chatgpt.com/space/page_6b0eacf7ad6881918c0f4c6be9e8df9f)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| Architecture and distribution, phases 0–1 | A headless consumer resolves immutable identities and editions, verifies inventory and shard bytes, and reads a requested heading. `tests/semantic.test.ts`, `read-heading.test.ts`, `documentation-dependency.test.ts` and `remote-mcp.test.ts` cover ambiguity, relocation, embedded data, sidecars, remote permission and tampering. `scripts/test-pack.ts` installs isolated consumers and verifies the Reader dependency boundary. |
| Installed software, integration, upgrade, overlay and lock, phases 2–3 | Resolution starts at the actual import location. Two installed releases, an integration joining two independent packages, a changed software API and stale/competing overlays have real fixtures. Replay verifies the recorded inputs. See `tests/documentation-dependency.test.ts`, `integration-recipe.test.ts`, `upgrade-dependency.test.ts` and `overlay.test.ts`. |
| Point-of-need, evidence and feedback | `tests/lsp.test.ts` exercises the editor protocol. `tests/fact-evidence.test.ts` ties checks to a subject, version, evidence and environment. `tests/documentation-feedback.test.ts` checks local gap reporting and redaction. Default local MCP lists `docs.context` and `contracts.check` in `packages/cli/src/mcp.ts`. |
| Incremental work and shared reading experience, phases 3–4 | `tests/semantic-incremental.test.ts`, `projection-cache.test.ts` and `source-cache.test.ts` compare changed or reused outputs. `tests/progressive-start.test.ts` builds plain Markdown. `reading-layouts.spec.ts`, `navigation-host.spec.ts` and `search-behavior.spec.ts` drive the live embedded shell, active heading, keyboard and search state. |
| Cost, adoption and phase 5 | The specific tasks, baselines, misses and costs remain in `docs/competitive-agent-benchmark.md`, `competitive-maintenance.md`, `reading-benchmark.md` and `search-lazy-benchmark.md`. The multiple-file upgrade experiment did not establish a universal time/token improvement. Independent adoption and default visual preference remain external outcomes. |

## 14. Content Foundation and composable capabilities

[Original RFC](https://chatgpt.com/space/page_610949600ab4819180bc41a38943ff2b)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| §§1–4. Model, codecs, schema, identity, facts and projection | `tests/content.test.ts`, `content-json.test.ts`, `content-registry.test.ts`, `schema-sources.test.ts` and `projection.test.ts` exercise typed blocks, Markdown/native JSON, custom types, source ranges, linked facts, rich text and loss receipts. The model can run without rendering a Site. Arbitrary executable JSX remains outside the portable interchange contract. |
| §§4–5. Include, select, parameterize, override, detach, query and place | Tests in `content.test.ts`, `fragment-edit.test.ts`, `overlay.test.ts` and `collection-view.test.ts` distinguish shared authority from a detached copy, reject stale pins or conflicts, and check context, sorting, grouping and displacement across pages. A host chooses its placement independently of the authoring identity. |
| §6. Mutate and review drafts through an editor | `tests/block-edit.test.ts`, `edit-session.test.ts`, `editor.spec.ts` and `editor-reconnect.spec.ts` cover source-preserving edits, undo, concurrent edits, Chinese IME in Chromium, lost responses and reopen. The host's editor owns DOM input and composition. |
| §7. Persist, publish, authorize and recover | `tests/store-conformance.test.ts`, `sqlite-store.test.ts`, `audience-feed.test.ts` and `private-knowledge.test.ts` exercise optimistic revisions, process death, rollback, independent audiences and revocation before reading private facts. `vercel-publication.test.ts` and `worker-publication.test.ts` cover local host releases. Production bindings and backup/restore objectives require the actual deployment environment. |
| §§8–11 and implementation history | The generated documentation product, blog and editor each consume the shared content and publication contracts. `tests/blog-site.spec.ts` exercises the live archive and RSS. `docs/content-foundation.md` details the renderer, source, ownership and deployment limits for the historical proofs. The original non-goals include a managed CMS, collaboration service, query database and universal component conversion. |

## 15. SDK, Site and Framework products

[Original decision](https://chatgpt.com/space/page_f178275c6ecc8191acc8f7983f567d74)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| §§1–5. One Foundation, independent products, static and request rendering | `scripts/test-pack.ts` checks isolated Core, Reader, Site and headless Solid installs. `tests/embedded-solid.spec.ts` renders through a host router, loader and SSR. `tests/react-example.test.ts` reads the same artifacts in React. `tests/private-knowledge.test.ts` exercises per-request authorization. |
| §§6–10. Presentation, publication and adoption | `tests/reading-layouts.spec.ts` and `search-behavior.spec.ts` exercise the official shell and interaction integration. `tests/packaged-docs.test.ts` checks the delivered guidance. Package versions are independent release artifacts. Local pack verification does not establish a registry release. Docs Studio and demand-led framework products remain future decisions. |
| Mandatory UI SDK practice | The mapping from Site/Framework controls to UI SDK and the specialized editor/third-party exceptions is in `docs/architecture-rfc-acceptance.md`, §13. Chromium verifies keyboard actions, focus and embedded layouts. This evidence covers the tested paths and platform. |

## 16. Document Runtime, product vision and CLI strategy

[Original decision](https://chatgpt.com/space/page_bc124294f3fc8191b1e1046274236299)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| Behaviors, primitives, graph, scopes, source and diagnostics | `tests/semantic.test.ts`, `general-dimensions.test.ts`, `navigation-views.test.ts` and `source-references.test.ts` exercise identity, context compatibility/ambiguity, relation targets, multiple origins, ordered navigation, evidence and diagnostics. `tests/edition-policy.test.ts` checks explicit fallback policy. |
| MDX, templates, editions, plugin trust, Solid and Agent | `tests/hybrid-render.test.ts`, `mdx-components.test.ts`, `example-runtime.test.ts`, `operations.test.ts`, `remote-mcp.test.ts` and `packaged-docs.test.ts` cover semantic projection, resource boundaries, examples, permissions and installed discovery. Configuration and executable examples require the corresponding trusted production host. |
| Product modes, independent and Lenso CLI entries | The CLI tarball now ships `lenso/extension.toml`. Lenso 1.1.2 resolves three explicit native-process grants. `lenso docs init`, `build` and `dev` call the project's scripts and the same installed `docs` binary. The pack gate checks repeated initialization preserves files, a locked build yields the same page as a standalone build, a denied grant prevents execution and a real HTTP request sees the dev server. See `examples/lenso-cli/README.md` and `scripts/check-lenso-docs.ts`. |
| Performance, phases 0–5 and outcomes | `tests/progressive-start.test.ts`, `workflow.test.ts`, `offline-publication.test.ts`, `react-example.test.ts` and `upgrade-dependency.test.ts` exercise first build, shared-template reordering, standalone reads, a second renderer and maintenance of an upgraded API. Measurements in `docs/reading-benchmark.md` and `search-lazy-benchmark.md` retain their workload scope. First-class React/Next packaging beyond the demonstrated consumer, demand for new framework products, community adoption and longitudinal cost savings are open. |

## 17. Architecture consolidation and authoring DX

[Original RFC](https://chatgpt.com/space/page_2946e265e30c81919b696e674c16c985)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| §§1–7 and P0. Root config and progressive discovery | `tests/root-config.test.ts` and `progressive-start.test.ts` exercise the public config, no-config Markdown, project-owned collections and providers, convention-based discovery and compatibility. Existing contracts need no extra CLI registration. The old loader's retirement date remains a versioning decision. |
| §8 and P1. Independent Framework and Site | `tests/embedded-solid.spec.ts`, `reading-layouts.spec.ts`, `react-example.test.ts` and the isolated installs in `scripts/test-pack.ts` verify host-owned routing, cache/loaders, SSR, themes and keyboard controls. The complete Site consumes these contracts and adds publication and user-facing defaults. |
| §§9–13 and P2. Views, recipients and first-party interactions | `tests/collection-view.test.ts`, `fragment-edit.test.ts`, `content.test.ts`, `private-knowledge.test.ts` and `audience-feed.test.ts` verify context selection, provenance, reusable placements, editing and static/private delivery. The nine acceptance criteria, UI SDK mapping, host boundaries and candidate API names are indexed in `docs/architecture-rfc-acceptance.md`. |

## 18. Engineering and ecosystem priorities

[Original combined audit](https://chatgpt.com/space/page_1e213ba332d08191b1a52b40ed7914b1)

| Requirement | Evidence and acceptance boundary |
| --- | --- |
| P0. Facts, evidence, snapshots, data-only reads and publication integrity | `tests/semantic.test.ts`, `toolchain-snapshot.test.ts`, `remote-mcp.test.ts`, `legacy-publication.test.ts` and `offline-publication.test.ts` check independently changing facts/origins, verified shards, historical reads, captured inputs and disconnects. Arbitrary trusted JavaScript is outside hermetic evaluation guarantees. |
| P0. Operations, diff, safe apply and provider completeness | `tests/operations.test.ts`, `apply-safety.test.ts`, `workflow.test.ts` and `impact.test.ts` verify permissions, exact planned bytes, stale revisions, dependency impact and shared configuration. `tests/providers.test.ts`, `typescript-sdk-reference.test.ts` and `schema-sources.test.ts` check extraction, standalone facts and coverage. Language, schema and unsupported-construct diagnostics remain scoped to the implemented extractors. |
| P0/P1. Routes, retrieval, SDK adoption and living documentation | `tests/read-heading.test.ts`, `site-search.test.ts`, `projection.test.ts`, `documentation-dependency.test.ts`, `upgrade-dependency.test.ts` and `integration-recipe.test.ts` cover precise reads, scoped search, portable rendering and changes to real software. Retrieval measurements apply to the recorded questions and languages. |
| P1. Semantic composition, views, Reader and mutations | `tests/content.test.ts`, `collection-view.test.ts`, `overlay.test.ts`, `navigation-edit.test.ts` and `block-edit.test.ts` verify shared and detached content, stable identities, queries, ordering, review and source-preserving edits. Local hosted read/edit surfaces use the same permissioned operations. |
| P2. Recover useful Lenso Docs capabilities | Tests in `navigation-views.test.ts`, `git-source.test.ts`, `typescript-sdk-reference.test.ts`, `mdx-components.test.ts`, `example-runtime.test.ts`, `openapi-try-it.test.ts`, `worker-publication.test.ts`, `source-cache.test.ts` and `eject.test.ts` exercise scoped navigation, restore, semantic editing, example ownership, API requests, delivery, invalidation and owned copies. Provider coverage is specific to supported protocols. |
| P3 and cross-product acceptance | The browser cases below exercise the starter, host-owned layout, navigation, localized reading, editor and live blog. The additional headless cases exercise exact-version IDE queries, source impact, safe application and private delivery. Theme preference, installed base, external hosting operations and general competitive advantage need external evidence. The original percentage estimates have no role as a test metric. |

## Reproduction

Start with `bun install --frozen-lockfile` and `bun run check`. From this checkout, the following commands reproduce the targeted contracts and browser checks. The installed tarball check also requires the actual `lenso` host on `PATH`. No credentials or remote deployment are needed for the Lenso commands.

```sh
node --import tsx --test tests/{semantic,read-heading,documentation-dependency,upgrade-dependency,overlay,integration-recipe,fact-evidence,documentation-feedback,progressive-start,legacy-publication,content,content-registry,schema-sources,projection,fragment-edit,collection-view,edit-session,block-edit,sqlite-store,store-conformance,private-knowledge,audience-feed,root-config,react-example,packaged-docs,general-dimensions,navigation-views,source-references,hybrid-render,operations,remote-mcp,lsp,offline-publication,toolchain-snapshot,apply-safety,workflow,impact,typescript-sdk-reference,git-source,worker-publication,eject,vercel-publication}.test.ts
node --import tsx --test tests/{semantic-incremental,projection-cache,source-cache,site-search,git-source,content-json,mdx-components,example-runtime,openapi-try-it,navigation-edit,edition-policy,package-exports,providers}.test.ts
bun run build
bunx playwright test tests/{embedded-solid,editor,editor-reconnect,blog-site,navigation-host,search-behavior,reading-layouts}.spec.ts --workers 2
DOCS_SDK_LENSO_BIN=lenso bun run test:pack
```

On 2026-12-03 the two Node invocations passed 211/211 and 62/62 respectively. Both include the Git-source fixture, so these are separate run counts. The production build wrote 103 documents and four example bundles. Chromium passed 33/33 across the seven named specs. The full installed-package gate passed with `lenso 1.1.2`, including the public host commands, grant rejection, two-document publication, byte-identical writing page and development HTTP 200. This run used local tarballs. Live registry publication, production deployment and independent human adoption remain external outcomes.

The [clause-by-clause index](architecture-clauses.md) maps 615 source lines to a specific behavior, implementation boundary or historical disposition. Each source has an export digest and line coordinates. The index covers every active numbered item, bullet and table row in the six original records, including individual acceptance items and proposed extension points.

### CLI startup and search memory

`node scripts/bench-cli-search-memory.mjs` measured three new CLI processes, dev servers and Chromium processes after the production build. Each dev project started with one Markdown file, no generated publication and no configuration. Median `docs --help` time was 40 ms. Median time from invoking `docs dev` to receiving the expected page over HTTP was 790 ms. The built project's first search result was `List components › Parameters` in all three runs. The median increase in live renderer heap after garbage collection was 5,420,524 bytes, including the search UI and loaded index. This measures retained page memory after the first result. It does not sample instantaneous peak allocation. [Raw timings and memory samples](receipts/cli-search-memory.json)

A further 97/97 Node checks passed for `web-cache`, `snapshot-inputs`, `search`, `contracts`, `project-contract-rules`, `worker-publication`, `publication-targets`, `source-access`, `storybook-catalog`, `code-module-reference`, `catalog-sources`, `installed-theme`, `framework-theme`, `redirects`, `sitemap`, `mcp-client` and `commands`. This includes replaying an older snapshot after moving its entire theme directory and verifying the original renderer and output bytes.
