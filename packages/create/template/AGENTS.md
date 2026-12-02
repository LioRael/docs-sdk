# Working on the documentation

Edit Markdown or MDX in `content/pages`. Generated references cite the source to edit. The optional `docs.config.ts` defines collections, site settings, redirects and contracts.

Use `docs dev` for a preview. Use `docs context <question>` for edition-specific knowledge and `docs check --changed` to validate edits. Run `docs build` to generate the site.

The installed version ships a short agent guide in `node_modules/@docs-sdk-dev/cli/llms.txt`, task guides in `node_modules/@docs-sdk-dev/cli/docs/index.md` and a skill in `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`.
