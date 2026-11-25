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
