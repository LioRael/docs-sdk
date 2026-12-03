# Publishing locked CMS content

This project declares three independent sources. The Notion extension declares the complete publication in one activation file. On a Site project, preview its recipe with `docs add notion`, then apply the review and set the snapshot path. To sync upstream data, copy the matching entry from `docs.sources.json` and set its endpoint and environment variable. Each source can also read a locally captured JSON response by pointing `file` to a tracked project input. No vendor SDK is required.

| Source     | API contract and request                                                                                                                                                                          | Published record                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Notion     | [List block children](https://developers.notion.com/reference/get-block-children), `Notion-Version: 2025-09-03`. Replace the block ID. The example follows `next_cursor` with `start_cursor`.     | One document for the configured parent. Its CMS fact retains the ordered upstream blocks, block IDs and edit timestamps. |
| Sanity     | [GROQ query](https://www.sanity.io/docs/http-reference/query) against the dated `v2025-02-19` endpoint. Set the project ID, dataset and selected fields. Remove `bearerEnv` for a public dataset. | Each document retains its `_id`, `_rev` and complete returned record, including Portable Text annotations.               |
| Contentful | [Content Delivery API](https://www.contentful.com/developers/docs/references/content-delivery-api/), using the published entries endpoint for one environment, content type and locale.           | Each entry retains its `sys.id`, `sys.updatedAt`, locale and returned fields, including the Rich Text tree.              |

Run the ordinary CLI in the project directory. A deployment using all three example sources runs all three sync commands.

```sh
docs sources sync notion
docs sources sync sanity
docs sources sync contentful
docs build
```

The lock pins SHA-256 of the captured snapshot. A paginated Notion request also pins each response hash. The Notion API version and fixed Sanity or Contentful query participate in lock verification. Store the locks alongside the source configuration. Copy the verified `.docs-sdk/http/` objects to another offline build host, or use `docs sources restore <name>` with authorized access to recreate the exact locked bytes. The build reads local snapshots. A separate Reader opens the published inventory and can resolve a fact such as `cms:articles/relay` without the HTTP cache or credentials.

## Projection coverage

All three adapters project paragraphs, headings and literal text. They support ordinary links, bold, italic and code marks, with strikethrough where the upstream format supplies it. Reader-visible section provenance links the generated document to its CMS fact and the input snapshot revision. The CMS fact publishes the entire selected upstream record, so select only fields intended for distribution. Upstream IDs outside Docs SDK's canonical lowercase ID alphabet receive a stable UTF-8 hex encoding in the route; the original ID stays on the fact.

Notion's adapter handles a single parent's direct leaf blocks. Supply a separate source or a project projection for nested blocks, mentions, custom colors or unsupported block kinds. Sanity expects a GROQ result array with Portable Text paragraphs/headings; project custom objects, lists or annotations explicitly. Contentful expects a complete single-page entry collection in one resolved locale and a Rich Text body. A partial response, an embedded entry or an asset requiring a second lookup produces a located diagnostic. `titleField` and `bodyField` select non-default fields for Sanity and Contentful. None of these adapters follows references into other spaces or datasets.

The checked-in test inputs are representative JSON fixtures shaped after the vendors' documented APIs. The integration test serves them from a loopback endpoint, including two Notion pages, and verifies a fresh offline build and independent Reader. It does not require a live customer account.
