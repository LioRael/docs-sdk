---
description: Publish Markdown and semantic shards for a Reader or Agent, select search and add a custom delivery file.
---
# Publish without a website

Use a portable publication when an application, dependency or agent reads your documentation directly. Configure the targets in `docs.config.ts` and run `docs build`.

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/cli/config"

export default defineConfig({
  publication: definePublication({
    targets: [publish.markdown(), publish.semantic()],
  }),
})
```

The output still contains a pinned artifact inventory, manifest, document and section Markdown, semantic shards, dependencies and contract results. The build verifies and activates the revision in the same way as a full Site build. Markdown and semantic are required by the base Reader contract. Add `publish.search()` for the portable search index. A Web target also includes search. Omitting the configuration builds the complete Site.

A trusted project can supply a delivery adapter. Its version identifies its output contract. The host stages its returned files under `delivery/<id>/`, records them in the projection catalog and verifies them with the publication inventory.

```ts
const titles = publish.custom({
  id: "titles",
  version: "1",
  requires: ["semantic"],
  async deliver(manifest) {
    return { "titles.json": JSON.stringify(manifest.documents.map(page => page.title)) }
  },
})
```

Pass `titles` in the targets array. A pinned Reader can inspect `projectionCatalog()` before reading `delivery/titles/titles.json`. A failed build keeps the previously activated revision available.

## Inspect documentation problems

Run `docs diagnostics --json` for locations, severity, evidence and the original domain details. Pin a repeat check with `--expected-snapshot`. A stale installed template includes the input for a read-only registry upgrade preview. Inspect the preview and use its review digest with the existing authorized apply operation.

## Project structured content for a reader

```ts
import { parseContentMarkdown, projectTargets } from "@docs-sdk-dev/core/content"

const { content } = parseContentMarkdown("## Setup\n\nRun the installer.")
const { outputs, losses } = projectTargets(content, ["markdown", "search"])
```

The selected outputs share one prepared Markdown tree. HTML conversion runs when requested. The losses describe the selected representations. Use `projectContent` for the complete Markdown and HTML projection.

A custom target can return a typed result. Its callback receives the resolved blocks and shared, lazy Markdown, HTML and search representations.

```ts
import { defineProjectionTarget, projectTargets } from "@docs-sdk-dev/core/content"

const excerpt = defineProjectionTarget("excerpt", input => ({ text: input.search.slice(0, 160) }))
const { outputs } = projectTargets(content, [excerpt, "markdown"])
```

## Define a typed operation

```ts
import { createOperationClient, defineOperation, schema } from "@docs-sdk-dev/core"

const count = defineOperation({
  id: "items.count", version: 1, summary: "Count names.", effect: "read",
  reads: [], changes: [], projectCode: "none", idempotent: true,
  input: schema.object({ names: schema.array(schema.string()) }),
  output: schema.number(),
  run: async ({ names }) => names.length,
})
```

A host creates `createOperationClient([count], { host, allow, digest })` with its own permissions and digest function. Calling `client.run(count, { names: ["one"] })` uses the same validation, version pin, diagnostics envelope and audit path as an operation request. Each side accepts plain JSON Schema or a portable validator. Plain JSON Schema uses the handler’s declared input or inferred return type. For an existing Standard Schema validator, `portableSchema(validator, inputJsonSchema, outputJsonSchema?)` describes its wire format and any transformed output. The client sends the input accepted by the input validator and receives the result returned by the output validator. Existing `defineTypedOperation` declarations continue to work.

Register the operation with the project registry. Use `docs operations --extensions` to inspect its descriptor, `docs op <id> --extensions` to execute it, or `docs mcp --advanced --extensions` to expose permitted operations to an MCP client. Loading extensions executes trusted project configuration.

## Pin the source of an installed template

A registry preview accepts a `source.package` reference. Its export names an entry in the installed package's `docsSdkTemplates` catalog. The preview checks the package version and the template definition without importing the package's JavaScript.

```ts
import { source } from "@docs-sdk-dev/core"

const input = {
  source: source.package("example-templates", { version: "1.0.0", export: "tutorial" }),
  mode: "package",
}
```

Pass `input` to `template.registry.preview` and include the returned `review` digest when invoking `template.registry.apply`. A provider can declare `source.file("./data.json")` in its inputs. The provider receipt records the normalized path and the revision of the bytes the host read.

## Publish an agent skill

Select the documentation an agent needs for a particular task with `publish.skills`. The target writes a portable `SKILL.md`, local Markdown references and a receipt under `delivery/skills/<name>/`. The receipt identifies the owning project's package name and version, the build revision and SHA-256 hashes of the instructions and each selected reference. To review an installed copy, import `reviewSkillUpdate` from `@docs-sdk-dev/reader/skills`. Pass the skill name, two pinned Readers, and a host with `read(relativePath)` and `sha256(bytes)`. A missing file returns `undefined`. The result lists files to add, update or remove and identifies local edits before the host writes anything.

```ts
publish.skills([{
  name: "write-a-guide",
  description: "Write and check a guide for this project.",
  instructions: "Read the authoring reference before editing a page.",
  references: [{ name: "authoring", document: { scope: "guide", id: "authoring" }, section: "body" }],
}])
```

## Experimental browser tools

Include `publish.webMcp()` in `publication.targets` to publish the tool page at `delivery/webmcp/index.html`. Ordinary documentation pages load zero WebMCP scripts. A browser with the experimental `document.modelContext.registerTool` API registers one read-only tool on the tool page. Call `read_documentation` with `{}` to list keys or with `{ "key": "…" }` to read one published Markdown document. The same page links to the documentation index and full Markdown in browsers without the API or JavaScript.

The native integration test enables the WebMCP Blink feature on loopback. For public origins, check the browser's current trial and deployment requirements. [Chrome WebMCP API updates](https://developer.chrome.com/docs/ai/webmcp/updates)

## Git changelog and RSS

Use a complete local clone and pin the full commit ID. The collection walks the first-parent history from that exact commit. Each document uses the full commit ID as its identity and records the date, subject and body. The optional RSS target links to the same published Markdown files. Set `baseUrl` to the site's public directory, including any deployment prefix.

```ts
import { defineConfig, gitChangelog, publish } from "@docs-sdk-dev/cli/config"

export default defineConfig(async () => {
  const changes = await gitChangelog("/path/to/local/clone", {
    commit: "7ca4aef87e48b5a5f82fcf1af14f5462ed3309cc", // replace with your commit
    baseUrl: "https://docs.example.org/handbook/",
    limit: 25,
  })
  return {
    collections: [changes.collection],
    publication: { targets: [publish.markdown(), changes.feed] },
  }
})
```

Readers can open the inventory by revision, read a commit edition in the `changelog` scope, and read `delivery/changelog-rss/feed.xml` from the same inventory. Moving the upstream branch leaves that pinned publication reproducible.
