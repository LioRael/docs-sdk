---
description: "Generate reference pages from Solid source files: input tables, live previews, examples, editions and a shared section order."
---

# Solid reference pages

`componentReference` from `@docs-sdk-dev/solid/component-reference` builds a reference page for each Solid UI element from its source file. The input table, usage line, live preview and example code are read from the code, so they never drift from it.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { componentReference } from "@docs-sdk-dev/solid/component-reference"

export default defineConfig({
  collections: read => [
    componentReference({
      id: "ui", scope: "ui", templateConfig: "content/templates/ui.json",
      entries: [{ id: "tabs", title: "Tabs", data: {
        source: "src/tabs.tsx", export: "Tabs", example: "src/tabs-example.tsx",
        summary: "Switch between related panels.",
        accessibility: "Arrow keys move between tabs.",
      } }],
    }, read),
  ],
})
```

`source` and `export` name the function. Its inputs come from the function's local interface, with each field's JSDoc comment as its description. `example` is a file that renders it: the page shows the example live and as code.

## Sections

The preset writes eight sections, from Overview to Source; the template config lists them. A shared JSON template config sets their order and which ones every page leaves out, and `docs plan` can edit it:

```json title="content/templates/ui.json"
{ "order": ["overview", "preview", "usage", "examples", "props"], "sections": { "source": { "omit": true } } }
```

One entry can still differ: `order` and `sections` on the entry rename, omit or restore a section, or add a Markdown file before or after it. `replace` swaps the whole page for a Markdown file while keeping its place in the collection.

## Playground

When the example is one element of the component with literal props, such as `<Tabs label="Settings" vertical>`, its preview gets controls for the props a reader can change: a switch for `boolean`, a field for `string` and `number`, a select for a union of string literals, and a field for text children. They start from the example's own values, then each prop's `@default`, so the playground opens exactly as the example does. Changing one renders the component again with the new props, and Reset props goes back. Props of other types, such as callbacks, keep the example's values.

The controls come from the same facts as the props table, so they always match the code. An example that wraps the component or passes expressions stays a plain example.

## Editions

Entries with the same `id` and different `dimensions`, such as `{ version: "v1", locale: "fr" }`, are editions of one page. Each edition can rename sections in its language, and generated text, such as table headings, follows its locale: English and French are built in, and `text` supplies other languages. A translated edition records the revision it was made from, so contracts flag it when the original's prose moves on.

A custom template can restrict a preview on a shared guide by setting `example.context` on its fragment. For example, `{ markdown: "Legacy cloud preview.", example: { id: "legacy", source: "site/legacy.tsx", context: { version: "v1", product: "cloud" } } }` runs when the reader has both dimensions, including on a neutral guide opened with `?ctx.version=v1&ctx.product=cloud`. An unavailable preview shows its requirements and leaves its code unloaded. Context-independent examples need only an ID and source. Section facts record the declared example and its dimensions so readers can inspect why it applies.

## Facts

Every page is built from entities with `component:`, `prop:`, `symbol:` and `example:` IDs, each citing the file, revision and lines it came from. `docs trace` follows a section to them, `docs impact` reports the pages a source edit reaches, and contracts check that each input is described and each element has an example.

## Check public export coverage

The TypeScript provider can compare a consumer's visible exports with the names its documentation covers. Supply the consuming file and the same compiler options and import mode that build it. Each public subpath has its own names, including aliases and type-only exports.

```ts
import ts from "typescript"
import { resolvePackageEntries, packageExportCoverage } from "@docs-sdk-dev/typescript"

const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext }
const { entries, diagnostics } = resolvePackageEntries(manifest, consumerFile, options, ts.sys, ts.ModuleKind.ESNext)
const program = ts.createProgram(entries.map(entry => entry.source), options)
const coverage = packageExportCoverage(program, entries, [{ specifier: "widgets", name: "Button" }])
```

Here `manifest` is the target package's parsed package.json and `consumerFile` is an absolute path inside the consuming project. Pass an array of published file paths (such as `["./feature/modal.d.ts"]`) as the final argument to expand wildcard targets. TypeScript checks every candidate under the active export conditions and exclusions. Without a file inventory, wildcard entries appear in `diagnostics`. Coverage reports missing documentation, stale names within checked entries, and unchecked entries separately. For a CommonJS consumer, use its compiler options and `ts.ModuleKind.CommonJS`.

## Extract declarations for an SDK reference

`extractSdkExports(program, { source, scope, exports }, locate)` from `@docs-sdk-dev/typescript` returns symbol entities for the selected public names in a TypeScript module. Omit `exports` to use all public names in alphabetical order. Each entity carries the generated or existing declaration, its JSDoc and the source locations of the re-export and original declarations. `locate` receives each contributing TypeScript source file and returns its stable path and the digest of those bytes.

Resolve a package entry under the consumer's TypeScript settings before creating the Program. Programs over implementation files need declaration emit enabled. For an installed declaration entry, the extractor reads the existing declarations. The Site configuration example captures three actual exports, preserves both overloads of `defineConfig`, and publishes the capture with `docs build --root examples/sdk-reference`.

## Publish recorded verification from Example Runtime

`exampleRuntimeProvider(manifestPath, expectedSha256)` from `@docs-sdk-dev/cli/example-runtime` reads a pinned v1 snapshot manifest, its multi-file definition and the verification report. It checks the exact bytes it consumes and correlates the report with the example revision. Each example entity exposes the framework target, source files, runtime adapter and individual check outcomes. Rendering a reference page does not start a framework build or browser session.

Build the two recorded counter examples with `docs build --root examples/runtime`. The React and Solid fixtures come from Example Runtime's v0.2.0 browser-vite demonstration. Run the upstream runtime to produce a new snapshot, then update the input files and reviewed manifest digest together.

To refresh the evidence in a host that already runs Example Runtime, pass its live session to the CLI adapter after the session is ready.

```ts
import { captureExampleRuntimeEvidence } from "@docs-sdk-dev/cli/example-runtime"

await session.ready
const { manifestDigest, files } = await captureExampleRuntimeEvidence(session)
```

The adapter verifies the session, captures a snapshot, checks the indexed source and report bytes, and compares the captured report with the verification it just observed. A failed example retains its failed status. Save the three text files from the returned map together and pin `manifestDigest` in the provider declaration. The host owns the session lifecycle and decides when to publish the new pin. Preview JavaScript and screenshots stay with the runtime.

## Discover components from a public entry

Create `content/collections/components.collection.ts` to generate reference pages from a local TypeScript entry. The collection ID supplies the default scope.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { components, componentTemplate } from "@docs-sdk-dev/typescript"

export default defineCollection({
  id: "components",
  from: components({ entry: "src/index.ts" }),
  template: componentTemplate(),
})
```

The adapter reads project TypeScript from the build snapshot. It follows local re-exports and selects capitalized functions and function-valued variables with returned JSX. Supply `select: ["Button"]` for callable exports the JSX heuristic misses, or `id: name => …` to preserve a public document ID across symbol renames. The adapter reads compiler options and local path mappings from the root tsconfig.json, or from the file named by the tsconfig option. It extracts concrete object props from captured declarations. For types supplied by external packages, use a host-owned TypeScript Program.

An authored page at `content/pages/components/button.md` takes precedence for that identity and edition. Its text becomes the published page and its component facts remain queryable. Remove the authored page to restore the generated sections. Duplicate generated identities produce a build diagnostic.

## Scan public entry points

In a discovered collection, use `components({ entry: ["src/index.ts", "src/forms.ts"] })` with `componentTemplate()` from `@docs-sdk-dev/typescript`. A shared declaration re-exported by two barrels under the same name produces one entry. An explicit alias gets its own public identity. Use `filter({ name, entry, source })` to exclude a candidate, `classify(candidate, inferred)` to refine component recognition, or `map(component)` to supply a stable ID, title and description. The scanner analyzes captured source without importing the component module.

## Verify a registered example

Use `defineExample` when a guide or template needs a named example. A registration can declare which checks must pass for its module export. Its semantic projection supplies the content for static HTML, Markdown, search and headless readers.

```ts title="docs.config.ts"
import { defineExample, source } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineConfig } from "@docs-sdk-dev/site/config"

const tabs = defineExample({
  id: "tabs/basic",
  source: source.module("src/tabs-example.tsx", { export: "TabsExample" }),
  projection: {
    semantic: () => [content.paragraph("Use the arrow keys to move between tabs.")],
  },
  verify: { types: true, build: true, render: true },
})

export default defineConfig({ examples: [tabs] })
```

Use `projection.markdown` for an authored Markdown fallback. Existing examples using the top-level `markdown` shorthand continue to work. Each example or variant declares one projection. Variants inherit the group projection unless they provide their own.

Place `<Example ref="tabs/basic" />` in an MDX page. For trusted project code, run:

```sh
docs build
docs verify-examples --example tabs/basic --allow-execute --json
```

The type check uses the project's checker. The build check compiles the registered export. The render check opens its published page in Chromium and activates the example. Install Playwright and its Chromium browser in the project for render checks. Rebuild after changing a source that the published preview uses. A failed or skipped requested check gives the command a nonzero exit code.

Omit `--example` to check all registrations with an enabled check. For a group with `variants`, the group’s `verify` declaration supplies defaults. A variant can override individual checks, including setting one to `false`.

To publish these results for an offline Reader, register the evidence provider alongside the same examples before the first build:

```ts
import { exampleVerificationProvider } from "@docs-sdk-dev/cli/example-verification"

const examples = [tabs]
export default defineConfig({
  examples,
  providers: [exampleVerificationProvider({ report: "content/example-report.json", examples })],
})
```

Capture the command's JSON to a temporary file outside the project, then copy the complete report to the configured path. Save a failed run too when readers should see the failure. Rebuild the site to publish the report. The provider checks the example declaration and the captured inputs. A subsequent source change invalidates the previous result until the corresponding example is checked again.
