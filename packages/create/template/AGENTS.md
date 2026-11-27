# AGENTS.md

This project's documentation is built with Docs SDK.

- Before working on the documentation, follow the docs-sdk skill if it is installed (`npx skills@latest add LioRael/docs-sdk --skill docs-sdk`; the same skill is in `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`), and read `node_modules/@docs-sdk-dev/cli/llms.txt` and `node_modules/@docs-sdk-dev/cli/docs/index.md`. They describe the installed version.
- Pages are the Markdown and MDX files under `content/pages`; `content/project.ts` holds site settings, collections, redirects and contracts.
- Run commands as `npx docs <command>`. Before finishing, run `npx docs validate`, `npx docs check` and `npx docs build`, and report what they returned.
- `npx docs dev` serves the site and rebuilds on save.
