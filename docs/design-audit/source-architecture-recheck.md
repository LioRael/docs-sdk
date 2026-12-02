# Source, Context and architecture recheck

The nine Space exports fetched on December 3, 2026 contain the same 1,959 lines as the copies used for the [Source and Context matrix](source-context.md) and the [architecture clause index](architecture-clauses.md). Comparison used decoded lines, ignoring the final newline. All test-file references in those matrices and the [architecture summary](architecture.md) resolved in baseline `7436c628`. The tables retain the individual clauses, superseding decisions, historical receipts and external acceptance conditions. The following checks exercised selected linked paths again against that baseline with the fixes in this change.

| Source and lines | Behavior rechecked |
| --- | --- |
| 02, 51–121, 151–237, 255–335 | Scoped reads and writes, portable computation arguments, discovery, planning and resource resolution. The argument validation regression now rejects accessor-backed arrays **before invoking the accessor**. Non-index own properties are also rejected, since those properties disappear when publishing a JSON array. |
| 03, 13–35, 60–98, 121–150 | A captured page contained a list with a quote, and the quote contained a paragraph. Capture previously attached the paragraph at the document root. The test reads the corrected native structure and the quote marker in independently published Markdown. An authorized audio attachment inside the quote remains an offline link at its original position. A denied video keeps only its caption there. The tests inspect the enclosing HTML quote, Markdown order, pinned audio bytes and both projection targets’ losses located at each Notion block. The Chromium Button guide exercises its six reader actions. |
| 06, 50–154, 196–226, 262–269 | Source-backed documents and Views, merged records, input receipts, reuse across captures, cancellation and independent reads. |
| 13, 8–32, 64–68 | Installed documentation dependencies and integration recipes, LSP context, overlay conflicts and a host-owned Solid route. |
| 14, 7–73 | Parameterized and shared content, block editing, independent projections, contextual collection paging and grouping. |
| 15, 6–35, 38–61, 97–106 | The embedded Solid app reads a pinned publication under its own router and layout. The independent React consumer reads exported documents. |
| 16, 40–106, 119–150 | Semantic identity and evidence, contextual editions and host-owned navigation. The existing clause index maps the individual extension points to their external fixtures. |
| 17, 33–57, 101–145 | Shared collection queries, a standalone embedded app, packaged author guidance and the host's keyboard navigation. |
| 18, 5–19, 35–39 | Contextual semantic joins, contracts, source attribution, independent projections, source-preserving block changes and an embedding consumer. |

## Reproduction

The frozen installation, TypeScript check and repository site build passed. The selected 23 Node test files passed 157 tests. The three Chromium specs passed six tests with one worker. The two changed Node suites also passed after the final nested-container change. The commands below use shell brace expansion.

```sh
bun install --frozen-lockfile
bun run check
bun run build
node --import tsx --test --test-concurrency=3 tests/{notion-source,value-reference,source-cache,source-views,source-composition,resources,derivation,collection-view,documentation-dependency,semantic,overlay,content,block-edit,source-references,contracts,react-example,packaged-docs,projection-cache,lsp,scoped-context,integration-recipe,edition-model,example-discovery}.test.ts
bunx playwright test tests/{notion-button,embedded-solid,navigation-host}.spec.ts --workers=1
```

The historical performance and competitive comparisons retain the versions and workloads recorded in their receipts. The Notion checks use a recorded API shape, and the browser run uses desktop Chromium.
