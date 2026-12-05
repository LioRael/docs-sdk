# Semantic conventions and declarative authoring

The first DX 2.0 implementation follows baseline `e51f11d5`. The official site uses colocated definitions and keeps the existing semantic IDs and configured routes. The changes are on `feat/dx-2-semantic-conventions`.

## Ownership

| Area                 | Baseline                                                                                   | Implementation                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component catalog    | A Source repeated Markdown discovery, routing and access propagation                       | A colocated View queries compiled documents through Reader's collection evaluator                                                                                                        |
| Scoped data          | Quickstart selected a locale-specific TypeScript entry                                     | The single template reads the most specific matching captured data file and validates it with its schema                                                                                 |
| Generated references | TypeScript and CLI imported locale dictionaries and Backup carried two OpenAPI schemas     | Reference producers read dimension data during source capture. TypeScript descriptions use symbol and member IDs, CLI summaries use operation IDs, and OpenAPI has one structural schema |
| Examples             | Official multi-export modules registered framework variants through local procedural setup | Shared module, alias and setup declarations use the same example contracts. A simple Site can discover examples by suffix without a registration file                                    |
| Preferences          | Framework and package manager settings declared duplicate Context keys                     | Dimensions supply published finite values. A Context declaration can grant access to a dimension while still owning project and goal state                                               |
| Project layout       | Navigation, views, metadata, templates and extensions were grouped by SDK resource type    | Catalog, Quickstart and reference resources are colocated with their subjects. Global navigation and outline declarations sit at the content root                                        |

## Public authoring

- `defineView({ from: query.documents({ scope, recursive }), title, route, where, sortBy, groupBy })` places a list of compiled documents. A `defineCollection({ from: query.documents(...) })` can share its selection and ordering across views. A view can customize labels while URLs come from the document graph. Query views can depend on earlier views in the graph. A scope that closes a cycle fails compilation.
- In a project with access rules, document queries use the anonymous projection from the publication access plan. Query scoring, filtering, grouping, label callbacks and dependencies see only visible rows. Existing protected publications still use the project's authorization policies.
- `name.template.ts` can use `name.data.json` and qualified variations such as `@locale=fr/@platform=web/name.data.json`. The existing resolver selects a single JSON object. Page frontmatter can supply top-level fields. A schema can validate the resulting object, including unknown fields. The selected file contributes its captured revision to the document's provenance.
- `sdkReference({ messages })`, `cliReference({ messages })` and `apiReferencePreset(spec, { messages })` capture dimension-qualified text at build time. TypeScript member keys extend the symbol ID with `::kind:path`. CLI utility commands use `cli.<command>` IDs. OpenAPI fields use the operation ID, response status, or schema and field name.
- `content/examples/<id>.<framework>.tsx` can publish a default-export variant. `examples({ root, defaults, frameworkAliases })` supplies settings for an explicit scope. `defineExampleSet` assigns named exports across shared modules and allows each example to declare its own controls and props schema.
- `defineDimension` preserves literal types for a shared project declaration. `defineContext({ keys, dimensions, grants })` lets a project grant a component access to a published dimension.

The inline `localizations` options on TypeScript module reference and CLI reference have been replaced by capture-tracked data. The official catalog Source, duplicate Chinese Quickstart template, translation imports, localized OpenAPI structural copy and package-manager Context module were removed.

## Baseline and acceptance

Baseline official Site build on Node 22.23.5 and Bun 1.4.4 produced 572 documents from 11 first-level content directories. The implementation has four first-level content directories. Baseline Reader package output occupies 1,264 KiB on disk. The candidate Reader package output measured the same on the same host. These are filesystem block totals for the complete package output.

The first baseline cold build took 50.27 seconds. The subsequent cached build reported a Web cache hit and 2,833 reused semantic entities. Its 1,083.23-second wall time was recorded under substantial concurrent host load. Those samples establish build output and cache behavior. A clean timing comparison requires paired runs under equivalent load.

The baseline main run and the first PR run use the same Linux CI workflow and the same input site. These are individual phase samples from the workflow's cold production builds.

| Measured output                       |      Baseline | First PR build |
| ------------------------------------- | ------------: | -------------: |
| Official documents                    |           572 |            572 |
| Compiled example bundles              |            12 |             12 |
| Load project                          |       12.99 s |        12.33 s |
| Compile documents                     |       17.43 s |        16.20 s |
| Publish and render                    |       18.37 s |        18.38 s |
| Installed minimal Site publication    | 848,328 bytes |  848,328 bytes |
| Minimal Site gzip JavaScript assets   | 210,379 bytes |  210,379 bytes |
| Minimal Site cold JavaScript transfer |  20,455 bytes |   20,455 bytes |

The installed minimal Site reports the same output size in SSG and SSR and has no React, Vue, or Svelte runtime packages. See the [baseline run](https://github.com/LioRael/docs-sdk/actions/runs/47455065962) and the [first PR run](https://github.com/LioRael/docs-sdk/actions/runs/47459505552).

The first PR run passed npm, pnpm and Bun installed-host checks and two Chromium shards. The third shard reported 120 passes and a 60-second timeout in the archive theme test that builds a static Site and an embedded Solid host. Subsequent validation uses the updated head. Local focused validation passed eight source-view and semantic-convention tests after enabling convention examples through the zero-config path.

The regression suite covers anonymous catalog projection, canonical links, add/move/delete behavior, equivalence with a warm page cache, dimension specificity, fallback, conflicting selectors, template schema validation and captured provenance. The production build and its browser, package and retrieval checks provide separate acceptance evidence.

## Candidate `0e802ae1`

The official Site publication retained all 572 document routes, their semantic document identities, and every existing HTML ID examined against the baseline. Both catalog articles retained the complete link set. Fourteen Markdown artifacts matched byte for byte across English and Simplified Chinese for the four Quickstarts, component catalog, CLI command catalog and Backup operation. Official assets remained at 153 JavaScript files and 1,872,394 raw bytes in both builds. Both retrieval evaluations recorded recall@3 of 1.0, MRR of 0.8933, and 25 correct citations out of 25.

| Official authoring input                                              | Baseline | Candidate |
| --------------------------------------------------------------------- | -------: | --------: |
| First-level content folders                                           |       11 |         4 |
| Catalog declaration and document-source logic, total TypeScript lines |       76 |        16 |
| Quickstart templates, total TypeScript lines                          |      361 |       160 |
| TypeScript, CLI and Backup activation modules, total TypeScript lines |      170 |        25 |
| Framework example registration file, total TypeScript lines           |      282 |       321 |

Line counts include declarations and embedded text. In the candidate, localized prose lives in data files. The example line count grew with the explicit module groups and their scopes. Ordinary convention examples have no registration file.

A CLI reference fixture built the third edition (`fr`) and tenth edition (`ko`) with captured translation data in both checkouts. Each addition touched three files on the baseline (configuration, activation TypeScript and translation JSON) and two on the candidate (configuration and translation JSON). Each generated catalog included the selected translated title and utility command. This measures the CLI translation workflow. The broader full-site language migration has its own acceptance scope.

In a later same-host warm pair, the official build took 33.23 seconds at baseline and 34.30 seconds at the candidate. Both used the Web cache and reused their entire semantic entity index. The candidate's earlier warm run took 30.45 seconds. Single samples support the cache behavior and size comparison. More paired runs are needed to distinguish timing drift from run-to-run variation.

Local format, lint and workspace type checks passed. Eight source-view and convention regression tests, four official-example and packaged-guide tests, five official browser scenarios and all three existing dev update browser scenarios passed. The archive theme test timed out in the first CI run and passed when rerun locally. The [candidate Verify run](https://github.com/LioRael/docs-sdk/actions/runs/47460609313) passed 13 of 14 jobs, including the three Chromium shards, official documentation and retrieval, packaging, and npm/pnpm/Bun installed hosts. The remaining Node shard failed only on the reviewed declaration snapshot. The follow-up records the intentional signature changes and verifies the snapshot test.

The official request-time Site also built all 572 documents. Its running server returned HTTP 200 for the Quickstart, the Chinese catalog and the React component example with a server-rendered first frame. In a Chromium dev fixture, editing a captured template data file updated the visible text in 849 ms and retained the original page. This is one measured data-edit run.

## Remaining acceptance

The current data convention covers template inputs and generated reference messages. The remaining DX 2.0 scope includes field-level overlay revision review, the full resource and example overlay contract, and authoring-cost measurements across every resource type for the third and tenth supported locale. The official project-specific reference-index generator and framework preview integration still need an independent audit against the final extension boundary. Further verification includes repeated cold, warm and data-edit samples under controlled load.
