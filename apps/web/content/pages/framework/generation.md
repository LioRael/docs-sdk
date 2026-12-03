---
description: "Choose a generator for OpenAPI or TypeScript and add templates only when records need shared structure."
---

# Generate reference documentation

The OpenAPI preset builds operation pages from a service description. The TypeScript discovery preset later in this guide uses the source distribution.

For an HTTP service, store the versioned OpenAPI specification alongside the project. Give each operation a stable `operationId` and a summary. Register the preset in `docs.config.ts`.

```ts
import { apiReference } from "@docs-sdk-dev/openapi"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  collections: read => [
    apiReference({ id: "http", scope: "api", spec: "content/api/openapi.yaml" }, read),
  ],
})
```

The generated pages describe operations, parameters and responses, with source locations for the underlying facts. A change to a schema can affect several operations. Use `docs impact` before publication to see which references depend on it.

## Document a TypeScript library

Use `sdkReference` when exported declarations are the subject of the documentation. Select the names you want to support and point the preset at the public entry file. For component props, use `componentLibrary` instead.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"
import { sdkReference } from "@docs-sdk-dev/typescript"

export default defineConfig({
  presets: [sdkReference({
    entry: "src/index.ts",
    scope: "api",
    exports: ["createClient", "ClientOptions"],
  })],
})
```

The entry must actually export those names. The [official API reference](/reference/api/) reads installed declaration entries using the same TypeScript provider's lower-level extractor.

## Give repeated pages a structure

A template defines named sections and builds each section from a record. For a release history, two sections might describe changes and migration steps. Keep the section IDs stable even if their display names change. Extend a template to reuse its sections and add project-specific guidance. A handwritten edition of a generated page can take ownership of its prose while preserving the underlying extracted facts.

A generated resource is appropriate when a second artifact must be derived from an input and checked against it. Inspect the plan, input revisions and declared outputs before materializing the candidate. An ordinary page or a collection of existing documents needs neither a generator nor a template.

Create `content/templates/release.template.ts` with the shared sections. Section keys become stable IDs. A string is Markdown, and a function can read typed entry data. A section object adds metadata such as a heading or required content.

```ts
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate<{ changes: string }>({
  sections: {
    changes: {
      title: "Changes",
      content: ({ data }) => data.changes,
    },
    upgrade: {
      title: "How to upgrade",
      content: "Build and test your site before deploying.",
    },
  },
})
```

Use `template: release` and `data: { changes: "Added a search filter." }` in page frontmatter. SDK discovery infers the template ID and source path from the filename. Set an explicit ID if you need it to survive a rename. If the page has prose, it appears before the generated sections. Declare a `body` section or set the page's `sectionOrder` to place it elsewhere.

Use `content.tabs({ bind: key, items })` to bind panels to a finite string context key. The key must be registered with a Tabs read and write grant. Panel callbacks can read other granted keys through `context.get(otherKey)`. Both the key shorthand and an explicit `value.bind(value.context(key))` use the same binding and permission checks.
