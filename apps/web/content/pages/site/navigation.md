---
dimensions: { locale: en }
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

## Group a site by product

In the default Site theme, give the published navigation view the name `products`. Place product groups at the top, section groups beneath them, and ordinary sidebar groups beneath each section. The app's Navigation Builder resolves documents by identity in each edition context. It uses the first document in a product or section as its entry link.

```ts title="docs.config.ts"
import { defineConfig, nav } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    title: "Acme Docs",
    navigation: {
      views: {
        products: [
          nav.group("Acme Cloud", [
            nav.group("Overview", [
              nav.group("Get started", [nav.document("cloud/intro")]),
              nav.group("Operate", [nav.document("cloud/limits")]),
            ], { id: "overview", role: "section" }),
          ], {
            id: "cloud",
            role: "product",
            description: "Deploy and operate your workspace.",
          }),
          nav.group("Acme SDK", [
            nav.group("Overview", [
              nav.group("Get started", [nav.document("sdk/intro")]),
              nav.group("Integrate", [nav.document("sdk/clients")]),
            ], { id: "overview", role: "section" }),
          ], {
            id: "sdk",
            role: "product",
            description: "Integrate your application.",
          }),
        ],
      },
    },
  },
})
```

The first placement of a page determines the product and section shown on direct visits. Use distinct group IDs and keep the first route in each product and section useful on its own. A page outside the view uses the first visible product and its first section. Groups with no accessible document links are omitted from the product and section pickers. The sidebar and adjacent page links are scoped to the selected section.

The default Site theme renders the product switcher and section bar from the view. When the visible product names start with the same word, that word becomes a separate home link in the brand. The switcher shows each product's optional localized `description`. Product and section links work in static HTML. With JavaScript, the brand menu supports arrow keys and typeahead. The static Site search starts in the current product, and readers can turn off that filter to search the complete publication. Custom themes and other hosts can consume the same placements through `reader.navigation(identity, "products")`.

A navigation placement can organize a document with pages from other scopes. Its identity, URL, edition policy, and access rules stay with the document. Use `nav.collection("release-notes")` inside a group when generated pages should join the same navigation.
