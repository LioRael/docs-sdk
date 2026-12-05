---
dimensions: { locale: en }
description: "Choose a generator for OpenAPI or TypeScript and add templates only when records need shared structure."
---

# Generate reference documentation

The OpenAPI preset builds operation pages from a service description. The TypeScript preset reads public declarations from project source or an installed package.

For an HTTP service, store the versioned OpenAPI specification alongside the project. Give each operation a stable `operationId` and a summary. Default-export the preset from `content/extensions/http.extension.ts`.

```ts
import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default apiReferencePreset("content/api/openapi.yaml", { scope: "api" })
```

The generated pages describe operations, parameters and responses, with source locations for the underlying facts. A change to a schema can affect several operations. Use `docs impact` before publication to see which references depend on it.

Operations with an absolute HTTP or HTTPS server URL get a **Try it** panel in the default Site, React, and Next.js hosts. The panel loads on the operation page and sends requests from the reader’s browser. The API server must allow requests from the documentation origin. Credentials stay in the panel for the current page. Set `tryIt: false` on `apiReference` to omit the panel.

Follow the [backup API example](/framework/api-reference-example/) to see an operation from a captured specification in this manual’s published reference.

## Document a TypeScript library

Use `sdkReference` when exported declarations are the subject of the documentation. To document installed packages, add an extension such as `content/extensions/api.extension.ts`.

```ts
import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({
  scope: "api",
  modules: {
    "@docs-sdk-dev/reader": { title: "Reader", exports: ["createReader", "openDocs"] },
    "@docs-sdk-dev/site/config": { id: "site-config", title: "Site", exports: ["defineConfig"] },
  },
})
```

Each entry produces one page with declarations and traceable symbol facts. Use `modules: ["@docs-sdk-dev/reader"]` to include all exports of an entry. An explicit `id` keeps its page and symbols stable when you change the entry. A missing entry or selected export fails the build. Use `sdkReference({ entry: "src/index.ts" })` to generate one page per export of your own source. For component props, use `componentLibrary`. [Generated API reference](/reference/api/)

To publish a command table from the installed Docs SDK CLI, default-export `cliReference()` from an extension resource. The preset reads the same registry as the CLI and includes utility commands, accepted argument forms and operation summaries. [Generated command catalog](/reference/cli/commands/)

Use `includeMembers: true` in the `modules` form to list the resolved public members below each declaration. The default reference keeps the emitted signatures. Member rows preserve overload order and show optional properties and documented defaults.

## Give repeated pages a structure

A template defines named sections and builds each section from a record. For a release history, two sections might describe changes and migration steps. Keep the section IDs stable even if their display names change. Extend a template to reuse its sections and add project-specific guidance. A handwritten edition of a generated page can take ownership of its prose while preserving the underlying extracted facts.

A generated resource is appropriate when a second artifact must be derived from an input and checked against it. Inspect the plan, input revisions and declared outputs before materializing the candidate. An ordinary page or a collection of existing documents needs neither a generator nor a template.

Create `content/releases/release.template.ts` with the shared sections. Section keys become stable IDs. A string is Markdown, and a function can read typed entry data. A section object adds metadata such as a heading or required content.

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

## Keep edition text next to its definition

Place `release.data.json` alongside `release.template.ts`. Put a complete translated data object in `@locale=fr/release.data.json`. A path can include several dimension selectors, such as `@locale=fr/@platform=web/`. The most specific matching file supplies the data. When no translated file matches, the template uses the unqualified file. A template schema validates the selected data with any top-level values supplied by the page.

The reference presets accept a `messages` path for captured edition data. Use stable symbol IDs for TypeScript descriptions, operation IDs for CLI summaries, and stable operation or schema fields for OpenAPI descriptions. Keep the original OpenAPI schema as the source of interface structure.
