# Command catalog

| Command | Purpose |
| --- | --- |
| `docs start [--host <address>] [--port <port>]` | Serve a Site built with docs build --ssr, rendering pages on each request. |
| `docs preview [--port <port>]` | Serve an existing publication without loading project code or rebuilding. |
| `docs init [new-or-empty-directory] [--framework solid\|react\|next]` | Create a documentation project for the selected host. |
| `docs dev [--port <port>] [--workbench]` | Build, serve the site, rebuild on every save and update open pages in place; a failed build shows its error on the page. |
| `docs op <id> [input-json\|-] [--extensions] [--allow read\|read,write] [--no-project-code]` | Run any operation by its ID with JSON input and print the response envelope. Use - to read one JSON input from stdin. |
| `docs operations [--extensions]` | Print every operation's ID, version, effect and input and output schemas as JSON. |
| `docs guide [--advanced]` | Print the agent guide for the installed version. |
| `docs verify-examples [--example <id>] --allow-execute` | Verify the checks declared by trusted documentation examples. |
| `docs lsp` | Serve a language server for Markdown and MDX pages on stdio: diagnostics as you type, completion of routes, anchors, components, props and entity IDs, hover and go to definition. |
| `docs mcp [--advanced [--extensions]] [--allow read\|read,write] [--no-project-code] \| --remote <site-url> [--pin <sha256>]` | Serve the operations as MCP tools on stdio; read-only unless `--allow` adds write. `--remote` serves a deployed static site read-only, verified against its artifact inventory. |
| `docs explain <target> [--expected-snapshot <sha256>]` | Explain observed discovery, composition and provenance of public content. |
| `docs inspect <target>` | Explain observed discovery, composition and provenance of public content. |
| `docs new <path> [--title <title>] [--kind markdown\|mdx\|json]` | Preview the file, identity and route of a new authored document. |
| `docs new <path> [--title <title>] [--kind markdown\|mdx\|json] --apply <review>` | Create the reviewed document on the captured source revision. |
| `docs fix [file]` | Preview safe link repairs and report outstanding diagnostics. |
| `docs fix [file] --apply <review>` | Apply exact reviewed link repairs to one authored file. |
| `docs skills [extension[#instance] [--read]]` | List version-matched Skills from enabled packages, or read a selected Skill as reference data. |
| `docs typegen --project` | Generate TypeScript declarations from the captured project without a publication. |
| `docs move <document> <destination> [--redirect]` | Preview a semantic refactor with exact file edits, route changes and unresolved references. |
| `docs move <document> <destination> [--redirect] --apply <review>` | Apply a reviewed semantic refactor to the same project revision. |
| `docs rename undo <review>` | Restore the exact before-bytes of a previously applied refactor. |
| `docs upgrade extension <name> --package <package> [--apply <review>]` | Review a registry item before installation. |
| `docs rename document\|resource\|context\|dimension <from> <to> [--dimension <axis>] [--redirect]` | Preview a semantic refactor with exact file edits, route changes and unresolved references. |
| `docs rename document\|resource\|context\|dimension <from> <to> [--dimension <axis>] [--redirect] --apply <review>` | Apply a reviewed semantic refactor to the same project revision. |
| `docs add [--package <name> \| --registry <file>]` | List templates, source resources and extension modules from an installed package or a checked-out registry. |
| `docs add <name> [--package <name> \| --registry <file>] [--mode copy\|package]` | Review a registry item before installation. |
| `docs add <name> [--package <name> \| --registry <file>] [--mode copy\|package] --apply <review>` | Install the reviewed registry item under the project lock. |
| `docs audit [--site]` | Audit captured documentation and optionally inspect rendered HTML from a verified Site publication. |
| `docs resources plan <request-json>` | Explain the derivation path from captured resource declarations without running transformations. |
| `docs resources coverage <request-json>` | Compare sparse requested contexts against declarations and optionally a pinned published semantic index. |
| `docs resources variants <request-json>` | Read authored variants and explicitly requested publication targets. |
| `docs resources validate <request-json>` | Validate a staged resource against its pinned plan and target contracts without rerunning transformations. |
| `docs resources materialize <request-json>` | Execute and validate one resource transformation against captured sources and return its output and provenance. |
| `docs context --validate <request-json>` | Validate a choice against the project’s declared profiles and compatibility rules. |
| `docs context --available-values <request-json>` | List compatible values for one axis while preserving the other selections. |
| `docs scaffold preview <request-json>` | Compile and preview an authored Markdown page, native JSON document or pinned overlay for a generated edition. |
| `docs scaffold apply <request-json>` | Create a reviewed source file without overwriting an existing page. |
| `docs eject <resource> [--package <name> \| --registry <file>]` | Review source, dependencies and version of a local Site resource. |
| `docs eject <resource> [--package <name> \| --registry <file>] --apply <review>` | Install the reviewed source without overwriting local edits. |
| `docs doctor` | Report project configuration, installed CLI capabilities and publication availability without loading project code. |
| `docs registry list (--package <name>\|--registry <file>)` | List templates, source resources and extension modules from an installed package or a checked-out registry. |
| `docs registry preview <name> (--package <name>\|--registry <file>) [--mode copy\|package]` | Review a registry item before installation. |
| `docs registry apply <name> (--package <name>\|--registry <file>) [--mode copy\|package] --review <sha256>` | Install the reviewed registry item under the project lock. |
| `docs templates [package]` | List data templates declared by an installed npm package. |
| `docs add template <name\|package/name> [copy\|package]` | Preview a template from an installed npm package and read its definition, version and revision. |
| `docs add template <name\|package/name> [copy\|package] --apply <review>` | Install or upgrade a reviewed template in package or editable copy mode. |
| `docs sources inspect` | Inspect adapter inputs, source revisions, discovery probes and shared placements for one captured project. |
| `docs sources sync <name>` | Resolve a registered Git or HTTP JSON source and save its revision lock. |
| `docs sources restore <name>` | Restore a registered source cache from its tracked lock. |
| `docs module publish [--expected-snapshot <sha256>]` | Publish declared public document exports to a local content-addressed release in dist/docs. |
| `docs build [--ssr] [--profile] [--expected-snapshot <sha256>]` | Compile the project and publish HTML, Markdown, manifest and indexes atomically, optionally with a request-time Site renderer. |
| `docs deploy <static\|node\|vercel\|cloudflare> [--hybrid] [--revision <build-sha256>]` | Stage a verified local publication for a static host, Node, Vercel or Cloudflare. |
| `docs deploy verify <static\|node\|vercel\|cloudflare> [--hybrid] [--revision <build-sha256>]` | Verify a staged deployment and its pinned public publication without loading project code. |
| `docs build --isolated [--profile] [--expected-snapshot <sha256>]` | Build an independently pinned publication and caches in a fresh private run directory for verification. |
| `docs prepare-web [--expected-snapshot <sha256>] [--private-output <path>]` | Compile the public Web publication and, with privateOutput, a separate server-only publication for request authorization. |
| `docs diff <baseline-dir> [--baseline-pin <sha256>] [--current-pin <sha256>]` | Compare two verified publications by artifact bytes, routes, redirects, semantic facts, evidence and transitive consumers. |
| `docs diff-page <request-json>` | Read one page of publication changes. A continuation pins both verified inventories and the selected section. |
| `docs history [<request-json>]` | List locally recorded static publications, the active revision and any recorded lock owner. For a bounded page, supply limit and continue with nextOffset and expectedHistoryRevision. |
| `docs rollback <revision> <expected-current>` | Verify and activate a stored static publication with an expected-current revision. |
| `docs verify [--revision <sha256>] [--against <dist-dir>]` | Verify every published artifact byte, optionally pin the inventory digest or compare a verified build directory. |
| `docs diagnostics [--expected-snapshot <sha256>]` | Locate documentation problems and their evidence, waivers and available repair previews. |
| `docs validate [--expected-snapshot <sha256>]` | Compile the project without writing output. |
| `docs content-replace <request-json>` | Replace a locally owned native JSON document with reviewed UTF-8 text. Supply SHA-256 digests of the original and candidate bytes. |
| `docs content-upgrade preview <request-json>` | Review the built-in native JSON v2 upgrade, including its source and candidate digests. Pass includeCandidate false to omit the complete candidate text. |
| `docs content-upgrade apply <request-json>` | Recompute and apply the reviewed native JSON v2 upgrade under the source lock. |
| `docs block inspect <request-json>` | Locate authored blocks and nested paths in local Markdown or native JSON with exact UTF-16 source ranges. Pin subsequent pages to sourceRevision. |
| `docs block read <request-json>` | Read the exact authored Markdown block or native JSON value before editing. Repeat the selector with nextCursor to concatenate bounded UTF-8 chunks. |
| `docs block preview <request-json>` | Preview exact source bytes for a block by revision-pinned position in local Markdown or native JSON. JSON also accepts block IDs. |
| `docs block apply <request-json>` | Apply a reviewed Markdown or native JSON block replacement under the project source lock. |
| `docs fragment preview <request-json>` | Preview replacement Markdown for a single-source local fragment and compare compiled project pages. |
| `docs fragment apply <request-json>` | Commit reviewed shared Markdown against its project snapshot and candidate digest. |
| `docs nav preview <request-json>` | Review the discovered page order for a local folder navigation edit. |
| `docs nav apply <request-json>` | Apply reviewed navigation bytes under the source lock, checking the project revision. |
| `docs mdx-apply <request-json>` | Apply a reviewed literal attribute edit to a locally owned MDX page under the source lock. |
| `docs mdx-inspect <request-json>` | List a page of editable MDX elements and their source positions without rendering the page. Continue with nextOffset and expectedRevision. |
| `docs mdx <file> [<edit-json> <expected-revision>]` | Inspect supported MDX properties or preview a revision-pinned literal edit in Markdown and HTML. |
| `docs inspect template <binding> [--expected-snapshot <sha256>]` | Describe a template binding: sections, effective order, editable schema and consumers. |
| `docs inspect-page <request-json>` | Read bounded consumer rows for a template binding. Continue with the binding, returned snapshot as expectedSnapshot, and nextCursor. |
| `docs plan <request-json>` | Validate a section.move against every output and save the exact candidate. Requires the snapshot from inspect. |
| `docs plan-read <request-json>` | Read saved before or after configuration bytes or a changed document's Markdown. Continue with the same selector and nextCursor. |
| `docs plan-artifacts <planId> [offset] [limit]` | Read a page of added, modified and removed delivery artifacts captured with template.plan artifactDiff. |
| `docs plan-inputs <planId> [offset] [limit]` | Page through the captured project paths and revisions a saved plan checks at apply. Includes the combined declared environment digest when present. |
| `docs template-preview <planId> [offset] [limit]` | Read a page of the saved document impact for a reviewed plan, including shared bindings. |
| `docs apply <planId>` | Write a ready plan's candidate bytes if its inputs are unchanged. Does not rebuild. |
| `docs read <identity-json> [section] [heading] [--context <json>]` | Read published Markdown by document, section or heading. Pass context to select a reading projection. Null when unavailable. |
| `docs projection-catalog <inventory-sha256>` | Read the declared delivery contracts of a pinned publication. Older publications return a null catalog. |
| `docs projections <request-json>` | Describe the emitted HTML and Markdown for an exact edition in a pinned publication, including recorded projection losses. |
| `docs read-chunk <request-json>` | Read a bounded UTF-8 Markdown chunk of an exact document edition or section. Concatenate chunks in order. Repeat the selector with nextCursor until it is absent. |
| `docs entities [options-json]` | Discover published entity IDs, types and contexts by subject prefix or type. Read an ID with semantic.entity. |
| `docs entity <id> [context-json] [--no-relations]` | Resolve an entity variant for a context, with optional inline relations. |
| `docs relations <id> [options-json]` | Page through incoming or outgoing relations in one published semantic index. Reuse nextCursor with the same entity, direction, type and context. |
| `docs trace <id> [context-json] [--max-steps <count>] [--include-editions]` | Follow derivedFrom and contains from an entity to the facts it is built from. Each step has the entity's data and its source provenance (file, revision, lines). |
| `docs context <query> [context-json \| --page <url>] \| --document <identity-json> [context-json] \| --batch <json> \| --package <name> --export <name> \| --intent <goal> --provider <name>... [--from <directory>] [--context <json>]` | Resolve applicable knowledge from the published project or a public documentation export of an installed package. Inspect a logical document to explain its scoped dimensions, editions, provenance and fallbacks. |
| `docs search <query> [context-json] [--limit <count>] [--cursor <cursor>]` | Find the sections that answer a question, ranked by BM25, in the editions the context allows. Use it when you do not know an entity ID; results include section and document IDs for docs_read and semantic_trace. |
| `docs eval [dataset] [--run <isolated-run>] [--threshold <recall>] [--answers <file>] [--fix]` | Run the retrieval evaluation: does search find the expected section, in the asked edition, citing the expected source? |
| `docs impact-page <request-json>` | Read one page of an impact section. Continue with the same options, the returned current snapshot as expectedSnapshot, and nextCursor. |
| `docs review --against <dist-dir> --baseline-pin <sha256> [--expected-snapshot <sha256>] [--gate report\|errors\|strict] [--format markdown]` | Review a pinned publication against current sources, organize maintenance tasks, and check the documentation quality gate. |
| `docs impact [--files] [--against <dist-dir>] [--baseline-pin <sha256>] [--expected-snapshot <sha256>] [--format markdown]` | Explain changes to documents, sections, entities and their public asset links. Semantic mode compares facts and section content; files mode attributes changes to the published sources and asset links. |
| `docs context --changed [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>]` | Check documentation contracts, optionally only for what changed since the last build. |
| `docs check [--changed] [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>] [--expected-snapshot <sha256>]` | Check documentation contracts, optionally only for what changed since the last build. |
| `docs check-page <request-json>` | Read bounded pages of contract findings. Continue with the same request, the returned snapshotRevision as expectedSnapshot, and nextCursor. |
| `docs derivations [--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--status <state>] [--require-current] [--expected-snapshot <sha256>]` | Report missing, untracked, stale, and current derived editions and their sources. Filter by target context or inspect the editions affected by a source. |
| `docs derivations-page <request-json>` | Read one page of derivations. Continue with the same filters, source snapshot and nextCursor. |
| `docs derivations plan [--source-review <sourceReview>] [--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--expected-snapshot <sha256>]` | Review the exact source and target revisions to acknowledge as a batch. |
| `docs derivations confirm <review>` | Acknowledge a reviewed batch after revalidating sources, targets, and the acknowledgement lock. |
| `docs derivations migrate <legacy-publication>` | Export a derivation lock that preserves the source revisions recorded by a legacy publication. |
| `docs migrate <fumadocs\|mintlify\|docusaurus\|starlight\|vitepress\|nextra\|gitbook\|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> [--default-locale <en>] [--i18n-parser dot\|dir] [--hide-locale never\|default-locale\|always]] [--preview]` | Compile another documentation system's content into a Docs SDK migration plan: pages with IDs, routes and order, redirects for changed URLs, and located diagnostics for what does not carry over. Writes nothing. |
| `docs migrate-page <request-json>` | Review one section of a Fumadocs migration in pages. Pass the returned planRevision as expectedPlan when continuing or changing sections. |
| `docs migrate-file <request-json>` | Read one candidate file from a pinned migration plan in bounded UTF-8 chunks. Repeat the same request with nextCursor and concatenate the text. |
| `docs migrate <fumadocs\|mintlify\|docusaurus\|starlight\|vitepress\|nextra\|gitbook\|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> ...] --write [--expected-plan <sha256>] \| --undo --expected-plan <sha256>` | Write reviewed pages, metadata and redirects to a new folder atomically. Pass expectedPlan to require the reviewed bytes and recognize an identical retry. |
