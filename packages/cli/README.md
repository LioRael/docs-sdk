# Docs SDK CLI

`@docs-sdk-dev/cli` provides the `docs` command and the `registerCollection` helper for project definitions. Run it from the root of a Node 22.12+ ESM project with `content/project.ts`.

- `docs read <identity-json> [section-id]` reads an artifact from `dist/site`.
- `docs inspect <binding>` describes a collection's template and editable configuration.
- `docs plan <request-json>` validates a candidate shared section reorder against the current snapshot and lockfile. Install `@docs-sdk-dev/solid` for Web validation.
- `docs apply <plan-id>` writes the validated JSON configuration. Run `docs build` with the Solid adapter to publish a new set of artifacts.

Use `npm exec -- docs` to run the installed command. The standalone `read` operation can run with Core and CLI alone.

Every command is an operation with a versioned contract. `docs operations` lists them, and `docs op <id> <input-json> [--allow read]` runs one and returns an envelope with status, result, diagnostics and a request digest. Use `execute(root, request, allow)` from this package to run the same operations from code. Requests to operations that change state are appended to `.docs-sdk/audit.jsonl`.

`docs mcp` serves the same operations as Model Context Protocol tools over stdio, read-only unless started with `--allow read,write`. Every command accepts `--root <dir>` to name the project.

`llms.txt` in this package is the agent guide for this version, generated from the operation registry. `docs guide` prints the same text.

## File-backed content revisions

Node applications can use the same edit session and publication workflow across process restarts. The adapter owns its storage directory.

```ts
import { createFileContentStore } from "@docs-sdk-dev/cli/store"
import { createEditSession } from "@docs-sdk-dev/core/edit"

const store = createFileContentStore("./editor-data")
const base = await store.read("intro") ?? await store.commit("intro", null, { format: "markdown", source: "# Intro\n" })
const session = createEditSession(base, store)
session.apply([{ type: "source.replace", start: 0, end: 0, expected: "", text: "Welcome!\n\n" }])
const saved = await session.commit()
const live = await store.release()
await store.publish(live?.revision ?? null, { intro: saved.revision })
```

Use a dedicated trusted directory on a filesystem supporting exclusive creation and atomic rename. Immutable content is installed before its draft or publication pointer changes. Concurrent writers must retry on lock contention and re-read before resolving stale revisions. A crashed process can leave a writer.lock; its owner must establish that the process stopped before removing the lock. This adapter provides atomic visibility across cooperating processes. Power-loss durability depends on the host filesystem.
