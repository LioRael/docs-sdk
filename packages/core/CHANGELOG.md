# @docs-sdk-dev/core

## 0.3.0

### Minor Changes

- 5a45639: Publish dated Changelog entries to HTML and Markdown with the same release order and body.
- 548eb61: Discover published entities with the sharded Reader, CLI and read-only MCP. Subject prefix filtering limits shard reads and cursors pin the publication and query.
- cbdfba7: Expose document and verified publication reads through @docs-sdk-dev/core/document-reader. Split browser clients load the Markdown parser when reading a heading excerpt. The existing reader entry continues to export these APIs.
- 8f5256f: Inspect, preview and apply revision-pinned Markdown block edits through the CLI and MCP. Preserve page frontmatter and original source bytes around the reviewed block.
- 8c7c97b: Read a published semantic subject through the sharded Reader or attach its verified facts, variants, sources and relations as a JSON resource in an MCP client.
- caee211: Preview native JSON document upgrades to version 2 with durable top-level block addresses, retaining the original bytes of unaffected fields. Both file versions decode to the same portable tree.
- 82b4ab6: Support native audio and video blocks with titled HTTP(S) sources in composed content, HTML players and Markdown link exports.
- e965b1e: Project literal PackageInstall dependencies into npm, pnpm, Yarn and Bun commands in MDX guides.
- 99e9c6b: Verify paged Markdown reads against a retained publication inventory while retaining only the requested page in memory.
- 2ae7ad2: Support native inline annotations with versioned JSON attributes, host-defined projection and loss reporting for unknown names.
- e053846: Export sitemapXml from @docs-sdk-dev/core/sitemap for hosts that publish canonical URLs and locale alternates. The CLI uses the same serializer for documentation sites.
- 1331489: Read exact Markdown and native JSON source blocks through the CLI and MCP before preparing an edit. Bound each response by UTF-8 bytes and pin continuations to their source revision and selector.
- 39891c6: Review and migrate native inline annotation attributes alongside custom blocks using upgradeContentJson and upgradeContentBlocks. The existing block schema map remains supported.
- 37281db: Publish literal MDX Audio and Video components with native players and Markdown links. Accept site-owned media paths in portable content, validate local media files during publication, and preserve the links under a site mount.
- 96c5e76: Allow a custom block projection to select its permitted content origins before schema migration or projection. Slot overrides retain the origin that supplied them through composition and detachment.
- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.
- a3d88d9: Opt into pinned edition links when tracing a fact through the reader, CLI or MCP.

### Patch Changes

- 8a4c159: Preserve authored accordion fragment IDs, check links to them, and reveal the linked answers when navigating a site. Match Fumadocs single-open behavior when the group omits its type.
- 8fc3021: Preserve authored Markdown heading positions when some headings have no rendered anchor. Readers can resolve named headings in the same section and stop at the next heading of equal or higher level. Existing manifests may omit the added position metadata.
- cd5cfcc: Record the published contract policy revision and run full changed-only checks when rule settings or exceptions change. Older baselines without a policy revision use the full check.
- 44ae069: Complete the Git source, rollback, migration and impact result schemas. File impact omits absent optional document metadata in serialized results.
- abe6130: Preserve located MDX projection losses on portable blocks through composition, structured JSON and detachment. Views report the reductions of the blocks they select.
- 0b6b73b: Keep the generated GFM footnote footer label out of the authored heading index. Published Markdown readers can select headings in sections with footnotes, and the HTML label keeps its accessibility reference.
- 1643cf6: Connect GFM footnote references and return links to the correct HTML targets. Qualify footnote labels in composed template fragments so the published HTML and Markdown preserve distinct notes even when the source fragments reuse a label.
- 89d1499: Expose the HTML and Markdown projection receipts and recorded losses for an exact document edition in a pinned publication.
- 06f69da: Group language alternates by document identity and exact non-locale dimensions, including custom host values that share the same display label.
- 2b9c2f0: Preserve absolute redirect targets when a publication reader uses a mount prefix.
- 118ddd6: Report public page and redirect paths, including their mount prefix, when comparing current and previous publications.
- a466831: Expose the SDK state each built-in operation may read through the CLI registry and MCP tool metadata. Custom operations may declare their own read scopes.
- bcd834b: Add an opt-in build cache for extracted search text and encoded semantic shards so independent CLI processes can reuse verified index data.
- 34ae7ec: Allow authorized publication exports to read their selected documents as a batch from one pinned release. The file store verifies the release manifest once per batch and bounds concurrent content reads.
- e432d18: Continue CLI and MCP search results with a cursor tied to the query, edition context, search index and published build. The existing ranking and result shape stay available to Core search consumers, with an optional result offset.
- b25af07: Project supported MDX components inside Markdown lists, quotations and footnotes. Report static reductions with their source lines in portable MDX reads and the published manifest.
- 55dd7e3: Add optional provider output and host-requirement declarations with runtime result checks and published receipts.
- 6171a23: Describe full publication comparisons and verification receipts in the operation registry and MCP tool schemas. Omit unavailable document titles and routes consistently in full and paginated semantic comparisons.
- 4b236fc: Publish and expose versioned delivery contracts for the HTML, Markdown, semantic and search projections.
- 3359961: Compare authored Markdown or structured drafts and review an edit session's pending change against its committed revision.
- a78d28a: Review a pinned external reference against an explicitly registered candidate publication. Compare the selected variant, facts, provenance and external reference pins while retaining the original consumer paths and unchecked roots.
- e9be9ea: Expose the scope breadcrumb path as a portable navigation primitive and reuse it in the Fumadocs theme.
- 94fa010: Keep a shared contract exception active in changed-only checks when another covered edition still violates the rule. Report stale exceptions only for changed targets.
- 70953b2: Allow templates to require an associated semantic entity type and loss-free web or Markdown projections. Expose the declaration through template inspection, and demonstrate the binding with the sample API collection.
- 37a85a4: Traverse published semantic shards breadth first without rewalking earlier steps. Concurrent traces now wait for shared dependency reads and preserve the facts and source evidence from those shards.
- 3e6c114: Expose an optional draft watch capability on the memory and file content stores with revision-coalesced, abortable observation.

## 0.2.0

### Minor Changes

- 5fff745: Inspect and edit Markdown blocks inside lists and quotations with reviewed source ranges and child paths. Preserve the surrounding source and reject edits that absorb or split adjacent blocks.
- 0b12cdf: Preserve headings, quotations, fenced code and tables as structured content inside Markdown list items. Native document and editor hosts can edit and project these blocks within the original procedure.

### Patch Changes

- 672633a: Record captured web dependencies and resolution candidates in the publication so impact reports can detect changes to theme and example inputs across builds.

## 0.1.0

### Minor Changes

- b9dc223: Record and verify the exact bytes of a static publication, including binary assets. Compare two verified publications with `docs verify --against`.
- ac981b1: Expose an atomic multi-document draft contract and its adapter conformance check. The in-memory implementation and private SQLite host commit all revisions together.
- c8113f4: Address authored top-level blocks by stable document-local ID in revision-checked edit sessions.
- 9eebce2: Allow a native custom block to supply a plain-text alternative for hosts without its projection. Resolved and detached projections retain source-attributed warnings.
- 7be89c8: Use locale-aware CJK word segmentation for Agent retrieval and static Site search, preserving original result labels.
- 3ea9382: Group collection records by one or more labels. Use groupCollectionItems to build multiple archives from one selection. Collection diffs detect additions and removals of group memberships.
- c46cee0: Query typed record editions with filtering, stable ordering, grouping and pagination. Compare page membership and revisions across snapshots.
- 652ccfb: Compose context-aware content views from Markdown, structured fragments and independent semantic facts. Track view dependencies, fact and evidence revisions, verify semantic shard reads and report relation changes. Persisting a template plan now requires write permission.
- 6b6e74b: Read and project structured nested lists, tasks and ordered steps while preserving source ranges and opaque fallback.
- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.
- d3eabc5: Let document views override named slots on their root content. Each placement tracks the dependencies of its selected blocks.
- 4676033: Edit Markdown source and native content trees with revision-aware commits, immutable in-memory previews, selected publications and rollback.
- ea6bdbb: Resolve compatible document editions and explain strict matches, navigation preferences and explicit fallback attempts.
- 73d0270: Resolve cross-project entity references against explicitly selected, verified publications with independent project namespaces.
- b338471: Persist draft revisions, selected publications and rollback history in a dedicated Node filesystem store. Memory and file consumers can share a PublicationStore contract.
- 27aef02: Compose fragment instances with named slot overrides and capture locally owned content with a source receipt.
- 58a859b: Discover and publish upstream Git documentation from an offline cache under project-owned scopes and editions.
- ca9ed9a: Pin and restore a local Git source, read verified cached content offline and retain upstream ownership in semantic provenance.
- d717d55: Resolve canonical document routes and published redirects through the portable reader.
- 24e0789: Discover and edit literal semantic MDX properties in revision-checked sessions and preview both Markdown and HTML without writing source.
- 38d0cd6: Expose locked Git files as captured provider inputs with binary reads and upstream provenance. Include the upstream commit in provider receipts and cache keys.
- 6a9a005: Preview custom block schema upgrades throughout native JSON with source locations and unchanged surrounding text.
- 79c42d9: Stream every verified artifact of a pinned publication to a host-owned offline store, including the original inventory receipt.
- 66aafa0: Declare and enforce permission to execute project-owned modules separately from operation effects in the SDK, CLI and MCP server.
- f6c101e: Allow hosts to supply a synchronous or asynchronous provider cache. Existing Maps remain supported. A SQLite example reuses OpenAPI assets and semantic relations between independent Node processes.
- aaed196: Open a document reader by publication digest and verify individual content and binary asset reads on demand. Share inventory decoding with complete-directory verification.
- c07f223: Preserve supported Markdown blockquotes as portable nested content. Native JSON posts can quote paragraphs, headings, lists, tables, code and other quotes. A Markdown quotation containing unsupported nodes retains its original source.
- f35ca59: Represent GFM strikethrough as a portable inline mark across Markdown, structured content and HTML.
- e7240b9: Represent authored hard line breaks as inline content. Native JSON and Markdown can preserve line breaks at the end of a paragraph, in headings and in table cells using an attribute-free br element.
- da8cc0a: Collect independent provider assets, verify their published bytes against receipts and report asset changes in documentation impact.
- 64f633c: Run independent content providers against captured source inputs, expose their read sets and diagnostics, and pass their facts to collections.
- 44e797f: Let providers contribute relations between independently owned entities, including generated document editions, with their own provenance and integrity checks.
- 4643467: Render semantic accordions as native HTML disclosures with keyboard interaction and single-open groups, while retaining all answers in Markdown.
- 4a6fe63: Parse and project portable GFM tables with typed cells, alignment, inline marks and source ranges.
- e60ae37: Bound semantic provenance traversal by distinct entities in the reader, CLI and MCP operation.
- aaff75a: Report transitive document consumers of changed facts and relations from both versions of the semantic graph.

### Patch Changes

- dfe0535: Preserve distinct adjacent structured lists when projecting a whole document or composing multiple fragments. Opaque Markdown blocks retain their source.
- 5d81dc2: Expose a release-pinned publication view with host-selected document access, scoped exports and content cache revisions.
- 2ef8f36: Capture declared project environment inputs for configuration factories, snapshot checks, impact analysis and generator cache invalidation.
- 78e3181: Preserve editable multiline code blocks, expose content and publication store conformance checks through Core's testing entry point, and let projects enforce their own semantic graph contracts. Review shared Markdown fragment edits and their page impact through the CLI or MCP before committing a pinned candidate.
- 6bae494: Pin cross-edition relations to exact target variants, expose existing translation origins, and query the source and target editions independently.
- a231a18: Reuse bounded Markdown projections across dev rebuilds and report reused and compiled fragments in build events.
- 97c9672: Discover atomic draft and publication support on host adapters and run the applicable conformance checks against disposable stores.
- 0da35b3: Use source offsets to rewrite Markdown link destinations and Card hrefs during Fumadocs migration. Preserve inline code, titles and surrounding syntax.
- 71ae6c5: Read semantic MDX as portable content with exact top-level source offsets, optional host aliases and located static projection records.
- c23a62b: Audit an independent fact inventory against host-owned page references and revision pins through either semantic reader.
- 123e693: Reuse unchanged semantic shard bytes and digests across development builds. Incoming and outgoing edges, evidence order and removed subjects are reflected in every new pointer.
- 5706c96: Correct search term weights and BM25 scores for API documentation containing `constructor`. Rebuild previously generated search artifacts to update their stored weights.
- ca6cf6c: Keep the Markdown compiler out of native JSON consumers’ browser bundles.
- 0a130b8: Compare evaluated provider facts, assets and site settings even when all captured files are unchanged. New publications include a site configuration digest. Older baselines report the unverified settings and recommend a full rebuild.
- 9310c61: Keep query-only Markdown links relative to the rendered page and validate their section anchors.
- 7720706: Report the source line of an unsupported native content version, invalid block, repeated block ID or invalid parameter declaration when decoding JSON.
- ea359a7: Preserve links to existing public files during Fumadocs migration, including extensionless downloads. Pin referenced asset bytes in the reviewed plan and retain query strings and fragments when rewriting relative asset URLs.
- db58dd9: Retain original URL query and fragment bytes, including Markdown escapes and MDX attribute character references, when retargeting migrated page paths.
- fb7c12b: Read strict native document JSON with original source ranges through the content-json entry point. Replace an addressed block against its reviewed source without reformatting adjacent content.
- 18141fe: Upgrade registered custom block schemas throughout a content tree, including slot defaults and nested instance overrides.
- c03a26a: Inspect locally authored native blocks with exact ranges and address nested source values by a revision-pinned position through CLI and MCP.
- 5273bce: Preview and apply edits to a nested native JSON value within an addressed block, preserving the surrounding source and stable block ID.
- 7103a73: Preserve explicit null SDK inputs, count Unicode characters for minimum string length, and validate JSON property ownership. Report invalid MCP argument containers as protocol errors.
- 209ec84: Record the complete root lockfile selection in publication snapshots, rendering cache keys and template plan preconditions. Cross-build impact reports added, changed and removed lockfiles for Bun, npm, pnpm and Yarn.
- ab601e0: Find registered publication consumers of a pinned semantic variant, including dependency paths and unresolved branches.
- 5b432e9: Publish pinned external references on semantic variants and traverse local and cross-project dependencies with verified reads and an explicit bound.
- 0759d75: Represent direct Markdown links and images as portable inline content, retaining titles, alt text and nested formatting.
- d4d9626: Allow providers to read original project bytes from a captured revision and publish binary assets with source receipts.
- 1db7205: Declare a complete provider input set, enforce it through the source reader, and reuse deterministic output across development builds.
- 1223961: Check Markdown links against the actual published headings, routes, redirects and content files. Invalidate cached fragment projections when link resolution inputs change.
- 0aa706b: Read multiline setext and quoted headings by anchor using the same Markdown block grammar as the compiler.
- 94cc560: Recognize Markdown image reference definitions as assets during migration, including definitions shared with a download link.
- 07975c7: Preserve the source edition's dimensions when a provider narrows a relation. Diagnose contradictory relation constraints and disjoint target editions.
- 5a7e252: Reuse visible Markdown text for unchanged sections during development rebuilds. Read each record's route, title, context and provenance from the current build.
- 65c5458: Edit one reviewed Markdown block in its original source, checking exact bytes and preserving neighboring parser boundaries.
- 78e3181: Use the same Markdown code-indexing policy for Site and Agent search. Check local images and reference-style media at their published routes, and update development server subscriptions when the monorepo snapshot selection changes.
- e90b8f5: Project labelled MDX code groups into static Markdown and progressively enhanced Site tabs. The installed authoring guide includes npm and Bun examples.
- a32128f: Reference an entity from portable content without expanding it, retaining context, pins and provenance while choosing a destination per placement.
- 6313c63: Read published semantic relations in bounded, revision-pinned pages through CLI and MCP. Core exposes the loader’s index revision and supports numeric maximums in operation schemas.
- 935fd14: Avoid scanning all previous filenames when checking semantic shard path collisions on large indexes.
- af1e42e: Progressively enhance semantic MDX Tabs with keyboard navigation while preserving the complete static HTML and Markdown editions.
- 1c00b27: Publish a static site under the pathname in site.url. Navigation, search, example chunks, redirects, Markdown artifacts and canonical URLs follow the deployment prefix.
- a713974: Bind typed scalar parameters per fragment or view instance, validate required values and defaults, and preserve resolved values during detachment.
- 8fbac4a: Publish a digest of the private source map and verify it before impact analysis and rollback. Existing manifests keep their original snapshot revision checks.
- f57a2c1: Check image links under /assets/ against the files the Web adapter actually emitted before publishing a site.
- 97a8995: Validate and migrate custom block attributes with an explicitly versioned schema, preserving authored source until the host commits an upgrade.

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
