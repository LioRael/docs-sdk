---
dimensions: { locale: en }
description: "Write a page, hide a draft from search, or show an interactive component preview in Markdown or MDX."
---

# Write a page

Put a file in your documentation content folder. For example, `content/guide/recovery.md` becomes `/guide/recovery/`. Run `docs dev` to preview a Docs Site. Use `docs dev --ssr` to render pages on request during development.

Use `index.md` or `index.mdx` for the directory landing page. In both `content/guide/` and `content/pages/guide/`, it publishes at `/guide/` with the document ID `guide/index`. Existing URLs such as `/guide/index/` redirect to the landing page when the URL is available. Set `route: /guide/index/` to keep that URL as the canonical route. A file named `page.md` is published at `/guide/page/` like any other named page.

| Format      | Use it for                                                                |
| ----------- | ------------------------------------------------------------------------- |
| `.md`       | Prose, code samples, links and images                                     |
| `.mdx`      | Prose with supported content components, such as callouts, tabs and steps |
| `.doc.json` | Structured content written by an editor, integration or generator         |
| `.ts`       | Type-safe semantic content built from data or shared fragments            |
| `.tsx`      | A native component page, a semantic module, or both                       |

Use `pageDiscovery` in a configured project to include, exclude or map project-relative paths. Keep helpers inside an underscore-prefixed folder such as `content/_components/`. Give each document and edition one owning source file. If two authored files resolve to the same route, fix the collision in the source tree.

## Hide a draft from search and public pages [#hide-a-draft]

Add `draft: true` to the frontmatter of a Markdown or MDX page to hide it from public builds and search. The draft stays visible in local development.

```md
---
draft: true
---

# Preview the next release
```

Open the draft with `docs dev`. After `docs build`, confirm the page is absent from public routes, the search index and Markdown. Set `draft` on a JSON document or generated record, or in a TypeScript page’s `meta` export. Public builds also omit record-owned draft assets. Public pages cannot include a draft.

## Share defaults in a folder

Add `_meta.ts` or `_meta.json` beside related pages. Its `defaults` apply to the folder and each descendant. A page can still set its own template, layout, dimensions, references, visible components, metadata schema, and navigation visibility.

```ts title="content/reference/_meta.ts"
import { defineMeta } from "@docs-sdk-dev/site/config"

export default defineMeta({
  defaults: {
    layout: "full",
    navigation: { hidden: false },
    dimensionDefinitions: {
      channel: { kind: "preference", values: ["stable", "preview"], default: "stable" },
    },
  },
})
```

Values from the closest folder win. Dimensions and context values merge by key. Use `null` to clear an inherited ordinary setting, or to remove one dimension or context value by key. Edition folders retain the version or locale in their path. Lists of references or allowed components replace the inherited list. A named `metadataSchema` selects a Standard Schema from `metadataSchemas` in the project config.

Access rules from every enclosing scope must pass. A context default uses a declared key, and `locked` keeps descendants from changing that value. Folder metadata can narrow existing grants and never creates new grants. Use `docs explain /reference/recovery/` to see which source contributed a default.

Put page-specific defaults in a `guide.meta.ts` or `guide.meta.json` file beside `guide.md`. A TypeScript file default-exports a serializable object. Frontmatter overrides ordinary defaults. Access requirements from the companion, document and enclosing folders accumulate. Declare each section’s access in one place.

## Share build-time Values

Put shared JSON values in `value.ts` or `value.json`. The root file applies to the project. A file under `content/` or any ancestor folder applies to its pages. A companion such as `setup.value.json` applies to `setup.md` or `setup.mdx`. The nearest declaration replaces each matching key, including objects and `null`.

```json title="content/guides/setup.value.json"
{
  "version": "1.2.3",
  "registry": { "name": "npm" }
}
```

Use a bare reference in prose, or select a field explicitly. For MDX, use `<Value ref="registry#name" />` to read a field. Configured data, reading preferences and include parameters still use their explicit namespaces.

```markdown
Install version {{version}} from {{registry#name}}.
```

A TypeScript file default-exports the same JSON shape and runs with the project's trusted build configuration. Its imports are subject to the captured project inputs. Any value printed in a document can appear in the published Markdown, search, and agent output. Register trusted calculations with `values.computed`. Use `{{compute.name}}` for a calculation with no inputs or `{{compute(name,{"version":"v2"})}}` to pass JSON inputs.

## Generate pages from dynamic folders

Name a folder `[product]` to give it a route parameter. List the allowed keys in that folder's `_meta.json`. A key is the stable identity component. Set a separate slug when the URL should use a different spelling.

```json title="content/products/[product]/_meta.json"
{
  "params": {
    "product": [{ "key": "toolkit", "slug": "ui" }, "cli"]
  }
}
```

A nested folder can enumerate records from a local Source. The Source receives the stable ancestor keys in `routeParameters`. Its record IDs become stable keys, and an optional record slug becomes the URL segment.

```json title="content/products/[product]/[version]/_meta.json"
{ "params": { "version": { "source": "./source.ts" } } }
```

```ts title="content/products/[product]/[version]/source.ts"
import { inlineSource } from "@docs-sdk-dev/core/sources"

export default inlineSource(({ routeParameters }) => {
  const id = routeParameters?.product === "toolkit" ? "v2" : "v1"
  return [{ id, title: id, data: {} }]
})
```

When a Source already lists complete combinations, add `"routeTuples": { "source": "./source.ts" }` to the leaf folder’s `_meta.json`. Each record supplies all the path parameters in `data.params` as stable strings or objects with `key` and `slug`. The same combinations apply to the pages under that folder. Tuples enumerate every parameter in the path, so `params` cannot also list values or a Source for those parameters.

Run `docs typegen --project > docs.generated.d.ts` and use type-only imports to check document links, anchors, dynamic route parameters, scoped Values, and template and Source data. Component props, templates, and Sources use an explicit portable JSON Schema or a compatible Standard JSON Schema converter. The generated types distinguish authored component props and template inputs from validated template data and Source records. A configured Source can validate and transform the raw records returned by its loader. Convention-discovered TypeScript resources can also keep the types from a runtime validator or a typed Source. Use `DocumentValues<"/guide/install/">` and `DocumentTemplate<"/guide/install/">` for the effective Values and template on that route. Use `DocumentSourceBinding` and `DocumentSourceData` with a bound route to get the selected Source and record or its data type. Document links check anchors against their own route and edition. Use `RouteParameters<"/catalog/ui/v1/">` for that route's exact parameter types. If `ui` is the URL alias for the stable key `kit`, the parameter type remains `kit`.

To use a route parameter as an edition, specify the declared dimension in that parameter's configuration. For example, `"release": { "dimension": "version", "values": ["v1", "v2"] }` uses the parameter in the URL and the `version` dimension in the document identity. Ordinary parameters continue to distinguish separate documents. When route tuples supply the values, declare only the dimension, such as `"params": { "release": { "dimension": "version" } }` beside `routeTuples` or in an ancestor folder's `_meta.json`.

Put `index.md` inside the folder for its landing page, or add a named page such as `installation.md`. An empty Source result publishes no pages for that binding. In Markdown, `{{resource.route#params.product}}` reads the current stable product key. Relative links between pages in the same binding resolve to their generated URLs. The physical source file and nearby Values, templates and metadata still control authoring.

For TypeScript code in the same project, import `DocumentId`, `DocumentRoute` and `DocumentScope` from `.docs-sdk/project.d.ts`. Site regenerates these declarations after a successful build. `DocumentRoute<"guide/start">` includes the published paths of that document's editions. Run `docs explain /guide/start/` to inspect the route and its source binding.

To diagnose a heading link, run `docs explain "/guide/start/#installation" --format json`. The `anchor` result checks the compiled heading, section or explicit anchor in the selected reading context. You can pass a mounted path or an absolute URL on the configured Site origin, including its `ctx.*` or `pm` query parameters.

## Write prose

For a callout, start a blockquote with `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]` or `> [!CAUTION]` on its own line. Put an ordered list after `> [!STEPS]`, or fenced code blocks with distinct titles or languages after `> [!CODEGROUP]`. Leave a quoted blank line before the list or code blocks. These render like the corresponding MDX components.

```markdown
# Restore a backup

Download the archive for the release you want to restore.

## Check the archive

Compare its SHA-256 digest with the checksum in the release notes.
```

The second heading links to `/guide/recovery/#check-the-archive`. Add a `description` in frontmatter to supply a search summary. Use a supported MDX block when readers need a callout or a set of steps. Keep shared assets in `public/` and link to them with site-root paths such as `/images/restore.png`.

For a page that uses a template, name a nearby file with the document's stem and the section ID. For example, `recovery.setup.section.mdx` (or `.section.md`) replaces the `setup` section of `recovery.md`. The companion is part of the document and uses its own path to resolve links and assets. An explicit `replace` or `omit` in the document's section configuration takes precedence. To add a section the template does not declare, give it a `position` beside an existing section.

Custom frontmatter such as `author` or `difficulty` is available to templates and structured queries. Select fields with `showMetadata` when readers should see them. Use [content derivation](/site/editions/) for documents that follow another source, and [metadata](/site/metadata/) for presentation and custom fields.

## Show an interactive component preview [#interactive-component-preview]

Put `counter.solid.tsx` beside a page and give it a default component export. Use `<Example ref="./counter" />` in MDX or a `:::example ./counter` block closed by `:::` in Markdown. The reference resolves from the file that contains it. The example file creates no page route. The same stem can have React, Vue or Svelte implementations. Declare a `framework` preference in `_meta.json` or your project config to set the initial implementation and let readers switch between available variants.

## Keep images and downloads beside a document

Link to captured images and downloads with paths relative to the document that contains the link. For example, `![Receiver diagram](./images/receiver.svg)` and `[Checklist](./receiver.txt)` publish those files and record where they came from. A reviewed `docs move` updates the relative links when the document moves to another directory. Put independent site-wide files in `public/` when they need a stable URL.

## Build a semantic page in TypeScript

Save this as `content/guide/installation.ts`. The default export uses the same structured content and projection pipeline as a native JSON document.

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = {
  title: "Install the CLI",
  description: "Create and build your first documentation site.",
}

export default content.group([
  content.heading("Create a project"),
  content.code("npm create docs-sdk@latest", "sh"),
  content.paragraph("Run the generated project's development command."),
])
```

A single block, an array of blocks or a group can be the default export. Use ordinary TypeScript to build blocks from typed records or import a shared fragment. Import a scoped `content` builder if your project has [registered content types](/framework/extensions/). Its schema, projection and renderer are shared with other authoring formats. Declare stable block IDs when a reference must survive text edits. The same semantic file works in Solid, React and Next.js.

## Render a native page

Save a default component in a `.tsx` file. This Solid example inherits the default Docs Site shell. Set `interactive` when a Solid view needs hydration. A static view renders on the server and its component does not enter the browser's page-module bundle.

```tsx
import { createSignal } from "solid-js"

export const meta = { title: "Retry playground" }
export const interactive = true
export const projection = {
  markdown: "Try changing the retry limit in the web playground.",
}

export default function RetryPlayground() {
  const [limit, setLimit] = createSignal(3)
  return (
    <button type="button" onClick={() => setLimit(limit() + 1)}>
      Retry limit: {limit()}
    </button>
  )
}
```

Export `layout = "full"` for the theme's full-width page or `layout = false` for your own page shell. A named `Layout` export can compose the host's existing layout regions. In a React host, write the view in React. With Next.js App Router, keep the page as a Server Component where possible and put interactive UI in a separate `"use client"` component. See [web hosts](/framework/hosts/) for the host setup and request boundaries.

### Customize the Islands homepage

New standalone Sites include `content/pages/index.tsx`. Edit its title, description and links. To add the three-panel layout, set `previews.desktop` and `previews.mobile` to images with `src`, `alt` and, optionally, `darkSrc`. Use public asset URLs. Either preview can be omitted without leaving an empty panel. On tablets the desktop preview takes priority, and on small screens the mobile preview takes priority. With one preview configured, it remains visible on all screen sizes.

Import `renderLandingHero` from `@docs-sdk-dev/site/landing` and import `@docs-sdk-dev/site/landing.css` on that route. Give the surrounding element `data-docs-islands-landing`. Render the returned HTML with Solid's `innerHTML` or React's `dangerouslySetInnerHTML`; the helper escapes its input and does not require hydration. Add your own sections below the hero. Keep the page's metadata and Markdown projection up to date so search and agent readers see the same introduction. Existing sites opt in by editing their own home route; no theme setting replaces it. Override `--docs-landing-action`, `--docs-landing-action-hover` and `--docs-landing-preview` in your site styles to change the landing palette.

Set `entrance: true` in the `renderLandingHero` options to animate the visible panels above 760px when readers open the homepage directly or reload it. Use `entrance: false` or omit the option for a static entrance. The panels also stay still on smaller screens, on history navigation, and when the reader prefers reduced motion.

## Combine a view with semantic content

Export `body` for the canonical content and render it through the host's `Content` component. The compiled body supplies the same heading anchors and projections to the reader, search and Agent tools. Keep section order and anchor visibility consistent in the view.

```tsx
import { content } from "@docs-sdk-dev/core/content"
import { Content } from "@docs-sdk-dev/solid"

export const meta = { title: "Retry a request" }
export const body = content.group([
  content.heading("Set the limit"),
  content.paragraph("Start with three retries and increase the delay after each failure."),
])

function RetryExample() {
  return <aside>Try a request with your project's retry settings.</aside>
}

export default function RetryGuide() {
  return (
    <div>
      <Content content={body} />
      <RetryExample />
    </div>
  )
}
```

In React and Next.js, the view receives the compiled body as its `children`. Type the props with `NativePageProps` from `@docs-sdk-dev/react`. The `document` prop supplies the public title, route and identity. Use the host's `Content` renderer for additional semantic fragments. Pass a scoped registry's `projections` when a detached fragment uses registered content types.

```tsx
/** @jsxImportSource react */
import type { NativePageProps } from "@docs-sdk-dev/react/server"

export default function RetryGuide({ children }: NativePageProps) {
  return <div className="retry-guide">{children}</div>
}
```

## Give an existing page a custom view

Put `recovery.render.tsx` beside `recovery.md` to replace its body in Site or Next.js. The route, title, surrounding layout and portable content still come from the document. Render the original body with the component's `children` prop. Keep the document's heading anchors available in the rendered body.

Attach a view to an existing source in `docs.config.ts`. The source keeps its route, title, editions and semantic body. The view renders the original body using `<Content />` in Solid or `children` in React.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  pages: [
    {
      id: "recovery",
      scope: "guide",
      title: "Recovery",
      file: "content/recovery-body.md",
      nativeView: { module: "site/recovery-view.tsx", layout: "full" },
    },
  ],
})
```

For a wholly native view, use `projection.markdown` to give readers a portable description. Use `body` for facts or instructions that should appear consistently across outputs. Published projections describe the authored content. The browser may show additional state as the reader interacts with the view. When a static Solid page has no portable content, Site search can index visible headings with explicit, unique IDs from its rendered HTML. These results are marked as Web observations. Portable Markdown still needs an authored projection.

For access-controlled content, keep a semantic `body` or portable projection. The standalone Solid Site renders that authorized projection for protected routes. Next.js can also render a protected Server Component through its [request-scoped loader](/framework/hosts/#reuse-a-host-session).

Run `docs check` and `docs build` after editing. Open the page and test its links and interactive controls, then compare the result with `docs read` or `docs context`. TypeScript authoring executes trusted project code during the build. Keep secrets and server-only imports outside browser-bound components. Reader and Agent lookups can use published data without loading the project source.

## Move and rename content

Run `docs move /guide/install/ get-started/install` to preview a file move. Docs SDK keeps the document's logical ID, checks the new route, and rewrites static links and affected navigation anchors it can resolve. The preview includes exact file edits, route changes, a semantic impact summary, and findings to review. When external links need to keep working, add `--redirect` to the preview and apply commands.

Apply the reviewed move with `docs move /guide/install/ get-started/install --apply <review>`. Use the review digest printed by the preview. A concurrent source edit invalidates the review. To restore the previous file contents after an applied move, run `docs rename undo <review>` before editing those files again.

The same preview and apply flow supports local resource IDs, context keys, and dimension values.

```sh
docs rename resource template:reading daily
docs rename context project-goal reading-goal
docs rename dimension en-us en --dimension locale
```

Literal references can be updated in their owning files. Generated records, computed definitions, and external packages may require editing their inputs. A move that changes effective access or context locks is rejected. Preview and apply use the local project, and `docs build` publishes the reviewed result.
