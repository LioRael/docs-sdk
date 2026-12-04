# Publish documentation with a software release

A software package can advertise version-specific documentation through an optional `docsSdk` field. This field is a Docs SDK convention. Package managers install software normally. The producer requires the CLI. Consumers of already-published data need only the Reader, or an implementation of the JSON and SHA-256 contracts.

## Produce a module

Write Markdown under `content/pages/<scope>/<id>.md`. The producer uses the package name and version captured from the same source tree. A module export names a page, one section, or one semantic entity. Public names survive internal page and file moves.

```js
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const release = await publishDocumentation({
  root: "/workspace/widgets",
  output: "/workspace/widgets-docs/docs",
  exports: {
    gettingStarted: { scope: "guide", id: "installation" },
    options: { scope: "guide", id: "installation", section: "options" },
    buttonProps: { entity: "component:Button" },
  },
})
console.log(release.inventoryRevision)
```

The producer checks semantic diagnostics and configured contracts. The portable release contains only the exported documents or sections, named semantic facts, the relations between those facts, and their associated metadata and provenance. It includes source paths from that provenance. Review the selected data before distribution. Interactive runtime code, media assets, and Web output are outside this format. A Markdown link to another site page still refers to that site's route.

Each immutable directory contains `artifacts.json`, `manifest.json`, `module.json` and the data they name. An identical release reuses the existing directory after verification. `compareDocumentExports(previous, next)` reports a removed public name, narrowing a page to a section, or a changed export kind. Compatibility of the exported facts and the availability of individual editions require separate checks.

## Distribute

For a sidecar, include `docs/<inventoryRevision>/` in a pure-data npm package (e.g. `@acme/widgets-docs`). Consumers install the desired sidecar explicitly. Place this declaration in the **software** package's package.json before packing it:

```json
{
  "docsSdk": {
    "schemaVersion": 1,
    "distribution": "sidecar",
    "package": "@acme/widgets-docs",
    "inventoryRevision": "<64 lowercase SHA-256 hex digits>"
  }
}
```

For embedded delivery, put the same directory in the software package and use `"distribution": "embedded"`. For remote delivery, serve the immutable directory at `<base>/<inventoryRevision>/` and declare `"distribution": "remote", "base": "https://docs.example.com/widgets/"`. The software needs no runtime dependencies for any mode.

## Read from the consuming app

```js
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

const module = await discoverDocumentation("/workspace/apps/editor", "@acme/widgets", {
  projectRoot: "/workspace",
  remoteBases: ["https://docs.example.com/widgets/"],
})
if (module.status === "opened") {
  const guide = await module.readExport("gettingStarted", { locale: "en" })
  if (guide.status === "exact" && guide.kind === "markdown")
    console.log(guide.value.markdown, guide.value.provenance)
}
```

The Node adapter resolves physical node_modules installs and workspace symlinks, beginning at the supplied app directory. A host can confine local reads to a project root. Remote reads require explicit permission for an exact base directory and never follow redirects. The declared SHA-256 pins the inventory; each fetched artifact is checked against it. Package identity and software version must match the pinned module. Yarn Plug'n'Play virtual installs would require a different discovery adapter.

Browser and other hosts can call `openDocumentModule(inventoryRevision, { name, version }, { readBytes, sha256 })` from `@docs-sdk-dev/reader` with their own transport. Authorization belongs to the host. An unknown name, unsupported context, or ambiguous context yields an explicit status. A successful read identifies the exact export, release, software and content source.

Run `node --import tsx --test tests/documentation-dependency.test.ts` after building packages to reproduce sidecar and HTTP imports across two installations and an offline npm tarball installation.

## Review a dependency upgrade

`reviewDocumentationUpgrade` from `@docs-sdk-dev/linker/upgrade` accepts a software name and two explicit snapshots. Each snapshot specifies an installed consumer directory, an exact software version and an inventory digest. Open both installations under the same allowed project root when the host needs filesystem confinement. The review rejects an unexpected installation or pin before comparing exports.

```js
const review = await reviewDocumentationUpgrade({
  software: "widgets",
  before,
  after,
  context: { locale: "en" },
  migrationExport: "migration",
  examples: ["quickstart"],
})
```

Each change contains its baseline and candidate resolution. The review compares public names, Markdown, fact data, pinned external references and the page-to-section contract. It follows declared incoming semantic relations in the baseline and checks revision-pinned page references in the candidate. A stale reference identifies the page and its source. An unpinned reference to a changed fact identifies a page for review.

An optional `inspect` callback associates changes with verified usage in a particular consumer. The TypeScript provider's `@docs-sdk-dev/typescript/upgrade` entry point supplies two helpers:

- `inspectTypeScriptUses(program, { packageDirectory, files, facts })` matches TypeChecker declarations to the exact digests, symbols and line ranges of pinned extracted facts. Pass the baseline program, an explicit set of source and example files, and a map of public names to the provenance returned by baseline entity reads. The result distinguishes a confirmed use, absence in the inspected static-reference scope, and incomplete coverage. Missing files, missing declaration bytes, diagnostics and dynamic member access retain an unchecked status.
- `compareTypeScriptDiagnostics(beforeProgram, afterProgram, files)` checks corresponding source and example files with the actual compiler. It reports baseline diagnostics and candidate diagnostics newly observed at a location. A moved diagnostic can appear newly observed. Run this check alongside the review to distinguish a potential impact from a concrete compile error.

The executable upgrade fixture changes a TypeScript prop from string to number, retains a stale reference in an authored page, and finds both consumer and example errors at their actual source lines. It also reads the historical pin after the candidate is produced. Run `node --import tsx --test tests/upgrade-dependency.test.ts`.

The upgrade report also records removed editions for public names present in both releases, even when the requested locale still resolves. A removed edition is reported separately from changes in the selected context. Static usage checks qualify declaration names by their owning type, so two interfaces can define a same-line property with the same spelling independently.

## In-app help and local feedback

An application can use its existing error or command identifier as a public export name, for example `errors/timeout`. Map that name to a section in the producer's export table. The handler calls `readExport("errors/timeout", context)`; the CLI can display the same guidance with `docs context --package client-lib --export errors/timeout --from apps/editor`. A file move affects only the producer's mapping. Applications still authorize their own users and choose which publications are visible.

To compare installed documentation across a workspace, request the same exports and integration guides from each consumer directory.

```sh
docs context --batch '{"from":["apps/editor","apps/web"],"queries":[{"package":"client-lib","export":"errors/timeout"},{"intent":"connect-client","providers":["client-recipes"]}]}'
```

Each entry in `consumers` lists result indices in query order. Look up those indices in `evidence` for the complete individual responses, including any missing packages or inapplicable integrations. Identical responses occupy one entry. A batch accepts up to 64 consumer/query pairs and reads each installation independently.

Set `"view":"sources"` on the batch to read the full Markdown alongside its provenance, release and content digest. Each consumer also reports which installed manifests were actually consulted, with the project-relative lookup directory, physical manifest path and installed version. Missing lookups retain the directory and package name. This works for hoisted packages and package lookups made by integration recipes or nested imports. Entity exports, conflicting versions, ambiguous recipes, projection losses and integration locks retain their evidence.

To retain a local gap report, run the same Context command with `--gap-report > docs-gaps.json`. Reports contain resolution reasons and the relevant package, export or document identifiers when available. They omit free-text queries, source paths, page content, user context values and network endpoints. Hosts decide whether to share the file.

## Import another module

Publish an optional `imports` map alongside the producer's `exports`. Its keys are local names. Its values identify a software package, a semver requirement and a stable public export. The producer saves these declarations in the pinned `module.json`; a consuming host decides when to resolve them.

```js
await publishDocumentation({
  root: "/workspace/recipes",
  output: "/workspace/recipes-docs/docs",
  exports: { guide: { scope: "guide", id: "integration" } },
  imports: {
    routerSetup: { package: "@acme/router", version: "^2", export: "setup" },
  },
})
```

`docs context --package recipes --export guide` uses the optional Linker when the published module declares imports. It returns the guide with the verified imported values, or an unresolved report with the failing aliases. An application can call `resolveModuleImports(openedModule, { projectRoot, remoteBases, context })` from `@docs-sdk-dev/linker` directly. Pure Reader clients can inspect declarations and read individual exports without installing the Linker.

The Linker resolves each dependency from the importing software's physical package directory. A receipt records each selected release, each local alias, and the exact pinned semantic reference. Numeric positions distinguish two installations of the same package. Sorted aliases make traversal deterministic. Missing packages or exports, nonmatching ranges, incompatible editions and cycles produce explicit diagnostics. The optional lock records this receipt and reports drift when a transitive pin changes. The executable nested-version example is in `tests/module-imports.test.ts`.

### Read from the importing module

```ts
import { openPackageDocs } from "@docs-sdk-dev/reader/node"

const result = await openPackageDocs("@acme/ui", { from: import.meta.url })
if (result.status === "opened") {
  const usage = await result.docs.readExport("usage", { locale: "en" })
  if (usage.status === "exact" && usage.kind === "markdown") console.log(usage.value.markdown)
}
```

Pass a file URL for the importing module or a directory URL ending in a slash. Use the existing `discoverDocumentation(directory, name)` API when the caller already holds a directory path.

For a site publication, open its inventory once and reuse the host across independent contexts.

```ts
import { doc, openDocs } from "@docs-sdk-dev/reader"

const publication = await openDocs({ revision: inventorySha256, host })
const docs = publication.withContext({ locale: "en" })
const usage = await docs.read("components/button", { section: "props" })
const results = await docs.search("button props")
const sections = await docs.compose([
  doc("guide/installation"),
  doc("components/button", { section: "props" }),
])
```

Each composed item carries its own resolution outcome in input order. An exact read includes its resolved identity, inventory revision, Markdown and provenance. Missing names or sections, unavailable editions and ambiguous matches have distinct statuses. Host read failures and digest mismatches reject the read. Search loads the published index on its first query.

### Publish named exports

Create `content/documentation.module.ts` in the software package.

```ts
import { defineModule, doc } from "@docs-sdk-dev/core/authoring"

export default defineModule({ exports: { usage: doc("guide/installation") } })
```

Run `docs module publish`. The release is written to `dist/docs/<inventoryRevision>`. Its receipt identifies the software name and version from package.json. An embedding package can copy that directory under `docs/` and use the inventory digest in its `docsSdk` declaration. The command publishes only to the local filesystem.
