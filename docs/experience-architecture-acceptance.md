# Experience Architecture acceptance

This record maps the December 2 [Experience Architecture RFC](https://chatgpt.com/space/page_cf53bf7017b88191958a992c5da01ebd) to the files that exercise it. Results are local to this branch. Package installation uses tarballs built from the checkout.

| Reader or author task | Executable evidence | Observed scope |
| --- | --- | --- |
| Start with Markdown and deploy a site | `tests/starter.test.ts`, `scripts/test-pack.ts`, `tests/vercel-publication.test.ts`, `tests/worker-publication.test.ts` | Startup, package installation and static publication adapters. These checks do not deploy to a live account. |
| Generate pages from real sources | `tests/experience.test.ts`, `tests/database-source.test.ts`, `tests/openapi.test.ts` | Public TypeScript exports, OpenAPI, Markdown posts, custom inputs and a read-only SQLite export. |
| Edit a generated document | `scripts/competitive/component-lifecycle.mjs`, `tests/experience.test.ts` | Twelve states using upstream Fumadocs TOC component source, including authored takeover and removal, re-export, rename, schema changes and software versions. Successful incremental and clean builds must have identical inventories. |
| Reuse templates and compose content | `tests/experience.test.ts`, `tests/content-json.test.ts`, `tests/module-imports.test.ts` | Local and installed templates, inheritance, full replacement, typed document and fact references, native JSON, MDX, authorized package exports, edition resolution and stale pins. |
| Consume published documentation from another host | `tests/documentation-dependency.test.ts`, `tests/legacy-publication.test.ts`, `tests/private-knowledge.test.ts`, `tests/embedded-solid.spec.ts`, `tests/react-example.test.ts` | Standalone Reader, public export boundaries, legacy reads, independently hosted rendering and embedded help. |
| Follow a change through impact, context, edit and check | `scripts/competitive/component-lifecycle.mjs`, `tests/mcp.test.ts`, `tests/context.test.ts` | A source edit driven by the reported provenance. The default MCP and CLI checks agree on findings and revision. |
| Share reading preferences and query views | `tests/contextual-example.spec.ts`, `tests/collection-view.test.ts`, `tests/experience.test.ts` | Edition selection, persisted preferences, URL selection, grouped and paginated projections, source membership and composition. |
| Verify claims, example evidence and ownership | `tests/fact-evidence.test.ts`, `tests/example-runtime.test.ts`, `tests/experience.test.ts` | Typed claims, subject and environment pins, individual validator outcomes, stale evidence, authored sources and overlay conflicts. The example fixture consumes reports from a host-owned runtime. |
| Adopt independent packages and existing sites | `scripts/competitive/workspace-adoption.mjs`, `scripts/competitive/fumadocs-adoption.mjs`, `tests/experience.test.ts` | Independent module versions and mounts, third-party declaration extraction from picocolors, and Adopt / Enhance / Replace using upstream Fumadocs content. The migrated article retained its six heading anchors. |
| Edit through the optional Workbench | `tests/workbench.spec.ts`, `tests/editor.spec.ts`, `tests/edit-session.test.ts` | Source selection, preview, editing, revision conflicts, undo and scaffold. The original UI SDK reading theme is the selected baseline. The reviewer deferred further Workbench visual polish. |

## Measurements and limits

- On the batch installed-context rerun, Docs Site with Context/Check and native Fumadocs passed all four trials each. Site with Context/Check used 21.2% less total wall time and 21.9% fewer input plus output tokens. Nineteen of 20 trials passed across all five arms. The earlier run passed 20/20 with savings of 9.1% and 18.8%. The 50% experimental target remains open. [Methods and results](./competitive-maintenance.md)
- The 1,084-document fixture rebuilt one edited page in 2.65 seconds. The standalone Reader had zero transitive runtime dependencies and the measured browser entry was 2,287 gzip bytes. The runners are `scripts/bench-site.ts` and `scripts/bench-reader-install.mjs`.
- Of 465 page entries in the broader upstream Fumadocs migration, 48 built automatically. The other 417 required adaptation. The single article used for end-to-end adoption verifies the three paths for that article only.
