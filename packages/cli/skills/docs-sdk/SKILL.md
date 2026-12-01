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

For an advanced task, read the corresponding guide in `node_modules/@docs-sdk-dev/cli/docs/index.md` or use `docs guide --advanced` for operation contracts.
