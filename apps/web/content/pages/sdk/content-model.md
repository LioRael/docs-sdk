---
dimensions: { locale: en }
description: "Build structured blocks, parse Markdown or MDX, and interpret loss across projection targets."
---

# Build and project structured content

Use a content tree when a section comes from data or is assembled programmatically. Build its blocks with `content`. The document identity and metadata still belong to the containing document. Use the Markdown parser when the input is authored prose.

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = { title: "Backup retention" }

export default content.group([
  content.heading("Daily backups"),
  content.paragraph("Keep the last seven daily backups."),
  content.code("retention_days=7", "text"),
])
```

Save the file as `content/pages/operations/retention.ts` to publish the `operations/retention` document. Consult [content syntax](/reference/syntax/) for the JSON format and supported MDX constructs. Structured content is also available inside a template section, and a document can mix it with existing Markdown using [authoring composition](/site/authoring/#combine-a-view-with-semantic-content).

## Project and review losses

Choose target outputs based on what the consumer needs. Markdown is useful for readers, terminal clients and agents. Semantic output carries entities, relations and source evidence. Search output indexes the resulting sections. Use a native Web renderer for a page's interactive presentation.

When adding a custom block, register its schema and version together with its target projections. Check a plain Markdown read against the HTML rendering. A warning loss means the target omitted information. An informational loss records an intentional reduction. Use the `projection-complete` [contract](/sdk/contracts/) to surface warnings during validation.

Keep IDs for named sections and public entities stable when rewording their labels. Use [semantic references](/sdk/identity/) to refer to identities and check resolution when a document has several editions.
