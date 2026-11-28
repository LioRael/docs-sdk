# AGENTS.md

This project's documentation is built with Docs SDK.

- Before working on the documentation, follow the docs-sdk skill if it is installed, and read `node_modules/@docs-sdk-dev/cli/llms.txt` and `node_modules/@docs-sdk-dev/cli/docs/index.md`. They describe the installed version. Install the skill with `npx skills@latest add LioRael/docs-sdk --skill docs-sdk`; the same skill is in `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`.
- Pages are the Markdown and MDX files under `content/pages`; the optional root `docs.config.ts` holds collections, site settings, redirects and contracts.
- Run commands as `bun run docs <command>`. Before finishing, run `bun run docs validate`, `bun run docs check` and `bun run build`, and report what they returned.
- `bun run dev` serves the site and rebuilds on save.
