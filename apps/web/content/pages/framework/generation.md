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

For a package with many entry points, use `sdkReference({ packages: ["@example/client"] })` to discover typed exports from its installed package manifest. Provide `modules` overrides only for entries that need a custom title, an existing route ID, or exclusion (`false`). Use explicit `modules` for packages with wildcard exports. To split a large entry, give its override `topics` with distinct IDs, localized titles, and export lists that cover each public name exactly once. Set `topicRouteStyle` to match the project’s edition URL style when it differs from the default. The entry page remains an index with its old symbol anchors.

To publish a command table from the installed Docs SDK CLI, default-export `cliReference()` from an extension resource. The preset reads the same registry as the CLI and includes utility commands, accepted argument forms and operation summaries. [Generated command catalog](/reference/cli/commands/)

Use `includeMembers: true` in the `modules` form to list the resolved public members below each declaration. The default reference keeps the emitted signatures. Member rows preserve overload order and show optional properties and documented defaults.

## Publish a component library

Run `bunx create-docs-sdk my-docs --components` to start with a working Badge. Install the dependencies, run `bun run dev` and open `/components/`. Change **Props** on the Badge page, then check the rendered label. Replace the exports in `src/index.ts` with your library’s public exports.

In an existing project, install `@docs-sdk-dev/typescript` and add `content/extensions/components.extension.ts`.

```ts
import { componentDocs } from "@docs-sdk-dev/typescript/component-docs"

export default componentDocs()
```

Discovery checks the project and its package workspaces for public package exports or an index module. For a manifest pointing to unbuilt output, set `entry: "src/index.ts"`. Use `packageJson` for a package with resolvable exports. The generated import uses the resolved public entry. Installation instructions require a non-private package with a known public specifier.

Export a component that returns JSX. Put its summary in JSDoc and describe properties on their declarations. Document defaults with `@default`. Beside `badge.tsx`, put a default-exported example in `badge.example.tsx`.

```tsx title="src/badge.tsx"
export function Badge(props: { label: string }) {
  return <strong>{props.label}</strong>
}
```

```tsx title="src/badge.example.tsx"
import { Badge } from "./badge"

export default function Example() {
  return <Badge label="Beta" />
}
```

A single JSX element with literal props can supply editable controls. A wrapped example runs as written. Without an example the page still publishes its reference. Set `framework: "react"` or `"solid"` when the package dependencies leave the runtime ambiguous. For a registered example with several framework implementations, set `overrides: { Badge: { example: { ref: "badge" } } }`. This manual’s [PreviewLabel](/framework/components/examples/preview-label/) uses a registered example and a source-derived Props table.

Use `entry` globs with `exclude` for file selection. Use `select` for named exports, `classify` for factories and `map` for stable IDs and titles. Separate groups by scope, such as `components/forms` and `components/layout`, and set `catalog: false` on each to share a `componentCatalog("components")` view. For open-ended HTML attributes use `props: "local"` for project declarations or select specific names with `props: { Badge: ["label"] }`.

Use `from` to supply a custom source. Keep `componentReference` for curated Solid collections with per-entry examples and accessibility guidance. Use `componentDocs` to discover public exports.

## Share component identities across React and Solid

When imports, props or examples vary by framework, declare an edition dimension and place its selector in the navigation. This example calls the dimension `renderer`.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: { renderer: { values: ["solid", "react"], default: "solid" } },
  site: { theme: { navigationPreset: "sidebar", chrome: { selectors: ["renderer"] } } },
})
```

For workspace packages named `@kit/solid` and `@kit/react`, each with its own unambiguous runtime dependency or peer dependency, use `componentDocs({ framework: { dimension: "renderer" } })`. Matching package families, public subpaths and export names share an ID. Give each package its own `badge.example.tsx`. Switch editions in the catalog and check the installation command, props, example and source. A component available in only one framework gets only that edition.

To add Vue or Svelte, include `"vue"` or `"svelte"` in the dimension values. Expose a typed public entry for each package. For example, export a Vue `Badge` typed as `FunctionalComponent<Props, Events, Slots>` from `badge.ts`. For Svelte 5, re-export `Badge` from `badge.svelte` with a companion `badge.svelte.d.ts` that declares `Component<Props>`. Provide the actual `badge.example.vue` or `badge.example.svelte` next to the declaration. Install the matching runtime and Vite plugin (`vue` with `@vitejs/plugin-vue`, or `svelte` with `@sveltejs/vite-plugin-svelte`). Site runs these examples as written. JSX controls require an editable JSX example and an executable entry.

Check **Events** and **Slots** for the Vue component's typed maps. Callback props and Svelte snippets remain in **Props**. In a custom template, read `data.component.props` for each prop’s `role` and the `variants` of string literal unions. Use `@event`, `@slot` or `@variant` on a prop declaration to make its purpose explicit. A raw single-file component needs a TypeScript entry or a custom source for extraction.

For unrelated package names or ambiguous dependencies, specify the public entries. This extension pairs React’s `StatusBadge` with Solid’s `Badge` under `badge` and adds the package name after the preview. Explicit entries pair matching IDs. Return distinct IDs in `map` for namesakes with different meanings.

```ts title="content/extensions/components.extension.ts"
import { markdown } from "@docs-sdk-dev/core"
import { extendTemplate } from "@docs-sdk-dev/core/authoring"
import { componentDocs, componentDocsTemplate } from "@docs-sdk-dev/typescript/component-docs"

export default componentDocs({
  framework: {
    dimension: "renderer",
    solid: { packageJson: "packages/solid/package.json" },
    react: {
      packageJson: "packages/react/package.json",
      map: ({ name }) => (name === "StatusBadge" ? { id: "badge", title: "Badge" } : {}),
      overrides: { StatusBadge: { sections: { usage: { title: "React import" } } } },
    },
  },
  template: extendTemplate(componentDocsTemplate, {
    id: "library",
    source: "content/extensions/components.extension.ts",
    order: ["preview", "support", "props"],
    sections: [
      {
        id: "support",
        title: "Package",
        build: ({ data }) => (data.packageName ? markdown(data.packageName) : null),
      },
    ],
  }),
})
```

Use `templateConfig` for shared section order and `overrides.Badge.sections` for one component. Framework overrides take precedence over shared overrides, followed by overrides in `editions`. Replace the whole template through `template`, or author the matching document in Markdown, JSON, TS or TSX. Rebuild after renaming or removing an export and check the catalog, Markdown and manifest for stale routes.

## Connect Storybook and shadcn

Set `storybook: { index: "stories/index.json", url: "https://stories.example.org/", examples: { "badge--default": "badge-demo" } }` in `componentDocs`. Matching `componentPath` values link stories to the declaration. The optional `examples` map associates a story ID with a registered Docs SDK example. When one file exports several components, choose the example in the component’s `overrides` instead. The build never imports or runs story modules.

Set `registry: "registry.json"` to show the owning item and its dependencies by file path. If you publish item JSON files in an HTTPS directory, use `registry: { index: "registry.json", url: "https://example.org/r/" }` to include the corresponding shadcn command. The build does not install items.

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

Set `when` on a template section to show it for particular reading preferences or editions. If the project declares a `framework` Dimension with `react` and `next`, use the following template:

```ts
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate({
  sections: {
    overview: "Follow the installation steps for your host.",
    server: {
      title: "Server integration",
      when: { framework: "react" },
      content: "Use the server entry point in your host application.",
    },
  },
})
```

The section appears in the outline and Markdown for matching readers, whether a page selects the template directly or a Collection generates it. JSON templates accept the same condition. Use `["all", ...]`, `["any", ...]` or `["not", condition]` to combine rules. A match against `null` checks that the Dimension is absent. Use [access rules](/site/access/) for material that requires authorization.

In a plain Markdown page, put the same selection in a top-level directive.

```md
:::when{framework="react"}

Use the server entry point in your host application.

:::
```

## Keep edition text next to its definition

Place `release.data.json` alongside `release.template.ts`. In `@locale=fr/release.data.json`, write the fields that change. Each path is an array of object keys. A replacement may be a whole array or object. A template schema validates the resolved data together with any top-level fields supplied by the page.

```json
{
  "$overlay": [
    {
      "path": ["changes"],
      "from": "Added a search filter.",
      "value": "Ajout d’un filtre de recherche."
    }
  ]
}
```

An optional `from` pins the value in the original field. When that value changes, the build reports `DOCS_OVERLAY_STALE` with the file and field. Review the replacement before updating the pin. Other fields keep their existing pins. A path can include several dimension selectors, such as `@locale=fr/@platform=web/`. Independent field edits compose. When selectors overlap on a field, the more specific selector wins. If neither is more specific, declare the combined selector for that field. Unset fields inherit the complete matching data object, or the unqualified data when no edition supplies a complete object.

The TypeScript, CLI and OpenAPI presets accept a `messages` path for captured edition data. TypeScript uses symbol and member IDs in `descriptions`, CLI uses command or operation IDs in `summaries`, and OpenAPI uses operation and schema field IDs in `fields`. Interface structure still comes from the original schema. Use `readDimensionData` from `@docs-sdk-dev/core/sources` to apply the same rules in an extension. Build data stays on the producer side.

For convention examples, `examples.data.json` supplies a `markdown` object keyed by example ID. Localized editions can reuse the same captured module. Resource publishers can declare `data` with a captured path and schema for metadata keyed by resource ID. A Site can use `resourcePreview` from `@docs-sdk-dev/site/build-profile` to publish a browser module alongside an authored Markdown fallback.
