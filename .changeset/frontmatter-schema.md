---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/site": minor
---

`frontmatter` in `docs.config.ts` checks every page's frontmatter against a Standard Schema, such as Zod, Valibot or ArkType. You can also give a function that picks a schema per page. A page that doesn't match fails with `DOCS_PAGE_INVALID` and the field's line. The validated fields Docs SDK doesn't read, schema defaults included, become the page's `meta`. Core exports `validateFrontmatter` for other hosts.
