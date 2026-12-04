# Official documentation capability coverage

Build the official application, then run the coverage gate against its publication.

```sh
bun run build
bun run docs:coverage
```

The gate writes `.docs-sdk/official-coverage/inventory.json` and `report.md`. The Verify workflow archives both with the run's results. To check a different build, pass its publication directory and optionally a destination for the reports to `bun run docs:coverage`.

## What the gate verifies

- **Public imports.** The workspace package manifests and the TypeScript consumer resolver independently enumerate the typed import paths and their exports. Each declared name needs a generated reference heading in the public HTML and its manifest, a public Markdown link from `llms.txt`, and a `derivedFrom` relation to its declaration fact. The gate resolves SDK-owned fields, indexes, parameters and results with an independent consumer TypeScript program and checks their published Markdown rows in both languages. The reference audit resolves those facts against the same digest-verified semantic publication.
- **Options, content and features.** The capability matrix records guide and evidence locations. The gate discovers `DocsConfig` settings from its declaration and checks their reference entries. Content builders are discovered from the public implementation. Built-in MDX entries come from the compiler's semantic component names and the other literal recognizers. Feature evidence can include a test path or the relevant implementation.
- **Framework UI.** The published catalog must link each inventoried component. Each advertised live preview must appear in its article's HTML. Primitive and behavior guide links resolve to a published document or heading, and the gate detects a new exported behavior or binding whose name has no coverage row. TypeScript also inventories the members of UI primitives and exported configuration, event and state types.
- **CLI, MCP and skills.** The installed registries supply command argument forms, operation contracts and tool schemas. The gate lists the actual default, advanced read, advanced write and remote MCP profiles. Remote listing is exercised against the built files through the transport interface. The migration and agent guides must name all product Skills discoverable from the root Skill directories.
- **Product discovery.** For each locale, the report records which products own a document, whether the search index contains its route and whether the published agent index links its Markdown. Visible authored product pages require a product placement and search record. Default-context documents require an agent index link. Context-limited documents can be discovered from a compatible variant of an indexed guide.
- **Diagnostics.** Each SDK-emitted code needs a bilingual cause and remediation entry. The gate checks the code lists against actual emitters, published anchors, search and agent discovery.
- **Releases.** The pinned npm snapshot records the exact public signatures emitted by independently installed packages. The source distribution report distinguishes a matching signature, a changed declaration under the same import, and a name available only in source. Counts are per import path. Re-exports and aliases can legitimately appear more than once.

The site build covers compiler validation and link resolution. Verify also runs the documentation contracts, site audit, retrieval evaluation, packed consumer checks, Node tests and Playwright. These jobs supply execution evidence independently of the coverage report.

## Updating the matrix

Add each unrelated public feature as a row in [official-documentation-capabilities.json](./official-documentation-capabilities.json). Choose the authoritative guide location and cite a focused test, a consumer example or the owning implementation. Set `review` after reviewing the anchored section for real use, defaults and limits, and record the example, supported environment and relevant public import names. Keep generated declarations in [the API module registry](../apps/web/content/extensions/api-modules.ts). Add a UI guide or preview entry when a new component ships.

After a package release, refresh [the registry snapshot](./official-documentation-registry.json) from a clean npm installation and rerun the gate. Use the TypeScript package resolver and `extractSdkExports`, then hash the declaration text with SHA-256. Record all published and source-only package names and verify the compatibility guide against the release. The CI comparison deliberately uses this pinned observation so a registry outage cannot invalidate a source build.

Run the behavior comparison after a public release or when changing the shared edit, diagnostic or development entry points.

```sh
bun run build:packages
node --import tsx scripts/check-registry-behavior.ts
```

The script installs the pinned CLI, Core, and Site npm releases in a temporary consumer and verifies their registry URLs and SHA-512 values through the lockfile. It pairs that installation with a fixture using the built source workspace. The checked cases cover draft edits, stale-write rejection, pinned reads, CLI validation, and HTTP availability of Workbench. It also records whether the WebMCP, internal Node, and Site SSR entries resolve. Use the [browser tests](../tests/webmcp.spec.ts) for WebMCP registration and Markdown fallback, and the [Workbench tests](../tests/workbench.spec.ts) for editor interactions. Refresh the release pins and assertions when the published contracts change. Save the observed result in [the release behavior receipt](./official-documentation-release-behavior.json). The normal coverage build uses this checked-in receipt.

Run `bun run docs:package` when the official manual or Skills change. The installed manual retains the version-matched guides and API anchors. Selected declarations stay inline and each module index directs the reader to the installed types for the rest. The web publication carries the full declaration text.

## Reading the results

A published declaration proves discoverability at that import path. It supplies no evidence about the quality of a guide or an example. A rendered preview proves the example was published. The relevant browser or packed consumer test supplies proof that the preview actually works. The report includes coverage gaps and the evidence required to close them.

| Evidence         | What it establishes                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing          | The expected authored location or anchor failed to resolve.                                                                                                      |
| Guide present    | The page or anchor exists and is in the agent index. An editorial assessment is still due.                                                                       |
| Explained        | The anchored section was reviewed alongside a specific task and supported environment.                                                                           |
| Example verified | A focused test executed the relevant source or public snippet. Cite its test run, route or report.                                                               |
| Release verified | An independently installed consumer exercised the exact release. Record the package version and test. A matching signature is a narrower declaration comparison. |

## Review a component, primitive or behavior page

Start with the reader’s task and the smallest example that demonstrates it. Use the composition tree to show the parts and the matching framework’s code to show how value and events reach the host. A preview should exercise an observable behavior such as selection, a route change, focus return or a failed request. Carry a portable explanation when the browser runtime is unavailable.

Explain defaults, ownership and lifecycle where they change a user’s decision. Include keyboard behavior, accessible names and any relevant focus handling. List state attributes that an integrator can style and identify the exact entries that export the demonstrated parts. Distinguish server-renderable elements, client bindings and the host runtime, and verify both directions of a framework switch when the page is contextual.

Let generated API references carry declarations and provenance. Use written sections for when to choose a feature, how to compose it and what can fail. Use the same source module for a preview’s displayed and copied code. Add a separate example when it demonstrates a materially different state or supported environment.
