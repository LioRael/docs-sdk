# Docs SDK CLI

`@docs-sdk-dev/cli` provides the `docs` executable for Node 22.12+. Create Markdown or MDX pages under `content/pages`. A root `docs.config.ts` can register reference collections, redirects and documentation contracts.

| Command                                                           | Result                                                                                 |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `docs dev`                                                        | Preview the Site and rebuild after edits.                                              |
| `docs build`                                                      | Publish a local revision with the Solid adapter.                                       |
| `docs context "question" --page <url>`                            | Find applicable sections and source evidence using the shared page's edition.          |
| `docs context --package <name> --export <key> --from <directory>` | Read the installed software version's public documentation export.                     |
| `docs check --changed`                                            | Check current source, with contract findings, affected editions and locations to edit. |

Use `npm exec -- docs` to run the installed command. Every command accepts `--root <directory>`. Use native file tools for ordinary Markdown edits.

`docs mcp` serves Context and Check over stdio. Check evaluates trusted local project configuration. Use `--no-project-code` for published reads. `docs guide` prints the short guide for the installed version.

For transactional editing, publication history, pinned reads and other advanced operations, use `docs guide --advanced` or inspect schemas with `docs operations`. The advanced MCP profile requires `docs mcp --advanced`. Writes also require `--allow read,write`. Requests to state-changing operations are recorded in `.docs-sdk/audit.jsonl`. If that write fails, `docs op` preserves the operation outcome and returns `audit.persistence: "failed"`. Inspect the outcome before retrying. The Node API accepts the same operation contracts through `execute(root, request, allow)`.

## File-backed content revisions

Node applications can use the same edit session and publication workflow across process restarts. The adapter owns its storage directory.

```ts
import { createFileContentStore } from "@docs-sdk-dev/cli/store"
import { createEditSession } from "@docs-sdk-dev/core/edit"

const store = createFileContentStore("./editor-data")
const base =
  (await store.read("intro")) ??
  (await store.commit("intro", null, { format: "markdown", source: "# Intro\n" }))
const session = createEditSession(base, store)
session.apply([{ type: "source.replace", start: 0, end: 0, expected: "", text: "Welcome!\n\n" }])
const saved = await session.commit()
const live = await store.release()
await store.publish(live?.revision ?? null, { intro: saved.revision })
```

Use a dedicated trusted directory on a filesystem supporting exclusive creation and atomic rename. Immutable content is installed before its draft or publication pointer changes. Concurrent writers must retry on lock contention and re-read before resolving stale revisions. A crashed process can leave a writer.lock; its owner must establish that the process stopped before removing the lock. This adapter provides atomic visibility across cooperating processes. Power-loss durability depends on the host filesystem.

### Adapt an installed library

Use `adaptDependencyDocs` from `@docs-sdk-dev/cli/dependency` when a dependency ships its own README or declarations. Select each source by package-relative path and pin the installed version.

```ts
const release = await adaptDependencyDocs({
  from: process.cwd(),
  package: "picocolors",
  version: "1.1.1",
  provider: "consumer-handbook",
  output: ".docs-sdk/dependencies",
  sources: [
    { name: "readme", path: "README.md", kind: "markdown" },
    { name: "colors", path: "types.d.ts", kind: "declaration" },
  ],
})
```

A published result contains the immutable directory and inventory revision for Reader. Each named export reports its adapter, original path and SHA-256 digest. Readers see the declaration text as code. A version mismatch or missing file returns a gap before publication. The adapter reads local files without executing the library.

### Mount independently published workspace documentation

A root site can discover workspace packages with embedded or installed sidecar documentation. Publish each package's module first, then commit its inventory pin in that package's `docsSdk` declaration. The host opens these publications without importing workspace application code or running their site configurations.

```ts
import { defineConfig } from "@docs-sdk-dev/node/config"
import { workspace } from "@docs-sdk-dev/core/authoring"

export default defineConfig({
  modules: [
    workspace("packages/*", {
      "@acme/forms": {
        scope: "libraries/forms",
        exports: { introduction: "start" },
        dimensions: { locale: "language" },
      },
    }),
  ],
})
```

Each public document or section gets a page in the root navigation and search index. The default scope follows the package name; use an export mapping to select and rename pages. The host rewrites links to unambiguous mounted document routes. Set `siteUrl` to resolve links to upstream pages or assets outside the mount. A local MDX page can include a mounted package export with `<Include package="@acme/forms" export="introduction" />`. Facts retain the upstream version and inventory in their module. Mounts with imports use the Linker to check the declared bindings per edition.

For a published dependency, supply `{ package, version, inventoryRevision, scope }` in `modules` instead. A conflicting placement or missing explicitly named workspace package fails the build. Projects with a restricted `docs.inputs.json` include their workspace manifest directories in the snapshot.

To publish an individual TypeScript declaration as a public fact, use `typescriptDeclarations` from `@docs-sdk-dev/typescript` in the adapter's `sources` array. For example, `typescriptDeclarations({ name: "colors", path: "types.d.ts", exports: { formatter: "Formatter" } })` publishes both the source page and an attributed `formatter` entity export for picocolors 1.1.1. The entity records the declaration text, source lines, source digest and TypeScript extractor version. Missing symbols and re-exports outside the selected file produce an explicit gap.

For product workflows, install a Skill from the repository. The official guides cover configuration and integration.

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-site
```

[Official Site guide](https://docs-sdk.dev/site/)
