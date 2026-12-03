# Working on the documentation

Edit pages in `content/pages`. Generated references cite the source to edit. This source workspace's `docs.config.ts` wires the shared reference example to the captured file reader. Use the existing project settings for site-wide changes.

Use `bun run docs dev` for a preview. Use `bun run docs context <question>` for edition-specific knowledge and `bun run docs check --changed` to validate edits. Run `bun run docs build` to generate the site.

The installed version ships a short agent guide in `node_modules/@docs-sdk-dev/cli/llms.txt`, task guides in `node_modules/@docs-sdk-dev/cli/docs/index.md` and a skill in `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`.
