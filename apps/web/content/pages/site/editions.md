---
dimensions: { locale: en }
description: "Give readers a separate canonical route for each supported translation or release."
---

# Publish languages and versions

Keep one document identity across editions. For a French translation of an install guide, start with these two files.

```text
content/pages/cli/@locale=en/install.md
content/pages/cli/@locale=fr/installer.md
```

Put `id: install` in the French page's frontmatter. Both pages now belong to `cli/install`. Their routes identify the selected locale. Add an `@version=v2` directory when the instructions also vary by release.

Declare the values readers can choose, including the initial edition, in your configuration.

```ts
import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: defineDimensions({
    locale: { values: ["en", "fr"], default: "en" },
  }),
})
```

Limit a declaration to one section of the site with `scopes[scope].dimensions`. A per-document declaration is useful when only one guide comes in several editions. The edition switcher links the combinations that actually exist.
The dimension named `locale` has language semantics by convention. To use a different project-wide name, give its edition dimension `role: "locale"` and use that name in edition folders and frontmatter. For example, `language: { role: "locale", values: ["en", "fr"], default: "en" }` pairs with `@language=fr`. Theme labels, language switching, search, and canonical alternates follow the semantic role.

The Site sets the page’s HTML language. In React and Next.js, the presented page exposes `page.locale`, and `DocsPage` sets `lang` on its content wrapper. The application’s root layout owns the language of its surrounding interface.

## Review a translation

Run `docs translations --locale fr` to find pages needing attention. Review the French text against the reported source and record the source revision in `translatedFrom` frontmatter. The next `docs check` can then detect a stale translation.

A tab for npm or Bun normally changes one command in the same article. Bind it to a [reading preference](/framework/rendering/) to avoid publishing an entire edition for each package manager.
