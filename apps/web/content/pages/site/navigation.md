---
description: "Order a manual, name its sections, and preserve inbound links when a page moves."
---

# Organize pages and navigation

A folder under `content/` groups related pages. Pages join their folder's navigation automatically. Add metadata when you want to name the folder or place particular pages ahead of the rest.

```ts title="content/handbook/_meta.ts"
import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  title: "Operations handbook",
  pages: ["backup", nav.auto({ sort: "title" }), "faq"],
})
```

File names and subfolders can occupy named positions. Generated pages participate using their document IDs. The automatic segment receives everything else. Use `sort: "path"` to sort by name, or `sort: "order"` to use a page's frontmatter order followed by its title. Without an automatic segment, unlisted items follow explicit positions. `_meta.json` accepts the same fields and uses `"..."` for the automatic segment.

Nested folders create nested navigation groups. A page's title can change independently of its filename. Set frontmatter `id` explicitly when a translated filename must share another edition's identity. Set `navigation: { hidden: true }` in a page's frontmatter to omit it from automatic navigation while keeping its route.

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
