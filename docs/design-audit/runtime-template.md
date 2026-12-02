# Semantic runtime and template contracts

Line numbers refer to the December 2 Space exports. Specification 20 is [Document Runtime and Semantic Model](https://chatgpt.com/space/page_d3086a4afbf08191888b9a6e39633584); specification 21 is [Template System](https://chatgpt.com/space/page_d3476ab536c48191abadc100ebd8b996). Test filenames below are relative to `tests/`. The tables identify an observable result for each normative source range. Roadmap language and historical measurements retain their original scope.

## Semantic runtime

| Source lines | Requirement and observable evidence |
| --- | --- |
| 3–20 | SDK/Core own composition, validation and queries; Site and headless consumers share publications. `react-example.test.ts`, `artifacts.test.ts`, and packed consumers exercise them independently. Lines 5–16 are comparisons and references. |
| 23–26 | A stable entity can have contextual revisions independently of title, slug and route. Plain Markdown contributes a document and body section. `semantic.test.ts` exercises both plus conflicting facts and malformed IDs. |
| 27–30 | Edges carry stable IDs, endpoints, context, revisions, evidence and provenance. Cross-edition inbound/outbound queries and shard round trips are checked in `semantic.test.ts`. `fact-evidence.test.ts` checks attribution. |
| 31–33 | `resolveContext` distinguishes exact, missing and ambiguous matches. Page editions have explicit compatibility policies; an incompatible request cannot silently leak another edition. `semantic.test.ts`, `edition-policy.test.ts`. |
| 34–36 | Operations declare schemas, effects and permissions; CLI and MCP use the executor. `operations.test.ts` checks the public catalog and rejects unauthorized effects. |
| 37–48 | Web, Markdown, semantic facts and search derive from a snapshot. Projection losses identify unsupported material. `projection.test.ts`, `hybrid-projections.test.ts`, `semantic.test.ts` cover output, loss and unstructured Markdown. |
| 49–55 | Capture, registry, pinned manifest and resolver are independent steps. `artifacts.test.ts` rejects a mismatched pin, counts lazy reads and retries after an integrity failure. |
| 56–61 | Query, execute, project, diagnose, index dependencies and reuse previous work. `semantic.test.ts`, `operations.test.ts`, `projection.test.ts`, `contracts.test.ts`, `impact.test.ts`, `semantic-incremental.test.ts` exercise the respective operations. |
| 62–69 | Published readers run independently of the compiler, filesystem and UI. Operations and extensions declare dependencies; competing registrations fail. Query and navigation can be consumed without a component. See `scripts/test-pack.ts`, `packages/core/src/extensions.ts`, `search-behavior.spec.ts`, `navigation-host.spec.ts`. The named primitives here are candidates. |
| 70–74 | Inspect, plan, review, apply and publish are distinct. A stale revision or a read-only caller cannot write. Exact writes and replay/recovery are exercised in `workflow.test.ts`, `apply-safety.test.ts`, `mcp.test.ts`. |
| 75–77 | Generated API facts trace to source ranges and examples; provenance changes can be distinguished from fact changes. `semantic.test.ts`, `fact-evidence.test.ts`. |
| 78–81 | Source, entity, relation and document revisions feed impact. Incoming target removal, unrelated templates, corruption fallback and byte-equal clean rebuilds have explicit assertions in `semantic-incremental.test.ts`; untracked inputs cause conservative invalidation. |
| 82–85 | A provider may return independent facts or direct documents. Local files and approved captures carry source receipts. `providers.test.ts`, `cms-sources.test.ts`, `source-access.test.ts`. |
| 86 | OpenAPI, AsyncAPI and GraphQL fixtures extract schema facts and report unsupported source constructs. `openapi.test.ts`, `schema-sources.test.ts`. |
| 87 | Component and property entities from real TypeScript exports retain line ranges. `semantic.test.ts`, `source-composition.test.ts`. |
| 88 | Multi-file example discovery, explicit variants and Storybook records are exercised by `example-discovery.test.ts`, `registered-examples.spec.ts`, `storybook-catalog.test.ts`. |
| 89 | GitHub release list captures publish stable release IDs and provenance, omit drafts and support pinning. `github-releases.test.ts` exercises ordinary Site build and Reader queries. Authored changelogs use the Markdown/MDX projection. |
| 90–91 | Assets and source receipts remain attached to the publication. `notion-source.test.ts`, `providers.test.ts`, `source-cache.test.ts` check attachment bytes, authorization, source metadata and freshness. |
| 92–95 | Built-in and custom projection catalog, version pin, loss reporting, filtered querying, semantic shards and scoped publication are exercised in `hybrid-projections.test.ts`, `projection.test.ts`, `artifacts.test.ts`, `private-knowledge.test.ts`. |
| 96–98 | Bare Markdown/MDX builds; only queryable or traceable facts receive semantic entities. `progressive-start.test.ts`, `semantic.test.ts`. |
| 99–107 | Collections supply membership; templates define sections and overrides; renderers apply layout; projections deliver outputs. See the patch/placement rows below and `source-views.test.ts`. |
| 108–112 | Skills, operation schemas, expected revisions, audits, read-only MCP and CI impact all consume SDK contracts. `mcp.test.ts`, `workflow.test.ts`, `publication-targets.test.ts`, `tests/site-audit.test.ts`. |
| 113–125 | These are design principles and comparison examples: composable capabilities, progressive authoring, separate runtimes, verifiable agent actions. The default start, installed API, React reader and isolated framework examples exercise the corresponding observable claims. |
| 126–131 | Change graph, contracts and retrieval evaluation. `impact.test.ts`, `contracts.test.ts` and `docs eval` exercise stale input, source coverage, retrieval and citation checks. |
| 132–134 | Migration plans report routes, anchors, transformation losses and unsupported source constructs. GitBook now has an independent Git Sync path, checked in `gitbook-migration.test.ts`. See [GitBook coverage](../gitbook-migration.md). Fumadocs-specific work was excluded by the user. |
| 135–146 | CLI, semantic Reader, Site and embedded hosts consume the same publication. Extension and operation registries keep contracts distinct; Studio is a future product. `react-example.test.ts`, `embedded-solid.spec.ts`, `mcp.test.ts`. |
| 147–161 | M1–M7 describe sequencing of the foundations above. M7's current React acceptance is the independent published-artifact consumer per the later product architecture; framework-specific previews are tested separately. |
| 162–175 | The [ten-step component handbook](component-handbook.md) exercises discovery through retrieval in a single real-library publication. It traces the exact changed prop and compares full and incremental inventories. The additional unit cases below isolate failure modes. |
| 164–167 | Discover real component exports, construct entities/relations and generate component templates. `semantic.test.ts` traces the repository Disclosure component, props and example to actual source. |
| 168–169 | Produce coherent editions, query props for a context and trace to a source range. `workflow.test.ts` validates published HTML, Markdown and manifest together; `semantic.test.ts` queries editions and shards. |
| 170–174 | Trace the source of a prop and example, impact a source change, update dependent material, check contracts and evaluate retrieval. `impact.test.ts`, `semantic-incremental.test.ts`, `upgrade-dependency.test.ts` and the repository's retrieval evaluation exercise these steps. |
| 175 | The repository example derives the Disclosure reference from exported TypeScript, registered example modules and authored guides. The workflow tests apply a shared template edit through the public CLI. Both flows use the normal compiler and publication pipeline. |
| 176–188 | Reproducibility and performance evidence are recorded below. Long-term external adoption is an outcome requiring real adopters and observation over time. |

## Templates

| Source lines | Requirement and observable evidence |
| --- | --- |
| 1–24 | Shared sections, local patches and whole-document replacement are independent of layout. `core.test.ts` builds three sections and two editions. The older single-template-inheritance restriction is superseded by the template composition revision indexed in document 00. |
| 25–67 | A component preset produces shared reference pages from source. Changing shared order affects actual consumers, including multiple editions. `workflow.test.ts` inspects, plans and applies the change and compares all delivered targets. |
| 68–110 | Generic collections can supply entries or a source; templates accept typed and validated input. `experience.test.ts` and `source-views.test.ts` cover direct, template-based and locally replaced content. |
| 111–124 | Document sections/identity and Site layout have distinct ownership. `theme.spec.ts` swaps page regions; `react-example.test.ts` reads published output independently. |
| 125–129 | Section IDs survive reordering and label overrides. Nested headings that collide with the surrounding structure are diagnosed. `core.test.ts` and `workflow.test.ts` check IDs/order and heading conflicts. |
| 130–144 | Missing/undefined fields inherit; before/after replace a position; null clears insertion or restores default body/title; replace:false suppresses the generated body; omit:false restores a section; required sections must survive with content. See `tests/core.test.ts`, tests “preserves the old append rule” and “rejects missing projection”. |
| 145 | Inspector now reports the omission reason, authoritative source and restoration patch. The workflow test “inspect locates the patch” actually applies the suggested value and observes the section again. |
| 146–159 | Resolve entry order, then append missing IDs in declaration order. An empty array restores declaration order; duplicates, unknown IDs and invalid shapes are rejected. `core.test.ts`, `workflow.test.ts`. |
| 160–193 | Whole-page replacement retains identity; skips the default data/body and example; conflicts with section and order patches. Only its own content participates in projection. `core.test.ts`, `experience.test.ts`. |
| 194–200 | Descriptor exposes source, revision, sections, optional machine data schema, configuration schema and permitted operations. A registered inspect-only binding returns an empty operation list; a move plan is denied before source changes. `workflow.test.ts`. |
| 201–225 | The resolved document and portable manifest preserve ordering/identity, with full text in separate artifacts. `artifacts.test.ts` checks exactly which files are read. |
| 226–233 | Markdown, structured API, examples, tabs and registered components have distinct HTML and text projections. Missing required text projection fails; arbitrary MDX requires registration. `core.test.ts`, `default-mdx.test.ts`, `registered-examples.spec.ts`. |
| 234–239 | Content source and assembly position are preserved. A change to source/config/version invalidates a plan. Shared-file consumers, including unchanged pages with custom ordering, appear in impact. `workflow.test.ts`, `apply-safety.test.ts`. |
| 240–259 | Shared binding ID and registered section names drive inspect/plan/apply. Moved IDs omitted from partial order are resolved before writing. `core.test.ts`, `workflow.test.ts`. |
| 260–292 | Inspection and ready-plan output now identify the actual configured targets, including the manifest and custom deliveries. Optional `artifactDiff` compares original and candidate delivery bytes; `docs plan-artifacts` pages changed paths, sizes and hashes under the saved plan. The portable custom-delivery CLI test verifies added, modified and removed outputs, confirms the absence of a web target, and checks the applied publication. A second CLI fixture imports the editable public JSON from the config and Web renderer, resolves a nested installed dependency, and compares every planned path, byte count and digest with the independently built before/apply/after inventories (including manifest, HTML and public JSON). Ready/invalid/incomplete are distinguishable. Preview pages the full consumer list and records the reason for unchanged editions; cursor is bound to reviewed inputs. `workflow.test.ts`. Example counts in the RFC are illustrative. |
| 293–299 | Exact candidate bytes, checked snapshot, cooperative lock, atomic single JSON replacement and safe replay. `apply-safety.test.ts`, `workflow.test.ts`. Publication remains a separate step. |
| 300–316 | Unknown template/section, duplicate ID, invalid patch, empty required section, heading collision, source-only, operation denial, missing projection, incomplete/stale plan, conflicting/failed write all have structured error codes. `core.test.ts`, `workflow.test.ts`, `apply-safety.test.ts`; location covers the relevant source/field. |
| 317–328 | Edition picker, search, example tabs/controls, document tree and inspection have SDK domain contracts and Solid interaction tests. `site.spec.ts`, `registered-examples.spec.ts`, `navigation-host.spec.ts`; write-capable inspector stays in the development host. |
| 329–343 | Single-file changes, shared order, example source and theme-only changes use revisioned inputs. Untracked inputs fall back conservatively. `page-assembly-cache.test.ts`, `web-cache.test.ts`, `projection-cache.test.ts`, `semantic-incremental.test.ts`. A shared reorder measures unrelated-template reuse and zero example compilations in the same build. |
| 344–347 | Complete component example, local patches, custom order, whole-page replacement, editions and independent consumer. `workflow.test.ts` and `scripts/test-pack.ts`. |
| 351 | Additional entries reuse the same section declarations and render new data. `core.test.ts`, `workflow.test.ts`. |
| 352 | A shared move changes the order of every participating edition. The CLI workflow verifies published results after apply. |
| 353 | Explicit entry ordering survives the shared move. The impact preview identifies custom ordering in `workflow.test.ts`. |
| 354 | A false replacement suppresses the default body and retains the appended fragment. `core.test.ts` checks both strings. |
| 355 | Omission removes the section from the document. The inspector reports its patch location and restoration instruction in `workflow.test.ts`. |
| 356 | Clearing the inherited prefix retains the default body in `core.test.ts`. |
| 357 | Clearing an inherited replacement restores the original body in `core.test.ts`. |
| 358 | Whole-page replacement keeps the same ID and edition, and skips all template bodies. `core.test.ts`. |
| 359 | Missing IDs in a partial order are appended in declaration order. `core.test.ts` asserts the complete resulting order. |
| 360 | Unknown and repeated IDs produce distinct diagnostics. Invalid plans leave the source bytes intact. `core.test.ts`, `apply-safety.test.ts`. |
| 361 | Stable section IDs drive fragment links across translated titles and reordering. `workflow.test.ts`, `read-heading.test.ts`. |
| 362 | Missing text projections fail validation. `core.test.ts` exercises an unknown MDX component. |
| 363 | Patch edits and changes to collection membership invalidate the saved snapshot. `workflow.test.ts` exercises both. |
| 364 | A repeated apply reports the candidate already current and preserves bytes. `workflow.test.ts`. |
| 365 | A fresh consumer installs the Reader and reads sections without a browser, Solid, UI SDK or stylesheet. `scripts/test-pack.ts`. |
| 366 | A shared move republishes HTML, Markdown and manifest with the same order. `workflow.test.ts`. |
| 367 | Static HTML retains the primary body and navigable links with JavaScript disabled. `site.spec.ts`. |
| 368 | A shared reorder reuses the other template and compiled example module. `semantic-incremental.test.ts` compares the cold and incremental publications. |
| 369 | Focus and keyboard behavior run in Chromium. Dependency boundaries and cache counters use the independent install and incremental runs above. |
| 370–382 | M0–M4 roadmap. Current minimum alternate host is the React consumer specified in Space 15 L35/L94; old-template compatibility belongs to [Lenso migration](lenso.md). Both CLI entry points use the same host. |
| 383–390 | Standard Schema and source snapshots, isolated examples, legacy migration limitations, alternate host and packed exports are checked as separate capabilities. The note explicitly calls these choices subsequent validation rather than M1 prerequisites. |

## Reproducible measurements for runtime L176–179 and template L329–343

On an arm64 Apple M2 Pro with Node 26.10.0 and Bun 1.4.4, `bun run bench 1000` compiled 1,000 synthetic pages in 88.66 ms and reordered their shared template with warm fragment caches in 9.90 ms. Building the semantic index took 71.88 ms. Resolving 1,000 entities and querying their outgoing containment edges took 1.67 ms in aggregate. The in-memory reader completed 1,000 exact section reads in 0.52 ms. These are single-run measurements of the named operations.

`bun run bench:site 100 --verify-clean` added 100 deterministic guides to the 103-page sample site. This run captured inputs in 11.8 ms, loaded the project in 492.9 ms, compiled documents in 320.6 ms, and rendered, indexed and wrote outputs in 454.7 ms. An edit compiled one Markdown projection and re-encoded one semantic shard while reusing 284. The runner compared the complete incremental and clean inventories byte for byte. After fixing detection of MDX syntax inside tutorial code samples, all 120 eligible page assemblies were reused on the warm build. The single edit reassembled one page and reused the other 119. The development-server regression also checks this behavior. `tests/semantic-incremental.test.ts` measures example compilation and affected template counts across a shared reorder.

For cold pinned reads, use `node scripts/bench-pinned-snapshot.mjs dist/site <inventory-sha256>` after building the repository. With inventory `d29b63cc6eda57fa3fb087c2b6e0483e20fe2a3345ba7e18fd5a0c3de6366c8b`, seven fresh processes each read only the inventory and manifest (412,736 bytes; 103 documents). Median snapshot-open time was 8.43 ms, median heap-used delta 2,162,560 bytes and median RSS delta 3,407,872 bytes. The interval excludes Node startup and module import. Heap and RSS deltas describe the process over the measured interval. They do not estimate retained heap after collection. [Search startup](../search-lazy-benchmark.md), [client JS and disposal](../hybrid-rendering-benchmark.md), [per-target projection](../projection-target-benchmark.md) and [provider reuse](../source-cache-benchmark.md) retain their own corpus and measurement definitions.
