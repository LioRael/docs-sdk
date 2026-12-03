---
dimensions: { locale: en }
description: "Use Source-backed and explicit Collections, reusable Templates, and Views without changing document identity."
---

# Compose collections, templates and views

Choose the output before choosing a resource. A directory of completed pages can publish directly. A data catalog can contribute records with no article for each one. An API catalog can pair those records with one shared layout and a View for browsing.

```ts title="content/catalog/catalog.collection.ts"
import { defineCollection, defineSource, defineTemplate } from "@docs-sdk-dev/core/authoring"

const source = defineSource({
  discover: ({ glob }) => glob("content/catalog/notes/*.txt").map((path) => ({
    id: path.slice(path.lastIndexOf("/") + 1, -4),
    source: path,
  })),
  extract: async (record, { read }) => ({
    text: (await read(record.source)).text,
  }),
})

const template = defineTemplate<{ text: string }>({
  id: "catalog-notes",
  source: "content/catalog/catalog.collection.ts",
  sections: {
    notes: { title: "Notes", content: ({ data }) => data.text },
  },
})

export default defineCollection({ from: source, template })
```

Put a file such as `retention.txt` in the selected directory. Build the project and find the generated ID in its manifest. Treat the record ID and section ID `notes` as part of the documentation interface if you link to them.

## Choose a collection form

A Source-backed Collection accepts one Source or an array of compatible Sources. Use `where` for record selection and `sortBy` for ordering. Without a Template, native document records retain their content and facts-only records can remain a catalog. With a Template, each eligible record supplies data for the shared structure.

An explicit Collection supplies `load` and `template` for entries already owned by the producer. Give each entry stable identity, source and title information. Prefer the Source-backed form when several Collections need to reuse the same capture and extracted records.

## Place the results

Use `defineView({ from: collection, where, sortBy })` to filter or order the same data. A View can also compose explicit document references. When a document appears in two menus, keep its authoritative identity and route. The site [navigation guide](/site/navigation/) describes where placement fits.

Inherited Templates can add and reorder sections through `extendTemplate`. Publish shared instructions from a reference when multiple documents need the same wording. Run `docs explain` on the generated page to locate the contributing layers, then use `docs impact` to check dependent output before publishing.
