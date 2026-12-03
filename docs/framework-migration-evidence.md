# Framework migration acceptance

The public `docs migrate <framework> [source] --preview` command plans from captured source text. Apply with `--write --expected-plan <revision>`. The generated `redirects.ts` exports `migratedRedirects` and, for the five adapters below, `migratedNavigation`. Configure `redirects: migratedRedirects` and `site.navigation.views.sidebar: migratedNavigation` to activate those placements.

These trials cover 18 tagged upstream pages. Thirteen pages compiled through the Site. The other five remain in the migration report with source diagnostics. The counts apply to the selected fixtures only.

| Tagged project sample                                                                                                                                                      | Ready / supplied pages | Published checks and remaining work                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Mintlify, MCP 2025-11-25](https://github.com/modelcontextprotocol/modelcontextprotocol/tree/38c84e9f93ad191d9eb26d92b945d17bd0efcaf3/docs/community)                      | 5 / 5                  | All five Markdown/MDX pages in the tagged Community directory compile. The Antitrust Policy retains its title, description, Participation anchor, original URL redirect and Governance group from docs.json. Community links resolve across pages, including the current-core-maintainers fragment, and the four governance pages retain their configured order.                                          |
| [Docusaurus v3.9.2](https://github.com/facebook/docusaurus/tree/abfbe5621b08407bc3dcbe6111ff118d4c22f7a1/packages/create-docusaurus/templates/shared/docs/tutorial-basics) | 2 / 3                  | Page creation and deployment retain their original docs URLs and category label. The Markdown features sample contains executable MDX.                                                                                                                                                                                                                                                                    |
| [Astro Starlight 0.36.2](https://github.com/withastro/starlight/tree/27e8b6caa1756e23da10bc88867976c73e09bf50/examples/basics)                                             | 2 / 3                  | The guide and reference retain descriptions, Further reading anchors, sidebar groups and original URL redirects. The splash home needs its hero and component projection.                                                                                                                                                                                                                                 |
| [VitePress v1.6.4](https://github.com/vuejs/vitepress/tree/1fc537b78cda287fa23c1129a815ad9455fd8106/template)                                                              | 1 / 3                  | The default starter was materialized using the published 1.6.4 scaffold and built with VitePress. Its original output has `markdown-examples.html#syntax-highlighting`. The migrated page retains this heading and the legacy URL redirects to it. Labeled quotations preserve container prose and report styling and collapse loss. Home layout and the runtime API demonstration need host projections. |
| [Nextra 4.6.1](https://github.com/shuding/nextra/tree/9c33703b305bf9a8ed5daa40d0ad826dbb921684/examples/custom-theme)                                                      | 3 / 4                  | Three App Router MDX pages retain their clean URLs through redirects, with Documentation placement and the external Nextra link from the literal global metadata. The root homepage requires a host placement. The three migrated pages contain titles without subsection anchors.                                                                                                                        |

`tests/framework-migration.test.ts` verifies SHA-256 for every captured upstream file, applies pinned plans, runs full Site builds, opens generated HTML and checks all ready routes, titles and descriptions. The fixture manifest records original repo paths, tags, commit hashes and the VitePress scaffold settings. Each sample includes its upstream license. Run `node --import tsx --test tests/framework-migration.test.ts` after building the workspace packages.

The migration reads literal navigation from Mintlify JSON, Starlight and VitePress sidebar declarations, Nextra metadata, and Docusaurus category metadata and page positions. Computed navigation, executable components, custom layouts, missing linked pages and unsupported containers require review. Explicit upstream base paths can be supplied with `--source-base`. Locale mapping currently uses the Fumadocs-specific parser.

## Complete selected documentation directories

The separate corpus run inspected 713 routes from the same five pinned repositories. It applied the pinned native plans and built 48 pages in five output directories. All 48 have matching manifest routes, titles, descriptions and generated old-URL redirects. **None of the five complete sites migrated.** The starter and Community results above use different input selections and should be reported separately.

| Corpus                      | Ready / supplied | Direct errors | Blocked by another page |
| --------------------------- | ---------------: | ------------: | ----------------------: |
| MCP Mintlify docs           |         16 / 143 |           124 |                       3 |
| Docusaurus website/docs     |           9 / 90 |            56 |                      25 |
| Starlight multilingual docs |         14 / 391 |           250 |                     127 |
| VitePress English docs      |           4 / 36 |            10 |                      22 |
| Nextra docs/app             |           5 / 53 |            48 |                       0 |

The corpus exposed Docusaurus explicit heading IDs and private partials, VitePress shared clean-URL configuration, and literal Mintlify and Starlight components that can retain authored content. The adapters now normalize those cases. The remaining 488 directly blocked pages contain unsupported components, runtime integrations, layout or asset dependencies, unresolved links, or other source-specific findings. Another 177 pages depend on blocked pages. Each of the 713 inputs has a source-level result in the [migration receipts](framework-migration-receipts.md).

To reproduce each corpus, check out the repository and tag recorded in the fixture manifest and use a clean checkout with the selected directory and its configuration present. Run the following from this repository after installing its frozen dependencies. Repeat the middle command for the five framework names using their respective checkouts.

```sh
bun run check
mkdir -p /tmp/docs-sdk-framework-receipts
node scripts/competitive/framework-migration.mjs mintlify /path/to/modelcontextprotocol /tmp/docs-sdk-framework-receipts/mintlify-receipt.json
node scripts/competitive/framework-migration-report.mjs /tmp/docs-sdk-framework-receipts
```

The broad run checks generated publication artifacts. Cross-framework source-host URL equivalence, every source anchor, locale fallback, interactive behavior and custom layout fidelity still require project-specific comparison. The tagged fixtures above separately exercise representative navigation and browser fragment behavior.
