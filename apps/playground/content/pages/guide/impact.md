---
description: "See which pages, editions, sections and facts an edit affects before publishing, locally or in a pull request."
---

# Impact

`docs impact` tells you what an edit will affect before you publish it: which pages, editions, sections and facts, and which file caused each.

```sh
bun run build
# edit site/disclosure.tsx
bun run docs impact
```

## Compare facts, not files

By default `impact` compiles the current project and compares it with the last build fact by fact. Editing one response description in an OpenAPI spec reports only that operation's Responses section, not every operation the spec file defines. Facts an edit adds are reported as `added`, and edits the project picks up indirectly, such as a helper `docs.config.ts` imports, are found the same way.

A new page title or route, or a page added or removed, sets `navigation`: every page lists the others, so all of them need rebuilding.

## Attribute by file

`docs impact --files` follows each edited file through the dependency map the build wrote, `dependencies.json`, to every fact whose provenance names it. Editing a component's source reports every edition of its page; editing one translation's note reports only that edition.

For changed public files, including resources from Git page mounts, `assetDependants` names the published routes and sections that link to them. File mode uses links recorded in the baseline. Semantic mode also includes links from the current build candidate. Older baselines can report that their public asset links were unchecked. The rebuild recommendation still accounts for assets used in shared site presentation.

Semantic mode also lists consumers of modified or removed Provider assets under `assetDependants`. A Provider asset uses its published path, such as `/downloads/sessions.openapi.json`. File mode covers changes to captured project files. Provider output is compared when the project is compiled in semantic mode.

`impact` also falls back to this when the project does not compile, and says why. A file the map cannot place is never called harmless: a lockfile, `package.json`, `docs.config.ts` or an unknown code file makes the report `conservative` and recommends rebuilding everything.

## In a pull request

`--against <dir>` compares with another build's published directory, such as the base branch's `dist/site`, with no local state:

```sh
bun run docs impact --against ../base/dist/site --format markdown
```

Add `--baseline-pin <sha256>` with the inventory revision recorded by the baseline build. The report includes this revision and verifies the baseline manifest, dependencies, contracts and semantic files it reads. The baseline inventory also supplies the expected digests for copied public assets.

To analyze a reviewed set of current sources, pass `--expected-snapshot <sha256>` using the `snapshotRevision` from `docs validate`. The command checks this revision for both semantic and file attribution reports before evaluating project code. The JSON response records the current source revision in `current`; the Markdown report displays it. The MCP tool `docs_impact` accepts the same pin as `expectedSnapshot`.

`--format markdown` prints a table of pages, editions, sections and causes for a job summary. The published manifest records revisions for the stylesheet and captured theme and example imports. Changes to those inputs, including the addition of a file that takes precedence during import resolution, recommend a full rebuild. Older builds list projection inputs without recorded revisions under `unchecked`.

## Check a live provider or site setting

Run `docs impact` to compare a provider's current facts and assets with the publication, even if no project file has changed. A changed site title, navigation setting or redirect can affect every page. The report identifies the configuration change and recommends a full rebuild. A baseline published before site configuration digests were introduced reports that comparison as unchecked. If the project fails to load, file attribution remains available and the recommendation is conservative.

## Reproduce a published build

For a deterministic project, restore the captured source bytes, the same Node and package versions, and every external input used by project code. Rebuilding under those conditions reproduces the publication. The build revision includes rendered inputs such as the site title, renderer, scripts and stylesheet. The inventory revision identifies the actual output bytes.

The source snapshot records project files. For example, if `docs.config.ts` sets the site title from `process.env.SITE_TITLE`, two builds can have the same source snapshot but publish different HTML and different inventory revisions. Trusted providers can also read a database, the clock or a remote service. To reproduce a release, have the host capture those values in a versioned input file and load its recorded bytes during the build. To verify an existing release, use `docs verify --revision <inventory-revision>` against the recorded inventory pin.

### Find consumers of a changed fact

The semantic report's `documents` list describes direct changes to published document and section data. Its `dependants` list follows `contains`, `derivedFrom`, `references` and `requires` through intermediate entities to published document editions. Each dependant names the changed fact variant or relation that reached it. The walk resolves variants in each document's context and examines both revisions so removing an edge still reports its previous consumers. Evidence-only changes remain in `evidence`.

## Read one section at a time

Run `docs impact-page '{"section":"documents","limit":25}'` or call `docs_impact_page` in MCP. Choose a section such as `changes`, `documents`, `entities`, `relations`, `evidence` or `removedRoutes`. Entity rows include their type and variant. Every page includes the recommendation, source and baseline receipts, and the selected section's total.

Continue with the same options and section, `current` as `expectedSnapshot`, and `nextCursor` as `cursor`. The cursor binds to the entire report. A different baseline, a changed provider result or a changed source snapshot requires a fresh read. Each request recomputes the report and returns only the requested rows.

## Compare two published builds

Run `docs diff <baseline-dir>` to compare the current `dist/site` with another published site. The operation verifies both inventories before reporting byte changes, page route moves by document identity, redirect additions/removals/retargets, semantic facts, evidence and transitive document consumers. The JSON response includes both publication digests. Supply `--baseline-pin <sha256>` and `--current-pin <sha256>` to require releases you recorded previously. This comparison reads finished builds and needs no project configuration.

For a large report, read one section with `docs diff-page '{"against":"dist/previous","section":"dependants","limit":25}'` or the read-only MCP tool `docs_diff_page`. Choose `artifacts`, `pages`, `redirects`, `documents`, `dependants`, `entities`, `relations`, `evidence` or `externalReferences`. The response includes the verified inventory revisions, the section total and up to 100 rows. A row keeps all of its details, such as its affected sections or causes.

Pass `nextCursor` as `cursor` with the same section and publications to continue. If either inventory or the section changes, restart at the first page after `DOCS_DIFF_CURSOR`. Optional `baselinePin` and `currentPin` require known inventory digests on the first page as well. The artifact and route sections verify both published directories without decoding semantic shards.

Public files participate in impact even when no page links to them. For a comparison with `--against`, the CLI compares current file digests with the baseline publication’s artifact inventory. When an older publication has no inventory, it reads the copied public files to compare their bytes.

The semantic report lists changed provider IDs in `providerReceipts`. A provider can change its published diagnostics or source evidence while producing identical facts and asset bytes. Rebuilding refreshes that provider’s entry in the manifest.

The semantic report sets `contractsChanged` when the current findings, waiver reasons or check totals differ from the published contract report. For example, editing a project's waiver reason can require rebuilding `contracts.json` even when the affected page and all semantic facts stay the same.
