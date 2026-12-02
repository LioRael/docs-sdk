---
name: docs-sdk
description: Edit Markdown documentation, find applicable published knowledge and check how changes affect a Docs SDK project.
---

# Working with Docs SDK

Edit Markdown and MDX directly under `content/pages`. Use the file tools you already have. Generated pages cite their sources. Change those source files to update a generated reference.

- Run `docs dev` for a live preview and `docs build` to produce the local publication.
- Run `docs context "question" '{"version":"v2","locale":"en"}'` to find sections that apply to the requested edition. Cite their routes and source evidence. A missing or ambiguous edition requires clarification.
- For software dependencies use `docs context --package <name> --export <name> --from <directory>`. Select the consuming app's directory in a workspace.
- Run `docs check --changed` to see affected document editions and contract findings. With no local baseline the checker covers the whole project. Use `docs check` for a full check.
- `docs mcp` exposes Context and Check. Check evaluates trusted local project configuration. Start with `--no-project-code` for published data only.

For a site migration, open the installed sibling skill named `docs-sdk-migrate-<framework>`. Separate guides cover Fumadocs, Mintlify, Docusaurus, Starlight, VitePress and Nextra. Each guide starts with a read-only preview and explains how to review source-specific losses.

For an advanced task, read the corresponding guide in `node_modules/@docs-sdk-dev/cli/docs/index.md` or use `docs guide --advanced` for operation contracts.

For a generated edition, inspect its provenance before editing. To keep a local change across regeneration, preview `docs scaffold preview` with the exact scope, ID, dimensions and format (`overlay`, `markdown`, `mdx` or `json`). Review lost section IDs and flattened artifacts before using the returned digest with `docs scaffold apply`. For an interactive preview, `docs dev --workbench` serves the editor at `/__docs/workbench`.

A JSON reference block and MDX `Value` can read the same scalar selector. For a dependency, first declare its public entity export in the consuming project's pinned `packageIncludes` entry. Use `defineClaim` in `contractRules` to check an expected value across editions and inspect the source evidence in `docs check`.
