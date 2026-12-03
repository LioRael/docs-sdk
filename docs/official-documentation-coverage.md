# Official documentation capability coverage

Build the official application, then run the coverage gate against its publication.

```sh
bun run build
bun run docs:coverage
```

The gate writes `.docs-sdk/official-coverage/inventory.json` and `report.md`. The Verify workflow archives both with the run's results. To check a different build, pass its publication directory and optionally a destination for the reports to `bun run docs:coverage`.

## What the gate verifies

- **Public imports.** The workspace package manifests and the TypeScript consumer resolver independently enumerate the typed import paths and their exports. Each declared name needs a generated reference heading in the public HTML and its manifest, a public Markdown link from `llms.txt`, and a `derivedFrom` relation to its declaration fact. The reference audit resolves those facts against the same digest-verified semantic publication.
- **Options, content and features.** The capability matrix records guide and evidence locations. The gate discovers `DocsConfig` settings from its declaration and checks their reference entries. Content builders are discovered from the public implementation. Built-in MDX entries come from the compiler's semantic component names and the other literal recognizers. Feature evidence can include a test path or the relevant implementation.
- **Framework UI.** The published catalog must link each inventoried component. Each advertised live preview must appear in its article's HTML. Primitive and behavior guide links resolve to a published document or heading, and the gate detects a new exported behavior or binding whose name has no coverage row. TypeScript also inventories the members of UI primitives and exported configuration, event and state types.
- **CLI, MCP and skills.** The installed registries supply command argument forms, operation contracts and tool schemas. The gate lists the actual default, advanced read, advanced write and remote MCP profiles. Remote listing is exercised against the built files through the transport interface. The migration and agent guides must name the Skills shipped by the CLI package.
- **Releases.** The pinned npm snapshot records the exact public signatures emitted by independently installed packages. The source distribution report distinguishes a matching signature, a changed declaration under the same import, and a name available only in source. Counts are per import path. Re-exports and aliases can legitimately appear more than once.

The site build covers compiler validation and link resolution. Verify also runs the documentation contracts, site audit, retrieval evaluation, packed consumer checks, Node tests and Playwright. These jobs supply execution evidence independently of the coverage report.

## Updating the matrix

Add each unrelated public feature as a row in [official-documentation-capabilities.json](./official-documentation-capabilities.json). Choose the authoritative guide location and cite a focused test, a consumer example or the owning implementation. Keep generated declarations in [the API module registry](../apps/web/content/extensions/api-modules.ts). Add a UI guide or preview entry when a new component ships.

After a package release, refresh [the registry snapshot](./official-documentation-registry.json) from a clean npm installation and rerun the gate. Use the TypeScript package resolver and `extractSdkExports`, then hash the declaration text with SHA-256. Record all published and source-only package names and verify the compatibility guide against the release. The CI comparison deliberately uses this pinned observation so a registry outage cannot invalidate a source build.

Run `bun run docs:package` when the official manual or Skills change. The installed manual retains the version-matched guides and API anchors. Selected declarations stay inline and each module index directs the reader to the installed types for the rest. The web publication carries the full declaration text.

## Reading the results

A published declaration proves discoverability at that import path. It supplies no evidence about the quality of a guide or an example. A rendered preview proves the example was published. The relevant browser or packed consumer test supplies proof that the preview actually works. The report includes coverage gaps and the evidence required to close them.
