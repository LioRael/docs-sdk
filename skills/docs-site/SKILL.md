---
name: docs-site
description: Create, maintain, migrate or deploy a standalone Docs SDK Site. Use for pages, Include, generated references, component previews, templates, dimensions, navigation, presentation, search and access.
---

# Work in the package that builds the Site

Use existing Markdown and keep IDs. Trace generated pages with `docs explain TARGET`. Follow installed types and `docs guide`. Open only the needed section in `node_modules/@docs-sdk-dev/site/docs/index.md`; fall back to [published Markdown](https://docs-sdk.dev/content/site/authoring/index.md).

- **Share one scalar** (a version, limit, or label): [Value](https://docs-sdk.dev/site/authoring/#share-build-time-values). **Embed or parameterize a passage:** [Include and composition](https://docs-sdk.dev/site/composition/). **Generate many pages:** use Collections, Views and Templates, not copied pages.
- **Generate API, config or Skill references:** [Source adapters](https://docs-sdk.dev/sdk/sources/) or [Skill catalog](https://docs-sdk.dev/site/skills/). Use the owning schema, declaration or `SKILL.md` instead of handwritten facts.
- **Preview the same component in different frameworks:** [registered native examples and variant previews](references/site.md#component-previews). The selector, preview and portable Markdown must agree. For app-owned routes use `docs-framework`.
- **Switch framework, package manager, language or version:** [Context and editions](references/editions.md).
- **Change navigation, related links, theme or search:** [Site patterns](references/site.md). For metadata and social images: [metadata](references/metadata.md).
- **Start, migrate, protect or ship:** [Setup](references/setup.md), [Migration](references/migrate.md), [Access](references/access.md) or [Deployment](references/verification.md).

Run `docs check --changed` with a baseline, otherwise `docs check`. Build and inspect changed output; test allowed and denied access.
