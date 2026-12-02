---
description: "Order a manual, name its sections, and preserve inbound links when a page moves."
---

# Organize pages and navigation

A folder beneath `content/pages` groups related tasks. For a handbook with a backup procedure and a recovery procedure, put the files in the same folder and set the reading order in `content/pages/handbook/_meta.json`.

```json
{
  "title": "Operations handbook",
  "pages": ["backup", "recovery"]
}
```

Nested folders create nested navigation groups. A page's title can change independently of its filename. Set frontmatter `id` explicitly when a translated filename must share another edition's identity.

## Move a published page

Readers may have bookmarked the original path. Add its replacement to the project's configuration and update internal links to the new destination.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  redirects: [{ from: "/guide/recovery/", to: "/handbook/recovery/" }],
})
```

Run `docs impact` against the previous build to review removed routes before publishing. Run `docs validate` to check page and heading links.

For large manuals, set `site.navigation.sidebar` to `"window"` to limit the number of neighboring links in the generated HTML. Page outlines come from the headings in the document. A host can read and filter the same outline through the [Reader API](/reference/api/reader/).
