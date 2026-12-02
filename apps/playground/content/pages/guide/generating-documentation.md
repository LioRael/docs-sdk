---
description: "Discover source entries, validate template data and overlay generated pages."
---

# Generating documentation

## Collect posts or custom data

Put the following export in `content/collections/blog.collection.ts`. Each matched Markdown file supplies the title, edition, frontmatter metadata and body for a post.

```ts
import { defineCollection, files, postTemplate } from "@docs-sdk-dev/core/authoring"

export default defineCollection({
  id: "blog",
  from: files("posts/**/*.md", { exclude: ["posts/drafts/**"] }),
  template: postTemplate(),
})
```

A custom source can discover entries and extract template data separately. The host provides project-relative file names, glob matching, captured file contents and their revisions. A new snapshot includes added and removed members.

```ts
import { defineCollection, defineSource, postTemplate } from "@docs-sdk-dev/core/authoring"

const flags = defineSource({
  id: "flags",
  discover: ctx => ctx.glob("flags/*.txt").map(source => ({
    id: source.slice("flags/".length, -".txt".length), source,
  })),
  async extract(flag, ctx) {
    return { body: (await ctx.read(flag.source)).text }
  },
})

export default defineCollection({ id: "flags", from: flags, template: postTemplate() })
```

### Share a validated adapter

Use a configured source when consumers need different inputs. Supply Standard Schema validators for the adapter's `options` and each `record`. A `load(options, ctx)` adapter returns `{ records }`. Each record carries its stable `id`, project-relative `source` and `data`. The configured discovery form uses `discover(options, ctx)` and `extract(seed, ctx)` with the same validation. Option failures identify the adapter and field. Record failures identify the source file and record field.

Configure one instance and pass it to each collection that consumes those records. A collection without a template can expose facts through the published Reader; add a template when the data should generate pages. Use a source that supplies a document for existing authored pages. Existing collection functions and Content Providers remain supported. The [source runtime guide](/guide/primitives/) describes input tracking, authorization and cross-snapshot reuse.

### Validate template data

A template's `schema` accepts a Standard Schema validator. Each section receives its validated output, including defaults and transforms. Invalid data reports the authored source and the failing field, such as `data.summary`. Supply `jsonSchema` when tools need a JSON Schema for the fields. Collection inspection exposes it as `template.dataSchema`.

## Overlay a generated page

To change part of a generated page, add a `.doc.json` file under `content/pages`. Its path identifies the target edition. The optional `for` field names another scope and ID in the same edition. A full authored page and an overlay cannot both claim one edition.

```json
{
  "kind": "overlay",
  "for": "blog/news",
  "sections": {
    "body": { "after": { "markdown": "Contact release engineering for rollout details." } }
  }
}
```

The same fields work in MD or MDX frontmatter with `overlay: true`. Use `data` for top-level field replacements and `sectionOrder` for section IDs. A section can also override its title, replace its contents or omit it. Required sections and the template's data schema still apply. Other fields and sections continue to follow their upstream sources.

For a reviewed overlay, copy `origin.upstreamRevision` from the generated document in the published manifest or Dev Inspector into the overlay's `upstreamRevision` field. A changed upstream revision then stops the build for review. Removing an overlay restores its generated page. Removing the target while keeping an overlay reports the orphaned file.

## Install and upgrade a template

Run `docs templates` to list the built-in component, OpenAPI, tutorial, CLI, configuration, changelog, SDK and FAQ templates in `@docs-sdk-dev/core`. Use `docs add template component` to preview an editable copy of the official component template. The generated review digest also works with `docs add template component --apply <review>`. Use `docs templates <package>` to discover templates in another installed package.

An installed npm package can publish data-only templates in its `package.json`. Each section binds a string field from the page or supplies literal Markdown. Set `required` on a field section to report missing data at the page source.

```json
{
  "name": "team-docs-templates",
  "version": "1.0.0",
  "docsSdkTemplates": {
    "tutorial": {
      "id": "tutorial",
      "sections": [
        { "id": "intro", "markdown": "Before you start, install the tools." },
        { "id": "steps", "title": "Steps", "field": "instructions", "required": true }
      ]
    }
  }
}
```

After installing the package with your package manager, preview its template and apply the returned review digest.

```sh
docs add template team-docs-templates tutorial package
docs add template team-docs-templates tutorial package --apply <review>
```

Commit the generated file in `content/templates`. Pages can bind `template: tutorial`. Package mode verifies the installed version and digest at build time. After a package update, repeat the preview and apply commands to accept its new definition. The preview shows the previous pin and candidate definition without importing package code.

Use `copy` in place of `package` to vendor an editable definition. The project can then build without the package installed. Upgrading a locally edited copy reports a conflict and preserves your changes.

## Take ownership of a generated edition

Preview the exact source, destination and changes to section identities before creating a file. Supply the edition dimensions when the page has them.

```sh
docs scaffold preview '{"identity":{"scope":"components","id":"button"},"format":"markdown"}'
```

Choose `markdown` or `json` for an independent authored page, or `overlay` for a small editable file that tracks the generated edition. The preview compiles the candidate and checks that the page keeps its identity and route. `removedSections` lists generated sections whose IDs disappear in the authored page. `flattenedArtifacts` identifies content whose interactive behavior or fact connections may be lost in a static copy.

Choose `markdown`, `mdx` or `json` to materialize the generated edition, or `overlay` to keep an upstream-backed partial replacement. The preview lists removed sections, flattened artifacts and Markdown projection losses with the affected artifact, source and message.

Run `docs scaffold apply` with the same request plus the returned `review` digest to create the file. A changed source requires another preview. The command refuses to replace an existing authored edition. Removing the created file restores generation on the next build.

## Edit with Workbench

Start `docs dev --workbench` and follow **Open Workbench** from a local page. Choose a document to read its source, open the published preview, or inspect its references, evidence and change impact. For a generated document, choose an overlay or an authored copy and review the proposed file.

Edit Markdown, MDX and JSON in the source field. For a native template instance, Workbench also provides a template selector, scalar fields from its declared schema, and section-order controls. Preview compiles the candidate against the current project and shows the old and proposed source alongside affected pages. Save applies the reviewed bytes. After a save, **Restore previous text** prepares a reverse edit for review. Use **Reload source** after an external change to read the current file. Workbench runs only in the local development server.

Use `"format":"mdx"` for an editable MDX page. The exporter preserves code spans and writes literal braces in prose as text. Raw HTML requires an authored projection. Preview compiles the candidate before returning its review digest.

### Replace a template across a project

Set `templateReplacements` in `docs.config.ts` to change both generated entries and individually authored template instances. Identify the original by its exact `source` and `id`; `use` names a discovered template. For example, `{ source: "@docs-sdk-dev/typescript", id: "component", use: "team-component" }` selects the TypeScript component preset. Templates from other sources keep their own definitions. The replacement’s schema, required sections and projection contract apply on the next build. A duplicate selector, unknown source or template, or replacement cycle is a configuration error.

## Derive resource variants

Use a resource provider when one checked-in text file can supply multiple verified representations. For example, add a greeting to `content/greeting.md` and register a transformation in `docs.config.ts`.

```ts
import { resourceProvider } from "@docs-sdk-dev/core/resources"
import { defineConfig } from "@docs-sdk-dev/cli/config"

export default defineConfig({
  providers: [resourceProvider({
    id: "examples",
    sources: [{ id: "snippet:greeting", context: { format: "plain" }, source: "content/greeting.md" }],
    steps: [{
      id: "upper", version: "1", kind: "snippet",
      from: { format: "plain" }, to: { format: "uppercase" },
      transform: text => text.toUpperCase(),
    }],
    targets: [{ id: "snippet:greeting", context: { format: "uppercase" } }],
  })],
})
```

Inspect the path, selected variant, transformation versions, build profile and input revisions before executing the transformation. Use `resources.materialize` with the same request to run it against a snapshot, or `docs build` to publish the declared targets. The standalone Reader resolves the published semantic entity by ID and context.

```sh
docs op resources.plan '{"provider":"examples","id":"snippet:greeting","context":{"format":"uppercase"}}'
```

Declare supporting files in a step's `inputs` and access their captured text through `execution.inputs`. A step can reject unsupported input with `supports`, or fail verification by throwing in `validate`. Authored variants take precedence. Equal-length, equally specific paths produce an ambiguity that lists the alternatives. Missing variants remain unavailable. Changing a transform or validator requires a new step version.

### Inspect resource coverage

Authored matches take precedence. Among shortest derivations, the resolver first selects maximally specific contexts. Explicit integer priorities on the source and steps break ties by their sum. Equal priorities remain ambiguous. Build profiles use the same specificity then priority rules.

Use the provider ID and semantic resource ID from your configuration. Supply only the contexts your consumer uses. The report plans each request without running transformations. Pass the inventory digest from a build to also check which variants the published Reader can open.

```sh
docs resources coverage '{"provider":"examples","id":"snippet:greeting","contexts":[{"format":"plain"},{"format":"uppercase"}]}'
```

Each row reports the plan and, when `expectedInventoryRevision` is supplied, the published fact revision and its provenance or an absent result. Check `matchesWorkingSnapshot` before treating a published fact as evidence for current sources. Pass `expectedSnapshot` on a later materialization to reject intervening changes.

Pass `"verify": true` to execute each available plan against the captured source. The report keeps the output hash or the specific validation failure alongside the published status, so a previous successful release stays distinguishable from a failing working copy.

## Tables and JavaScript modules

Use `dataRecords` for a captured JSON or YAML array of objects, or a CSV file with a header row. Each row needs a distinct string ID. The default columns are `id` and `title`. An omitted title uses the ID. CSV cells are text, including quoted values with commas, quotes or newlines. Supply a Standard Schema as the second argument to validate or normalize the records.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { dataRecords } from "@docs-sdk-dev/core/sources"
import { sdkReference } from "@docs-sdk-dev/typescript"

export default {
  collections: [defineCollection({
    id: "cities",
    from: dataRecords({ source: "sources/cities.csv", id: "slug", title: "name" }),
  })],
  presets: [sdkReference({ entry: "src/public.js" })],
}
```

The independent Reader can query the cities collection. The SDK preset follows JavaScript barrel exports and uses TypeScript's declaration emitter to project JSDoc parameter and return types into the published reference, retaining the original source range and revision.

## Place one source in multiple views

A project with one view can export it directly from `docs.config.ts`. The following example publishes the captured Markdown files and exposes their ordered placement through the published navigation views.

```ts
import { defineView, files } from "@docs-sdk-dev/core/authoring"

const handbook = files("content/handbook/*.md")
export default defineView({ id: "handbook", from: handbook, sortBy: "title" })
```

Declare additional views in the project's `views` array or export one from `content/views/<name>.view.ts`. A view can take a source instance or a collection built from it. Its field filter applies after the collection's filter. Reusing the same source across placements keeps one copy of each authored page. Facts-only placements expose ordered catalog membership under `view/<view-id>` to the pinned Reader.

## Discover runnable examples

Register `examples({root:"./examples"})` in `sources`, or use it as a collection's `from` when the examples need named Reader membership. The default convention reads `<id>.<framework>.<extension>`, including nested IDs. For example, `examples/table/basic.react.tsx` supplies the React variant of `table/basic`. Place it in a document with `<Example ref="table/basic" />`.

```ts
import { discover, examples } from "@docs-sdk-dev/core/sources"

const demos = examples({
  root: "./examples",
  discover: [
    discover.files({
      pattern: "{framework}/{styling}/{id:**}.tsx",
      map: ({ file, captures }) => ({
        id: captures.id,
        module: file,
        when: { framework: captures.framework, styling: captures.styling },
      }),
    }),
    discover.modules({ pattern: "**/example.meta.json" }),
    discover.modules({ pattern: "**/example.meta.ts" }),
  ],
})
```

A custom strategy receives root-relative filenames and a captured reader and can return candidates asynchronously. Supplying `discover` replaces the default convention. Metadata exports an object or array, with paths relative to its own folder. For example, `{id:"table/basic",when:{framework:"vue"},module:"./Table.vue",files:["./rows.ts"],markdown:"Vue table."}` runs the native Vue component and makes both files available in the source panel. Set `export` for a named module export. JSON metadata is portable. TypeScript metadata runs in the trusted project configuration host and can import local helpers. The compiler diagnoses competing modules for an identical ID and context.


## Review and validate a derivation

Use `defineDerivation` from `@docs-sdk-dev/core/resources` to declare input variants, targets, ordered transformations, and an implementation revision. Register the result with `resourceProvider`. Set configuration and environment revision identifiers when either can affect output. Step validators check intermediate text and staged files. A target validator can use `when` to select target contexts, and `inputs` to declare extra files that affect validation.

`await runtime.plan(target, read)` captures a serializable plan without running transformations. Pass the reviewed plan to `runtime.execute(plan, read, signal)` to get a materialized, stale, failed or cancelled record. Steps may stage text files with `host.stage(path, text)`. Run `runtime.validate(plan, output, read)` to check target contracts against staged output independently. The CLI exposes the same operations through `docs resources plan`, `materialize` and `validate`.

For generated template sections, `defineDerivedSection` accepts `inputs(entry)` to select parameters, `dependencies(entry)` and revision identifiers. The generated section records its inputs and the shared generation plan. A template override with an authored replacement keeps its own provenance.

A collection with a registered JSON `templateConfig` permits `section.move` by default. Set `templateOperations: []` on a binding to allow inspection while declining structured edits through that binding. The inspector returns its permitted operations. A denied plan returns `DOCS_TEMPLATE_OPERATION_DENIED` before writing a candidate.
