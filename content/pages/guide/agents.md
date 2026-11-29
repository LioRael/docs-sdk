---
description: "Answer agents from the documentation's structure: search, sections, traced facts, an MCP server that is read-only until you allow edits, and the agent guide."
---

# Agents

Docs SDK answers agents from the documentation's structure, not from scraped pages. Every answer names where its facts come from: the section, the source file and the lines.

## Ask a question

Search ranks sections, then a read returns the one that answers. Ask in the language of the edition you want, and pass its context:

```sh
bun run docs search "disclosure defaultOpen" '{"version":"v1","locale":"en"}'
bun run docs read '{"scope":"components","id":"disclosure","dimensions":{"locale":"en","version":"v1"}}' props
```

Each result has a section ID, a document ID and a route. When a heading inside the section matches the question best, the route points at it and the result names it, and a read with that heading returns only its part of the section. A context never falls back to another edition: a French question gets French pages, or pages without editions.

## Explain a fact

Pages, sections and the facts they are built from are entities with stable IDs:

| Entity | ID |
| --- | --- |
| Page | `document:components/disclosure` |
| Section | `section:components/disclosure#props` |
| Component | `component:components/disclosure` |
| Prop | `prop:components/disclosure#title` |
| API operation | `api:reference/getComponent` |
| Schema field | `field:reference/Component#id` |

`trace` follows a section back to the facts it was generated from, each with its data, such as a prop's type and whether it is required, and the file, revision and lines it was read from:

```sh
bun run docs trace 'section:components/disclosure#props' '{"version":"v1","locale":"fr"}'
```

A context that matches no edition returns the editions that exist instead of a guess.

## Connect an agent to the MCP server

`docs mcp` serves the same operations as Model Context Protocol tools, and exposes published pages and semantic subjects as resources an agent can attach. A listing returns up to 100 resources, with Markdown editions first and JSON subjects next. Each subject includes its entity variants, provenance and touching relations, even in a project without pages. Pass its `nextCursor` to the next `resources/list` request. If the publication changes between requests, restart from the first page. Point the client at the project's own `docs` binary:

```json title="MCP client configuration"
{
  "mcpServers": {
    "docs-sdk": { "command": "/path/to/project/node_modules/.bin/docs", "args": ["mcp", "--root", "/path/to/project"] }
  }
}
```

For an attachment from an exact publication, append `?inventoryRevision=<sha256>` to a listed URI using the digest retained from `docs verify`. For example, use `docs://semantic/guide%2Foverview?inventoryRevision=<sha256>`. The server verifies the manifest and the selected Markdown or semantic shard. If the active release differs, the attachment fails and reports the verification error.

The MCP server starts in read-only mode. To let an agent apply edits, start it with `docs mcp --allow read,write`. The agent can then plan, apply and build. Every request that would change state, including refused ones, is recorded in `.docs-sdk/audit.jsonl`.

## Read without a browser

The build's manifest and semantic index are plain files, so a service reads them without a build toolchain. `createReader(manifest, readText)` from `@docs-sdk-dev/core/reader` loads only the section it is asked for, and `createSemanticLoader(manifest.semantic, readText)` reads only the parts of the semantic index a query reaches.

## The agent guide

`docs guide` prints a guide for agents generated from the operations the installed version offers: entity ID shapes, edition rules, workflows and every operation's tool name and inputs. `@docs-sdk-dev/cli` ships the same text as `llms.txt`.

## Read shared content without a site

Use `@docs-sdk-dev/core/content` in a Markdown host or application. For a single source string, `projectContent(parseContentMarkdown(source).content)` returns Markdown, sanitized HTML and projection losses. Keep the original string and block ranges for source inspection.

For shared content, pass provider facts to `buildSemanticIndex([], { entities, digest })`. Check diagnostics before creating a semantic reader. Call `composeView({ id, document, context }, reader, extensions)` for each placement. Its dependencies identify the exact variants, revisions and source evidence used, including facts read by custom blocks. `affectedViews(previousViews, nextReader)` checks those reads against an updated index. A Site project can configure the same entity inputs in `docs.config.ts` and use the projected Markdown and dependency IDs in a template.

For a large dependency graph, use `docs trace <id> --max-steps 50` or pass `maxSteps` to the `semantic.trace` operation. The starting entity counts toward the limit. When the walk would exceed it, the operation returns `DOCS_TRACE_LIMIT`. Omit the limit to request the complete trace.

To trace a translation back to its published source, add `--include-editions` or set `includeEditions: true` in the operation input. The trace follows explicit target editions on `localizedFrom`, `variantOf` and `supersedes`. Each branch then reads dependencies in its target context. Two editions of one entity count as separate steps. The incoming step identifies its parent with `via.fromVariant`.

### Choose whether operations may load project code

Each built-in operation lists the SDK state it may read in `docs operations`. MCP clients receive the same array in the tool’s `_meta["docs-sdk.dev/reads"]`. A client with only a static publication can select read operations with `reads: ["output"]` and `projectCode: "none"`. For example, `docs.search` reads the published index, while `docs.eval` also needs the source dataset.

The scopes cover project inputs (`sources`), published artifacts (`output`), private plans, records and caches (`host-state`), and repositories used by Git source operations (`upstream`). The list includes optional inputs such as the publication baseline for changed-only contract checks or the local Git cache for mounted sources. A third-party operation can omit the declaration, in which case its dependencies are unknown. Project code can consult additional inputs. Hosts enforce execution and write permissions separately.

Before planning, pass `--expected-snapshot <sha256>` to `docs inspect <binding>` to inspect reviewed sources. For bindings with many consumers, run `docs inspect-page '{"binding":"components","limit":25}'` or call `template_inspect_page` in MCP. Continue by passing the same binding, the returned `snapshot` as `expectedSnapshot`, and `nextCursor` as `cursor`. Paging preserves the consumer list's exact report revision and includes each consumer's section evidence.

If a template declares a contract, `docs inspect <binding>` exposes it as `template.contract`. `entityType` names the entity type each entry using the template supplies. `requiredProjections` lists the targets that must preserve the assembled sections. A loss on a required target reports `DOCS_PROJECTION_MISSING` with its source and section. Deliberate reductions, such as showing an interactive example as text in Markdown, remain available as informational losses.

After planning a template edit, run `docs plan-inputs <planId> [offset] [limit]` to inspect the captured paths and revisions that apply rechecks. Follow `nextOffset` until it is null. The list comes from the saved plan, so it still describes the reviewed inputs after a source file changes. If the snapshot declares environment inputs, the response includes their combined revision. Environment values and file bodies stay private. This list covers the project snapshot, including files captured conservatively. When apply rejects a stale plan, its diagnostic identifies one changed, added or missing input in `source`, or reports `field: "environment"` for a change to the declared environment. Inspect the binding and plan again against the current snapshot. Plans saved before input lists were recorded give a general stale diagnostic.

Use `docs plan-read '{"planId":"…","target":"configuration","side":"after"}'` to review the exact candidate bytes that apply will write. Set `side` to `before` for the original binding. To review a changed document's projected Markdown, use `target:"markdown"` with its `key` from `docs preview`. The response includes the full text's SHA-256 and byte count. If it returns `nextCursor`, repeat the selector with that value as `cursor` and concatenate the text chunks in order. MCP exposes the same read as `template_read`. It reads the saved plan, so it works after live inputs change and with project-code execution disabled.

A host that serves published content can start `docs mcp --no-project-code`. Search, exact document reads, semantic queries, static verification and saved template previews can run in this mode. Project validation and template inspection load the project's own modules and require project-code permission even though their declared effect is read. Every built-in operation describes its requirement in `docs operations`. Use `docs op docs.validate --no-project-code` to see the structured denial before any project module loads. Write permission remains a separate host decision.

## Edit a shared Markdown fragment

Start with the fragment ID and the edition requested by the reader. For example, in the embedded help project, run `docs trace fragment:authentication '{"locale":"en"}'` and inspect the source evidence. The English fragment comes from the entire local file `content/sources/auth/en.md`.

```sh
docs fragment preview '{"id":"fragment:authentication","context":{"locale":"en"},"file":"content/sources/auth/en.md","markdown":"Use the **shared key**.\n"}'
```

Review the exact `variant` and `changedRoutes` returned. The routes describe compiled pages in this project. An embedded help surface outside the project can check its own recorded dependencies with `affectedViews`. If the change belongs in just one placement, use `detachFragment` on that placement and save the local copy in the host.

For a shared change, pass the same JSON to `docs fragment apply`, adding `expectedSnapshot` from the preview’s `snapshot` and its `candidateRevision`. If the snapshot is stale, preview again and review the new routes. Both the current fragment and the replacement must be valid UTF-8. An identical repeat reports `already_current` when the reviewed bytes are present in the local file, even if later project changes prevent compilation. This confirms the source bytes. Run `docs build` to publish the change. Over MCP, both operations need permission to load the project's code, and apply also requires write permission.

## Edit a value in a native content block

For anonymous or nested blocks, [inspect their source locations](/guide/primitives/#locate-a-nested-native-block).

For a local native JSON document, `docs block preview` takes the file, stable block ID and replacement JSON text. An optional `path` selects a value inside the block. Strings name object properties and numbers index arrays. For example, a custom card whose `attrs.items` contains an array can update its first title with this request:

```json
{"file":"content/cards.json","blockId":"contact","path":["attrs","items",0,"title"],"replacement":"\"Contact support\""}
```

Read the exact `before` slice and the candidate revision. Send the same input to `docs block apply` with the preview’s `snapshot` as `expectedSnapshot` and its `candidateRevision`. The candidate is validated as a complete content tree. Adjacent values and their original formatting stay intact.

If apply reports `DOCS_WRITE_CONFLICT` or `DOCS_PLAN_STALE`, inspect the current source. For a positional edit, locate the intended block again and use the new source revision. Preview the change and compare its `before` value with the intended edit before approving the new candidate. Another author may have changed the same value.

## Read relations in pages

Entity discovery, entity resolution, relation paging and provenance traces report the semantic index `revision` they read. Pass that value as `expectedRevision` in later calls through `docs op` or MCP to keep a traversal on the same graph. If the graph changes between calls, the next call returns `DOCS_SEMANTIC_REVISION`. Start discovery again to follow the current graph.

Use `docs entity document:guide/overview --no-relations` to read the resolved facts and source evidence without returning incoming or outgoing edges. Set `includeRelations` to `false` for the same behavior in `semantic.entity` or the MCP tool `semantic_entity`. The response keeps the resolution status and graph revision. A subsequent `semantic.relations` request can page through the edges using that revision.

Use `docs relations document:guide/overview '{"type":"contains","limit":10}'` to read the first ten outgoing containment edges. For reverse lookups pass `"direction":"in"`. The CLI command and the read-only MCP tool `semantic_relations` return the matching total and a `nextCursor` when another page exists. Repeat the query with that value as `cursor`. A changed index revision, entity, edition context, direction or relation type invalidates the cursor. Restart at the first page if you receive `DOCS_RELATION_CURSOR`.

Search and whole-document reads return `buildRevision`. Bounded reads return the same identifier as `revision`. Pass it as `expectedBuildRevision` to document reads, search or any semantic query through `docs op` or MCP to keep the workflow on one published build. For example, pass a search hit's section ID to `semantic.trace` with the search response's `buildRevision` as `expectedBuildRevision`. An asset-only publication change can leave the semantic index unchanged. The build pin still returns `DOCS_BUILD_REVISION` in that case. A missing document in the expected build still returns the operation's normal missing result.

For a large published document, run `docs read-chunk '{"identity":{"scope":"guide","id":"overview"},"maxBytes":8192}'` or call the read-only MCP tool `docs_read_chunk`. Supply `section` to read one section. Append each returned Markdown string verbatim and pass `nextCursor` back as `cursor` with the same edition and section. The final response omits `nextCursor`. A new publication invalidates the cursor with `DOCS_READ_CURSOR`.

For an exact publication receipt, retain `inventoryRevision` from `docs verify` with the release. Pass that SHA-256 as `expectedInventoryRevision` to `docs op docs.read` or the MCP tool `docs_read`. The reader verifies the active publication's inventory, manifest and selected Markdown bytes. A successful read returns `inventoryRevision` alongside `buildRevision`. If the publication switches or its bytes differ, the read fails with `DOCS_ARTIFACT_INTEGRITY`.

Use the same pin with `docs read-chunk` or `docs_read_chunk`. Repeat it with each cursor. Each pinned request streams the selected Markdown file to verify its digest and keeps only the requested range in memory.

The same `expectedInventoryRevision` pins `semantic.entities`, `semantic.entity`, `semantic.relations` and `semantic.trace`. The query verifies each shard it reads and returns the inventory digest alongside the semantic index revision. Repeat the pin when continuing an entity or relation listing with `nextCursor`.

Pass the same pin to `docs.search` or `docs.eval` to verify the published search index. Both return the inventory digest alongside the search index revision. Repeat the pin with a search cursor. For a repeatable retrieval evaluation, also pass `expectedDatasetRevision` to verify the dataset bytes.
