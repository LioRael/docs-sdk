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

`docs mcp` serves the same operations as Model Context Protocol tools, and every published page as a resource an agent can attach. A resource listing returns up to 100 pages. Pass its `nextCursor` to the next `resources/list` request. If the publication changes between requests, restart from the first page. Point the client at the project's own `docs` binary:

```json title="MCP client configuration"
{
  "mcpServers": {
    "docs-sdk": { "command": "/path/to/project/node_modules/.bin/docs", "args": ["mcp", "--root", "/path/to/project"] }
  }
}
```

The MCP server starts in read-only mode. To let an agent apply edits, start it with `docs mcp --allow read,write`. The agent can then plan, apply and build. Every request that would change state, including refused ones, is recorded in `.docs-sdk/audit.jsonl`.

## Read without a browser

The build's manifest and semantic index are plain files, so a service reads them without a build toolchain. `createReader(manifest, readText)` from `@docs-sdk-dev/core/reader` loads only the section it is asked for, and `createSemanticLoader(manifest.semantic, readText)` reads only the parts of the semantic index a query reaches.

## The agent guide

`docs guide` prints a guide for agents generated from the operations the installed version offers: entity ID shapes, edition rules, workflows and every operation's tool name and inputs. `@docs-sdk-dev/cli` ships the same text as `llms.txt`.

## Read shared content without a site

Use `@docs-sdk-dev/core/content` in a Markdown host or application. For a single source string, `projectContent(parseContentMarkdown(source).content)` returns Markdown, sanitized HTML and projection losses. Keep the original string and block ranges for source inspection.

For shared content, pass provider facts to `buildSemanticIndex([], { entities, digest })`. Check diagnostics before creating a semantic reader. Call `composeView({ id, document, context }, reader, extensions)` for each placement. Its dependencies identify the exact variants, revisions and source evidence used, including facts read by custom blocks. `affectedViews(previousViews, nextReader)` checks those reads against an updated index. A Site project may export the same entity inputs from `content/project.ts` and use the projected Markdown and dependency IDs in a template.

For a large dependency graph, use `docs trace <id> --max-steps 50` or pass `maxSteps` to the `semantic.trace` operation. The starting entity counts toward the limit. When the walk would exceed it, the operation returns `DOCS_TRACE_LIMIT`. Omit the limit to request the complete trace.

### Choose whether operations may load project code

A host that serves published content can start `docs mcp --no-project-code`. Search, exact document reads, semantic queries, static verification and saved template previews can run in this mode. Project validation and template inspection load the project's own modules and require project-code permission even though their declared effect is read. Every built-in operation describes its requirement in `docs operations`. Use `docs op docs.validate --no-project-code` to see the structured denial before any project module loads. Write permission remains a separate host decision.

## Edit a shared Markdown fragment

Start with the fragment ID and the edition requested by the reader. For example, in the embedded help project, run `docs trace fragment:authentication '{"locale":"en"}'` and inspect the source evidence. The English fragment comes from the entire local file `content/sources/auth/en.md`.

```sh
docs fragment preview '{"id":"fragment:authentication","context":{"locale":"en"},"file":"content/sources/auth/en.md","markdown":"Use the **shared key**.\n"}'
```

Review the exact `variant` and `changedRoutes` returned. The routes describe compiled pages in this project. An embedded help surface outside the project can check its own recorded dependencies with `affectedViews`. If the change belongs in just one placement, use `detachFragment` on that placement and save the local copy in the host.

For a shared change, pass the same JSON to `docs fragment apply`, adding `expectedSnapshot` from the preview’s `snapshot` and its `candidateRevision`. If the snapshot is stale, preview again and review the new routes. An identical repeat reports `already_current`. Run `docs build` to publish the change. Over MCP, both operations need permission to load the project's code, and apply also requires write permission.

## Edit a value in a native content block

For a local native JSON document, `docs block preview` takes the file, stable block ID and replacement JSON text. An optional `path` selects a value inside the block. Strings name object properties and numbers index arrays. For example, a custom card whose `attrs.items` contains an array can update its first title with this request:

```json
{"file":"content/cards.json","blockId":"contact","path":["attrs","items",0,"title"],"replacement":"\"Contact support\""}
```

Read the exact `before` slice and the candidate revision. Send the same input to `docs block apply` with the preview’s `snapshot` as `expectedSnapshot` and its `candidateRevision`. The candidate is validated as a complete content tree. Adjacent values and their original formatting stay intact.

## Read relations in pages

Use `docs relations document:guide/overview '{"type":"contains","limit":10}'` to read the first ten outgoing containment edges. For reverse lookups pass `"direction":"in"`. The CLI command and the read-only MCP tool `semantic_relations` return the matching total and a `nextCursor` when another page exists. Repeat the query with that value as `cursor`. A changed index revision, entity, edition context, direction or relation type invalidates the cursor. Restart at the first page if you receive `DOCS_RELATION_CURSOR`.

### Locate a nested native block

Run `docs block inspect '{"file":"content/article.json"}'` to list authored blocks in source order. The listing follows quotations, list items, slot fallbacks and include overrides in this file. Each entry includes the top-level selector, its nested `path`, and the UTF-16 offsets `start` and `end`. Custom attributes remain user data. For longer listings, pass `nextOffset` as `offset` and the returned `sourceRevision` as `expectedSourceRevision`.

Copy an entry's `blockId` or `blockIndex` and its `path` into `docs block preview`. You can append field names and array indices to edit a value within that block. For example, the first paragraph in an unaddressed quotation can be edited with `blockIndex: 0` and `path: ["blocks", 0, "children", 0, "value"]`. A positional edit requires the inspected `expectedSourceRevision` so a reordered quotation cannot redirect the edit. Apply the returned candidate using the same selector, path and replacement, the original source pin and the reviewed snapshot and candidate revision.
