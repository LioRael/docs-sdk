---
dimensions: { locale: en }
description: "Use Source-backed and explicit Collections, reusable Templates, and Views without changing document identity."
---

# Compose collections, templates and views

Choose the output before choosing a resource. A directory of completed pages can publish directly. A data catalog can contribute records with no article for each one. An API catalog can pair those records with one shared layout and a View for browsing.

```ts title="content/catalog/catalog.collection.ts"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"

const source = defineSource({
  discover: ({ glob }) =>
    glob("content/catalog/notes/*.txt").map((path) => ({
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

Use `defineSourceView({ from: collection, where, sortBy })` to filter or order the same data. Use an Include in an authored document to compose the body of an existing document. When a document appears in two menus, keep its authoritative identity and route. The site [navigation guide](/site/navigation/) describes where placement fits.

Inherited Templates can add and reorder sections through `extendTemplate`. Publish shared instructions from a reference when multiple documents need the same wording. Run `docs explain` on the generated page to locate the contributing layers, then use `docs impact` to check dependent output before publishing.

## Join records before rendering [#enrich-source]

The following helpers are part of the workspace distribution. Check your installed authoring and preset entry points before using them. [Package compatibility](/reference/compatibility/)

Use `enrichSource` when a catalog entry needs data owned by another Source. The join preserves the primary record's identity and carries the matched records' provenance into the result. For example, add a Markdown note whose record ID and dimensions match the product:

```ts
import { files } from "@docs-sdk-dev/core/authoring"
import { enrichSource, type SourceInstance } from "@docs-sdk-dev/core/sources"

export function documentProducts(products: SourceInstance<{ sku: string }>) {
  return enrichSource(products, {
    as: "guide",
    from: files("notes/*.md"),
    required: true,
  })
}
```

Here `products` is an existing Source of data records. Supply `key` and `foreignKey` when the records use different IDs. A single match is the default. Set `many: true` for an array, including an empty array when no record matches. `required: true` rejects a missing match. To reject unused secondary records too, set `unmatched: "error"`. The `as` field must be free, and editions must match exactly.

## Recompute a generated section [#derive-a-section]

Use `defineDerivedSection` inside a Template when its sections depend on different inputs. For example, a reference page can use `defineDerivedSection<{ sample: string }, string>({ id: "example", inputs: ({ data }) => data.sample, generate: (sample) => ({ markdown: sample }) })` from `@docs-sdk-dev/core/authoring`. Declare every input the generator needs in `inputs` and keep the section ID stable. Incremental compilation can reuse output when its selected inputs and dependencies stay unchanged. Keep the generator deterministic and check dependent results with `docs impact`.

## Start from a Markdown preset [#markdown-presets]

Register `documentation`, `knowledgeBase`, or `changelog` from `@docs-sdk-dev/core/presets` in the project's `presets` array. Each turns a Markdown glob into a collection using the post template. The default scopes are `guide`, `knowledge`, and `releases` respectively. Set `scope` to change the collection ID and scope, or `exclude` to omit matching paths. For example, `presets: [changelog({ pattern: "content/releases/*.md", scope: "updates" })]` publishes the matching notes under the updates collection. Use an explicit Collection and Template if records need different generated sections.
