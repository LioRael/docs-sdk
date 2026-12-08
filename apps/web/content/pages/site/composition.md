---
dimensions: { locale: en }
description: "Reuse document structure, surface a filtered collection, and keep one editable source for the prose."
---

# Reuse content across a site

Give shared instructions a stable page or section. Include them when readers need them inline, preserving their source and access policy.

Templates share structure. Collections group or generate pages. Views sort or filter pages.

| What changes                                       | Where to edit                                     |
| -------------------------------------------------- | ------------------------------------------------- |
| The words of an ordinary guide                     | Its Markdown, MDX or structured document          |
| The layout of repeated generated sections          | The Template declaration                          |
| Which discovered records can produce documentation | The source selection or Collection predicate      |
| Where readers find a guide                         | Folder metadata, a navigation placement or a View |
| A rendering rule in one native host                | The host's View or theme renderer                 |

## Include a reusable document

In `_shared/demo.mdx`, add frontmatter for inputs and instance state.

```yaml
props: { label: { type: string } }
state: { count: 0 }
derivedState: { total: state.count }
```

Use `<Include src="./_shared/demo.mdx" with={{ label: "Demo" }} key="demo" />`. Published pages need defaults for required props. Use `bind:value="state.count"` on a registered control. Derived fields are read-only. Use [Context](/sdk/context/) for shared values.

Pinned package Includes accept `with` on exports with `component: true` or `component: { file }` for a shared MDX source. Register its controls in the consumer. Island mounts expose `snapshot()` and `restore(snapshot)` for local State.

## Generate a release guide

Follow [Generate reference documentation](/framework/generation/#give-repeated-pages-a-structure) to define a template keyed by section IDs. Bind new pages through the `template` and `data` fields in frontmatter. Keep ordinary pages as single files.

Place a generated page by its document ID in folder metadata. If the same page belongs in more than one section, add a second placement for the original identity. Have both entries point to the same route.

A page with a template can read its data from a colocated Source. For `guide/install.md`, `guide/install.source.ts` takes precedence over the nearest directory `source.ts`. A companion first matches a record with the page ID, then accepts a single compatible record. A directory Source binds a page by matching its ID.

Set `sourceBinding: { source: "guide/install", record: "server" }` to select a named Source and record explicitly. Set `sourceBinding: null` to turn off automatic binding. Explicit template data can override fields from the record. The rendered page retains Source provenance and access requirements.

A title-only page can get its body from the same Source without a template. Return a record with `replace: { markdown: "Follow the setup steps." }` or another portable Content value. Authored prose takes precedence unless you select a record explicitly. The page keeps its own title, identity and route.

## Review changes across a collection

Run `docs explain` on a generated route before editing. Inspect its identified resource, then compare the content and links with `docs impact`. If an override changes a template section, check a page with the override and one that inherits the default. Check the generated Markdown alongside the browser article.
