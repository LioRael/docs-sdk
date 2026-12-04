# Source adapter coverage for package and development catalogs

The Source System §12 catalog includes package, registry, repository, development and documentation inputs. These entry points run in the producer. Reader clients consume the resulting publication independently.

| Input                             | Callable entry point and evidence                                                                                                                                                                                                                       | Verified scope                                                                                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm and workspace packages        | [Installed package resolver](../packages/reader/src/node.ts) and [installed dependency tests](../tests/documentation-dependency.test.ts)                                                                                                                | Resolves package.json from the actual importing directory, understands workspace symlinks, checks installed versions and supports embedded documentation and sidecars. Tests include offline npm pack/install and workspace boundary checks. Live npm registry crawling is outside this path.  |
| UI registry                       | `registry({ source })` from `@docs-sdk-dev/core/sources`. [Catalog tests](../tests/catalog-sources.test.ts), [registry installation and upgrade tests](../tests/eject.test.ts)                                                                          | Reads captured package or local registry manifests declaring docsSdkRegistry. Each scoped fact identifies the owner, version, entry, target, source and dependencies. The producer and CLI installer validate the same resource shape.                                                         |
| Configuration                     | `configuration({ source })` from `@docs-sdk-dev/core/sources`. [Real Changesets schema and Site registry](../tests/catalog-sources.test.ts), [typed SDK reference example](../examples/sdk-reference)                                                   | Emits one fact per top-level JSON Schema property with its complete property schema and required flag. It preserves literal references and nested schemas. The source observation identifies the capture revision. The older SDK example separately consumes captured TypeScript declarations. |
| CLI commands                      | [Command catalog producer](../examples/command-catalog/src/catalog.ts), [Lenso and Acme command tests](../tests/external-command-catalog.test.ts)                                                                                                       | The editable example converts versioned command-catalog JSON into command and argument facts with links to their source. Its input contract is explicit.                                                                                                                                       |
| Changelog                         | `gitChangelog` from `@docs-sdk-dev/cli/config`. [Commit editions and RSS tests](../tests/publication-targets.test.ts)                                                                                                                                   | Generates posts and a publication feed from a fixed Git history.                                                                                                                                                                                                                               |
| Git and GitHub repositories       | `pinGitSource`, `restoreGitSource`, `openGitSource` from `@docs-sdk-dev/cli/git-source`. [Git input tests](../tests/git-source.test.ts), [real pinned GitHub repository migration](fumadocs-migration-coverage.md)                                      | Resolves and restores content by commit. HTTPS Git transport accepts GitHub repositories. The pinned corpus confirms access to Git objects from GitHub. No GitHub Issues or pull request API behavior is asserted.                                                                             |
| Docs Module and Universal Adapter | `adaptDependencyDocs` from `@docs-sdk-dev/cli/dependency`, [dependency adapter](../packages/cli/src/dependency-adapter.ts), [Reader module discovery](../packages/reader/src/node.ts) and [dependency tests](../tests/documentation-dependency.test.ts) | Publishes explicit Markdown or declaration inputs as a pinned module for the installed package and version. Records missing facts, reads embedded or sidecar modules, and returns a gap for missing or mismatched installations.                                                               |

A project can enable the two catalog adapters independently, using captured files eligible for its normal snapshot rules.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { configuration, registry } from "@docs-sdk-dev/core/sources"

export default {
  collections: [
    defineCollection({ id: "ui", from: registry({ source: "content/registry.json" }) }),
    defineCollection({
      id: "options",
      from: configuration({ source: "content/settings.schema.json" }),
    }),
  ],
}
```

With these facts-only collections, a Reader can look up entries such as `registry:ui/theme` and `configuration:options/access`. Install or eject a resource through the CLI when its actual source files are needed.

## Install from a registry

A versioned package manifest or project-relative registry JSON can declare Site files and portable templates in the same `docsSdkRegistry` map. A template entry has `kind: "template"` and `definition` containing its template ID and sections. A source entry has `kind: "source"`, `source`, `target` and optional `dependencies`. The original `docsSdkTemplates` map and source entries without a kind are accepted. A name collision between the old and new maps produces a located diagnostic.

```sh
docs registry list --registry upstream/package.json
docs registry preview recipe --registry upstream/package.json --mode package
docs registry apply recipe --registry upstream/package.json --mode package --review "$review"
docs registry preview theme --package @docs-sdk-dev/site
```

Set `review` to the digest printed by preview. Use either a checked-out registry or an installed package. Template `package` mode rechecks owner, version and definition digest when loading the project. Template `copy` mode keeps the definition under project ownership. For a Site source, copy mode writes the reviewed bytes to its declared target. Package mode saves a binding and the review baseline under `content/.docs-sdk-registry/`. The host imports the installed resource through the package’s normal exports. Snapshot capture rechecks the catalog entry, dependency list, version and source digest before building. An upstream change requires preview and apply, including when the upstream reuses a version number. Existing `docs templates`, `docs add template`, and `docs eject` commands use the same catalog reader and keep their original pins. Installation rechecks the candidate under the project lock and preserves local modifications. [Mixed catalog and existing installation tests](../tests/eject.test.ts)
