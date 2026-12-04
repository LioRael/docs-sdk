---
dimensions: { locale: en }
description: "Tune headings and descriptions against real reader questions and measure retrieval."
---

# Help readers find an answer

Search indexes published sections. Readers can open the site's search control, type the words they know, and follow a result to its heading. The CLI searches the publication without opening a browser.

```sh
docs build
docs search "restore a backup" --limit 5
docs context "Which checksum should I verify?"
```

Use the second command to inspect ranking. The third returns context suitable for answering a question, including where the answer came from. When a relevant result is missing, read its heading, description and first paragraph. An article called “Operations” that never mentions restoring a backup gives search little evidence.

## Keep a regression question

Put questions and expected section IDs in `content/evals/retrieval.json`. Choose the section that actually answers each question in the built publication. Run `docs eval` after a build and inspect recall, ranks and citations. Use a locale or version context for questions whose answer varies by edition.

This evaluates retrieval over the publication. To verify that an agent can install the SDK and change a real project, the task needs a separate execution and build.

## Configure the publication

In Site configuration, use `site.searchCode: "exclude"` when source words from long code snippets consistently hide more relevant headings. Rebuild and evaluate questions that depend on a literal error, flag or symbol before publishing the change. Add that phrase to the explanatory prose when readers need it to find the page.

Search results carry their document identities and anchors. The Site resolves published editions and can filter by its navigation placement. A placement changes where a result is found, while its link still addresses the published edition. Use a custom [Framework search interface](/framework/hosts/#share-a-theme-across-hosts) when an application supplies its own route mapping or backend. Return only results from the request's authorized view in private applications.

## Use a search provider

Native search uses the published section index and works offline. The static Site search keeps its on-demand index. For an application server, the Reader can optionally delegate ranking and return the same local section and citation data through `docs.retrieve()`. The existing `docs.search()` returns the flat result list for framework search components.

First publish the search corpus from the same public artifact inventory that your application will open. Pass the retained SHA-256 of `artifacts.json` and a publication host that reads its files and computes SHA-256.

```ts
import { createMeilisearchPublisher } from "@docs-sdk-dev/node/meilisearch"
import { openPublicSearchCorpus } from "@docs-sdk-dev/reader/retrieval"

import type { PublicationHost } from "@docs-sdk-dev/reader"

export async function publishSearchIndex(inventoryRevision: string, host: PublicationHost) {
  const corpus = await openPublicSearchCorpus(inventoryRevision, host)
  const publisher = createMeilisearchPublisher({
    endpoint: process.env.MEILI_ENDPOINT!,
    apiKey: process.env.MEILI_PUBLISH_KEY!,
    namespace: "handbook",
  })
  await publisher.publish(corpus)
}
```

Use a search-only key on the application server. A Framework application can pass the resulting Reader to `createDocsRuntime({ reader: docs })`. An Ask AI handler can use the same opened Reader with a model callback you provide.

```ts
import { meilisearch } from "@docs-sdk-dev/node/meilisearch"
import { openDocs, type PublicationHost } from "@docs-sdk-dev/reader"
import { defineSearch } from "@docs-sdk-dev/reader/retrieval"

export async function search(request: Request, inventoryRevision: string, host: PublicationHost) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host,
    publicSearch: defineSearch({
      adapter: meilisearch({
        endpoint: process.env.MEILI_ENDPOINT!,
        apiKey: process.env.MEILI_SEARCH_KEY!,
        namespace: "handbook",
      }),
      timeoutMs: 1500,
      fallback: "native",
    }),
  })

  return docs.retrieve("restore a backup", {
    context: { locale: "en" },
    limit: 5,
    signal: request.signal,
  })
}
```

A custom adapter implements `SearchAdapter.query` and returns ranked section edition IDs, optionally with scores. The host resolves those IDs against the local index, applies edition and document filters, and supplies the title, snippet, route and evidence. The adapter receives the query text and a revision, plus pagination and a cancellation signal. A retrieval response contains the rank in the filtered result list and a citation pinned to the build revision. A verified inventory SHA is included when the host has it, and is the revision used for provider indexing. Scores are comparable within a ranking engine. A bounded candidate scan can end before filling the page.

Use external providers for public corpora only. For request-authorized views, the built-in Site and HTTP MCP search run against the filtered local index. Keep publisher credentials on the publication host and pass a search-only key to the query server. Enabling an external provider sends public search queries to that service.

Meilisearch publication writes a separate index for each inventory revision. Await indexing before switching readers to it. Keep the previous index while that revision remains deployable, then call `publisher.retire(previousInventoryRevision)` when it is no longer in use. A pinned revision can be republished safely. A provider timeout or failure falls back to local BM25 by default. Set `fallback: "error"` if the host needs to surface provider failures.
