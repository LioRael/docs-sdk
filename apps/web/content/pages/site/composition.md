---
dimensions: { locale: en }
description: "Reuse document structure, surface a filtered collection, and keep one editable source for the prose."
---

# Reuse content across a site

Include a reusable document or MDX fragment when readers need the same instructions inline. Pass a per-page label through the Include’s `with` prop; the shared fragment declares `props.label` and keeps its source and access policy.

```mdx
<Include src="./_shared/note.mdx" with={{ label: "Maintainers" }} />
```

Templates share structure. Collections group or generate pages. Views sort or filter pages.

| What changes                                       | Where to edit                                     |
| -------------------------------------------------- | ------------------------------------------------- |
| The words of an ordinary guide                     | Its Markdown, MDX or structured document          |
| The layout of repeated generated sections          | The Template declaration                          |
| Which discovered records can produce documentation | The source selection or Collection predicate      |
| Where readers find a guide                         | Folder metadata, a navigation placement or a View |
| A rendering rule in one native host                | The host's View or theme renderer                 |

Use [Value](/site/authoring/#share-build-time-values) for one shared value, such as a support window used in several pages. Use Include for a paragraph, a set of steps, an interactive fragment or a passage that takes inputs. Keep ordinary one-off prose in its page.

## Pass a label to an included MDX fragment [#include-a-reusable-document]

Put the reusable MDX block in `_shared/note.mdx`. Declare `label` under `props` and render it as `{{props.label}}`. The underscore folder keeps the shared file from becoming its own page.

```mdx title="content/pages/guide/_shared/note.mdx"
---
title: Shared instructions
props:
  label:
    type: string
---

Finish setup for {{props.label}}.
```

In sibling pages `guide/start.mdx` and `guide/admin.mdx`, include the same relative file. Pass a different `label` in each page's `with` object:

```mdx title="content/pages/guide/start.mdx"
<Include src="./_shared/note.mdx" with={{ label: "Readers" }} />
```

```mdx title="content/pages/guide/admin.mdx"
<Include src="./_shared/note.mdx" with={{ label: "Admins" }} />
```

Editing the shared passage updates both pages. If the shared file is also published as a standalone page, provide a default for each required prop. Use an explicit `key` when an Include's anchor prefix must remain stable.

Local State is separate from inputs. Declare `state: { count: 0 }` and `derivedState: { total: state.count }` in frontmatter, then use `bind:value="state.count"` on a registered control. Derived fields are read-only. Use [Context](/sdk/context/) for shared values.

Pinned package Includes accept `with` on exports with `component: true` or `component: { file }` for a shared MDX source. Register its controls in the consumer. Island mounts expose `snapshot()` and `restore(snapshot)` for local State.

## Generate a release guide

Follow [Generate reference documentation](/framework/generation/#give-repeated-pages-a-structure) to define a template keyed by section IDs. Bind new pages through the `template` and `data` fields in frontmatter. Keep ordinary pages as single files.

Place a generated page by its document ID in folder metadata. If the same page belongs in more than one section, add a second placement for the original identity. Have both entries point to the same route.

A page with a template can read its data from a colocated Source. For `guide/install.md`, `guide/install.source.ts` takes precedence over the nearest directory `source.ts`. A companion first matches a record with the page ID, then accepts a single compatible record. A directory Source binds a page by matching its ID.

Set `sourceBinding: { source: "guide/install", record: "server" }` to select a named Source and record explicitly. Set `sourceBinding: null` to turn off automatic binding. Explicit template data can override fields from the record. The rendered page retains Source provenance and access requirements.

A title-only page can get its body from the same Source without a template. Return a record with `replace: { markdown: "Follow the setup steps." }` or another portable Content value. Authored prose takes precedence unless you select a record explicitly. The page keeps its own title, identity and route.

## Review changes across a collection

Run `docs explain` on a generated route before editing. Inspect its identified resource, then compare the content and links with `docs impact`. If an override changes a template section, check a page with the override and one that inherits the default. Check the generated Markdown alongside the browser article.
