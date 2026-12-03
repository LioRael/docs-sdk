---
dimensions: { locale: en }
description: "Reuse document structure, surface a filtered collection, and keep one editable source for the prose."
---

# Reuse content across a site

A support handbook may need the same recovery instructions in an operations guide and an onboarding guide. Give the instructions their own stable page or section. Link to it when readers can leave the current page. Include it when readers need the procedure inline and you can preserve its source and access policy.

Use a Template when pages share structure and differ by data. For example, each release can supply its own changes to a shared checklist with the same section IDs. A Collection groups or produces several documents. A View gives documents an ordered presentation, such as the three newest releases or a list filtered to database guides.

| What changes                                       | Where to edit                                     |
| -------------------------------------------------- | ------------------------------------------------- |
| The words of an ordinary guide                     | Its Markdown, MDX or structured document          |
| The layout of repeated generated sections          | The Template declaration                          |
| Which discovered records can produce documentation | The source selection or Collection predicate      |
| Where readers find a guide                         | Folder metadata, a navigation placement or a View |
| A rendering rule in one native host                | The host's View or theme renderer                 |

## Generate a release guide

Follow [Generate reference documentation](/framework/generation/#give-repeated-pages-a-structure) to define a template keyed by section IDs. Bind new pages through the `template` and `data` fields in frontmatter. Keep ordinary pages as single files.

Place a generated page by its document ID in folder metadata. If the same page belongs in more than one section, add a second placement for the original identity. Have both entries point to the same route.

## Review changes across a collection

Run `docs explain` on a generated route before editing. Inspect its identified resource, then compare the content and links with `docs impact`. If an override changes a template section, check a page with the override and one that inherits the default. Check the generated Markdown alongside the browser article.
