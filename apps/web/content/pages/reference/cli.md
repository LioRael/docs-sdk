---
dimensions: { locale: en }
description: "Find the installed command, inspect operation schemas, and choose the appropriate validation step."
---

# Docs SDK CLI reference

The [Docs SDK CLI](https://www.npmjs.com/package/@docs-sdk-dev/cli) is published on npm as `@docs-sdk-dev/cli` and provides the `docs` executable. Run `docs --help` in your project for its available commands.

Run the installed `docs` executable from the project directory. A scaffolded project's package scripts invoke it with the project dependencies. Use `--root <directory>` to point a command at another project.

| Goal                                     | Command                                        |
| ---------------------------------------- | ---------------------------------------------- |
| Build and watch local files              | `docs dev`                                     |
| [Edit in Studio](/site/studio/)          | `docs studio`                                  |
| [Review code changes](/agent/autopilot/) | `docs autopilot run --since HEAD^`             |
| Compile inputs and validate links        | `docs validate`                                |
| Check semantic promises                  | `docs check`                                   |
| Publish a local revision                 | `docs build`                                   |
| Build and run the Site SSR server        | `docs build --ssr`, then `docs start`          |
| Verify the active revision               | `docs verify`                                  |
| Query published content                  | `docs context "your question"`                 |
| Explain downstream effects of an edit    | `docs impact`                                  |
| Review migration candidates              | `docs migrate fumadocs content/docs --preview` |

[Open the complete command catalog](/reference/cli/commands/). It follows the installed CLI registry, including utilities and argument forms.

## Integrate with another tool

Use `docs guide` for the concise agent workflow and `docs guide --advanced` for the full catalog. `docs operations` describes the input and output schemas. `docs op <id> '<json>'` executes an operation and returns a structured envelope. For example, use `docs op docs.validate '{}'` from a project root.

`docs mcp` exposes the default tools over stdio. The advanced catalog requires `--advanced`; write operations also require explicit write permission. Keep clients on the default read-only workflow unless the task calls for source changes.

When applying a local Block, Fragment, Navigation or MDX preview through an operation, pass its `review` and `candidateRevision`, and pass its `snapshot` as `expectedSnapshot`. For MDX, also pass the inspected `revision` as `expectedRevision`. If the source already contains the reviewed bytes, applying again returns `already_current`.

### Configure a stdio MCP client

Set the client command to the **absolute path** of the installed executable. For clients using an `mcpServers` configuration, a local manual can be registered as follows. Replace both paths with the actual installation and project directories.

```json
{
  "mcpServers": {
    "handbook": {
      "command": "/work/handbook/node_modules/.bin/docs",
      "args": ["mcp", "--root", "/work/handbook"]
    }
  }
}
```

Restart the client and list tools. Ask Context about a sentence in a page you have built, then run Check on the project. The local server may load trusted configuration. For a deployed publication, launch `docs mcp --remote https://docs.example.org/handbook/ --pin <inventory-sha256>` to serve read-only queries against the retained revision. Match the pin to the release you intend to read.

### Query a remote publication

A remote server uses the artifact inventory to verify bytes and can pin an exact publication without loading its project code. It offers `docs_read` for documents, sections and headings. A search index adds `docs_search` and `docs_context`, and a semantic index adds `semantic_entity` and `semantic_trace`. To retrieve just the best excerpt, pass `limit: 1` to `docs_context` or run `docs context "your question" --limit 1`. The default is three matches.

For a complete section or heading, pass `{ citation: results[0].citation }` to `docs_read` using the citation from `docs_context` or `docs_search`. Preserve its edition, route and revisions. A changed build or inventory fails the read. Run the query again to use the new publication. On a local server, enable `--advanced` for `docs_read`.

For captured example checks and their receipts, see [Generate and verify resources](/sdk/resource-generation/).

## Automate derivation review

Use `docs op docs.derivations '{"context":{"locale":"fr"},"status":"stale"}'` to get the rows, source snapshot and diagnostics in a structured operation result. For a large project, start with `docs derivations-page '{"context":{"locale":"fr"},"limit":25}'`. Pass the same selection plus the returned `snapshotRevision` as `expectedSnapshot` and `nextCursor` as `cursor` to continue. Restart if the snapshot has changed.

The operation registry exposes `docs.derivations`, `docs.derivations.page`, `docs.derivations.plan`, `docs.derivations.confirm` and `docs.derivations.migrate`. Report, plan, and migration export are read-only. Confirmation changes the acknowledgement file and requires write permission. See [edition review](/site/editions/) before applying a plan.

For Node integrations, import `reportDerivations`, `planDerivationConfirmation` and `confirmDerivations` from `@docs-sdk-dev/node`. Pass a documentation project root to each. The confirmation method accepts the plan's opaque `review` token after review. Compiler integrations can use `analyzeDerivations` from `@docs-sdk-dev/core` with compiled documents and their semantic index. Published semantic consumers can query `derivesFrom` relations through the [Reader](/sdk/reader/).

```ts
import { reportDerivations } from "@docs-sdk-dev/node"

const review = await reportDerivations(process.cwd(), {
  context: { locale: "fr" },
  status: "stale",
})
for (const { source, target } of review.rows) {
  console.log(source.file ?? source.variantId, target.file ?? target.variantId)
}
```

## Executable entry points

The main executable is `docs`, installed by `@docs-sdk-dev/cli`. The `docs-site` executable delegates to the same CLI resolved from the active project through `@docs-sdk-dev/cli/command`. Use this subpath for executable forwarding. An application that calls compiler operations should use the typed CLI package entry.

The separate `create-docs-sdk` executable writes a starter project. Pass the destination folder and optionally `--framework react|next` for a standalone framework host. `--renderer solid|react` selects the Site renderer in create-docs-sdk 0.5.0 and later. The existing `--framework solid` option also creates the default Solid Site. Install dependencies inside the resulting folder, then use its development script. Follow [the installation guide](/get-started/installation/) for the current release's host support.

The `docs-blood` executable in `@docs-sdk-dev/blood` captures a Blood project or its standard library. Run `docs-blood --help` for selection and version options. Use the [captured JSON as a reference source](/sdk/sources/#blood-reference).

## Dispatcher options

Run `docs --help` for the main commands and `docs <command> --help` for its argument forms. Both accept `-h`. The dispatcher handles these options before it invokes an operation.

| Option or form                                              | Effect                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--root <dir>`                                              | Resolve project inputs relative to this directory. The default is the working directory.                                        |
| `--json`                                                    | Select JSON for command results that support formatted output.                                                                  |
| `--format json` or `--format text`                          | Set the result format explicitly. Otherwise, a terminal receives text and a pipe receives JSON.                                 |
| `--no-project-code`                                         | Restrict project-code execution for operation dispatch and for local MCP. Development builds require project code.              |
| `docs read --format markdown`                               | Print only the selected page, section or heading. An unavailable read exits nonzero. Use `--json` for revision evidence.        |
| `docs context --gap-report`                                 | Request a JSON report of documentation gaps discovered by Context, using the same query or validation input as Context.         |
| `docs typegen [publication-dir [--pin <inventory-sha256>]]` | Generate declarations from an existing publication. The default is `dist/site`; the pin checks the artifact inventory revision. |

```sh
docs context "How do I deploy a translated site?" --gap-report
docs typegen dist/site > docs.generated.d.ts
```

Use `docs typegen --project` to generate types from current project sources. The output is TypeScript that an editor can consume, and the published form can be read on a machine with only the publication files and CLI.
